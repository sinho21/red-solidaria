# Supabase — Red Solidaria

1. Vincula el proyecto: `supabase link --project-ref <project-ref>` (o exporta `DATABASE_URL`).
2. Aplica la migración: `supabase db push`. Alternativa: `psql "$DATABASE_URL" -f supabase/migrations/0001_initial_schema.sql`.
3. Verifica el bucket privado: `select id, public from storage.buckets where id = 'evidences';` debe devolver `public = false`.
4. Verifica RLS activo: `select tablename, rowsecurity from pg_tables where schemaname = 'public';` todas en `true`.
5. Tras el primer registro, enlaza usuarios desde el SQL Editor: `update public.profiles set role = 'foundation_admin' where id = '<auth-uid>';` y `update public.profiles set organization_id = '<org-id>' where id = '<auth-uid>';`. Para el owner: `update public.organizations set owner_id = '<auth-uid>' where id = '<org-id>';`.
6. Semilla incluida: campaña "Tambores y sonido" con hitos `RELEASED` / `IN_REVIEW` / `LOCKED` y `tx_hash` prefijado `DEMO-`.
7. Las donaciones requieren sesión autenticada (`donor_user_id = auth.uid()`); la lectura pública pasa solo por `v_campaign_totals` y `v_transparency_summary`.
8. Nunca subas evidencias reales a un bucket público ni datos personales a Stellar: a la cadena solo van UUIDs, montos, estados y `sha256_hash`.
