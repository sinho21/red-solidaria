<!-- Instrucciones del proyecto red-solidaria. -->
# AGENTS.md — red-solidaria

- **Stack**: React + TypeScript + Vite + Tailwind CSS + Supabase (Auth, Postgres, Storage, RLS) + Stellar Testnet (Trustless Work + USDC + Varial Wallet).
- **UI Source of Truth**: ALWAYS inspect the matching reference(s) in `docs/ui/` before designing or editing any screen. Follow the **Neumorphism 2.0** palette, soft shadows, rounded corners, and low-clutter UX defined in `docs/SPEC.md`.
- **Language**: Respond to the user in Spanish. Code, filenames, database schema, and git commits in English. UI copy in simple, jargon-free Spanish.
- **Workflow**: Use the `red-solidaria-slice` skill. Vertical slices only: Plan -> Approve -> Implement -> Verify (`npx tsc --noEmit && npm run build`) -> Atomic commit.
- **Strict Privacy (NON-NEGOTIABLE)**: ZERO personal data on blockchain (no names, emails, IDs, or photos, especially of children). On-chain data is limited to technical UUIDs, SHA-256 hashes, amounts, and milestone IDs. Invoices, files, and profiles live in private Supabase Storage/Postgres protected by RLS.
- **Resilience**: Wrap Stellar/Trustless Work, Varial Wallet, and AI calls inside `src/services/` adapters with explicit typed fallbacks when env keys are absent, so local dev and live demos never crash.
- **Do NOT** dump boilerplate docs, add unrequested dependencies, or refactor files outside the active slice.
- **2-Dev Ownership Rule**: Before editing any file, check which role the user specifies (`Dev A — UI` or `Dev B — Backend/Stellar`). Never modify files belonging to the other dev's folders defined in `docs/ARCHITECTURE.md` Section 5.