# UI_V2_PLAN.md — Red Solidaria (Diseño Web Sostenible 2026)

## Tokens y reglas visuales
- Plano, modular, WCAG AA/AAA, cero neumorfismo, cero sombras dobles/blur, cero dark patterns.
- Claro: bg `#FAFBF9`, surface `#FFFFFF`, border/text `#0B3D2E` (1px–1.5px), muted `#2C423B`, primary `#0F5E57` (texto `#FAFBF9`), hero `#BFEAD7` (texto `#062F26`).
- Oscuro OLED (toggle Tema): bg `#0C1512`, surface `#12211C`, border `#3A544B`, text `#F2F7F4`.
- Estados (borde 1px + texto oscuro): Liberado `#D1FAE5/#064E3B`, En revisión `#FEF3C7/#78350F`, Protegido `#E0F2FE/#0C4A6E`, Ajuste `#FEE2E2/#7F1D1D`.
- Radios: 0px–6px. Cifras: `tabular-nums`. Foco teclado: `:focus-visible` outline sólido 2px offset 2px.
- Tasa fija configurable por `VITE_USDC_TO_COP_RATE` (default `4000`). Hashes Stellar SIN prefijo `0x`.

## Cifras semilla consistentes ("Tambores y sonido" · Puerto Colombia, Atlántico)
- Meta: $1.000.000 COP (250 USDC) | Recaudado: $750.000 COP (187,5 USDC)
- Hito 1 (Tambores artesanales): $500.000 COP (125 USDC) — Liberado
- Hito 2 (Cabina de sonido y micrófonos): $250.000 COP (62,5 USDC) — En revisión
- Hito 3 (Vestuario reciclado): $250.000 COP (62,5 USDC) — Protegido / por recaudar

## Arquitectura backend-ready (OBLIGATORIA)
- La UI NUNCA importa `@supabase/supabase-js`, SDKs de Stellar ni `mockData.ts` directo.
- Todo pasa por `src/services/index.ts` (facade) + hook `useRedSolidaria()` en `src/features/shared/useAppData.ts`.
- Interfaces que `src/services/index.ts` expone (con adaptador mock tipado si `VITE_DEMO_MODE=true` o faltan env keys):
  - `data`: `getDashboard()`, `getCampaigns()`, `getCampaignById(id)`, `getTrainingModules(orgId)`, `saveCampaign(draft)`, `getEvidence(milestoneId)`, `submitEvidence(input)`, `reviewEvidence(input)`, `getDonationsAdmin()`, `approveKyc(donationId)`, `issueCertificate(donationId)`, `getOrganizations()`, `getEscrowAudit()`, `getTransparency(campaignId)`
  - `wallet`: `connect()`, `disconnect()`, `getState()`
  - `escrow`: `donate(input)`, `releaseMilestone(input)`
  - `seal`: `issueSeal(orgId)`, `getExplorerUrl(txHash)`
  - `ai`: `analyzeEvidence(evidenceId)`, `assistCampaignForm(prompt)`
  - `hash`: `sha256File(file)` (Web Crypto API local)
- Si un servicio real ya existe en `src/services/supabase/` o `src/services/stellar/`, envolverlo dentro del facade sin borrar ni romper su firma.
- Privacidad: cero datos personales (nombres, NIT, cédulas, fotos, facturas) en payloads de `escrow`/`seal`.

## 3 Shells de rol (NO mezclar botones entre roles)
1. `PublicShell`: header editorial (`RED SOLIDARIA`, links Inicio / Proyectos / Transparencia, selector demo de rol, badge `Stellar Testnet`, toggle `Tema`, botón `Conectar Wallet`) + footer 1 fila.
2. `OrgShell`: sidebar clara `#FFFFFF` (borde derecho `#0B3D2E`), badge `Sello Renova ✓`, menú: Resumen / Fortalecimiento / Sello Renova / Mis campañas / Evidencias / Tablero financiero / `Ver vista pública ↗`.
3. `AdminShell`: sidebar oscura `#0B3D2E` (texto `#FAFBF9`), badge `ADMIN · FUNDACIÓN`, menú: Cola de pendientes / Organizaciones y Sellos / Campañas / Revisión de evidencias / Donantes y KYC / Certificados / Escrows y auditoría.

## Mapa de 14 pantallas (Slice U1 -> U3)
- **U1 Público**: `P1 Inicio`, `P2 Detalle (solo lectura + sidebar donar)`, `P3 Donación (chips 10/25/50/100 + checkbox certificado NO premarcado)`, `P4 Éxito + Certificado PDF (window.print)`, `P5 Transparencia (4 KPIs + barra 50/25/25 + tabs + Export CSV)`.
- **U2 Org**: `O1 Fortalecimiento (3/3) + Sello Renova (copiar hash, explorer, +Crear campaña)`, `O2 Gestión campaña`, `O3 Subir evidencia privada (tabs H1/H2/H3 + SHA-256 local + SIN aprobar)`, `O4 Tablero financiero (CSV)`, `O5 Crear/editar campaña (suma hitos = 100%)`.
- **U3 Admin**: `A1 Dashboard/Cola pendientes`, `A2 Orgs y Sellos (Emitir/Subsanar)`, `A3 Campaña Admin (Pausar/Contrato/Revisar H2)`, `A4 Revisión H2 + Pre-revisión IA + Motivo obligatorio + Aprobar y liberar`, `A5 Escrows globales (Testnet real/Simulación)`, `A6 Donantes, KYC/AML y Certificados (off-chain)`.

## Vistas generales de referencia (no crear rutas duplicadas)
- `g2_fortalecimiento_general.png`, `g3_detalle_general.png`, `g5_evidencia_general.png`, `g6_transparencia_general.png` son parte de la nueva UI como referencia de copy, estados en progreso y bloque de pre-revisión IA.
- Los permisos/botones por rol los mandan `p*`, `o*` y `a*` (sin mezclar acciones de Admin en vistas públicas/Org) y la tasa global siempre es `VITE_USDC_TO_COP_RATE` (default `4000`, hashes sin `0x`).