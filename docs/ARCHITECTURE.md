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

## 5. Protocolo de trabajo en equipo (2 devs en paralelo, remoto)

Regla de oro: **nadie edita las carpetas del otro** sin avisar antes. Ambos programan contra los mismos contratos TypeScript definidos en `src/domain/` durante el Slice 0.

### Propiedad exclusiva de archivos y ramas

| Rol | Rama(s) | Carpetas que SÍ puede editar | Prohibido editar (solo PR/aviso) |
|---|---|---|---|
| **Dev A (Frontend / UI)** | `feat/ui-flows` | `src/styles/`, `src/components/`, `src/features/*`, `docs/ui/` | `supabase/`, `src/services/supabase/`, `src/services/stellar/`, `src/services/ai/` |
| **Dev B (Backend / Stellar)** | `feat/core-supabase`, `feat/stellar-escrow`, `feat/ai-fx` | `supabase/`, `src/services/supabase/`, `src/services/stellar/`, `src/services/ai/`, `.env.example` | `src/styles/`, `src/components/`, `src/features/*` |

### Zona compartida (se coordina antes de tocar)
- `src/domain/`: **congelado tras el Slice 0**. Si falta un campo o método, se acuerda por chat, se edita en un micro-commit en `main` y ambos hacen `git pull --rebase origin main`.
- `src/App.tsx` y `src/services/index.ts`: único punto donde se conectan los adaptadores reales (Supabase/Stellar) o mocks a la UI. Solo se toca en los *checkpoints* de integración.
- `package.json` / `package-lock.json`: si alguien instala una dependencia nueva, avisa, hace commit/push inmediato a su rama o `main` y el otro actualiza.
- `.env`: **nunca se commitea**; las claves reales de Supabase y Trustless Work se comparten por canal privado (las mismas para ambos).

### Ciclo de sincronización y merge
1. **Dev A** crea o sube el Slice 0 a `main` en GitHub → **Dev B** clona/hace `git pull origin main`.
2. Cada uno crea su rama propia desde `main` y avanza en sus *slices* con **commits pequeños y atómicos** (`feat(ui): ...`, `feat(supabase): ...`, `feat(stellar): ...`).
3. Mientras **Dev B** termina los servicios reales, **Dev A** usa adaptadores *mock* tipados en `src/features/` o `src/services/index.ts` (nunca metiendo lógica de SDK en componentes).
4. **En cada checkpoint de integración**:
   - Primero se hace merge de la rama de **Dev B** a `main` (verificando `npx tsc --noEmit && npm run build`).
   - Luego **Dev A** ejecuta `git pull --rebase origin main`, cambia el flag/provider hacia los servicios reales, verifica el build y hace merge a `main`.