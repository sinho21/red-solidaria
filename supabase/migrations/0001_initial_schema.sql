-- Red Solidaria — initial schema, RLS, private storage and seed data.
-- Slice 0B (Dev B). Apply with `supabase db push` or `psql -f`.
-- Privacy rule: no personal data on-chain; donor emails/names and evidence
-- files stay private here and are never exposed through public policies.

-- =====================================================================
-- 1. Enums
-- =====================================================================
do $$
begin
  create type public.user_role as enum ('organization', 'foundation_admin', 'donor');
exception when duplicate_object then null;
end $$;

do $$
begin
  create type public.seal_status as enum ('none', 'pending', 'issued', 'revoked');
exception when duplicate_object then null;
end $$;

do $$
begin
  create type public.training_status as enum ('pending', 'in_progress', 'completed');
exception when duplicate_object then null;
end $$;

do $$
begin
  create type public.campaign_status as enum ('draft', 'active', 'completed', 'cancelled');
exception when duplicate_object then null;
end $$;

do $$
begin
  create type public.milestone_status as enum ('LOCKED', 'IN_REVIEW', 'RELEASED', 'REJECTED');
exception when duplicate_object then null;
end $$;

do $$
begin
  create type public.donation_status as enum ('PENDING', 'CONFIRMED', 'REFUNDED');
exception when duplicate_object then null;
end $$;

do $$
begin
  create type public.evidence_review_status as enum ('PENDING', 'APPROVED', 'REJECTED');
exception when duplicate_object then null;
end $$;

do $$
begin
  create type public.ai_review_status as enum ('NOT_REQUESTED', 'PENDING', 'CLEAR', 'FLAGGED', 'ERROR');
exception when duplicate_object then null;
end $$;

-- =====================================================================
-- 2. Tables
-- =====================================================================
create table if not exists public.organizations (
  id             uuid primary key default gen_random_uuid(),
  name           text not null,
  description    text,
  logo_path      text,
  seal_status    public.seal_status not null default 'none',
  seal_tx_hash   text,
  seal_issued_at timestamptz,
  owner_id       uuid references auth.users (id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

-- One row per authenticated user. Role lives here (not in user_metadata) so it
-- cannot be self-assigned by the client.
create table if not exists public.profiles (
  id              uuid primary key references auth.users (id) on delete cascade,
  role            public.user_role not null default 'donor',
  organization_id uuid references public.organizations (id) on delete set null,
  full_name       text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create table if not exists public.training_modules (
  id          uuid primary key default gen_random_uuid(),
  position    integer not null check (position > 0),
  title       text not null,
  description text,
  created_at  timestamptz not null default now(),
  unique (position)
);

create table if not exists public.organization_training (
  organization_id uuid not null references public.organizations (id) on delete cascade,
  module_id       uuid not null references public.training_modules (id) on delete cascade,
  status          public.training_status not null default 'pending',
  completed_at    timestamptz,
  created_at      timestamptz not null default now(),
  primary key (organization_id, module_id)
);

create table if not exists public.campaigns (
  id                uuid primary key default gen_random_uuid(),
  organization_id   uuid not null references public.organizations (id) on delete cascade,
  title             text not null,
  description       text,
  cover_image_path  text,
  goal_amount_cop   numeric(14, 2) not null check (goal_amount_cop > 0),
  goal_amount_usdc  numeric(20, 7) not null check (goal_amount_usdc > 0),
  status            public.campaign_status not null default 'draft',
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create table if not exists public.milestones (
  id           uuid primary key default gen_random_uuid(),
  campaign_id  uuid not null references public.campaigns (id) on delete cascade,
  position     integer not null check (position > 0),
  title        text not null,
  description  text,
  amount_cop   numeric(14, 2) not null check (amount_cop > 0),
  amount_usdc  numeric(20, 7) not null check (amount_usdc > 0),
  status       public.milestone_status not null default 'LOCKED',
  tx_hash      text,
  submitted_at timestamptz,
  released_at  timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (campaign_id, position)
);

-- Private: donor contact columns must never reach a public policy or a view.
create table if not exists public.donations (
  id                 uuid primary key default gen_random_uuid(),
  campaign_id        uuid not null references public.campaigns (id) on delete cascade,
  milestone_id       uuid references public.milestones (id) on delete set null,
  donor_user_id      uuid references auth.users (id) on delete set null,
  donor_email        text,
  donor_display_name text,
  amount_usdc        numeric(20, 7) not null check (amount_usdc > 0),
  amount_cop         numeric(14, 2) not null check (amount_cop > 0),
  tx_hash            text not null,
  status             public.donation_status not null default 'PENDING',
  certified          boolean not null default false,
  certified_at       timestamptz,
  created_at         timestamptz not null default now()
);

-- Private: original invoices/photos live in the private `evidences` bucket.
create table if not exists public.milestone_evidences (
  id               uuid primary key default gen_random_uuid(),
  milestone_id     uuid not null references public.milestones (id) on delete cascade,
  storage_path     text not null,
  file_name        text not null,
  mime_type        text,
  file_size_bytes  bigint check (file_size_bytes > 0),
  sha256_hash      text not null check (sha256_hash ~ '^[0-9a-f]{64}$'),
  submitted_by     uuid references auth.users (id) on delete set null,
  review_status    public.evidence_review_status not null default 'PENDING',
  review_notes     text,
  reviewed_by      uuid references auth.users (id) on delete set null,
  reviewed_at      timestamptz,
  ai_review_status public.ai_review_status default 'NOT_REQUESTED',
  ai_review_summary text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

-- =====================================================================
-- 3. Indexes
-- =====================================================================
create index if not exists profiles_organization_id_idx on public.profiles (organization_id);
create index if not exists profiles_role_idx on public.profiles (role);
create index if not exists campaigns_organization_id_idx on public.campaigns (organization_id);
create index if not exists campaigns_status_idx on public.campaigns (status);
create index if not exists milestones_campaign_id_idx on public.milestones (campaign_id);
create index if not exists milestones_status_idx on public.milestones (status);
create index if not exists donations_campaign_id_idx on public.donations (campaign_id);
create index if not exists donations_milestone_id_idx on public.donations (milestone_id);
create index if not exists donations_created_at_idx on public.donations (created_at desc);
create index if not exists milestone_evidences_milestone_id_idx on public.milestone_evidences (milestone_id);
create index if not exists organization_training_module_id_idx on public.organization_training (module_id);

-- =====================================================================
-- 4. Helper functions (used by RLS policies and Storage policies)
-- =====================================================================
create or replace function public.try_uuid(p_value text)
returns uuid
language plpgsql
immutable
set search_path = ''
as $$
begin
  return p_value::uuid;
exception when others then
  return null;
end $$;

create or replace function public.is_foundation_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role = 'foundation_admin'
  );
$$;

create or replace function public.current_org_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.organization_id from public.profiles p where p.id = auth.uid();
$$;

create or replace function public.owns_campaign(p_campaign_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.campaigns c
    join public.profiles p on p.organization_id = c.organization_id
    where c.id = p_campaign_id and p.id = auth.uid()
  );
$$;

create or replace function public.owns_milestone(p_milestone_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.milestones m
    join public.campaigns c on c.id = m.campaign_id
    join public.profiles p on p.organization_id = c.organization_id
    where m.id = p_milestone_id and p.id = auth.uid()
  );
$$;

create or replace function public.is_campaign_public(p_campaign_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.campaigns c
    where c.id = p_campaign_id and c.status = 'active'
  );
$$;

-- =====================================================================
-- 5. Write guards (block self-promotion / direct status changes)
-- =====================================================================
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end $$;

create or replace function public.guard_milestone_writes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Service role / migrations: no JWT subject, allow.
  if auth.uid() is null or public.is_foundation_admin() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.status <> 'LOCKED' then
      raise exception 'new milestones must start as LOCKED' using errcode = '42501';
    end if;
    return new;
  end if;

  if new.status is distinct from old.status or new.tx_hash is distinct from old.tx_hash then
    raise exception 'only foundation admins can change milestone status' using errcode = '42501';
  end if;

  return new;
end $$;

create or replace function public.guard_evidence_review()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or public.is_foundation_admin() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.review_status := 'PENDING';
    new.reviewed_by := null;
    new.reviewed_at := null;
    new.ai_review_status := 'NOT_REQUESTED';
    new.ai_review_summary := null;
    return new;
  end if;

  if new.review_status is distinct from old.review_status
     or new.review_notes is distinct from old.review_notes
     or new.reviewed_by is distinct from old.reviewed_by
     or new.reviewed_at is distinct from old.reviewed_at then
    raise exception 'only foundation admins can review evidences' using errcode = '42501';
  end if;

  return new;
end $$;

-- =====================================================================
-- 6. Privileged RPCs (the only path to seal / milestone / certificate)
-- =====================================================================
create or replace function public.issue_renova_seal(p_organization_id uuid, p_tx_hash text)
returns public.organizations
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.organizations;
begin
  if not public.is_foundation_admin() then
    raise exception 'only foundation admins can issue the Renova seal' using errcode = '42501';
  end if;

  update public.organizations
     set seal_status = 'issued',
         seal_tx_hash = p_tx_hash,
         seal_issued_at = now(),
         updated_at = now()
   where id = p_organization_id
  returning * into v_row;

  if v_row.id is null then
    raise exception 'organization not found' using errcode = 'P0002';
  end if;

  return v_row;
end $$;

create or replace function public.set_milestone_status(
  p_milestone_id uuid,
  p_status public.milestone_status,
  p_tx_hash text default null
)
returns public.milestones
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.milestones;
begin
  if not public.is_foundation_admin() then
    raise exception 'only foundation admins can change milestone status' using errcode = '42501';
  end if;

  update public.milestones
     set status = p_status,
         tx_hash = coalesce(p_tx_hash, tx_hash),
         released_at = case when p_status = 'RELEASED' then now() else released_at end,
         updated_at = now()
   where id = p_milestone_id
  returning * into v_row;

  if v_row.id is null then
    raise exception 'milestone not found' using errcode = 'P0002';
  end if;

  return v_row;
end $$;

create or replace function public.certify_donation(p_donation_id uuid)
returns public.donations
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.donations;
begin
  if not public.is_foundation_admin() then
    raise exception 'only foundation admins can certify donations' using errcode = '42501';
  end if;

  update public.donations
     set status = 'CONFIRMED', certified = true, certified_at = now()
   where id = p_donation_id
  returning * into v_row;

  if v_row.id is null then
    raise exception 'donation not found' using errcode = 'P0002';
  end if;

  return v_row;
end $$;

-- Create a profile row for every new auth user.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, role)
  values (new.id, nullif(new.raw_user_meta_data ->> 'full_name', ''), 'donor')
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

drop trigger if exists organizations_set_updated_at on public.organizations;
create trigger organizations_set_updated_at before update on public.organizations
  for each row execute function public.set_updated_at();

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

drop trigger if exists campaigns_set_updated_at on public.campaigns;
create trigger campaigns_set_updated_at before update on public.campaigns
  for each row execute function public.set_updated_at();

drop trigger if exists milestones_set_updated_at on public.milestones;
create trigger milestones_set_updated_at before update on public.milestones
  for each row execute function public.set_updated_at();

drop trigger if exists milestones_guard_writes on public.milestones;
create trigger milestones_guard_writes before insert or update on public.milestones
  for each row execute function public.guard_milestone_writes();

drop trigger if exists milestone_evidences_set_updated_at on public.milestone_evidences;
create trigger milestone_evidences_set_updated_at before update on public.milestone_evidences
  for each row execute function public.set_updated_at();

drop trigger if exists milestone_evidences_guard_review on public.milestone_evidences;
create trigger milestone_evidences_guard_review before insert or update on public.milestone_evidences
  for each row execute function public.guard_evidence_review();

-- =====================================================================
-- 7. Row Level Security
-- =====================================================================
alter table public.organizations        enable row level security;
alter table public.profiles             enable row level security;
alter table public.training_modules     enable row level security;
alter table public.organization_training enable row level security;
alter table public.campaigns            enable row level security;
alter table public.milestones           enable row level security;
alter table public.donations            enable row level security;
alter table public.milestone_evidences  enable row level security;

-- organizations: public catalog (no emails / personal names stored here).
drop policy if exists organizations_public_read on public.organizations;
create policy organizations_public_read on public.organizations
  for select to anon, authenticated using (true);

drop policy if exists organizations_insert_owner on public.organizations;
create policy organizations_insert_owner on public.organizations
  for insert to authenticated
  with check (
    owner_id = auth.uid()
    and seal_status = 'none'
    and seal_tx_hash is null
    and seal_issued_at is null
  );

drop policy if exists organizations_update_owner on public.organizations;
create policy organizations_update_owner on public.organizations
  for update to authenticated
  using (owner_id = auth.uid() or public.is_foundation_admin())
  with check (owner_id = auth.uid() or public.is_foundation_admin());

-- profiles: own row, foundation admins read all.
drop policy if exists profiles_read_own_or_admin on public.profiles;
create policy profiles_read_own_or_admin on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.is_foundation_admin());

drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles
  for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- training catalog: public read, foundation admin manages it.
drop policy if exists training_modules_public_read on public.training_modules;
create policy training_modules_public_read on public.training_modules
  for select to anon, authenticated using (true);

drop policy if exists training_modules_admin_write on public.training_modules;
create policy training_modules_admin_write on public.training_modules
  for all to authenticated
  using (public.is_foundation_admin())
  with check (public.is_foundation_admin());

-- organization_training: own organization or foundation admin.
drop policy if exists organization_training_read on public.organization_training;
create policy organization_training_read on public.organization_training
  for select to authenticated
  using (organization_id = public.current_org_id() or public.is_foundation_admin());

drop policy if exists organization_training_insert_own on public.organization_training;
create policy organization_training_insert_own on public.organization_training
  for insert to authenticated
  with check (organization_id = public.current_org_id());

drop policy if exists organization_training_update_own on public.organization_training;
create policy organization_training_update_own on public.organization_training
  for update to authenticated
  using (organization_id = public.current_org_id() or public.is_foundation_admin())
  with check (organization_id = public.current_org_id() or public.is_foundation_admin());

-- campaigns: public read only when active; owners and admins see everything.
drop policy if exists campaigns_read on public.campaigns;
create policy campaigns_read on public.campaigns
  for select to anon, authenticated
  using (
    status = 'active'
    or public.owns_campaign(id)
    or public.is_foundation_admin()
  );

drop policy if exists campaigns_insert_own on public.campaigns;
create policy campaigns_insert_own on public.campaigns
  for insert to authenticated
  with check (organization_id = public.current_org_id());

drop policy if exists campaigns_update_own on public.campaigns;
create policy campaigns_update_own on public.campaigns
  for update to authenticated
  using (public.owns_campaign(id) or public.is_foundation_admin())
  with check (public.owns_campaign(id) or public.is_foundation_admin());

drop policy if exists campaigns_delete_own on public.campaigns;
create policy campaigns_delete_own on public.campaigns
  for delete to authenticated
  using (public.owns_campaign(id) or public.is_foundation_admin());

-- milestones: public read through a public campaign.
drop policy if exists milestones_read on public.milestones;
create policy milestones_read on public.milestones
  for select to anon, authenticated
  using (
    public.is_campaign_public(campaign_id)
    or public.owns_campaign(campaign_id)
    or public.is_foundation_admin()
  );

drop policy if exists milestones_insert_own on public.milestones;
create policy milestones_insert_own on public.milestones
  for insert to authenticated
  with check (public.owns_campaign(campaign_id));

drop policy if exists milestones_update_own on public.milestones;
create policy milestones_update_own on public.milestones
  for update to authenticated
  using (public.owns_campaign(campaign_id) or public.is_foundation_admin())
  with check (public.owns_campaign(campaign_id) or public.is_foundation_admin());

drop policy if exists milestones_delete_own on public.milestones;
create policy milestones_delete_own on public.milestones
  for delete to authenticated
  using (public.owns_campaign(campaign_id) or public.is_foundation_admin());

-- donations: private. Donor sees own rows, foundation admin sees all.
drop policy if exists donations_read_own_or_admin on public.donations;
create policy donations_read_own_or_admin on public.donations
  for select to authenticated
  using (donor_user_id = auth.uid() or public.is_foundation_admin());

drop policy if exists donations_insert_own on public.donations;
create policy donations_insert_own on public.donations
  for insert to authenticated
  with check (
    donor_user_id = auth.uid()
    and status = 'PENDING'
    and certified = false
  );

drop policy if exists donations_update_admin on public.donations;
create policy donations_update_admin on public.donations
  for update to authenticated
  using (public.is_foundation_admin())
  with check (public.is_foundation_admin());

-- milestone_evidences: private. Owning organization and admins only.
drop policy if exists milestone_evidences_read on public.milestone_evidences;
create policy milestone_evidences_read on public.milestone_evidences
  for select to authenticated
  using (public.owns_milestone(milestone_id) or public.is_foundation_admin());

drop policy if exists milestone_evidences_insert_own on public.milestone_evidences;
create policy milestone_evidences_insert_own on public.milestone_evidences
  for insert to authenticated
  with check (public.owns_milestone(milestone_id));

drop policy if exists milestone_evidences_update on public.milestone_evidences;
create policy milestone_evidences_update on public.milestone_evidences
  for update to authenticated
  using (public.owns_milestone(milestone_id) or public.is_foundation_admin())
  with check (public.owns_milestone(milestone_id) or public.is_foundation_admin());

drop policy if exists milestone_evidences_delete on public.milestone_evidences;
create policy milestone_evidences_delete on public.milestone_evidences
  for delete to authenticated
  using (public.owns_milestone(milestone_id) or public.is_foundation_admin());

-- =====================================================================
-- 8. Table / column privileges
-- =====================================================================
revoke all on public.profiles             from anon;
revoke all on public.organization_training from anon;
revoke all on public.donations            from anon;
revoke all on public.milestone_evidences  from anon;
revoke all on public.organizations        from anon;
revoke all on public.campaigns            from anon;
revoke all on public.milestones           from anon;
revoke all on public.training_modules     from anon;

grant select on public.organizations    to anon, authenticated;
grant select on public.training_modules to anon, authenticated;
grant select on public.campaigns        to anon, authenticated;
grant select on public.milestones       to anon, authenticated;

grant select on public.profiles to authenticated;
grant select, insert, update on public.organization_training to authenticated;
grant select, insert, update on public.donations to authenticated;
grant select, insert, update, delete on public.milestone_evidences to authenticated;
grant select, insert, update, delete on public.campaigns to authenticated;
grant select, insert, update, delete on public.milestones to authenticated;

-- Seal columns are only writable through issue_renova_seal(); profiles.role
-- and profiles.organization_id only through the service role.
revoke insert, update, delete on public.organizations from authenticated;
grant insert on public.organizations to authenticated;
grant update (name, description, logo_path) on public.organizations to authenticated;

revoke insert, update, delete on public.profiles from authenticated;
grant update (full_name) on public.profiles to authenticated;

revoke insert, update, delete on public.training_modules from authenticated;
grant insert, update, delete on public.training_modules to authenticated;

revoke all on function public.issue_renova_seal(uuid, text) from public;
revoke all on function public.set_milestone_status(uuid, public.milestone_status, text) from public;
revoke all on function public.certify_donation(uuid) from public;

grant execute on function public.issue_renova_seal(uuid, text) to authenticated, service_role;
grant execute on function public.set_milestone_status(uuid, public.milestone_status, text) to authenticated, service_role;
grant execute on function public.certify_donation(uuid) to authenticated, service_role;

-- =====================================================================
-- 9. Public transparency views (aggregates only, zero personal data)
-- =====================================================================
create or replace view public.v_campaign_totals
with (security_invoker = false) as
select
  c.id as campaign_id,
  c.title,
  c.organization_id,
  c.goal_amount_cop,
  c.goal_amount_usdc,
  coalesce(d.raised_cop, 0)  as raised_cop,
  coalesce(d.raised_usdc, 0) as raised_usdc,
  coalesce(m.released_cop, 0)  as released_cop,
  coalesce(m.released_usdc, 0) as released_usdc,
  greatest(coalesce(d.raised_cop, 0) - coalesce(m.released_cop, 0), 0)  as in_custody_cop,
  greatest(coalesce(d.raised_usdc, 0) - coalesce(m.released_usdc, 0), 0) as in_custody_usdc
from public.campaigns c
left join (
  select campaign_id,
         sum(amount_cop)  as raised_cop,
         sum(amount_usdc) as raised_usdc
  from public.donations
  where status = 'CONFIRMED'
  group by campaign_id
) d on d.campaign_id = c.id
left join (
  select campaign_id,
         sum(amount_cop)  as released_cop,
         sum(amount_usdc) as released_usdc
  from public.milestones
  where status = 'RELEASED'
  group by campaign_id
) m on m.campaign_id = c.id
where c.status = 'active';

create or replace view public.v_transparency_summary
with (security_invoker = false) as
select
  coalesce(sum(raised_cop), 0)   as total_raised_cop,
  coalesce(sum(raised_usdc), 0)  as total_raised_usdc,
  coalesce(sum(released_cop), 0)  as total_released_cop,
  coalesce(sum(released_usdc), 0) as total_released_usdc,
  coalesce(sum(in_custody_cop), 0)  as total_in_custody_cop,
  coalesce(sum(in_custody_usdc), 0) as total_in_custody_usdc,
  count(*) as active_campaigns
from public.v_campaign_totals;

grant select on public.v_campaign_totals to anon, authenticated;
grant select on public.v_transparency_summary to anon, authenticated;

-- =====================================================================
-- 10. Private storage bucket for invoices and beneficiary photos
-- =====================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'evidences',
  'evidences',
  false,
  10485760,
  array['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Path convention: evidences/{campaign_id}/{milestone_id}/{filename}
drop policy if exists evidences_read on storage.objects;
create policy evidences_read on storage.objects
  for select to authenticated
  using (
    bucket_id = 'evidences'
    and (
      public.is_foundation_admin()
      or public.owns_campaign(public.try_uuid((storage.foldername(name))[1]))
    )
  );

drop policy if exists evidences_insert on storage.objects;
create policy evidences_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'evidences'
    and auth.uid() is not null
    and public.owns_campaign(public.try_uuid((storage.foldername(name))[1]))
  );

drop policy if exists evidences_update on storage.objects;
create policy evidences_update on storage.objects
  for update to authenticated
  using (
    bucket_id = 'evidences'
    and (
      public.is_foundation_admin()
      or public.owns_campaign(public.try_uuid((storage.foldername(name))[1]))
    )
  );

drop policy if exists evidences_delete on storage.objects;
create policy evidences_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'evidences'
    and (
      public.is_foundation_admin()
      or public.owns_campaign(public.try_uuid((storage.foldername(name))[1]))
    )
  );

-- =====================================================================
-- 11. Seed data (real demo case: "Tambores y sonido")
-- =====================================================================
insert into public.organizations (id, name, description, seal_status, seal_tx_hash, seal_issued_at)
values (
  'a1000000-0000-4000-8000-000000000001',
  'Colectivo Sonrisas del Atlántico',
  'Organización comunitaria de danza y reciclaje en el Atlántico.',
  'issued',
  'DEMO-SEAL-TX-0001',
  now() - interval '30 days'
)
on conflict (id) do nothing;

insert into public.training_modules (id, position, title, description)
values
  ('b1000000-0000-4000-8000-000000000001', 1, 'Portafolio y Marketing Digital', 'Presencia digital y comunicación del proyecto.'),
  ('b1000000-0000-4000-8000-000000000002', 2, 'Formulación de Proyectos', 'Objetivos, entregables y presupuesto por hitos.'),
  ('b1000000-0000-4000-8000-000000000003', 3, 'Contabilidad Básica', 'Registro de ingresos, gastos y soportes.')
on conflict (id) do nothing;

insert into public.organization_training (organization_id, module_id, status, completed_at)
values
  ('a1000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000001', 'completed', now() - interval '20 days'),
  ('a1000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000002', 'completed', now() - interval '15 days'),
  ('a1000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000003', 'completed', now() - interval '10 days')
on conflict (organization_id, module_id) do nothing;

insert into public.campaigns (id, organization_id, title, description, goal_amount_cop, goal_amount_usdc, status)
values (
  'c1000000-0000-4000-8000-000000000001',
  'a1000000-0000-4000-8000-000000000001',
  'Tambores y sonido — Colectivo infantil de danza y reciclaje',
  'Instrumentos y vestuario hechos con material reciclado para el colectivo infantil de danza.',
  1000000.00,
  250.0000000,
  'active'
)
on conflict (id) do nothing;

insert into public.milestones
  (id, campaign_id, position, title, description, amount_cop, amount_usdc, status, tx_hash, released_at)
values
  (
    'd1000000-0000-4000-8000-000000000001',
    'c1000000-0000-4000-8000-000000000001',
    1,
    'Compra de tambores y materiales reciclados',
    'Compra de instrumentos y materiales para el primer ensayo.',
    500000.00, 125.0000000, 'RELEASED', 'DEMO-TX-M1-0001', now() - interval '7 days'
  ),
  (
    'd1000000-0000-4000-8000-000000000002',
    'c1000000-0000-4000-8000-000000000001',
    2,
    'Ensayos y vestuario',
    'Vestuario reciclado y ensayos del colectivo.',
    250000.00, 62.5000000, 'IN_REVIEW', null, null
  ),
  (
    'd1000000-0000-4000-8000-000000000003',
    'c1000000-0000-4000-8000-000000000001',
    3,
    'Presentación final y grabación',
    'Presentación pública y registro audiovisual.',
    250000.00, 62.5000000, 'LOCKED', null, null
  )
on conflict (id) do nothing;

-- Demo donations so the transparency board starts with real numbers.
-- `DEMO-` tx hashes are placeholders, never real Stellar transactions.
insert into public.donations
  (id, campaign_id, milestone_id, amount_usdc, amount_cop, tx_hash, status, certified, certified_at)
values
  (
    'e1000000-0000-4000-8000-000000000001',
    'c1000000-0000-4000-8000-000000000001',
    'd1000000-0000-4000-8000-000000000001',
    125.0000000, 500000.00, 'DEMO-TX-DON-0001', 'CONFIRMED', true, now() - interval '9 days'
  ),
  (
    'e1000000-0000-4000-8000-000000000002',
    'c1000000-0000-4000-8000-000000000001',
    'd1000000-0000-4000-8000-000000000002',
    30.0000000, 120000.00, 'DEMO-TX-DON-0002', 'CONFIRMED', false, null
  )
on conflict (id) do nothing;
