<!-- Especificación del proyecto red-solidaria. -->
# SPEC.md — Red Solidaria (Reto Renova · Bloque Solidario)

## 1. Propósito
Conectar el fortalecimiento comunitario de la Fundación Reciclando Sonrisas (programa Renova, Atlántico) con financiamiento protegido y verificable sobre **Stellar Testnet** (escrow por hitos con **Trustless Work** en **USDC** de prueba), manteniendo una experiencia web tan simple que cualquier persona pueda usarla sin conocimientos de blockchain.

## 2. Roles del sistema
1. `organizacion` — Completa módulos de capacitación, recibe el Sello Renova, crea campañas por hitos y sube evidencias privadas por hito.
2. `fundacion_admin` — Valida capacitación, emite el Sello Renova, revisa evidencias (con apoyo IA opcional), aprueba/rechaza liberación de hitos y emite certificados de donación.
3. `donante` (público) — Explora campañas sin barreras, dona en USDC Testnet con escrow protegido, descarga su certificado y audita el tablero de transparencia.

## 3. Recorrido de 5 etapas (alineado con los 3 módulos de Renova)
1. **Fortalecimiento** *(Módulo 1: Portafolio/Marketing Digital · Módulo 2: Formulación · Módulo 3: Contabilidad)*: progreso por módulo (pendiente / completado).
2. **Habilitación — Sello Renova (opción rápida)**: al completar los 3 módulos, la fundación emite un registro/hash verificable en Stellar Testnet (sin PII) y habilita a la organización para publicar campañas. UI muestra insignia `Sello Renova ✓` + enlace al explorador.
3. **Campaña por hitos**: título, meta en COP (y equivalente USDC), entregables y 3 hitos de pago.
   - **Caso semilla principal**: *"Tambores y sonido — Colectivo infantil de danza y reciclaje"*, meta **$1.000.000 COP** en 3 hitos (**$500.000 + $250.000 + $250.000**).
4. **Donación protegida + Certificado**: aporte en USDC Testnet vía **Varial Wallet** hacia un escrow por hitos de **Trustless Work**. Cada hito se libera solo cuando la organización sube evidencia privada (se calcula `SHA-256` local) y `fundacion_admin` la aprueba. Se genera un **Certificado de Donación** descargable/imprimible (PDF) emitido por Reciclando Sonrisas.
5. **Tablero público de transparencia**: métricas auditables en tiempo real (Ingresado, Liberado, En custodia) y tabla simple de 4 columnas (Hito, Monto COP/USDC, Estado, Ver prueba `↗` a Stellar Explorer).

## 4. Privacidad y seguridad (Regla estricta)
- **Cero datos personales en blockchain**: nunca enviar nombres de donantes, beneficiarios, menores de edad, correos, cédulas ni fotos a Stellar o Trustless Work.
- En cadena solo se registran: UUIDs técnicos de campaña/hito, montos, estado y hash `SHA-256` de actas/evidencias.
- Evidencias reales (facturas, fotos) y perfiles viven exclusivamente en **Supabase Storage privado + Postgres con RLS**.
- La verificación KYC/AML de donantes se asume como paso previo gestionado por la fundación.

## 5. Extras priorizados (en orden)
1. **IA** (post-demo): pre-revisión automática de facturas/evidencia (coincidencia de monto/fecha y resumen de 1 línea) + asistente de formulación de campaña.
2. **Conversión USDC ↔ COP**: tasa configurable/actualizable para mostrar siempre ambos valores con claridad.

## 6. Especificación de interfaz (FUENTE DE VERDAD: `docs/ui/`)
**Todo componente y pantalla debe guiarse directamente por los mockups proporcionados por el usuario en `docs/ui/`**, respetando **Neumorfismo 2.0 (Soft UI accesible)**:

### Tokens visuales
- **Fondo base**: `#EEF3F1` (verde-gris suave, nunca blanco ni negro puros).
- **Superficies elevadas**: `#F4F8F6` con doble sombra sutil (luz sup-izq blanca + sombra inf-der gris-verdosa) y borde fino de bajo contraste.
- **Primario (acciones / progreso)**: `#0F766E` (verde esmeralda).
- **Acento / títulos fuertes**: `#064E3B` (verde bosque).
- **Estado pendiente / en revisión**: `#D97706` (ámbar suave).
- **Texto secundario**: `#475569` (gris pizarra).
- **Radios**: `18px–24px` en tarjetas, pill en badges y botones principales.
- **Tipografía**: `Inter` o `Plus Jakarta Sans`, números grandes y claros para montos.

### Reglas de usabilidad (obligatorias)
- Máximo **1 acción principal** por pantalla.
- Textos cortos y directos; sin párrafos densos ni jerga cripto visible por defecto.
- Los datos técnicos (`SHA-256`, hashes de Tx, links al explorador) se muestran en chips compactos, discretos o colapsables.
- Navegación superior mínima: logo `Red Solidaria`, selector simple de rol (`Donante`, `Organización`, `Fundación`) y botón `Conectar Wallet`.

### Mapa pantalla ↔ archivo de referencia
| Feature | Referencia visual obligatoria | Contenido clave |
|---|---|---|
| Inicio | `docs/ui/1-inicio.png` | Título corto, tarjeta destacada ($1.000.000), 3 KPIs compactos |
| Fortalecimiento + Sello | `docs/ui/2-fortalecimiento.png` | 3 módulos + tarjeta protagonista Sello Renova |
| Detalle de Campaña | `docs/ui/3-campana.png` | Progreso dual COP/USDC + timeline de 3 hitos + botón Donar |
| Donación + Certificado | `docs/ui/4-donacion.png` | Monto USDC/COP, frase de confianza, Wallet Varial, PDF éxito |
| Evidencia + Aprobación | `docs/ui/5-evidencia.png` | Dropzone privada, chip SHA-256, card IA, botones Aprobar/Ajustar |
| Transparencia | `docs/ui/6-transparencia.png` | 3 KPIs + tabla de 4 columnas + pie de privacidad |