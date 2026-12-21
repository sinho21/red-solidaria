# Red Solidaria — Programa Renova

**Red Solidaria** es la plataforma web de **Fundación Reciclando Sonrisas** (Atlántico, Colombia), desarrollada en el marco del **Reto Renova · Bloque Solidario (QuillaBlocks)**. Conecta el fortalecimiento de organizaciones comunitarias con financiamiento protegido por hitos y transparencia verificable sobre **Stellar Testnet**, bajo una regla no negociable: **cero datos personales (PII) en blockchain**.

El problema real que resuelve: una organización comunitaria que quiere ejecutar un proyecto social enfrenta tres barreras al mismo tiempo — no siempre tiene las capacidades administrativas al día, un donante no tiene forma simple de saber si su aporte se usará en lo prometido, y la fundación necesita evidencia verificable de cada avance sin exponer información sensible de beneficiarios (especialmente de niños, niñas y adolescentes). Red Solidaria orquesta ese recorrido en una sola experiencia web, en español simple y sin jerga blockchain.

**Propuesta de valor sobre Stellar Testnet:** la organización se fortalece y recibe un **Sello Renova** anónimo y verificable; publica una campaña dividida en hitos; el donante aporta **USDC** a un **escrow por hitos** gestionado con **Trustless Work** y su **Wallet Varial**; cada hito se libera solo cuando existe evidencia privada revisada y aprobada; y cualquier persona puede auditar el estado de los fondos y los hashes de transacción. Todo lo técnico que viaja a la cadena son UUIDs, montos, estados y hashes **SHA-256**; los documentos, evidencias y perfiles viven fuera de cadena en **Supabase** con RLS y almacenamiento privado.

> **Estado actual:** la aplicación separa estrictamente **modo demo** (`VITE_DEMO_MODE=true`, por defecto, sin credenciales) y **modo real** (`VITE_DEMO_MODE=false`, exclusivamente Supabase/Stellar sin fallback a datos de ejemplo). Revisa el detalle honesto en [Estado de entrega para el jurado](#estado-de-entrega-para-el-jurado).

---

## Estado de entrega para el jurado

### Qué alcanzamos (hecho y funcional)

**Interfaz web (verificada en compilación y ejecución local):**
- **Tres roles separados en shells independientes:** Donante / Público (`PublicShell`), Organización (`OrgShell`) y Administración / Fundación (`AdminShell`), sin mezclar acciones privilegiadas en vistas públicas u organizacionales.
- **Recorrido completo de 5 etapas:** Fortalecimiento (3 módulos Renova), Habilitación con **Sello Renova**, Campañas por hitos (crear/editar), Donación protegida (escrow + certificado imprimible off-chain) y Transparencia pública con **exportación CSV**.
- **Separación estricta demo vs. real:**
  - `VITE_DEMO_MODE=true` usa siempre `InMemoryDataRepository` y sesión simulada (`auth.isSimulated = true`), aunque existan claves `VITE_SUPABASE_*` en `.env`.
  - `VITE_DEMO_MODE=false` usa exclusivamente Supabase/Stellar sin fallback a datos semilla; muestra estados vacíos limpios en español y errores tipados si faltan credenciales o sesión.
- **Diseño Web Sostenible (2026) y accesibilidad:** estilo plano de alto contraste, **modo claro / oscuro OLED** persistido, navegación por teclado (`:focus-visible`, `Escape`, atributos ARIA), `prefers-reduced-motion` y cifras `tabular-nums` en COP/USDC.
- **Privacidad y criptografía local en navegador:** cálculo **real de SHA-256** mediante Web Crypto API (`crypto.subtle`) en formato hexadecimal de 64 caracteres sin prefijo `0x`. La regla **cero PII en blockchain** se aplica en todos los payloads.
- **Estados de simulación explícitos:** píldora visible `Modo simulación Testnet` y flags `isSimulated` propagados desde los servicios hasta la UI.

**Servicios y base de datos implementados en el repositorio:**
- **Supabase (`supabase/migrations/0001` → `0005` + `supabase/cleanup_seed.sql`):** esquema relacional, enums, RLS en todas las tablas, bucket privado `evidences` (10 MB; PDF/JPEG/PNG/WEBP), vistas públicas sin PII (`v_campaign_totals`, `v_transparency_summary`, `v_public_donation_certificates`), RPCs protegidas por rol (`issue_renova_seal`, `set_milestone_status`, `certify_donation`, `approve_donation_kyc`, `issue_donation_certificate`, `verify_donation_certificate`, `complete_signup_profile`), trigger de registro para `donor`/`organization` y script manual `cleanup_seed.sql` fuera de `migrations/` que limpia datos semilla conservando `training_modules`.
- **Fachada desacoplada (`src/services/index.ts`):** `useAppData` ya consume `data`, `auth`, `wallet`, `escrow`, `seal`, `ai`, `hash` y `fx`.
- **Adaptadores Stellar (`src/services/stellar/`):** detección de wallet con importación dinámica de `@stellar/varial-sdk` y fallback a extensiones inyectadas (`wallet.ts`), adaptador REST multi-release de **Trustless Work** con persistencia/rehidratación local del escrow demo (`escrow.ts`), emisor de **Sello Renova** vía `manageData` + `MEMO_HASH` en Horizon (`seal.ts`, `sealSubmitter.ts`) y utilidades SHA-256 (`hash.ts`).
- **Adaptadores de IA y FX (`src/services/ai/`):** pre-revisión de evidencias, borrador de campaña y tasa `USDC/COP` con soporte de endpoint externo y respaldo local explícito.

> **Qué corre en vivo hoy vs. simulado:** el hash **SHA-256** en navegador y el cambio de tema/exportación CSV corren siempre en real; la capa Supabase (Auth, Postgres, Storage, RLS) opera en vivo al activar `VITE_DEMO_MODE=false` con migraciones aplicadas; la wallet, el escrow de Trustless Work, la emisión on-chain del Sello Renova, la IA y la tasa FX corren con **respaldo simulado explícito** salvo que se configuren sus credenciales/extensión y `VITE_DEMO_MODE=false`.

### Qué quedó pendiente / no se alcanzó

- **Prueba end-to-end en Stellar Testnet en vivo:** no se completó ni verificó al cierre una transacción real de despliegue/fondeo/liberación en **Trustless Work** ni una firma real de **Sello Renova** con extensión **Wallet Varial** conectada en Testnet.
- **Verificación en producción de Supabase Auth/RLS:** las migraciones `0001`–`0005` y las políticas RLS están escritas en SQL y cableadas en el repositorio, pero falta validar el flujo completo en un entorno desplegado de producción con usuarios reales de los 3 roles.
- **Backend de IA externa (`VITE_AI_REVIEW_ENDPOINT`):** no se desplegó ni conectó un servicio de IA en vivo; funciona con el respaldo simulado local.
- **Tasa FX en vivo (`VITE_FX_RATE_ENDPOINT`):** no se conectó un proveedor externo de tasa de cambio; opera con la tasa fija configurable (`VITE_USDC_TO_COP_RATE`, por defecto `4000`).
- **Tests automatizados y linter:** `package.json` no incluye suite de pruebas (`npm test`) ni configuración de ESLint (`npm run lint`); la verificación actual se realiza con `npm run typecheck && npm run build`.
- **Archivo `LICENSE`:** el repositorio no define todavía una licencia explícita.

### Cómo probarlo rápido

**Opción A — Prueba inmediata sin credenciales (modo demo):**
```bash
npm install
cp .env.example .env   # deja VITE_DEMO_MODE=true
npm run dev
```

**Opción B — Conectado a Supabase / Stellar (modo real):**
```bash
npm install
cp .env.example .env
# Configura VITE_DEMO_MODE=false, VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY
# (y opcionalmente Trustless Work / Horizon / FX / IA) y aplica supabase/migrations/0001..0005
npm run dev
```

**Recorrido rápido de los 3 roles (en modo demo):**
1. **Donante / Público:** abre Inicio, entra al detalle de campaña, prueba **Donar** (10/25/50/100 USDC, wallet simulada y certificado imprimible) y revisa **Transparencia** (exportación CSV).
2. **Organización:** pulsa **Acceder**, elige **Organización** (credenciales demo precargadas) y recorre Fortalecimiento (3 módulos), Sello Renova, Mis campañas, Evidencias (cálculo SHA-256 local real) y Tablero financiero.
3. **Administración:** cierra sesión, pulsa **Acceder**, elige **Administración** y recorre Cola de pendientes, Organizaciones y Sellos, Campañas, Revisión de evidencias, Donantes/KYC y Escrows y auditoría.

---

## 1. Características principales y recorrido en 5 etapas

La plataforma implementa un recorrido vertical completo para cualquier organización comunitaria y cualquier campaña:

| Etapa | Qué ocurre | Dónde vive |
| :--- | :--- | :--- |
| **1. Fortalecimiento** | La organización completa los **3 módulos Renova** de la Plataforma Digital Renova: *Portafolio y Marketing Digital*, *Formulación de Proyectos* y *Contabilidad Básica*. El progreso se muestra por módulo (pendiente / completado). | `OrgShell` → vista Fortalecimiento |
| **2. Habilitación (Sello Renova)** | Completados los módulos y validada la documentación legal **fuera de cadena**, la fundación emite el **Sello Renova**: una credencial anónima (hash técnico + transacción en Stellar Testnet) con enlace al explorador. No contiene nombres, NIT, correos ni fotos. | `AdminShell` → Organizaciones y Sellos · `OrgShell` → Sello Renova |
| **3. Campañas por hitos** | La organización habilitada crea o edita su campaña: título, descripción, ubicación, meta en **COP** (con equivalente en **USDC**) y presupuesto dividido en hitos verificables con entregable, monto y orden. | `OrgShell` → Mis campañas / Crear campaña |
| **4. Donación protegida (escrow)** | El donante aporta **USDC** (conversión **USDC ↔ COP** a tasa configurable) mediante un **escrow multi-release de Trustless Work** y firma con **Wallet Varial** en Stellar Testnet. Al subir la evidencia del hito, el navegador calcula su huella **SHA-256** local; la fundación revisa (con pre-revisión IA opcional), aprueba y libera el hito. Al finalizar se emite un **certificado de donación off-chain** imprimible en PDF. | `PublicShell` → Donación · `OrgShell` → Evidencias · `AdminShell` → Revisión de evidencias / Escrows y auditoría |
| **5. Transparencia pública** | Cualquier persona consulta fondos **recaudados, liberados, en custodia y faltantes**, el avance de cada hito, el enlace de prueba a Stellar Explorer y el Sello Renova. Incluye exportación **CSV** (hitos, aportes y sello). | `PublicShell` → Transparencia · `OrgShell` → Tablero financiero |

Otras características transversales:

- **Conversión USDC ↔ COP con tasa configurable** (`VITE_USDC_TO_COP_RATE`, por defecto `4000`; opcionalmente tasa en vivo vía `VITE_FX_RATE_ENDPOINT`).
- **Pre-revisión de evidencias con IA** (coincidencia de monto/legibilidad y resumen de una línea) y **asistente de borrador de campaña**, ambos opcionales y con respaldo local.
- **Certificado de donación** solo si el donante lo solicita (casilla **no premarcada** por defecto), gestionado off-chain.
- **Indicador visible de simulación** (`Modo simulación Testnet`) para que nadie confunda un dato demo con un dato real.

---

## 2. Roles, permisos y vistas

La app separa la experiencia en tres shells independientes que **no mezclan acciones entre roles** (una vista pública u organización nunca muestra botones de administración).

| Rol | Shell | Puede hacer | No puede hacer |
| :--- | :--- | :--- | :--- |
| **Donante / Público** | `PublicShell` | Navegar Inicio, Proyectos y Transparencia; ver detalle de campaña y hitos (solo lectura); donar en USDC con escrow protegido; conectar/desconectar wallet; solicitar y descargar su certificado; exportar CSV de transparencia. | Ver evidencias privadas ni documentos legales; aprobar hitos; emitir sellos; acceder a paneles de organización o fundación; modificar campañas. |
| **Organización** | `OrgShell` | Ver su resumen; completar los 3 módulos de Fortalecimiento; consultar su Sello Renova y copiar su hash; crear/editar su campaña por hitos; subir evidencias privadas por hito (con SHA-256 local); ver su tablero financiero y exportar CSV; previsualizar la vista pública; cerrar sesión. | Aprobar sus propias evidencias o liberar fondos; emitir el Sello Renova; revisar KYC de donantes; emitir certificados; ver campañas o evidencias de otras organizaciones; acceder al panel de administración. |
| **Administración / Fundación** | `AdminShell` | Ver la cola de pendientes; gestionar organizaciones y emitir/subsanar Sellos Renova; administrar campañas y contratos escrow; revisar evidencias con pre-revisión IA y aprobar/ajustar con motivo; gestionar donantes, KYC/AML y certificados (off-chain); auditar escrows globales (Testnet real vs. simulación). | Crear campañas como organización; firmar como donante; saltarse la verificación de evidencia para liberar un hito; publicar PII en cadena. |

### Acceso y cambio de rol en la aplicación actual

Verificado en `src/App.tsx`, `src/components/shells/PublicShell.tsx`, `src/features/auth/LoginPopover.tsx` y `src/services/index.ts`:

- **Modo demo (`VITE_DEMO_MODE=true`, por defecto):** el botón **`Acceder`** abre un selector de rol de demostración (**Público**, **Organización** o **Administración**) con credenciales demo precargadas en `src/features/shared/useAppData.ts` (`DEMO_CREDENTIALS`). No llama a Supabase Auth real (`auth.isSimulated = true`).
- **Modo real (`VITE_DEMO_MODE=false`):** `LoginPopover` usa **Supabase Auth** (`signIn` y `signUp` para `donor` u `organization`). El rol y la organización provienen siempre de `public.profiles` y `organizations.owner_id` bajo RLS; `foundation_admin` nunca puede autoasignarse desde el cliente.
- En ambos modos, `App.tsx` monta el shell según el rol (`PublicShell`, `OrgShell` o `AdminShell`) y **`Cerrar sesión`** vuelve siempre a la vista pública limpiando el estado de navegación.
- La wallet se conecta desde el botón **`Conectar Wallet`** de la barra pública; en modo demo devuelve una dirección simulada de Testnet y en modo real intenta conectar mediante `@stellar/varial-sdk` o proveedores inyectados.

> Nota técnica: `src/domain/types.ts` define los roles de dominio `donante`, `organizacion` y `fundacion_admin`; `LoginPopover` los mapea a las etiquetas **Público**, **Organización** y **Administración**.

---

## 3. Diseño Web Sostenible (2026) y accesibilidad

La interfaz sigue el plan `docs/UI_V2_PLAN.md` y los tokens de `src/styles/neumorphism.css` (pese al nombre del archivo, el estilo es **plano**, sin neumorfismo ni sombras):

- **Estilo plano y modular:** superficies con borde de 1 px, radios de 0–6 px, sin sombras dobles, sin blur y sin degradados decorativos.
- **Alto contraste WCAG AA/AAA:** paleta clara con fondo `#FAFBF9`, superficie `#FFFFFF`, texto/borde `#0B3D2E`, primario `#0F5E57` y hero `#BFEAD7`; estados con borde de 1 px y texto oscuro (Liberado, En revisión, Protegido, Ajuste).
- **Modo claro / modo oscuro OLED:** tema oscuro con fondo `#0C1512`, superficie `#12211C`, borde `#3A544B` y texto `#F2F7F4`. Se alterna con el botón de tema, se guarda en `localStorage` (`red-solidaria-theme`) y respeta `prefers-color-scheme` en la primera carga.
- **Navegación por teclado:** foco visible global con `:focus-visible` (`outline: 2px solid` + `outline-offset: 2px`), diálogo de acceso con cierre por `Escape`, `aria-expanded`, `aria-controls`, `aria-current`, `aria-pressed`, `aria-live` en estados de proceso y `role="alert"` en errores.
- **Bajo peso de recursos:** React + Vite sin librerías de UI pesadas; íconos `lucide-react`; fuentes Inter y Plus Jakarta Sans con `preconnect` y `display=swap`; estilos con Tailwind CSS v4.
- **Movimiento reducido:** regla `prefers-reduced-motion: reduce` que desactiva animaciones y transiciones.
- **Cero patrones oscuros:** sin costos ocultos, sin casillas premarcadas (el certificado es opt-in), mensajes claros sobre custodia de fondos, lenguajes simples y datos técnicos (hashes, enlaces a explorador) en chips compactos o colapsables.
- **Cifras consistentes:** `font-variant-numeric: tabular-nums` y montos siempre mostrados en COP y USDC.

---

## 4. Privacidad, seguridad y arquitectura técnica

### Cero PII en blockchain

| Va a Stellar Testnet (público) | Permanece privado en Supabase (off-chain) |
| :--- | :--- |
| UUIDs técnicos de campaña, organización e hito | Nombres, correos, perfiles y roles (`profiles`) |
| Montos (COP / USDC) y estados de hitos | Documentación legal de organizaciones (revisión fuera de cadena) |
| Hash **SHA-256** de la evidencia anclado como `newEvidence` en Trustless Work | Archivos originales de evidencias (facturas, actas, fotos) en bucket privado `evidences` |
| Hash técnico del Sello Renova en una operación `manageData` (`renova_seal`) + `MEMO_HASH` | Datos de donantes, alias, estado KYC/AML y certificados (`donations`, `donation_certificates`) |
| Hashes de transacción y enlaces al explorador | Rutas de almacenamiento (`storage_path`), metadatos y resultado de revisión IA |

Reglas aplicadas en código:

- Las descripciones de hitos que viajan a Trustless Work usan únicamente `milestone:<uuid>`; título y descripción del escrow usan IDs recortados y UUIDs, nunca el nombre de la organización ni de beneficiarios.
- Los hashes se muestran **sin prefijo `0x`** (el facade `seal.getExplorerUrl` normaliza y elimina `0x` antes de validar).
- El certificado de donación se marca explícitamente como **off-chain**: se imprime desde el navegador (`window.print`) y no publica datos personales en cadena.

### Bucket privado `evidences` y políticas RLS

Lo que existe realmente en `supabase/migrations/0001_initial_schema.sql`, `0004_align_seed_and_backend_gaps.sql` y `0005_signup_profiles_and_org_rls.sql`:

- Bucket **`evidences`** creado como **privado** (`public = false`), límite de **10 MB** (`10485760` bytes) y tipos permitidos: `application/pdf`, `image/jpeg`, `image/png`, `image/webp`.
- Convención de ruta: `evidences/{campaign_id}/{milestone_id}/{filename}`.
- Políticas sobre `storage.objects` para `select`, `insert`, `update` y `delete`: solo usuarios autenticados, y solo si son **administradores de la fundación** (`is_foundation_admin()`) o **dueños de la campaña** (`owns_campaign(...)`). La inserción exige `auth.uid() is not null` y propiedad de la campaña.
- RLS habilitado en todas las tablas públicas (`organizations`, `profiles`, `training_modules`, `organization_training`, `campaigns`, `milestones`, `donations`, `milestone_evidences`, `donation_certificates`).
- Lectura pública restringida a vistas sin PII: `v_campaign_totals`, `v_transparency_summary` y `v_public_donation_certificates` (con `grant select` a `anon` y `authenticated`).
- La tabla `milestone_evidences` es privada (solo organización dueña y admin); `donations` solo es legible por su dueño o admin; la escritura de KYC/estados está delegada a RPCs con verificación de rol (`approve_donation_kyc`, `issue_donation_certificate`, `verify_donation_certificate`, `set_milestone_status`).
- Migraciones `0001` → `0005` **idempotentes** y seguras de re-ejecutar. La migración `0005` agrega el trigger `handle_new_user()` y la RPC `complete_signup_profile()` para el registro de donantes y organizaciones (impidiendo autoasignar `foundation_admin`). Además, `supabase/cleanup_seed.sql` (fuera de `migrations/`) permite limpiar únicamente datos semilla conservando `training_modules` y datos reales.

### Hash local SHA-256 con Web Crypto API

- `src/features/shared/useAppData.ts` expone `sha256File`, que lee el archivo en el navegador y calcula `crypto.subtle.digest('SHA-256', buffer)`; devuelve hex en minúsculas **de 64 caracteres, sin prefijo `0x`**.
- `src/services/stellar/hash.ts` replica la utilidad para la capa de servicios (`sha256FileHex`, `sha256Hex`, `isSha256Hex`, `assertSha256Hex`).
- La evidencia original se sube al bucket privado; a la cadena solo llega el hash. Si Web Crypto no está disponible, se lanza un error explícito en lugar de inventar un hash.

### KYC/AML fuera de cadena

La verificación de identidad y AML de donantes se asume como un proceso **previo gestionado por la fundación, fuera de cadena**. La base de datos modela `donations.kyc_status`, `kyc_reviewed_at`, `kyc_reviewed_by` y la RPC `approve_donation_kyc`, ejecutable solo por `foundation_admin`. Nada de esto se envía a Stellar.

### Arquitectura frontal/servicios desacoplada

```
Vistas (src/features/*)  →  Hook adaptador (src/features/shared/useAppData.ts)  →  Fachada de servicios (src/services/index.ts)
                                                                                     ├── data / auth          → Supabase (o repositorio en memoria)
                                                                                     ├── wallet / escrow     → Varial/Freighter + Trustless Work
                                                                                     ├── seal                → Stellar Horizon (manageData + memo hash)
                                                                                     ├── ai                  → endpoint de pre-revisión / borrador / tasa FX
                                                                                     ├── hash                → Web Crypto API local
                                                                                     └── fx                  → tasa USDC/COP configurable o en vivo
```

Detalles reales encontrados en el código:

- **`src/services/index.ts`** es la única fachada que conocen los adaptadores: expone `data` (campañas, hitos, capacitación, evidencias, donaciones, KYC, certificados, organizaciones, auditoría de escrows, transparencia, sello), `auth`, `wallet`, `escrow` (alias `donate`), `seal`, `ai`, `hash` y `fx`. Ninguna vista importa `@supabase/supabase-js`, SDKs de Stellar ni `src/domain/mockData.ts` directamente.
- El repositorio se elige estrictamente por `VITE_DEMO_MODE`: cuando es `true` (o vacío), siempre se usa `InMemoryDataRepository` (incluso si existen claves `VITE_SUPABASE_*`); cuando es `false`, siempre se usa `SupabaseDataRepository` sin fallback a `mockData.ts`.
- Los flags se calculan una sola vez: `isDemoMode` (`true` salvo `VITE_DEMO_MODE=false`), `isSupabaseConfigured`, `auth.isSimulated` (igual a `isDemoMode`) y `isSimulated` (`true` en modo demo o si el servicio de escrow opera simulado).
- El hook **`useAppData`** (alias exportado `useRedSolidaria`) ya está cableado a `src/services/index.ts` y entrega un objeto tipado con estados vacíos seguros en modo real cuando aún no hay registros o faltan credenciales.
- **`isSimulated`** se propaga a la UI: el componente `SimulationBadge` muestra la píldora *"Modo simulación Testnet"* y el flujo de donación recibe `isSimulated` para etiquetar el estado con transparencia.
- La resiliencia es explícita: si falta una variable de entorno, un endpoint o la extensión de wallet, los adaptadores resuelven a un respaldo simulado (cuando el modo demo está activo) o lanzan errores tipados (`WalletUnavailableError`, `EscrowConfigurationError`, `SealValidationError`) sin romper el arranque de la app.

### Stack tecnológico real (`package.json`)

| Área | Tecnología (versión declarada) |
| :--- | :--- |
| UI | React `^19.3.1`, React DOM `^19.3.1`, `lucide-react` `^1.94.0` |
| Lenguaje | TypeScript `^7.1.2` |
| Build | Vite `^8.4.4`, `@vitejs/plugin-react` `^6.3.1` |
| Estilos | Tailwind CSS `^4.3.5` con `@tailwindcss/vite` `^4.3.5` |
| Datos/Auth | `@supabase/supabase-js` `^2.120.1` |
| Red | `@stellar/varial-sdk` `^7.0.0`, Stellar Testnet (Horizon y Trustless Work vía REST), Wallet Varial/Freighter |

---

## 5. Estructura completa del proyecto

Sin `node_modules/`, `dist/` ni `.env` (ignorados en `.gitignore`).

```text
.
├── AGENTS.md                         # Reglas de trabajo del repositorio
├── index.html                        # Entrada HTML (lang="es", fuentes, metadatos)
├── package.json                      # Dependencias y scripts (dev, build, preview, typecheck)
├── vite.config.ts                    # Configuración de Vite
├── tsconfig.json / tsconfig.app.json / tsconfig.node.json
├── .env.example                      # Plantilla de variables de entorno (sin secretos)
├── docs/
│   ├── SPEC.md                       # Especificación funcional y reglas de privacidad
│   ├── ARCHITECTURE.md               # Principios, frontera on-chain/off-chain y ownership
│   ├── UI_V2_PLAN.md                 # Plan de Diseño Web Sostenible 2026 y mapa de pantallas
│   └── ui/                           # Referencias visuales (mockups por rol) y design system
├── supabase/
│   ├── README.md                     # Guía de migraciones, verificación SQL y roles
│   ├── cleanup_seed.sql              # Limpieza manual de registros semilla (conserva training_modules)
│   └── migrations/
│       ├── 0001_initial_schema.sql              # Esquema, enums, RLS, RPCs, vistas, bucket evidences
│       ├── 0002_campaign_location.sql           # Columna campaigns.location
│       ├── 0003_align_seed_data.sql             # Alineación de datos de demostración
│       ├── 0004_align_seed_and_backend_gaps.sql # KYC, certificados, RPCs y vistas sin PII
│       └── 0005_signup_profiles_and_org_rls.sql # Trigger/RPC de registro y políticas de organización
└── src/
    ├── main.tsx                      # Montaje de React y estilos globales
    ├── App.tsx                       # Enrutado por rol, tema, estado de navegación
    ├── vite-env.d.ts
    ├── components/
    │   ├── index.ts, cn.ts
    │   ├── NeuBadge.tsx, NeuButton.tsx, NeuCard.tsx, NeuProgress.tsx, NeuStatCard.tsx
    │   ├── SimulationBadge.tsx       # Indicador "Modo simulación Testnet"
    │   ├── TopNavBar.tsx             # Barra superior con selector de rol y wallet
    │   └── shells/
    │       ├── PublicShell.tsx       # Cabecera pública, acceso demo, tema, wallet
    │       ├── OrgShell.tsx          # Sidebar de organización (Sello Renova, módulos)
    │       └── AdminShell.tsx        # Sidebar oscura de la fundación
    ├── domain/
    │   ├── types.ts, adapters.ts     # Contratos y puertos TypeScript
    │   ├── currency.ts               # Conversión y formato USDC ↔ COP
    │   ├── mockData.ts               # Datos de demostración (solo modo simulación)
    │   └── index.ts
    ├── features/
    │   ├── index.ts
    │   ├── admin/                    # Cola, organizaciones/sellos, campañas, escrows, donantes/KYC
    │   ├── auth/LoginPopover.tsx     # Acceso demo por rol
    │   ├── campaigns/                # Inicio, detalle, campaña org y formulario de campaña
    │   ├── escrow/DonationFlow.tsx   # Donación USDC, escrow y certificado imprimible
    │   ├── evidence/                 # Evidencia privada (org), vista y revisión admin
    │   ├── shared/                   # useAppData, useDemoState, navegación, explorador, TX hash
    │   ├── training/                 # Fortalecimiento (3 módulos) y Sello Renova
    │   └── transparency/             # Transparencia pública y tablero financiero org
    ├── services/
    │   ├── index.ts                  # Fachada única (data, auth, wallet, escrow, seal, ai, hash, fx)
    │   ├── memoryRepository.ts       # Repositorio en memoria (sin Supabase)
    │   ├── supabase/                 # client, auth y repository (RLS, Storage, RPCs)
    │   ├── stellar/                  # config, wallet (Varial/Freighter), escrow (Trustless Work),
    │   │                             # seal + sealSubmitter (Horizon manageData), hash
    │   └── ai/                       # env, review, evidenceReview, campaignDraft, fxRate, privacy
    └── styles/
        └── neumorphism.css           # Tokens, tema claro/oscuro OLED, foco y print
```

---

## 6. Cómo correr el proyecto en local (paso a paso)

### Requisitos previos

- **Node.js** compatible con Vite 8: `^20.19.0` o `>=22.12.0` (verificado en `vite/package.json`). Recomendado Node 22 LTS o superior.
- **npm** (incluido con Node).
- **Opcionales** para probar integraciones reales:
  - Proyecto **Supabase** (URL + anon key) y CLI de Supabase o `psql` para aplicar migraciones.
  - Extensión **Wallet Varial** (o Freighter) configurada en **Stellar Testnet**.
  - Credenciales de **Trustless Work** (API key y direcciones públicas de roles) y, si se desea, un **endpoint de IA** y/o de **tasa FX**.

### Clonación e instalación

```bash
git clone <url-del-repositorio>
cd red-solidaria
npm install
```

### Configuración de variables de entorno

Copia la plantilla y edita el archivo local (`.env` está en `.gitignore`; nunca se commitea):

```bash
cp .env.example .env
```

Todas las variables reales de `.env.example`:

| Variable | Obligatoria | Propósito | Comportamiento por defecto |
| :--- | :--- | :--- | :--- |
| `VITE_SUPABASE_URL` | No en demo · Sí en modo real | URL del proyecto Supabase | Ignorada en demo · Sin valor en modo real → error tipado y estados vacíos |
| `VITE_SUPABASE_ANON_KEY` | No en demo · Sí en modo real | Clave pública anon de Supabase | Ignorada en demo · Sin valor en modo real → error tipado y estados vacíos |
| `VITE_STELLAR_NETWORK` | No | Red de Stellar (`TESTNET` o `PUBLIC`) | `TESTNET` |
| `VITE_STELLAR_HORIZON_URL` | No | URL de Horizon a usar por el emisor del Sello Renova | `https://horizon-testnet.stellar.org` (o `horizon.stellar.org` en PUBLIC) |
| `VITE_TRUSTLESS_WORK_API_KEY` | No en demo · Sí para escrow real | API key de Trustless Work (nunca commitear secretos) | Vacía → escrow simulado (`isSimulated`) |
| `VITE_TRUSTLESS_WORK_APPROVER_ADDRESS` | No en demo · Sí para escrow real | Dirección pública del rol aprobador | Sin las 5 direcciones de rol → no se permite modo real |
| `VITE_TRUSTLESS_WORK_SERVICE_PROVIDER_ADDRESS` | No en demo · Sí para escrow real | Dirección pública que recibe los fondos liberados | Igual que arriba |
| `VITE_TRUSTLESS_WORK_PLATFORM_ADDRESS` | No en demo · Sí para escrow real | Dirección pública de plataforma (fee) | Igual que arriba |
| `VITE_TRUSTLESS_WORK_RELEASE_SIGNER_ADDRESS` | No en demo · Sí para escrow real | Dirección pública del firmante de liberación | Igual que arriba |
| `VITE_TRUSTLESS_WORK_DISPUTE_RESOLVER_ADDRESS` | No en demo · Sí para escrow real | Dirección pública del resolver de disputas | Igual que arriba |
| `VITE_TRUSTLESS_WORK_TRUSTLINE_ADDRESS` | No en demo · Sí para escrow real | Dirección pública del activo del escrow (USDC Testnet) | Vacía → el modo real exige configurarla |
| `VITE_TRUSTLESS_WORK_TRUSTLINE_SYMBOL` | No | Símbolo del activo del escrow | `USDC` |
| `VITE_USDC_TO_COP_RATE` | No | Tasa fija de respaldo COP por USDC | `4000` (si es inválida o ≤ 0) |
| `VITE_FX_RATE_ENDPOINT` | No | Endpoint opcional de tasa USDC/COP en vivo (JSON con tasa numérica positiva) | Vacío → se usa la tasa fija |
| `VITE_DEMO_MODE` | No | Interruptor de simulación | `true`; **solo** el valor explícito `false` activa integraciones reales |
| `VITE_AI_REVIEW_ENDPOINT` | No | Endpoint opcional para pre-revisión de evidencias y borrador de campaña | Vacío → respuestas simuladas locales |

> Seguridad: en variables `VITE_*` solo van claves públicas y direcciones públicas de Stellar. **Nunca** coloques seeds, claves secretas ni datos personales en `.env` ni en el frontend.

### Modo demo/simulación vs. modo conectado a servicios reales

- **Modo demo/simulación (por defecto, `VITE_DEMO_MODE=true`):** no necesitas credenciales externas y se ignoran las variables `VITE_SUPABASE_*` aunque existan. Con `npm run dev` la app arranca con datos de demostración en memoria, auth simulada, wallet simulada, sellos/escrow simulados, hash SHA-256 real y el indicador *"Modo simulación Testnet"* visible.
- **Modo conectado a servicios reales (`VITE_DEMO_MODE=false`):** usa exclusivamente Supabase (URL + anon key y migraciones `0001`–`0005` aplicadas), sin fallback a `mockData.ts`. Si faltan credenciales de Supabase se muestran estados vacíos y errores tipados al consultar/guardar. Para operar escrow/sello reales se requieren además credenciales de Trustless Work (API key + 5 direcciones de rol + trustline) y una Wallet Varial/Freighter conectada en Testnet.

### Configuración de Supabase

1. Crea un proyecto en Supabase y copia `Project URL` y `anon public key` a `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`.
2. Aplica las migraciones **en orden** (`0001` → `0005`). Todas son idempotentes. Con la CLI de Supabase:

   ```bash
   supabase link --project-ref <project-ref>
   supabase db push
   ```

   Alternativa sin CLI, usando `DATABASE_URL` de Postgres:

   ```bash
   psql "$DATABASE_URL" -f supabase/migrations/0001_initial_schema.sql
   psql "$DATABASE_URL" -f supabase/migrations/0002_campaign_location.sql
   psql "$DATABASE_URL" -f supabase/migrations/0003_align_seed_data.sql
   psql "$DATABASE_URL" -f supabase/migrations/0004_align_seed_and_backend_gaps.sql
   psql "$DATABASE_URL" -f supabase/migrations/0005_signup_profiles_and_org_rls.sql
   ```

   O pega cada archivo en el **SQL Editor** de Supabase en el mismo orden. Si deseas retirar registros semilla conservando `training_modules` y datos reales, ejecuta manualmente `supabase/cleanup_seed.sql`.

3. La migración `0001` crea el **bucket privado `evidences`** (10 MB, PDF/JPEG/PNG/WEBP), habilita **RLS** en las tablas públicas, define las políticas de Storage por carpeta `{campaign_id}/{milestone_id}` y crea las vistas públicas sin PII. No crees un bucket público ni subas evidencias fuera de la convención de ruta.
4. Enlaza usuarios de Auth a roles de la aplicación desde el SQL Editor (después del primer registro):

   ```sql
   update public.profiles set role = 'foundation_admin' where id = '<auth-uid>';
   update public.profiles set organization_id = '<org-id>' where id = '<auth-uid>';
   update public.organizations set owner_id = '<auth-uid>' where id = '<org-id>';
   ```

5. Verificación rápida (detalle completo en `supabase/README.md`):

   ```sql
   select id, public from storage.buckets where id = 'evidences';
   select tablename, rowsecurity from pg_tables where schemaname = 'public' order by tablename;
   select * from public.v_transparency_summary;
   ```

> Las donaciones requieren sesión autenticada (`donor_user_id = auth.uid()`); la lectura pública solo pasa por `v_campaign_totals`, `v_transparency_summary` y `v_public_donation_certificates`.

### Comandos disponibles

Scripts reales definidos en `package.json`:

| Comando | Descripción |
| :--- | :--- |
| `npm run dev` | Inicia el servidor de desarrollo de Vite (por defecto `http://localhost:5173`). |
| `npm run typecheck` | Verificación de tipos con `tsc -b`. |
| `npx tsc --noEmit` | Verificación de tipos sin emitir archivos (útil en CI). |
| `npm run build` | Compila tipos (`tsc -b`) y genera el bundle de producción en `dist/`. |
| `npm run preview` | Sirve localmente el build de producción. |

No existe un script de tests ni de lint en `package.json`; no se deben asumir `npm test` ni `npm run lint`.

### Guía rápida para probar los 3 roles

1. Levanta la app con `npm run dev` y abre la URL que imprima Vite.
2. **Público / Donante:** verás `PublicShell` con Inicio, Proyectos y Transparencia. Recorre el detalle de campaña, entra a *Donar*, prueba montos rápidos (10/25/50/100 USDC), observa la conversión a COP, conecta la wallet (simulada en demo) y completa el flujo para ver el certificado imprimible. En *Transparencia* prueba la exportación CSV.
3. **Organización:** pulsa **`Acceder`**, elige **Organización** (las credenciales demo se rellenan solas) e **Iniciar sesión**. Recorre `OrgShell`: Resumen, Fortalecimiento (3 módulos), Sello Renova (hash y enlace al explorador), Mis campañas (crear/editar), Evidencias (subida privada con cálculo SHA-256) y Tablero financiero.
4. **Administración / Fundación:** cierra sesión, vuelve a **`Acceder`**, elige **Administración** e inicia sesión. Recorre `AdminShell`: Cola de pendientes, Organizaciones y Sellos, Campañas, Revisión de evidencias, Donantes y KYC, Certificados y Escrows y auditoría.
5. **Volver a público:** usa **`Cerrar sesión`** en cualquier panel privado para regresar a `PublicShell`.
6. Prueba también el **toggle de tema** (claro / oscuro OLED) y la navegación con `Tab`/`Enter`/`Escape`.

---

## 7. Estado real de integraciones y modo de uso transparente

El repositorio separa con honestidad lo que **ya está implementado en código** de lo que **la interfaz usa hoy**:

| Flujo | Estado actual | Modo demo (`VITE_DEMO_MODE=true`) | Modo real (`VITE_DEMO_MODE=false`) |
| :--- | :--- | :--- | :--- |
| Catálogo, detalle de campaña, transparencia y CSV | Cableado vía `useAppData` → `data` | `InMemoryDataRepository` | `SupabaseDataRepository` (sin fallback a `mockData.ts`) |
| Acceso por rol y registro | Cableado vía `LoginPopover` → `auth` | Selector de rol demo (`auth.isSimulated = true`) | Supabase Auth + `profiles.role` (registro para `donor`/`organization`) |
| Wallet Varial / Freighter | Cableado vía `wallet.ts` (`@stellar/varial-sdk` + proveedores inyectados) | Dirección simulada de Testnet | Extensión real en Testnet (pendiente prueba E2E en vivo) |
| Escrow Trustless Work (multi-release) | Cableado vía `escrow.ts` | Escrow simulado persistido localmente | REST Trustless Work con API key + 5 roles + trustline + wallet (pendiente prueba E2E en vivo) |
| Sello Renova en Stellar Testnet | Cableado vía `seal.ts` + `sealSubmitter.ts` | Emisión simulada con hash demo | `manageData` + `MEMO_HASH` en Horizon con wallet (pendiente prueba E2E en vivo) |
| Subida de evidencias y datos | Cableado vía `supabase/repository.ts` | Simulación local en memoria | Bucket privado `evidences` + RLS + RPCs |
| Hash SHA-256 de archivos | Web Crypto API local | **Real** (sin red, sin prefijo `0x`) | **Real** (sin red, sin prefijo `0x`) |
| Pre-revisión IA y borrador de campaña | `services/ai/*` con endpoint opcional | Respuesta simulada local | `VITE_AI_REVIEW_ENDPOINT` (sin endpoint desplegado aún; respaldo local) |
| Tasa USDC ↔ COP | `services/ai/fxRate.ts` con endpoint opcional | Tasa fija (`4000` por defecto) | `VITE_FX_RATE_ENDPOINT` (sin endpoint conectado aún; usa tasa de respaldo) |
| Certificado de donación | Flujo imprimible en `DonationFlow` + RPCs en Supabase | Certificado demo imprimible | Persistencia y verificación pública sin PII en Supabase |

Señales de transparencia visibles en la interfaz:

- `SimulationBadge` muestra **"Modo simulación Testnet"** cuando `isDemoMode` o `isSimulated` están activos.
- `useAppData` marca `isSimulated: true` en cada dominio y el flujo de donación recibe ese indicador.
- En servicios reales, `escrow.isSimulated()` es `true` si el modo demo está activo **o** falta la API key de Trustless Work; si falta configuración para operar en real se lanza un error tipado, nunca un resultado silenciosamente falso.

---

## 8. Solución de problemas frecuentes (Troubleshooting)

1. **"Faltan variables de entorno" o la app no toma `.env`:**
   - Verifica que copiaste `.env.example` a `.env` en la raíz y que las variables empiezan por `VITE_`.
   - Reinicia `npm run dev` después de editar `.env` (Vite lee el entorno al arrancar).
   - Si `VITE_SUPABASE_URL` o `VITE_SUPABASE_ANON_KEY` están vacías, es lo esperado en demo: se usa el repositorio en memoria y el badge de simulación aparece.
   - Para salir de demo, `VITE_DEMO_MODE` debe ser exactamente `false` (cualquier otro valor o vacío deja la simulación activa).

2. **"Wallet Varial no detectada" o red incorrecta:**
   - Verifica que la extensión esté instalada y desbloqueada en el navegador; el adaptador busca proveedores inyectados (`window.varial`, `window.varialWallet`, `window.freighter`, etc.).
   - Confirma que la extensión esté en **Stellar Testnet** (passphrase `Test SDF Network ; September 2015`), no en Mainnet, y que `VITE_STELLAR_NETWORK=TESTNET`.
   - Sin extensión, el modo demo simula la conexión; si `VITE_DEMO_MODE=false` y no hay wallet, verás `WalletUnavailableError: No Varial/Freighter wallet extension was detected...`. Instala la wallet o vuelve temporalmente a `VITE_DEMO_MODE=true`.
   - Si la wallet no expone `signTransaction`, aparecerá un error explícito: la extensión debe permitir firmar transacciones.

3. **Errores de permisos o RLS en Supabase (`new row violates row-level security policy`, `permission denied`):**
   - Asegúrate de haber aplicado las 5 migraciones en orden y de que RLS está habilitado en las tablas.
   - El usuario debe tener sesión activa y un rol asignado en `public.profiles` (`foundation_admin` u organización con `organization_id` y `owner_id` enlazados). Revisa el bloque SQL de "Roles y acceso" en `supabase/README.md`.
   - Las evidencias solo se pueden subir si el primer segmento de la ruta es el UUID de una campaña que la organización posee (`evidences/{campaign_id}/{milestone_id}/{filename}`), el archivo pesa ≤ 10 MB y su MIME es PDF, JPEG, PNG o WEBP.
   - La lectura pública solo funciona a través de las vistas permitidas; no intentes leer tablas privadas con la clave anon.

4. **Fallos de build o de tipos (`tsc`, Vite, Tailwind):**
   - Usa una versión de Node compatible: `^20.19.0` o `>=22.12.0`. Con versiones anteriores Vite 8 puede fallar al arrancar.
   - Borra `node_modules` y `package-lock.json` solo si hay inconsistencias y reinstala con `npm install`; luego corre `npx tsc --noEmit` y `npm run build`.
   - No agregues `console` de depuración en tipos estrictos ni imports desde `src/services/*` dentro de componentes que no correspondan; respeta la separación `features → useAppData → services`.
   - Si el error persiste dos veces seguidas, revisa los tipos instalados en `node_modules/` o el mensaje exacto de TypeScript antes de cambiar adaptadores.

5. **El escrow real no crea o no libera el hito (Trustless Work):**
   - Verifica `VITE_TRUSTLESS_WORK_API_KEY`, las cinco direcciones públicas de rol y `VITE_TRUSTLESS_WORK_TRUSTLINE_ADDRESS`; sin todas, el adaptador lanza `EscrowConfigurationError`.
   - El contrato debe haberse desplegado en la misma sesión (o resolverse por campaña) para conocer su `contractId` e índice de hito.
   - La wallet conectada debe ser la firmante y estar en Testnet; si el envío falla, no habrá hash de transacción y no se debe marcar el hito como liberado.

---

## 9. Recursos y documentación del ecosistema

- Stellar Developers — documentación oficial: <https://developers.stellar.org>
- Trustless Work — documentación de escrows y API: <https://docs.trustlesswork.com>
- Stellar Laboratory — exploración y pruebas de transacciones: <https://lab.stellar.org>
- Varial Wallet — wallet para Stellar: <https://varialwallet.com>
- Stellar Expert — explorador de Stellar Testnet: <https://stellar.expert/explorer/testnet>
- Documentación interna del repositorio: `docs/SPEC.md`, `docs/ARCHITECTURE.md`, `docs/UI_V2_PLAN.md`, `docs/ui/red_solidaria_design_system.md` y `supabase/README.md`.

---

## 10. Contribuciones, alcance y licencia

- **Marco:** proyecto desarrollado para el **Reto Renova · Bloque Solidario**, impulsado por **QuillaBlocks** y **Fundación Reciclando Sonrisas** (Atlántico, Colombia). El alcance es una plataforma web funcional en Stellar Testnet con modo simulación transparente para demos y pruebas sin credenciales.
- **Contribuciones:** mantén la separación de capas (`features → useAppData → services`), no introduzcas PII en payloads de Stellar/Trustless Work, actualiza la documentación cuando cambien variables de entorno o migraciones y verifica siempre con `npx tsc --noEmit` y `npm run build` antes de proponer un cambio.
- **Licencia:** el repositorio **no incluye** un archivo `LICENSE`. Mientras no se defina una licencia explícita, el código se comparte únicamente en el marco del reto y no se concede permiso de redistribución fuera de él. Si la fundación adopta una licencia, agrégala como archivo `LICENSE` en la raíz y actualiza esta sección.
