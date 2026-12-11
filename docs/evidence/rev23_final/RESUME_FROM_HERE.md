# RESUME FROM HERE — ENGINEERING & RELEASE HANDOFF (REV23 FINAL)

Owner for next actions: **ChatGPT (Engineering, GitHub, CI, Recovery, Hosted Verification & Release)**  
Gemini frontend scope status: ZIP26 residual queues (**Q1** dead-code & package audit, **Q2** matched account/view & selected identity equivalence, **Q3** affected consumer & integrated local gate verification) are closed and evidenced in `docs/evidence/rev23_final/REV23_RESIDUAL_CLOSEOUT_DOSSIER.md`. All ZIP26 / Rev22 Lane A–E fixes remain intact.

## Exact Cumulative Candidate Basis for Reconciliation (Never Blind-Overwrite Main)
- **Locked Input Preserved**: ZIP26 / Rev22 (`1,190` source files, tree SHA-256 `f5e7ad694ac47cd2684501167216529ed03fceb46acb73b6924cd92421bfe855`).
- **Rev23 Candidate Tree**: `1,190` source files, tree SHA-256 `464133ea30d5f571eaec814a81427787b3e7a83a6efcdb71f29bbe350dabb91a` (`phase1-audit.mjs verify` `allPassed: true`).
- **Rev23 Delta From ZIP26 (`36` files — exact baseline, ZIP26, and Rev23 SHA-256 hashes in `frozen-file-diff-proof-rev23.json`)**:
  - `10` non-React unused-binding cleanups (`PublicHelpChat.tsx`, `AccountCenter.tsx`, `AccountReviewHistory.tsx`, `BentoPaymentAnalytics.tsx`, `DemoPaymentActivity.tsx`, `GiftTaxEntryModal.tsx`, `GuestPayment.tsx`, `NotificationsView.tsx`, `TravelTax.tsx`, `User1DemoExperience.tsx`)
  - `24` unused default `import React` removals (`CertificateBrandHeader.tsx`, `CertificateVerification.tsx`, `UnreconciledPaymentDetails.tsx`, `PublicHomeHeader.tsx`, `AccountBeneficiaryHistory.tsx`, `AccountRecentActivity.tsx`, `AccountSqlPaymentJourney.tsx`, `GiftTaxPaymentResult.tsx`, `GiftTaxRoleExemptionControls.tsx`, `GiftTaxSampleDocument.tsx`, `GiftTaxSlabBreakdown.tsx`, `OtherTaxTaxpayerList.tsx`, `PaymentServiceChoiceDialog.tsx`, `PreviewCorrectionNotifications.tsx`, `PreviewReceivedPaymentReport.tsx`, `PublicServiceModal.tsx`, `ReceivedPaymentNoticeRegister.tsx`, `RecoveredStoryHistory.tsx`, `SavedBeneficiaryPicker.tsx`, `TaxpayerFinancialKpi.tsx`, `UnifiedTaxpayerProfilePage.tsx`, `PaymentMethodSelector.tsx`, `PaymentRadioCard.tsx`, `SuggestedAmountInfo.tsx`)
  - `1` test migration (`tests/unifiedTaxPayTables.test.ts`)
  - `1` audit script update (`docs/evidence/phase1/phase1-audit.mjs` — added `docs/evidence/rev23_final` root & `BentoPaymentAnalytics.tsx` allowlist note)
- **Untouched frozen boundaries**: `TaxPayModal.tsx`, `taxpay-modal-system.css`, `src/index.css`, `package.json`, `package-lock.json`, `.node-version`, `.github/workflows/*`, `supabase/*`, `src/services/*`, `src/contracts/*`, `src/data/*`, `src/types/*`, `phase1-baseline-manifest.json`, Office UI, Nadia work, Citizen V2. (`AuthorizationRequestPopup.tsx` and `SharedReviewRequests.tsx` remain byte-identical to baseline under the G04 AST boundary.)

## Remaining UNVERIFIED / External-Owner Items (Exact IDs, Constraints & Next Owner)

| IDs / Scope | Current Evidence Status | Exact Constraint | Next Owner |
|---|---|---|---|
| **ID 63 / CNP08 / DC09–10** (Dependency pruning in `package.json` / `package-lock.json`) | `ENGINEERING_HANDOFF` | `package.json`/`package-lock.json` frozen for Gemini. Audit verified `html2canvas-pro` & `jspdf` active via dynamic imports; **`@google/genai`, `express`, `dotenv`, `motion`, `autoprefixer`, `@types/express`** have `0` static/dynamic/script references (`logs/01c-package-audit.json`) | ChatGPT |
| **ID 69** (Taxpayer/API/SQL/Office correction sync & hosted readback) | `UNVERIFIED` (hosted) | Requires live Supabase + Office Super Admin environment | ChatGPT / Engineering |
| **ID 70, 90** (PR reconciliation `#1223/#1224/#1226` vs refreshed Main & `OfficeSourceLoginSlider.tsx` TS6133) | `UNVERIFIED` | Requires GitHub repository refresh & PR reconciliation | ChatGPT |
| **ID 71** (Exact homepage visual concept sign-off) | `UNVERIFIED` (exact visual reference absent) | Exact original homepage mockup not supplied; functional/layout/typography verified against live code & approved specs | Client / Product Sign-off |
| **ID 78, 79** (Hosted CMS Save/Publish cutover & production DOM preview-ID gating) | `PASS` (local prod build 8/8) / `UNVERIFIED` (hosted URL) | Requires live GitHub Pages deployment & hosted DOM inspection | ChatGPT |
| **ID 80 / X11** (Arif Sir Bengali linguistic review of 14 prior changed pairs) | `UNVERIFIED` (client sign-off) | External human review required; `0` new copy changes in Rev23 | Arif Sir / Product |
| **ID 89 / X14** (Physical iOS/Android devices & screen reader AT) | `PASS` (headless Chromium desktop/tablet/mobile) / `UNVERIFIED` (physical devices & AT) | Container has Chromium only; no physical iOS/Android/VoiceOver/NVDA hardware | QA / Engineering |
| **ID 91, 92** (GitHub Actions CI rerun of public/signed-in & static preview jobs) | `PASS` (local reproduction 100%) / `UNVERIFIED` (CI run) | Requires GitHub Actions execution on reconciled branch | ChatGPT |
| **ID 93, 94, 96, 97** (Pre-release off-GitHub Git backup + fsck, authorized merge/deploy, live URL/SHA check, canonical Library master update) | `UNVERIFIED` | Gemini must not touch GitHub/production; respect current disabled Main protection decision | ChatGPT |
| **ID 95** (Full 1,560 account/view/locale/device cells + 300 historical profile cases matrix) | `UNVERIFIED` (targeted representative cells verified; `300` historical cases unverified without Office/hosted backend) | Matched User1/User2/Real-Auth EN/BN 1280/375 populated/empty & selected identities verified locally; full 1,560-cell exhaustive run not executed locally | ChatGPT / QA |
| **External integrations** (`X02` official Gift Tax settlement, `X09` real e-Return SSO/API, `X10` authoritative Demand/Refund source, `X12` hosted integrity, Node `24.21.0` CI parity vs local `v22.23.5`) | `UNVERIFIED` (external contract) | Hosted backend / NBR authority / CI runner Node pin | ChatGPT / Engineering |
