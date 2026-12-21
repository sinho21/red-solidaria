-- Red Solidaria — migration 0005: public signup profiles, organizations and RLS.
-- Idempotent: safe to re-run on an existing database.
-- Rule: public self-registration can ONLY create donor or organization profiles.
-- `foundation_admin` must always be assigned manually (service role / SQL editor).

-- =====================================================================
-- 1. Trigger: every new auth user gets a private profile row
--    and, for organization signups, an owned organization linked to it.
-- =====================================================================
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role_text text := lower(coalesce(new.raw_user_meta_data ->> 'signup_role', 'donor'));
  v_full_name text := nullif(btrim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), '');
  v_org_name text := nullif(btrim(coalesce(new.raw_user_meta_data ->> 'organization_name', '')), '');
  v_org_id uuid;
begin
  if v_role_text = 'organization' and v_org_name is not null then
    insert into public.organizations (name, owner_id)
    values (v_org_name, new.id)
    returning id into v_org_id;

    insert into public.profiles (id, full_name, role, organization_id)
    values (new.id, v_full_name, 'organization', v_org_id)
    on conflict (id) do nothing;
  else
    insert into public.profiles (id, full_name, role)
    values (new.id, v_full_name, 'donor')
    on conflict (id) do nothing;
  end if;

  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- =====================================================================
-- 2. Profiles: allow a user to insert ONLY their own donor/organization row
-- =====================================================================
drop policy if exists profiles_insert_own_signup on public.profiles;
create policy profiles_insert_own_signup on public.profiles
  for insert to authenticated
  with check (
    id = auth.uid()
    and role in ('donor'::public.user_role, 'organization'::public.user_role)
    and (
      organization_id is null
      or exists (
        select 1
        from public.organizations o
        where o.id = organization_id
          and o.owner_id = auth.uid()
      )
    )
  );

-- Existing migration 0001 only allowed updating full_name; role and
-- organization_id stay writable solely through the audited RPC below.
grant insert (id, role, organization_id, full_name) on public.profiles to authenticated;

-- =====================================================================
-- 3. Idempotent signup completion RPC (used right after auth.signUp)
--    Validates role, creates/reuses the owned organization and links profile.
-- =====================================================================
create or replace function public.complete_signup_profile(
  p_role public.user_role,
  p_organization_name text default null
)
returns public.profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_full_name text;
  v_org_name text := nullif(btrim(coalesce(p_organization_name, '')), '');
  v_org_id uuid;
  v_profile public.profiles;
begin
  if v_uid is null then
    raise exception 'authentication required' using errcode = '42501';
  end if;

  if p_role = 'foundation_admin' then
    raise exception 'foundation_admin cannot be self-assigned' using errcode = '42501';
  end if;

  if p_role not in ('donor'::public.user_role, 'organization'::public.user_role) then
    raise exception 'invalid signup role' using errcode = '22023';
  end if;

  select nullif(btrim(coalesce(u.raw_user_meta_data ->> 'full_name', '')), '')
    into v_full_name
    from auth.users u
   where u.id = v_uid;

  insert into public.profiles (id, full_name, role)
  values (v_uid, v_full_name, 'donor')
  on conflict (id) do nothing;

  if p_role = 'organization' then
    if v_org_name is null then
      raise exception 'organization name is required' using errcode = '22023';
    end if;

    select o.id
      into v_org_id
      from public.organizations o
     where o.owner_id = v_uid
     order by o.created_at asc
     limit 1;

    if v_org_id is null then
      insert into public.organizations (name, owner_id)
      values (v_org_name, v_uid)
      returning id into v_org_id;
    end if;

    update public.profiles
       set role = 'organization',
           organization_id = v_org_id,
           full_name = coalesce(v_full_name, full_name)
     where id = v_uid
    returning * into v_profile;
  else
    update public.profiles
       set role = 'donor',
           organization_id = null,
           full_name = coalesce(v_full_name, full_name)
     where id = v_uid
    returning * into v_profile;
  end if;

  return v_profile;
end $$;

revoke all on function public.complete_signup_profile(public.user_role, text) from public;
grant execute on function public.complete_signup_profile(public.user_role, text) to authenticated, service_role;

-- =====================================================================
-- 4. Re-assert owner policies for organizations, campaigns and milestones
--    (already present in 0001; kept idempotent for newly provisioned DBs).
-- =====================================================================
drop policy if exists organizations_insert_owner on public.organizations;
create policy organizations_insert_owner on public.organizations
  for insert to authenticated
  with check (
    owner_id = auth.uid()
    and seal_status = 'none'
    and seal_tx_hash is null
    and seal_issued_at is null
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

drop policy if exists milestones_insert_own on public.milestones;
create policy milestones_insert_own on public.milestones
  for insert to authenticated
  with check (public.owns_campaign(campaign_id));

drop policy if exists milestones_update_own on public.milestones;
create policy milestones_update_own on public.milestones
  for update to authenticated
  using (public.owns_campaign(campaign_id) or public.is_foundation_admin())
  with check (public.owns_campaign(campaign_id) or public.is_foundation_admin());
