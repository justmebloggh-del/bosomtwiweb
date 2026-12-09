-- Phase 6: opt-in breaking-news push alerts.
-- Run in the Supabase SQL editor. Safe to re-run.
-- Requires public.is_staff() (already in your project).
--
-- Design:
--  * push_subscriptions: one row per reader's browser. NOT readable by the public
--    or by staff through the API (endpoints are private). Only the api/push/*
--    functions (service-role key) touch it.
--  * push_alerts: the alerts staff sent. Read by the api/push/latest function only.
--  * push_deliveries: log used to enforce "max 2 alerts per subscriber per 24h".

create table if not exists public.push_subscriptions (
  id          uuid primary key default gen_random_uuid(),
  endpoint    text not null unique,
  topics      text[] not null default array['Breaking'],
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table if not exists public.push_alerts (
  id          uuid primary key default gen_random_uuid(),
  topic       text not null,
  title       text not null check (char_length(title) between 1 and 80),
  body        text not null check (char_length(body) <= 140),
  url         text not null check (url like '/%' and url not like '//%'),
  sent_by     uuid,
  recipients  int  not null default 0,
  created_at  timestamptz not null default now()
);

create table if not exists public.push_deliveries (
  id              bigint generated always as identity primary key,
  subscription_id uuid not null references public.push_subscriptions(id) on delete cascade,
  alert_id        uuid not null references public.push_alerts(id) on delete cascade,
  sent_at         timestamptz not null default now(),
  shown_at        timestamptz
);
create index if not exists push_deliveries_sub_sent_idx on public.push_deliveries (subscription_id, sent_at desc);

alter table public.push_subscriptions enable row level security;
alter table public.push_alerts        enable row level security;
alter table public.push_deliveries    enable row level security;
-- No policies on purpose: with RLS on and no policy, anon/authenticated see nothing.
-- The service-role key used by api/push/* bypasses RLS.

revoke all on public.push_subscriptions, public.push_alerts, public.push_deliveries from anon, authenticated;
-- Supabase normally grants service_role everything already; stated here so the file stands alone.
grant all on public.push_subscriptions, public.push_alerts, public.push_deliveries to service_role;
grant usage, select on all sequences in schema public to service_role;

-- Who may receive an alert on this topic: subscribed to it and under the daily cap.
create or replace function public.push_eligible(p_topic text, p_cap int default 2)
returns table (id uuid, endpoint text)
language sql stable security definer set search_path = public as $$
  select s.id, s.endpoint
  from public.push_subscriptions s
  where p_topic = any (s.topics)
    and (select count(*) from public.push_deliveries d
         where d.subscription_id = s.id and d.sent_at > now() - interval '24 hours') < p_cap;
$$;
revoke all on function public.push_eligible(text, int) from public, anon, authenticated;
grant execute on function public.push_eligible(text, int) to service_role;

-- Subscriber counts per topic for the admin screen (staff only; no endpoints exposed).
create or replace function public.push_topic_counts()
returns table (topic text, subscribers bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_staff() then raise exception 'not allowed'; end if;
  return query select t, count(*) from public.push_subscriptions, unnest(topics) as t group by t order by t;
end $$;
revoke all on function public.push_topic_counts() from public, anon;
grant execute on function public.push_topic_counts() to authenticated;
