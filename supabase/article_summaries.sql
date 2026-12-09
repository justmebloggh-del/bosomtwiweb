-- "Key points" summaries in English and Twi (Phase 4).
-- REVIEW, then run once in the Supabase SQL Editor. Safe to re-run.
--
-- DESIGN NOTE (differs from the original brief, on purpose): the summary columns
-- live in their own table instead of on public.articles. articles is publicly
-- readable, and PostgreSQL cannot hide single columns from a public SELECT without
-- breaking `select *` queries the site already uses. Putting draft AI text there
-- would let anyone read UNAPPROVED summaries straight from the API. Here:
--   * article_summaries is staff-only (RLS);
--   * the public reads summaries only through get_article_summary(), which returns
--     a language ONLY when it is approved AND the article is published.
-- The column names requested (summary_en, summary_tw, summary_status,
-- summary_approved_by) are kept. Twi has its own approval fields because it must be
-- approved by a Twi speaker separately from the English text.

CREATE TABLE IF NOT EXISTS public.article_summaries (
  article_id             text PRIMARY KEY REFERENCES public.articles(id) ON DELETE CASCADE, -- articles.id is TEXT
  summary_en             text,   -- bullet points, one per line
  summary_tw             text,
  summary_status         text NOT NULL DEFAULT 'draft' CHECK (summary_status IN ('draft','approved')),
  summary_approved_by    text,
  summary_approved_at    timestamptz,
  summary_tw_status      text NOT NULL DEFAULT 'draft' CHECK (summary_tw_status IN ('draft','approved')),
  summary_tw_approved_by text,   -- the Twi speaker who checked the Twi text
  summary_tw_approved_at timestamptz,
  ai_drafted_en          boolean NOT NULL DEFAULT false,
  ai_drafted_tw          boolean NOT NULL DEFAULT false,
  updated_at             timestamptz NOT NULL DEFAULT now(),
  updated_by             text
);

-- The database, not the browser, records who approved and when.
CREATE OR REPLACE FUNCTION public.article_summaries_stamp()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE who text := COALESCE(auth.uid()::text, 'unknown');
BEGIN
  NEW.updated_at := now();
  NEW.updated_by := who;

  IF NEW.summary_status = 'approved' THEN
    IF TG_OP = 'INSERT' OR OLD.summary_status IS DISTINCT FROM 'approved' OR OLD.summary_en IS DISTINCT FROM NEW.summary_en THEN
      NEW.summary_approved_by := who; NEW.summary_approved_at := now();
    END IF;
    IF COALESCE(btrim(NEW.summary_en), '') = '' THEN NEW.summary_status := 'draft'; END IF; -- nothing to approve
  ELSE
    NEW.summary_approved_by := NULL; NEW.summary_approved_at := NULL;
  END IF;

  IF NEW.summary_tw_status = 'approved' THEN
    IF TG_OP = 'INSERT' OR OLD.summary_tw_status IS DISTINCT FROM 'approved' OR OLD.summary_tw IS DISTINCT FROM NEW.summary_tw THEN
      NEW.summary_tw_approved_by := who; NEW.summary_tw_approved_at := now();
    END IF;
    IF COALESCE(btrim(NEW.summary_tw), '') = '' THEN NEW.summary_tw_status := 'draft'; END IF;
  ELSE
    NEW.summary_tw_approved_by := NULL; NEW.summary_tw_approved_at := NULL;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS article_summaries_stamp ON public.article_summaries;
CREATE TRIGGER article_summaries_stamp
  BEFORE INSERT OR UPDATE ON public.article_summaries
  FOR EACH ROW EXECUTE FUNCTION public.article_summaries_stamp();

ALTER TABLE public.article_summaries ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Staff can manage article summaries" ON public.article_summaries;
CREATE POLICY "Staff can manage article summaries" ON public.article_summaries
  FOR ALL TO authenticated USING (public.is_staff()) WITH CHECK (public.is_staff());

REVOKE ALL ON public.article_summaries FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.article_summaries TO authenticated;

-- Public read path: only approved languages, only for published articles.
CREATE OR REPLACE FUNCTION public.get_article_summary(p_article_id text)
RETURNS TABLE (summary_en text, summary_tw text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT
    CASE WHEN s.summary_status    = 'approved' THEN NULLIF(btrim(s.summary_en), '') END,
    CASE WHEN s.summary_tw_status = 'approved' THEN NULLIF(btrim(s.summary_tw), '') END
  FROM public.article_summaries s
  JOIN public.articles a ON a.id = s.article_id
  WHERE s.article_id = p_article_id AND a.status = 'published';
$$;

REVOKE ALL ON FUNCTION public.get_article_summary(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_article_summary(text) TO anon, authenticated;
