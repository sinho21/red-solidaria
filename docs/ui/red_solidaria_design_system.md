---
name: "Red Solidaria — Sistema de Diseño Civic-Tech"
description: "Sistema de diseño luminoso, confiable y transparente para la plataforma de financiamiento comunitario Red Solidaria (Programa Renova, Fundación Reciclando Sonrisas) sobre Stellar Testnet."
---

## Overview

**Red Solidaria** combina la calidez de la acción comunitaria en el Atlántico colombiano con la precisión auditable de una plataforma fintech solidaria. El sistema transmite **confianza institucional, claridad financiera y transparencia verificable** sin frialdad corporativa ni complejidad cripto intimidante.

El estilo visual sigue una estética **Civic-Tech / Fintech Solidaria Moderna**: superficies luminosas en blanco roto cálido (`#F8FAF9`), tarjetas blancas elevadas mediante bordes sutiles en lugar de sombras pesadas, verde esmeralda sostenible (`#0F766E` y `#15803D`) para acciones principales y estados verificados, verde bosque profundo (`#064E3B`) para jerarquía tipográfica y acentos institucionales, y ámbar suave (`#D97706`) reservado exclusivamente para estados pendientes o en revisión.

## Colors

La paleta ancla la identidad en los tonos esmeralda y bosque de la Fundación Reciclando Sonrisas, evitando el negro puro (`#000000`) y el blanco puro como fondo general para mantener una lectura serena y orgánica.

- **Primario (`esmeralda-primario` / `primary`):** `#0F766E` para botones principales, enlaces de acción y progreso de financiamiento.
- **Secundario (`esmeralda-secundario` / `tertiary`):** `#15803D` para sellos verificados ("Sello Renova ✓") y estados de liberación completada.
- **Acento institucional (`bosque-oscuro` / `secondary`):** `#064E3B` para títulos de alto impacto, cifras financieras clave y acentos de autoridad.
- **Ámbar pendiente (`ambar-pendiente`):** `#D97706` como color semántico exclusivo para hitos en revisión o módulos en curso, acompañado de contenedores cálidos (`#FFEDE3`) y texto oscuro (`#4D2600`).
- **Superficies:** Fondo general en blanco roto cálido `#F8FAF9` (`fondo-neutro` / `surface`), tarjetas en `#FFFFFF` (`surface-container-lowest`) con bordes sutiles (`outline-variant`: `#D7E6E0`).

```yaml
colors:
  esmeralda-primario: "#0F5E57"
  esmeralda-secundario: "#064E3B"
  bosque-oscuro: "#0B3D2E"
  ambar-pendiente: "#78350F"
  fondo-neutro: "#FAFBF9"
  editorial-bg: "#BFEAD7"
  editorial-text: "#062F26"
  protegido-bg: "#E0F2FE"
  protegido-text: "#0C4A6E"
  light:
    primary: "#0F5E57"
    on-primary: "#FAFBF9"
    primary-container: "#BFEAD7"
    on-primary-container: "#062F26"
    secondary: "#2C423B"
    on-secondary: "#FAFBF9"
    secondary-container: "#D1FAE5"
    on-secondary-container: "#064E3B"
    tertiary: "#064E3B"
    on-tertiary: "#FAFBF9"
    tertiary-container: "#D1FAE5"
    on-tertiary-container: "#064E3B"
    warning: "#78350F"
    on-warning: "#FAFBF9"
    warning-container: "#FEF3C7"
    on-warning-container: "#78350F"
    error: "#7F1D1D"
    on-error: "#FAFBF9"
    error-container: "#FEE2E2"
    on-error-container: "#7F1D1D"
    surface: "#FAFBF9"
    on-surface: "#0B3D2E"
    surface-container-lowest: "#FFFFFF"
    surface-container-low: "#F3F6F4"
    surface-container: "#E8F1EE"
    surface-container-high: "#DCE8E4"
    on-surface-variant: "#2C423B"
    outline: "#0B3D2E"
    outline-variant: "#0B3D2E"
  dark:
    primary: "#147A70"
    on-primary: "#FAFBF9"
    primary-container: "#062F26"
    on-primary-container: "#BFEAD7"
    secondary: "#BFEAD7"
    on-secondary: "#062F26"
    secondary-container: "#0B3D2E"
    on-secondary-container: "#D1FAE5"
    tertiary: "#34D399"
    on-tertiary: "#050807"
    tertiary-container: "#064E3B"
    on-tertiary-container: "#D1FAE5"
    warning: "#FBBF24"
    on-warning: "#050807"
    warning-container: "#451A03"
    on-warning-container: "#FEF3C7"
    error: "#F87171"
    on-error: "#050807"
    error-container: "#450A0A"
    on-error-container: "#FEE2E2"
    surface: "#050807"
    on-surface: "#FAFBF9"
    surface-container-lowest: "#0B1210"
    surface-container-low: "#101A17"
    surface-container: "#162420"
    surface-container-high: "#1E302B"
    on-surface-variant: "#BFEAD7"
    outline: "#2C423B"
    outline-variant: "#2C423B"
```

## Typography

La jerarquía tipográfica combina **Plus Jakarta Sans** para titulares y cifras financieras de alto impacto, **Instrument Sans** para lectura fluida de descripciones, formularios y tablas, y **Red Hat Mono** para hashes SHA-256, direcciones Stellar Testnet y montos en USDC verificables. Todos los montos numéricos, porcentajes y fechas utilizan `tabular-nums`.

```yaml
typography:
  display-lg:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 40px
    fontWeight: 700
    lineHeight: 48px
    letterSpacing: -0.75px
  display-lg-mobile:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 28px
    fontWeight: 700
    lineHeight: 36px
    letterSpacing: -0.5px
  headline-lg:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 28px
    fontWeight: 700
    lineHeight: 36px
    letterSpacing: -0.4px
  headline-md:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 22px
    fontWeight: 600
    lineHeight: 28px
    letterSpacing: -0.25px
  title-lg:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: -0.1px
  title-md:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 22px
    letterSpacing: 0px
  body-lg:
    fontFamily: "Instrument Sans"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0px
  body-md:
    fontFamily: "Instrument Sans"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 21px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Instrument Sans"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0.1px
  label-md:
    fontFamily: "Instrument Sans"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0.25px
  label-sm:
    fontFamily: "Instrument Sans"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 14px
    letterSpacing: 0.3px
  mono-md:
    fontFamily: "Red Hat Mono"
    fontSize: 13px
    fontWeight: 500
    lineHeight: 18px
    letterSpacing: 0px
  mono-sm:
    fontFamily: "Red Hat Mono"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0px
```

## Layout & Spacing

El diseño es **desktop-first** con una grilla máxima de `1200px` centrada, márgenes laterales de `24px` (`16px` en móvil) y ritmo estricto de `8px` (con paso medio de `4px`). Las columnas colapsan limpiamente a una sola columna en pantallas móviles (`< 768px`), manteniendo accesible el selector de rol y la conexión de Wallet Varial.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 48px
  page-margin: 24px
```

## Elevation & Depth

Se prioriza la **claridad estructural mediante bordes sutiles** (`1px solid` en `outline-variant`) y diferenciación tonal entre el fondo cálido (`#F8FAF9`) y las tarjetas blancas (`#FFFFFF`). Las sombras se reservan exclusivamente para modales o paneles flotantes con opacidad muy baja, evitando sombras pesadas o efectos de vidrio esmerilado (`backdrop-blur`).

## Shapes

Bordes redondeados amables pero estructurados: `12px` (`md`) para tarjetas principales y paneles de escrow, `8px` (`DEFAULT`) para botones, inputs y selectores de rol, y `9999px` (`full`) para badges de estado ("Sello Renova ✓", "Liberado", "En revisión").

```yaml
rounded:
  sm: 6px
  DEFAULT: 8px
  md: 12px
  lg: 16px
  xl: 24px
  full: 9999px
```

## Motion & Micro-interaction

Transiciones rápidas y sobrias que refuerzan la sensación de confiabilidad financiera. Cambios de estado en botones y selectores ocurren en `120ms`, y la apertura de paneles en `220ms` con desaceleración suave. Sin animaciones decorativas continuas.

```yaml
motion:
  state-change:
    duration: 120ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 220ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
```

## Voice & Content Strategy

- **Tono de voz:** Claro, cercano, transparente y respetuoso. Evita jerga cripto innecesaria; explica el escrow y la blockchain en términos de protección y verificación ("fondos protegidos hasta aprobar la evidencia", "sin datos personales en blockchain").
- **Idioma:** Español colombiano natural y profesional.
- **Formato financiero:** Montos primarios en pesos colombianos (`$1.000.000 COP`) acompañados de su equivalente aproximado en `USDC` (`~245 USDC Testnet`), siempre con separadores de miles por punto (`$500.000`).
- **Acciones:** Verbos claros orientados al resultado (`Donar con Escrow Protegido`, `Aprobar y Liberar Hito`, `Ver en Stellar Explorer`).

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Modal** → `@components/modal.html` — `modal-standard`, `modal-alert`, `modal-drawer`
- **Table** → `@components/table.html` — `table-standard`, `table-interactive`, `table-selectable`
