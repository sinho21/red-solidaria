<!-- Instrucciones del proyecto red-solidaria. -->
# AGENTS.md — red-solidaria
- Stack: React + TypeScript + Vite + Tailwind + Supabase + Stellar Testnet (Trustless Work + Varial Wallet).
- Idioma: responder siempre en español; código, nombres de archivos y commits en inglés.
- Flujo: trabajar en vertical slices; planificar antes de editar; cambios mínimos y commits atómicos.
- Privacidad estricta: NUNCA enviar datos personales (nombres, cédulas, correos, fotos de niños) a blockchain. On-chain solo van UUIDs técnicos, hashes SHA-256, montos e hitos.
- Datos off-chain: facturas, perfiles y evidencias viven en Supabase privado con RLS.
- Moneda: escrow en USDC Testnet con equivalencia aproximada en COP mostrada en UI.
- Verificación obligatoria al final de cada slice: npm run build sin errores TypeScript.