<!-- Arquitectura del proyecto red-solidaria. -->
# ARCHITECTURE.md — red-solidaria

## 1. Principio rector
Separación estricta entre:
- **UI y estado visual** (`src/components/`, `src/features/`): guiados por `docs/ui/` (Neumorfismo 2.0).
- **Dominio puro** (`src/domain/`): tipos y cálculos (conversión USDC↔COP, estados de hitos, validación de elegibilidad para Sello Renova) sin importar SDKs.
- **Adaptadores externos** (`src/services/`): Supabase, Stellar/Trustless Work/Varial e IA intercambiables y testeables.

## 2. Frontera Off-Chain vs. On-Chain
- **Supabase (Off-chain, privado con RLS)**:
  - `organizations`, `training_modules`, `organization_training`
  - `campaigns`, `milestones`
  - `donations` (registro interno, hash Tx, flag certificado)
  - `milestone_evidences` (ruta privada en Storage + `sha256_hash` + resultado revisión IA)
- **Stellar Testnet (On-chain, público, SIN PII)**:
  - **Sello Renova**: transacción de certificación desde la cuenta de la fundación con hash técnico del registro (`manage_data` o `memo_hash`) + enlace al explorador Testnet.
  - **Escrow por hitos**: **Trustless Work** con **USDC Testnet** y firmas vía **Varial Wallet**. Solo viajan IDs UUID, montos, estado del hito y `sha256_hash`.

## 3. Estrategia de adaptadores (demo-safe)
`src/services/stellar/` expone interfaces claras (`WalletService`, `EscrowService`, `SealService`) con:
- Implementación real para Stellar Testnet (Varial Wallet + Trustless Work usando `docs.trustlesswork.com` y `developers.stellar.org`).
- Modo demo controlado por `VITE_DEMO_MODE=true` (fallback explícito con badge visual "Modo simulación Testnet") únicamente si las credenciales de Trustless Work o la extensión Varial no están disponibles en la máquina de demo.

## 4. Variables de entorno (`.env.example`)
- `VITE_SUPABASE_URL=`
- `VITE_SUPABASE_ANON_KEY=`
- `VITE_STELLAR_NETWORK=TESTNET`
- `VITE_TRUSTLESS_WORK_API_KEY=`
- `VITE_USDC_TO_COP_RATE=4000`
- `VITE_DEMO_MODE=true`
- `VITE_AI_REVIEW_ENDPOINT=`

## 5. Estrategia de ramas en paralelo (sin conflictos)
- `main`: rama estable; solo recibe merges que pasen `npx tsc --noEmit && npm run build`.
- `feat/core-supabase`: migración SQL, RLS, semilla ($1.000.000 COP) y `src/services/supabase/`.
- `feat/ui-flows`: `src/styles/neumorphism.css`, `src/components/` y `src/features/*` fieles a `docs/ui/`.
- `feat/stellar-escrow`: `src/services/stellar/` (Varial Wallet, Sello Renova, Trustless Work, SHA-256 local).
- `feat/ai-fx`: `src/services/ai/` (revisión de evidencia y formulación) y tasa USDC↔COP dinámica.

Orden de integración: `feat/core-supabase` -> `main` -> `feat/ui-flows` + `feat/stellar-escrow` -> `feat/ai-fx`.