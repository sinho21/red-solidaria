-- Align the existing Renova demo rows with the domain fixtures and public totals.
-- This follow-up migration is safe when 0001_initial_schema.sql was already applied.

update public.organizations
   set name = 'Colectivo Tambores y sonido'
 where id = 'a1000000-0000-4000-8000-000000000001';

update public.donations
   set amount_cop = 250000.00,
       amount_usdc = 62.5000000
 where id = 'e1000000-0000-4000-8000-000000000002'
   and campaign_id = 'c1000000-0000-4000-8000-000000000001';
