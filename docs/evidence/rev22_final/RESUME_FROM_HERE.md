# RESUME FROM HERE — ENGINEERING & RELEASE HANDOFF (REV22 FINAL)

Owner for next actions: **ChatGPT (Engineering, GitHub, CI, Recovery, Hosted Verification & Release)**  
Gemini frontend scope status: All independently feasible mandatory frontend defects and Lane A–E verifications on ZIP25 base are closed and evidenced in `docs/evidence/rev22_final/REV22_MASTER_EXECUTION_DOSSIER.md`.

## Exact Candidate Basis for Reconciliation (Never Blind-Overwrite Main)
- **Base preserved**: ZIP25 (`1,190` source files, tree SHA-256 `f78ee16b85714f63887133f87cadaf6d68a7408057a2863934b1ce9f449f5092`).
- **Rev22 modified files (18 total — exact hashes in `frozen-file-diff-proof-rev22.json`)**:
  - Lane A (4): `src/components/screens/home2/views/DesktopView.tsx`, `src/components/screens/home2/views/MobileView.tsx`, `src/components/screens/home2/slider2.css`, `tests/e2e/taxpay-real-typography-contract.spec.ts`
  - Lane C (13): `src/components/screens/SignedInPaymentEnhancements.tsx`, `src/styles/taxpay-service-choice.css`, `src/components/screens/OntologyView.tsx`, `src/components/screens/ArchitectureView.tsx`, `src/components/screens/AuthenticatedDashboardPosition.tsx`, `src/components/screens/TaxpayerDashboard.tsx`, `src/components/screens/User1DemoExperience.tsx`, `src/components/screens/TravelTax.tsx`, `src/components/screens/Beneficiaries.tsx`, `src/components/screens/PaymentHistory.tsx`, `src/components/screens/DemoPaymentActivity.tsx`, `src/components/screens/AccountBeneficiaryHistory.tsx`, `src/components/screens/EventBasedTaxLedger.tsx`
  - Audit tool (1): `docs/evidence/phase1/phase1-audit.mjs` (added `docs/evidence/rev22_final` evidence root + allowlist notes)
- **Untouched frozen boundaries**: `TaxPayModal.tsx`, `taxpay-modal-system.css`, `src/index.css`, `package.json`, `package-lock.json`, `.node-version`, `.github/workflows/*`, `supabase/*`, `src/services/*`, `src/contracts/*`, `src/data/*`, `src/types/*`, `phase1-baseline-manifest.json`, Office UI, Nadia work, Citizen V2.

## Remaining UNVERIFIED / External-Owner Items (Exact IDs, Constraints & Next Owner)

| IDs / Scope | Current Evidence Status | Exact Constraint | Next Owner |
|---|---|---|---|
| **ID 69** (Taxpayer/API/SQL/Office correction sync & hosted readback) | `UNVERIFIED` (hosted) | Requires live Supabase + Office Super Admin environment | ChatGPT / Engineering |
| **ID 70, 90** (PR reconciliation `#1223/#1224/#1226` vs refreshed Main) | `UNVERIFIED` | Requires GitHub repository refresh & PR reconciliation | ChatGPT |
| **ID 71** (Exact homepage visual concept sign-off) | `UNVERIFIED` (exact visual reference absent) | Exact original homepage mockup not supplied; functional/layout/typography verified against live code & approved specs | Client / Product Sign-off |
| **ID 78, 79** (Hosted CMS Save/Publish cutover & production DOM preview-ID gating) | `PASS` (local production build 8/8) / `UNVERIFIED` (hosted URL) | Requires live GitHub Pages deployment & hosted DOM inspection | ChatGPT |
| **ID 80 / X11** (Arif Sir Bengali linguistic review of 14 prior changed pairs) | `UNVERIFIED` (client sign-off) | External human review required; `0` new copy changes in Rev22 | Arif Sir / Product |
| **ID 89 / X14** (Physical iOS/Android devices & screen reader AT) | `PASS` (headless Chromium desktop/tablet/mobile) / `UNVERIFIED` (physical devices & AT) | Container has Chromium only; no physical iOS/Android/VoiceOver/NVDA hardware | QA / Engineering |
| **ID 91, 92** (GitHub Actions CI rerun of public/signed-in & static preview jobs) | `PASS` (local reproduction 100%) / `UNVERIFIED` (CI run) | Requires GitHub Actions execution on reconciled branch | ChatGPT |
| **ID 93, 94, 96, 97** (Pre-release off-GitHub Git backup + fsck, authorized merge/deploy, live URL/SHA check incl. locale-aware Transactions & skipped recipient/report checks, canonical Library master update) | `UNVERIFIED` | Gemini must not touch GitHub/production; respect current disabled Main protection decision | ChatGPT |
| **ID 95** (Full 1,560 account/view/locale/device cells + 300 profile cases matrix) | `UNVERIFIED` (partial cell coverage reconciled) | Targeted representative cells verified across User1, User2, User30, real-auth, EN/BN, 320–1920; full 1,560-cell exhaustive run not executed locally | ChatGPT / QA |
| **ID 63 / CNP08 / DC09–10** (Potentially unused npm packages in `package.json`) | `ENGINEERING` | `package.json` / `package-lock.json` frozen for Gemini; evaluate `@google/genai`, `express`, `dotenv` for browser SPA | ChatGPT |
| **External integrations** (`X02` official Gift Tax settlement, `X09` real e-Return SSO/API, `X10` authoritative Demand/Refund source, `X12` hosted integrity, Node `24.21.0` CI parity vs local `v22.23.5`) | `UNVERIFIED` (external contract) | Hosted backend / NBR authority / CI runner Node pin | ChatGPT / Engineering |
