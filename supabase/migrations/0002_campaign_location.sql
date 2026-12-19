-- Migration 0002: campaign location
-- Adds the human-readable location shown on campaign cards. It is non-personal
-- data (city/region) and is covered by the existing public read RLS policy.
-- Apply with `supabase db push` (or psql -f). Safe to re-run.
--
-- Rollback: alter table public.campaigns drop column if exists location;

alter table public.campaigns
  add column if not exists location text not null default '';

-- Seed the Renova demo campaign with its location when still empty.
update public.campaigns
   set location = 'Atlántico, Colombia'
 where id = 'c1000000-0000-4000-8000-000000000001'
   and (location is null or location = '');
