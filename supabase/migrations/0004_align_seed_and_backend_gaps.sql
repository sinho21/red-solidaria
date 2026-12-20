-- Red Solidaria — migration 0004: seed alignment, off-chain KYC and certificates.
-- Idempotent: safe to re-run on an existing database.
-- Privacy rule: donor identity, KYC state and certificate ownership stay
-- off-chain. Only the public verification view exposes technical/aggregate data.

-- =====================================================================
-- 1. Seed alignment: "Tambores y sonido" official figures
-- =====================================================================

update public.organizations
   set name = 'Colectivo Tambores y sonido'
 where id = 'a1000000-0000-4000-8000-000000000001';

update public.campaigns
   set title = 'Tambores y sonido — Colectivo infantil de danza y reciclaje',
       description = 'Instrumentos y vestuario hechos con material reciclado para el colectivo infantil de danza.',
       goal_amount_cop = 1000000.00,
       goal_amount_usdc = 250.0000000,
       status = 'active'
 where id = 'c1000000-0000-4000-8000-000000000001';

update public.milestones
   set amount_cop = 500000.00,
       amount_usdc = 125.0000000,
       status = 'RELEASED',
       tx_hash = coalesce(nullif(tx_hash, ''), 'DEMO-TX-M1-0001'),
       released_at = coalesce(released_at, now() - interval '7 days')
 where id = 'd1000000-0000-4000-8000-000000000001';

update public.milestones
   set amount_cop = 250000.00,
       amount_usdc = 62.5000000,
       status = 'IN_REVIEW',
       tx_hash = null,
       released_at = null
 where id = 'd1000000-0000-4000-8000-000000000002';

update public.milestones
   set amount_cop = 250000.00,
       amount_usdc = 62.5000000,
       status = 'LOCKED',
       tx_hash = null,
       released_at = null
 where id = 'd1000000-0000-4000-8000-000000000003';

-- Two confirmed seed donations: $500.000 + $250.000 = $750.000 COP
-- (125 + 62.5 = 187.5 USDC). Released = $500.000, in custody = $250.000.
update public.donations
   set amount_cop = 500000.00,
       amount_usdc = 125.0000000,
       status = 'CONFIRMED',
       certified = true,
       certified_at = coalesce(certified_at, now() - interval '9 days')
 where id = 'e1000000-0000-4000-8000-000000000001'
   and campaign_id = 'c1000000-0000-4000-8000-000000000001';

update public.donations
   set amount_cop = 250000.00,
       amount_usdc = 62.5000000,
       status = 'CONFIRMED',
       certified = false,
       certified_at = null
 where id = 'e1000000-0000-4000-8000-000000000002'
   and campaign_id = 'c1000000-0000-4000-8000-000000000001';

-- =====================================================================
-- 2. Off-chain KYC state on private donations
-- =====================================================================

do $$
begin
  create type public.kyc_status as enum ('PENDING', 'APPROVED', 'REJECTED');
exception when duplicate_object then null;
end $$;

alter table public.donations
  add column if not exists kyc_status public.kyc_status not null default 'PENDING';

alter table public.donations
  add column if not exists kyc_reviewed_at timestamptz;

alter table public.donations
  add column if not exists kyc_reviewed_by uuid references auth.users (id) on delete set null;

-- Existing seed row 1 is the approved historical donation; row 2 stays pending.
update public.donations
   set kyc_status = 'APPROVED',
       kyc_reviewed_at = coalesce(kyc_reviewed_at, now() - interval '8 days')
 where id = 'e1000000-0000-4000-8000-000000000001'
   and kyc_status = 'PENDING';

update public.donations
   set kyc_status = 'PENDING'
 where id = 'e1000000-0000-4000-8000-000000000002'
   and kyc_status is null;

-- Donors may only insert their own donations in PENDING KYC state.
drop policy if exists donations_insert_own on public.donations;
create policy donations_insert_own on public.donations
  for insert to authenticated
  with check (
    donor_user_id = auth.uid()
    and status = 'PENDING'
    and certified = false
    and kyc_status = 'PENDING'
  );

-- Foundation admins approve/reject KYC off-chain; never exposed publicly.
create or replace function public.approve_donation_kyc(p_donation_id uuid)
returns public.donations
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.donations;
begin
  if not public.is_foundation_admin() then
    raise exception 'only foundation admins can approve KYC' using errcode = '42501';
  end if;

  update public.donations
     set kyc_status = 'APPROVED',
         kyc_reviewed_at = now(),
         kyc_reviewed_by = auth.uid()
   where id = p_donation_id
  returning * into v_row;

  if v_row.id is null then
    raise exception 'donation not found' using errcode = 'P0002';
  end if;

  return v_row;
end $$;

revoke all on function public.approve_donation_kyc(uuid) from public;
grant execute on function public.approve_donation_kyc(uuid) to authenticated, service_role;

-- =====================================================================
-- 3. Off-chain donation certificates (verifiable without PII)
-- =====================================================================

create table if not exists public.donation_certificates (
  id               uuid primary key default gen_random_uuid(),
  donation_id      uuid not null unique references public.donations (id) on delete cascade,
  certificate_code text not null unique,
  campaign_id      uuid not null references public.campaigns (id) on delete cascade,
  amount_cop       numeric(14, 2) not null check (amount_cop > 0),
  amount_usdc      numeric(20, 7) not null check (amount_usdc > 0),
  donation_tx_hash text not null,
  technical_hash   text not null check (technical_hash ~ '^[0-9a-f]{64}$'),
  issued_at        timestamptz not null default now(),
  issued_by        uuid references auth.users (id) on delete set null
);

create index if not exists donation_certificates_campaign_id_idx
  on public.donation_certificates (campaign_id);

alter table public.donation_certificates enable row level security;

revoke all on public.donation_certificates from anon;
revoke insert, update, delete on public.donation_certificates from authenticated;
grant select on public.donation_certificates to authenticated;

-- Owners see certificates for their own donations; admins see all.
drop policy if exists donation_certificates_read on public.donation_certificates;
create policy donation_certificates_read on public.donation_certificates
  for select to authenticated
  using (
    public.is_foundation_admin()
    or exists (
      select 1 from public.donations d
      where d.id = donation_certificates.donation_id
        and d.donor_user_id = auth.uid()
    )
  );

create or replace function public.issue_donation_certificate(p_donation_id uuid)
returns public.donation_certificates
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_donation public.donations;
  v_existing public.donation_certificates;
  v_cert public.donation_certificates;
  v_hash text;
  v_code text;
begin
  if not public.is_foundation_admin() then
    raise exception 'only foundation admins can issue certificates' using errcode = '42501';
  end if;

  select * into v_donation
    from public.donations
   where id = p_donation_id;
  if v_donation.id is null then
    raise exception 'donation not found' using errcode = 'P0002';
  end if;

  select * into v_existing
    from public.donation_certificates
   where donation_id = p_donation_id;
  if v_existing.id is not null then
    return v_existing;
  end if;

  -- Technical hash only: donation UUID + tx hash + amounts, no donor PII.
  v_hash := encode(
    sha256(convert_to(
      v_donation.id::text || '|' || v_donation.campaign_id::text || '|' ||
      v_donation.tx_hash || '|' || v_donation.amount_cop::text || '|' ||
      v_donation.amount_usdc::text,
      'UTF8'
    )),
    'hex'
  );
  v_code := 'RS-CERT-' || upper(substr(v_hash, 1, 16));

  insert into public.donation_certificates (
    donation_id, certificate_code, campaign_id, amount_cop, amount_usdc,
    donation_tx_hash, technical_hash, issued_by
  )
  values (
    v_donation.id, v_code, v_donation.campaign_id, v_donation.amount_cop,
    v_donation.amount_usdc, v_donation.tx_hash, v_hash, auth.uid()
  )
  on conflict (donation_id) do nothing
  returning * into v_cert;

  if v_cert.id is null then
    select * into v_cert
      from public.donation_certificates
     where donation_id = p_donation_id;
  end if;

  update public.donations
     set status = 'CONFIRMED',
         certified = true,
         certified_at = coalesce(certified_at, now())
   where id = p_donation_id;

  return v_cert;
end $$;

revoke all on function public.issue_donation_certificate(uuid) from public;
grant execute on function public.issue_donation_certificate(uuid) to authenticated, service_role;

-- Public verification view: safe fields only, zero donor identity.
create or replace view public.v_public_donation_certificates
with (security_invoker = false) as
select
  dc.certificate_code,
  dc.issued_at,
  dc.amount_cop,
  dc.amount_usdc,
  dc.campaign_id,
  c.title as campaign_title,
  dc.donation_tx_hash,
  dc.technical_hash
from public.donation_certificates dc
join public.campaigns c on c.id = dc.campaign_id;

grant select on public.v_public_donation_certificates to anon, authenticated;

create or replace function public.verify_donation_certificate(p_code text)
returns setof public.v_public_donation_certificates
language sql
stable
security definer
set search_path = ''
as $$
  select *
    from public.v_public_donation_certificates
   where certificate_code = upper(btrim(p_code));
$$;

revoke all on function public.verify_donation_certificate(text) from public;
grant execute on function public.verify_donation_certificate(text) to anon, authenticated, service_role;

-- =====================================================================
-- 4. Milestone status RPC always persists a real tx hash when provided
-- =====================================================================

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
         tx_hash = case
           when p_tx_hash is not null and btrim(p_tx_hash) <> '' then btrim(p_tx_hash)
           else tx_hash
         end,
         released_at = case when p_status = 'RELEASED' then coalesce(released_at, now()) else released_at end,
         updated_at = now()
   where id = p_milestone_id
  returning * into v_row;

  if v_row.id is null then
    raise exception 'milestone not found' using errcode = 'P0002';
  end if;

  return v_row;
end $$;

revoke all on function public.set_milestone_status(uuid, public.milestone_status, text) from public;
grant execute on function public.set_milestone_status(uuid, public.milestone_status, text) to authenticated, service_role;

-- =====================================================================
-- 5. Re-assert public views and grants (derived totals stay consistent)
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
