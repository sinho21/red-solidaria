<!-- Guía base para trabajar en una slice de red-solidaria. -->
---
name: red-solidaria-slice
description: Execute vertical slices for Red Solidaria (React + TS + Vite + Tailwind + Supabase + Stellar Testnet / Trustless Work) enforcing Neumorphism 2.0 UI fidelity from docs/ui/, zero-PII on-chain rules, atomic commits, and clean TypeScript builds.
---

# red-solidaria-slice

Use this skill for every vertical slice of `red-solidaria`.

## Language & Style
- Always respond to the user in Spanish.
- Write all code, filenames, types, SQL identifiers, comments, and commit messages in English.
- Keep user-facing UI copy strictly in simple, friendly Spanish (zero blockchain jargon exposed by default).

## Step 0 — Load Anchor Context (Before Planning)
1. Read `AGENTS.md`, `docs/SPEC.md`, and `docs/ARCHITECTURE.md`.
2. Inspect the exact UI reference(s) in `docs/ui/` that correspond to the current slice (e.g., `1-inicio.png` ... `6-transparencia.png`).
3. Verify existing files in the target branch before proposing new abstractions or dependencies.

## Step 1 — Plan Mode (Do NOT Edit Code Yet)
Present a concise plan in Spanish with:
1. **Exact file list** to create or modify, strictly ordered by layer:
   `domain -> services -> components -> features -> supabase/sql -> tests` (one line explaining each file).
2. **UI Fidelity Check**: list the `docs/ui/*.png` screens referenced, which Neumorphism 2.0 primitives (`NeuCard`, `NeuButton`, `NeuBadge`, `NeuProgress`, etc.) will be reused or created, and confirm max 1 primary action per view.
3. **On-chain / Off-chain Boundary**: explicitly state what goes to Supabase (private/PII/files) vs. Stellar Testnet (UUIDs, SHA-256 hashes, amounts, milestones ONLY).
4. **External SDK Strategy**: if integrating Trustless Work, Varial Wallet, or AI, confirm the adapter interface so the UI compiles cleanly even if env keys are missing or Testnet is slow.
5. **Decisions needed** (maximum 3 short questions, only if something is genuinely ambiguous).

Wait for explicit user approval before writing code.

## Step 2 — Implement (Minimal, Verified Diffs)
1. Execute the approved plan in layer order without modifying unrelated files or installing unapproved libraries.
2. Reuse shared Neumorphism 2.0 tokens from `src/styles/neumorphism.css` and `src/components/`. Do not scatter arbitrary colors, harsh black borders, or pure `#FFFFFF` / `#000000` surfaces.
3. Enforce **zero PII on-chain**: never pass names, emails, national IDs, addresses, or photos (especially minors) into Stellar transactions, memos, or escrow payloads. Hash files locally with Web Crypto API (`crypto.subtle.digest('SHA-256', ...)`) and upload originals exclusively to private Supabase Storage.
4. Keep components simple and accessible: generous whitespace, clear status pills, compact/collapsible technical chips for SHA-256 and Stellar Explorer links.

## Anti-Loop Rule
- If the same TypeScript, Vite, Tailwind, Supabase, or Stellar SDK error happens **2 consecutive times**, STOP guessing. Inspect the installed package types in `node_modules/` or report the exact blocker with 2 concrete options (e.g., fix adapter vs. keep clean Testnet fallback for demo).

## Step 3 — Verification & Atomic Commit Handoff
Before reporting completion:
1. Run `npx tsc --noEmit && npm run build` and report the real output.
2. Run a quick checklist:
   - [ ] Matches the referenced `docs/ui/` screen in Neumorphism 2.0 without visual clutter
   - [ ] No personal data sent to Stellar / Trustless Work
   - [ ] No secrets hardcoded (`.env` stays git-ignored)
   - [ ] All interactive states handled (loading, empty, error)
3. Propose **one small, atomic Conventional Commit** (e.g., `feat(slice-2): implement milestone campaign view`) to keep history clean and contribute cleanly to the collective commit goal. Never commit without user confirmation unless requested.