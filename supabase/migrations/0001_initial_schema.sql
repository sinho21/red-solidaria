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
