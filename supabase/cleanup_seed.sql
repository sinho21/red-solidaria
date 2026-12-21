-- Red Solidaria — One-off cleanup script to remove ONLY seed/demo records
-- inserted by 0001_initial_schema.sql and aligned by 0003/0004 migrations.
--
-- IMPORTANT:
--   - Kept intentionally OUTSIDE `supabase/migrations/` so it does not run automatically.
--   - Deletes rows in verified FK order (0001_initial_schema.sql + 0004_align_seed_and_backend_gaps.sql).
--   - Preserves ALL `public.training_modules` (the 3 base modules for real organizations).
--   - Preserves ALL real `auth.users`, `public.profiles`, `public.organizations`,
--     `public.campaigns`, `public.milestones`, `public.donations`, and `public.milestone_evidences`.
--
-- Seed IDs targeted:
--   organization: a1000000-0000-4000-8000-000000000001
--   campaign:     c1000000-0000-4000-8000-000000000001
--   milestones:   d1000000-0000-4000-8000-000000000001..0003
--   donations:    e1000000-0000-4000-8000-000000000001..0002

begin;

-- 1. donation_certificates -> references donations(id) and campaigns(id)
delete from public.donation_certificates
 where donation_id in (
   'e1000000-0000-4000-8000-000000000001',
   'e1000000-0000-4000-8000-000000000002'
 )
 or campaign_id = 'c1000000-0000-4000-8000-000000000001';

-- 2. milestone_evidences -> references milestones(id)
delete from public.milestone_evidences
 where milestone_id in (
   'd1000000-0000-4000-8000-000000000001',
   'd1000000-0000-4000-8000-000000000002',
   'd1000000-0000-4000-8000-000000000003'
 )
 or milestone_id in (
   select id
     from public.milestones
    where campaign_id = 'c1000000-0000-4000-8000-000000000001'
 );

-- 3. donations -> references campaigns(id) and milestones(id)
delete from public.donations
 where id in (
   'e1000000-0000-4000-8000-000000000001',
   'e1000000-0000-4000-8000-000000000002'
 )
 or campaign_id = 'c1000000-0000-4000-8000-000000000001';

-- 4. milestones -> references campaigns(id)
delete from public.milestones
 where id in (
   'd1000000-0000-4000-8000-000000000001',
   'd1000000-0000-4000-8000-000000000002',
   'd1000000-0000-4000-8000-000000000003'
 )
 or campaign_id = 'c1000000-0000-4000-8000-000000000001';

-- 5. campaigns -> references organizations(id)
delete from public.campaigns
 where id = 'c1000000-0000-4000-8000-000000000001'
    or organization_id = 'a1000000-0000-4000-8000-000000000001';

-- 6. organization_training -> references organizations(id) and training_modules(id)
--    NOTE: Do NOT delete rows from public.training_modules.
delete from public.organization_training
 where organization_id = 'a1000000-0000-4000-8000-000000000001';

-- 7. Seed organization (profiles.organization_id has ON DELETE SET NULL,
--    and guard `owner_id is null` ensures no real user-owned organization is ever removed).
delete from public.organizations
 where id = 'a1000000-0000-4000-8000-000000000001'
   and owner_id is null;

commit;

-- Optional verification (run manually after commit):
-- select count(*) as training_modules_kept from public.training_modules;
-- select id, name from public.organizations;
-- select id, title from public.campaigns;
