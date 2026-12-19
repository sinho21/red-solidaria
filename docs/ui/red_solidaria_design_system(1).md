---
name: "Red Solidaria — Neumorfismo 2.0"
description: "Sistema de diseño táctil, limpio y accesible (Neumorfismo 2.0) para Red Solidaria, plataforma de financiamiento comunitario transparente con escrow en Stellar Testnet."
---

## Overview

Red Solidaria es la plataforma de financiamiento comunitario transparente del programa Renova (Fundación Reciclando Sonrisas, Atlántico, Colombia). Su interfaz está diseñada para personas sin conocimientos técnicos ni de blockchain: transmite calma, cercanía comunitaria y confianza institucional mediante un lenguaje visual de **Neumorfismo 2.0 (Soft UI limpio y accesible)**.

Las superficies suaves, el amplio espacio en blanco, los números claros y la ausencia total de jerga técnica visible permiten que donantes, organizaciones sociales y la fundación operen con total tranquilidad y claridad.

## Colors

La paleta evoluciona hacia un tono más sobrio y elegante: una base mineral alabastro (`#F1F3F2`) con superficies elevadas en perla cálida (`#F8FAFA`) en modo claro, y obsidiana mineral profunda (`#0D1514`) con elevación en grafito botánico (`#14201E`) en modo oscuro. El verde pino profundo (`#0B4F4A` en claro, `#7CC4B9` en oscuro) se reserva exclusivamente para acciones principales y progreso; la tinta bosque (`#0F2924`) y el pizarra mineral (`#4A5956`) aseguran lectura serena y alto contraste.

```yaml
colors:
  light:
    primary: "#0B4F4A"
    on-primary: "#FFFFFF"
    primary-container: "#D8EFEA"
    on-primary-container: "#063531"
    surface: "#F1F3F2"
    on-surface: "#0F2924"
    surface-elevated: "#F8FAFA"
    on-surface-elevated: "#0F2924"
    surface-inset: "#E5E9E7"
    on-surface-inset: "#4A5956"
    forest-green: "#0F2924"
    slate-gray: "#4A5956"
    warning: "#B45309"
    on-warning: "#FFFFFF"
    warning-container: "#FEF3C7"
    on-warning-container: "#78350F"
    error: "#BA1A1A"
    on-error: "#FFFFFF"
    outline: "#88918E"
    outline-variant: "#DCE2DF"
  dark:
    primary: "#7CC4B9"
    on-primary: "#062421"
    primary-container: "#163B37"
    on-primary-container: "#B2EEE7"
    surface: "#0D1514"
    on-surface: "#E4EEEC"
    surface-elevated: "#14201E"
    on-surface-elevated: "#E4EEEC"
    surface-inset: "#09100F"
    on-surface-inset: "#9CB0AC"
    forest-green: "#E4EEEC"
    slate-gray: "#9CB0AC"
    warning: "#F59E0B"
    on-warning: "#2F1500"
    warning-container: "#4D2B0D"
    on-warning-container: "#FFDCC3"
    error: "#FFB4AB"
    on-error: "#690005"
    outline: "#6E7B78"
    outline-variant: "#24322F"
```

## Typography

Se utiliza **Plus Jakarta Sans** para encabezados, títulos de proyecto y cifras monetarias de alto impacto (con `tabular-nums` obligatorio en montos), e **Inter** para texto de cuerpo, etiquetas de estado y controles de navegación. La escala prioriza legibilidad inmediata y respiración.

```yaml
typography:
  display-lg:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 40px
    fontWeight: 700
    lineHeight: 48px
    letterSpacing: -0.5px
  display-lg-mobile:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 28px
    fontWeight: 700
    lineHeight: 34px
    letterSpacing: -0.25px
  headline-lg:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 32px
    fontWeight: 700
    lineHeight: 40px
    letterSpacing: -0.25px
  headline-md:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 24px
    fontWeight: 700
    lineHeight: 32px
    letterSpacing: -0.2px
  title-lg:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 20px
    fontWeight: 600
    lineHeight: 28px
    letterSpacing: 0px
  title-md:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: 0px
  body-lg:
    fontFamily: "Inter"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0px
  body-md:
    fontFamily: "Inter"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Inter"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0.1px
  label-md:
    fontFamily: "Inter"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0.2px
  label-sm:
    fontFamily: "Inter"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 14px
    letterSpacing: 0.2px
```

## Layout & Spacing

El diseño es **desktop-first responsive**, contenido en una columna central despejada de máximo `1040px` (`max-w-5xl`) sobre escritorio (`1280px`), que colapsa limpiamente a una columna fluida en móvil (`390px`). Se aplica una escala estricta basada en múltiplos de `4px` y `8px`, con generoso espacio en blanco alrededor de una única acción principal por pantalla.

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

La profundidad sigue las reglas del **Neumorfismo 2.0**:
- **Relieve elevado (tarjetas, botones táctiles, contenedores principales):** doble sombra suave y difusa — luz superior izquierda blanca (`-6px -6px 14px rgba(255, 255, 255, 0.85)`) y sombra inferior derecha gris-verdosa (`6px 6px 14px rgba(163, 177, 172, 0.42)`), acompañada de un borde fino de bajo contraste (`1px solid rgba(255, 255, 255, 0.7)` o `border-outline-variant`) para garantizar accesibilidad y separación nítida.
- **Relieve hundido / inset (campos de monto, barras de progreso vacías, zonas de carga):** sombra interior suave (`inset 4px 4px 8px rgba(163, 177, 172, 0.35), inset -4px -4px 8px rgba(255, 255, 255, 0.85)`).
- **Botón principal esmeralda:** relleno sólido `#0F766E` con sombra exterior suave verdosa para destacar la única acción primaria sin competir con las tarjetas.

## Shapes

Esquinas redondeadas generosas entre `18px` y `24px` para tarjetas y contenedores principales, `16px` para botones e inputs, y `9999px` (pill) para insignias de estado, selector de rol y barras de progreso.

```yaml
rounded:
  sm: 8px
  DEFAULT: 16px
  md: 18px
  lg: 20px
  xl: 24px
  full: 9999px
```

## Motion & Micro-interaction

Transiciones suaves y táctiles que imitan la respuesta física de una superficie blanda al presionarse. Las transiciones se limitan a `transform`, `opacity` y `box-shadow` con duración breve (`150ms`) y desaceleración natural, respetando `prefers-reduced-motion`.

```yaml
motion:
  press-tactile:
    duration: 150ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-enter:
    duration: 240ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
```

## Voice & Content Strategy

- **Tono de voz:** Cercano, claro, transparente y humano. Habla siempre en español natural de Colombia, sin tecnicismos cripto visibles por defecto.
- **Economía de texto:** Máximo 1 acción principal por pantalla, titulares breves, cero párrafos largos.
- **Datos técnicos discretos:** Los hashes SHA-256 y enlaces a Stellar Explorer aparecen únicamente en chips compactos, colapsables o enlaces discretos (`Ver verificación`, `Ver prueba ↗`).
- **Formato de cifras:** Montos en pesos colombianos con punto de miles (`$1.000.000 COP`) acompañados de su equivalente claro en USDC (`~250 USDC`).
- **Privacidad explícita:** Recordatorios breves y tranquilizadores sobre cero datos personales en blockchain.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Table** → `@components/table.html` — `table-standard`, `table-interactive`, `table-selectable`
