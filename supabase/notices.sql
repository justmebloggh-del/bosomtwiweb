-- Funeral, obituary and community notices (Phase 2).
-- REVIEW, then run once in the Supabase SQL Editor. Safe to re-run.
--
-- Design:
--  * public.notices        : everything shown on the public page. Readable by
--                            anyone ONLY when status = 'approved' (and not expired).
--  * public.notice_private : contact name/phone and payment details. Never
--                            readable by the public; staff can read it, only
--                            admins can edit it (e.g. waive a fee).
--  * Nobody inserts from the browser. The /api/notices/checkout edge function
--    inserts both rows with the service-role key, after computing the price on
--    the server. The Paystack webhook/verify functions mark payments as paid.
--  * A trigger refuses to approve a notice that is not paid (or waived), so
--    "only paid and approved notices go public" is enforced in the database.

-- ── Tables ────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.notices (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  type             text NOT NULL CHECK (type IN ('funeral','obituary','memorial','thanksgiving','public_notice')),
  title            text NOT NULL CHECK (char_length(title) BETWEEN 5 AND 160),
  slug             text NOT NULL UNIQUE,
  body             text NOT NULL CHECK (char_length(body) BETWEEN 20 AND 5000),
  photo_url        text,
  event_date       date,
  venue            text,
  town             text,
  status           text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','expired')),
  rejection_reason text,
  approved_by      text,          -- text: users.id is text on some deployments
  approved_at      timestamptz,
  expires_at       timestamptz,   -- optional; hides the notice after this time
  created_at       timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.notice_private (
  notice_id         uuid PRIMARY KEY REFERENCES public.notices(id) ON DELETE CASCADE,
  contact_name      text NOT NULL,
  contact_phone     text NOT NULL,
  payment_reference text UNIQUE,
  payment_status    text NOT NULL DEFAULT 'unpaid' CHECK (payment_status IN ('unpaid','paid','failed','waived')),
  amount_pesewas    integer NOT NULL DEFAULT 0 CHECK (amount_pesewas >= 0),
  paid_at           timestamptz
);

CREATE INDEX IF NOT EXISTS notices_status_created_idx ON public.notices (status, created_at DESC);
CREATE INDEX IF NOT EXISTS notices_type_idx ON public.notices (type);

-- ── Only paid (or waived) notices can be approved ────────────────
CREATE OR REPLACE FUNCTION public.notices_require_payment()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.status = 'approved' AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'approved') THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.notice_private p
      WHERE p.notice_id = NEW.id AND p.payment_status IN ('paid','waived')
    ) THEN
      RAISE EXCEPTION 'This notice has not been paid for yet, so it cannot be approved.';
    END IF;
    NEW.approved_at := now();
    NEW.approved_by := COALESCE(auth.uid()::text, NEW.approved_by);
    NEW.rejection_reason := NULL;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS notices_require_payment ON public.notices;
CREATE TRIGGER notices_require_payment
  BEFORE INSERT OR UPDATE ON public.notices
  FOR EACH ROW EXECUTE FUNCTION public.notices_require_payment();

-- ── Row-level security ───────────────────────────────────────────
ALTER TABLE public.notices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notice_private ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can read approved notices" ON public.notices;
CREATE POLICY "Public can read approved notices" ON public.notices
  FOR SELECT TO anon, authenticated
  USING (status = 'approved' AND (expires_at IS NULL OR expires_at > now()));

DROP POLICY IF EXISTS "Staff can manage notices" ON public.notices;
CREATE POLICY "Staff can manage notices" ON public.notices
  FOR ALL TO authenticated USING (public.is_staff()) WITH CHECK (public.is_staff());

DROP POLICY IF EXISTS "Staff can read notice private data" ON public.notice_private;
CREATE POLICY "Staff can read notice private data" ON public.notice_private
  FOR SELECT TO authenticated USING (public.is_staff());

DROP POLICY IF EXISTS "Admins can edit notice private data" ON public.notice_private;
CREATE POLICY "Admins can edit notice private data" ON public.notice_private
  FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

-- ── Grants (RLS above still applies on top of these) ─────────────
REVOKE ALL ON public.notices, public.notice_private FROM anon, authenticated;
GRANT SELECT ON public.notices TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.notices TO authenticated;
GRANT SELECT, UPDATE ON public.notice_private TO authenticated;

-- ── Storage: notice photos ───────────────────────────────────────
-- Public read. Anyone may upload (the form is anonymous) but the bucket caps
-- the size at 2 MB and accepts images only. The checkout function only accepts
-- a photo it recognises by file name, never an arbitrary URL.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('notice-photos', 'notice-photos', true, 2097152, ARRAY['image/jpeg','image/png','image/webp'])
ON CONFLICT (id) DO UPDATE
  SET public = true, file_size_limit = 2097152, allowed_mime_types = ARRAY['image/jpeg','image/png','image/webp'];

DROP POLICY IF EXISTS "Anyone can upload notice photos" ON storage.objects;
CREATE POLICY "Anyone can upload notice photos" ON storage.objects
  FOR INSERT TO anon, authenticated WITH CHECK (bucket_id = 'notice-photos');

DROP POLICY IF EXISTS "Public can view notice photos" ON storage.objects;
CREATE POLICY "Public can view notice photos" ON storage.objects
  FOR SELECT TO public USING (bucket_id = 'notice-photos');

DROP POLICY IF EXISTS "Staff can delete notice photos" ON storage.objects;
CREATE POLICY "Staff can delete notice photos" ON storage.objects
  FOR DELETE TO authenticated USING (bucket_id = 'notice-photos' AND public.is_staff());
