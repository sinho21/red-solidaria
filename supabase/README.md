# Supabase — Red Solidaria

## Migraciones

Aplica en orden (`0001` → `0004`). Todas son idempotentes y seguras de re-ejecutar.

1. `supabase/migrations/0001_initial_schema.sql`: esquema, enums, RLS, RPCs base, bucket privado `evidences`, vistas públicas y semilla inicial.
2. `supabase/migrations/0002_campaign_location.sql`: agrega `campaigns.location` con backfill `'Atlántico, Colombia'`.
3. `supabase/migrations/0003_align_seed_data.sql`: alinea nombre de organización y donación semilla.
4. `supabase/migrations/0004_align_seed_and_backend_gaps.sql`:
   - Alinea la campaña oficial **"Tambores y sonido — Colectivo infantil de danza y reciclaje"** a `$1.000.000 COP / 250 USDC`, con `$750.000 COP / 187.5 USDC` recaudados, `$500.000 COP / 125 USDC` liberados y `$250.000 COP / 62.5 USDC` en custodia (hitos `$500k RELEASED`, `$250k IN_REVIEW`, `$250k LOCKED`).
   - Agrega `donations.kyc_status`, `kyc_reviewed_at`, `kyc_reviewed_by` y la RPC `approve_donation_kyc(uuid)` (solo `foundation_admin`).
   - Crea `donation_certificates` con RLS, RPC `issue_donation_certificate(uuid)`, vista pública sin PII `v_public_donation_certificates` y RPC `verify_donation_certificate(text)`.
   - Reafirma `set_milestone_status(uuid, milestone_status, text)` para persistir `p_tx_hash` cuando se envía.

## Cómo aplicar

```bash
supabase link --project-ref <project-ref>
supabase db push
```

Alternativa sin CLI (con `DATABASE_URL` de Postgres):

```bash
psql "$DATABASE_URL" -f supabase/migrations/0001_initial_schema.sql
psql "$DATABASE_URL" -f supabase/migrations/0002_campaign_location.sql
psql "$DATABASE_URL" -f supabase/migrations/0003_align_seed_data.sql
psql "$DATABASE_URL" -f supabase/migrations/0004_align_seed_and_backend_gaps.sql
```

O bien pega cada archivo en el SQL Editor de Supabase en el mismo orden.

## Verificación SQL

```sql
-- Totales oficiales: 750000 / 187.5 recaudado, 500000 / 125 liberado, 250000 / 62.5 custodia
select * from public.v_transparency_summary;
select * from public.v_campaign_totals;

-- Campaña oficial
select id, title, goal_amount_cop, goal_amount_usdc
  from public.campaigns
 where id = 'c1000000-0000-4000-8000-000000000001';

-- Hitos
select position, amount_cop, amount_usdc, status, tx_hash
  from public.milestones
 where campaign_id = 'c1000000-0000-4000-8000-000000000001'
 order by position;

-- Bucket privado
select id, public from storage.buckets where id = 'evidences';

-- RLS activo
select tablename, rowsecurity from pg_tables where schemaname = 'public' order by tablename;

-- KYC y certificados (solo admin autenticado)
select id, kyc_status, kyc_reviewed_at, certified from public.donations order by created_at;
select * from public.donation_certificates;
select * from public.v_public_donation_certificates;
```

## Roles y acceso

Tras el primer registro, enlaza usuarios desde el SQL Editor:

```sql
update public.profiles set role = 'foundation_admin' where id = '<auth-uid>';
update public.profiles set organization_id = '<org-id>' where id = '<auth-uid>';
update public.organizations set owner_id = '<auth-uid>' where id = '<org-id>';
```

Las donaciones requieren sesión autenticada (`donor_user_id = auth.uid()`); la lectura pública pasa solo por `v_campaign_totals`, `v_transparency_summary` y `v_public_donation_certificates`. Nunca subas evidencias reales a un bucket público ni datos personales a Stellar: a la cadena solo van UUIDs, montos, estados y hashes SHA-256.
