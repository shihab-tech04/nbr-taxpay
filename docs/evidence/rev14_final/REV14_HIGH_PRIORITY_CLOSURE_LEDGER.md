# SOHOJKOR TAXPAYER V1 — REV14 HIGH-PRIORITY COMPLETE CLOSURE LEDGER

- **Governing Brief**: `Sohojkor_V1_Gemini_High_Priority_Complete_Closure_Master_Rev14.txt` (09 Dec 2026) + binding `Sohojkor_V1_Frozen_Requirements_Reference_A-D.txt`
- **Scope**: **Frontend ONLY** (`Taxpayer V1`). Frozen backend/services/contracts/data/config/workflows/tokens preserved unmodified. Office UI (`src/components/office-ui/*`, `src/styles/office-*.css`), Citizen V2, Nadia-owned work, and hosted LIVE production untouched.
- **Audit Gate (`docs/evidence/phase1/phase1-audit.mjs verify`)**: `allPassed: true` (`d0: true`, `g04: true`, `hygiene: true`, `negativeTamperSelfTest: true`)
  - **Baseline Tree SHA-256**: `1bd7743bfcd16e4fcd4a676f548ddcf37ed761e5250f151e199d2840ec5c6fc3`
  - **Final Tree SHA-256**: `5b2046537e164b9d6793e8e00ef7c988f8076c35391bced5369dd55b0bf2e5c7`

---

## 1. Executive Summary Across All 5 Priorities

| Priority | Title | Local Frontend Status | Key Proof & Changes |
| :--- | :--- | :--- | :--- |
| **Priority 1** | Tax Correction (`P1-20..30`, `RA1-01..12`) | **LOCAL VERIFIED (LOCKED & PRESERVED)** | Preserved `src/utils/correctionAttribution.ts`; `tests/e2e/priority01-correction-modal-contract.spec.ts` **9 passed / 1 project-gated skip** (`logs/07-p1-correction-regression.txt`). Typed 10-field `CorrectionInquiries.tsx` backend parity remains ChatGPT backend handoff. |
| **Priority 2** | Logged-In View 100% (`P2-01..13`, `P2-G01..10`) | **LOCAL VERIFIED** | Closed `P2-13` PRIVATE `PaymentServicesPage` EN/BN; proved measured `--taxpay-mobile-dock-clearance` (`paddingBottom >= dockHeight + 20px`) across EN, wrapped BN, `320px`, and `<=450px` (`logs/04-rev14-tables-dock-modals.txt` + `screenshots/mobile-375-bn-dock-clearance.png`); verified P2-05 (`TaxJourney`), P2-07 (`EventBasedTaxLedger` vertical AY/Date/Time), P2-08/09 (`CertificatesView`), P2-10 (`NotificationsView`), and linked workspace/beneficiary states (`logs/05a`, `05b`, `05b-pkg05-full-enabled`, `05c`). |
| **Priority 3** | Unified Modals 100% (`MOD01-12` / `P3-10..20`) | **LOCAL VERIFIED (3 REAL CSS BUGS FIXED)** | Reconciled registry from `46` (`Rev10.5`) -> **`45` active reachable `<TaxPayModal>` instances across 34 consumer files** (`mod-instance-register-rev14.json`). Fixed 3 real CSS defects caught on `320px`/`650px` boundary (`taxpay-service-choice.css` close/back `40px -> 44px`, `taxpay-taxpayer-reference.css` `700px/16px -> 650px/18px`, `taxpay-citizen.css` `1rem/90dvh -> 18px/var(--taxpay-modal-max-height-sheet)`). Verified 649/650/651 + `320x568` + `375x600` across 6 distinct consumers + all uncovered MOD10 specs (`logs/06a-mod10-receipt-walkin.txt`, `logs/06a-mod10-login-popup.txt`, `logs/06b1-mod10-travel-parity.txt`, `logs/06b2-mod10-gift-resume.txt`). |
| **Priority 4** | Unified Tables 100% (`P1-C`, `P1-G04`) | **LOCAL VERIFIED (TABLE CONSISTENCY FIXED)** | Fixed `NotificationsView.tsx` (`text-sm -> text-base` `16px` body cells + explicit right-aligned `amount`), `AuthenticatedDashboardPosition.tsx` (removed conflicting `border-b` on `<tr>`), and `Beneficiaries.tsx` (removed conflicting row `bg-white`/`border-t` overrides on unified table). Enforced exact computed CSS across Activity, Tax Ledger, Beneficiaries, and Notifications on desktop `1280px` & labeled mobile cards (`375px`/`320px`, `logs/04-rev14-tables-dock-modals.txt`). |
| **Priority 5** | Dead Code & Pages 100% | **COMPLETE (7 FILES REMOVED)** | BFS reachability scan (`385` `src/` files: `322` reachable, `63` unreachable) proved **7 zero-import dead frontend files**; deleted all 7, cleaned 7 test inventories cleanly, and enforced `RETIRED_DEAD_FILES` CI guard (`tests/modalShellTokens.test.ts`). |

---

## 2. Priority 5 — Complete Zero-Import Unreachable & Removed Dead-Code Register

### Removed Frontend Files (7 Proven Dead Files)
1. `src/components/layout/Footer.tsx`
2. `src/components/screens/AuditTrail.tsx`
3. `src/components/screens/OfficerHome.tsx`
4. `src/components/screens/OfflineEvidence.tsx`
5. `src/components/screens/ParallelTaxpayerDraftDialog.tsx` *(also retired dead modal #46 & raw `<table>` elements)*
6. `src/components/screens/PaymentSearch.tsx`
7. `src/styles/taxpay-parallel-taxpayer-draft.css`

### Guarded / Retained Unreachable Categories (56 Remaining Files in BFS Scan — Do Not Delete)
- **8 Office UI files (out-of-scope)**: `src/components/office-ui/*`, `src/styles/office-*.css`
- **5 Frozen handoff modules**: `src/data/demoScenarioSeed.ts`, `src/data/previewBeneficiaryFixtures.ts`, `src/data/sampleTaxpayer.ts`, `src/services/demoStoryLedger.ts`, `src/services/recipientNotifications.ts`
- **41 Unreferenced branding/historical image assets**: `src/assets/*`, `src/components/screens/home2/assets/hero.webp`
- **2 Vendor docs**: third-party `LICENSE` / `README`

Also deleted leftover uploaded `public/assets/aistudio/` attachment directory (`public/` is 100% clean) and removed platform-generated `bun.lock`.

---

## 3. Real Code & CSS Defects Caught and Fixed in Rev14

| File | Defect Caught During Rev14 Verification | Exact Fix Applied | Proof |
| :--- | :--- | :--- | :--- |
| `src/styles/taxpay-service-choice.css:787-799` | Under `@media (max-width: 560px)`, `.taxpay-modal__close` and `.taxpay-modal__back` shrank to `40px × 40px` (`< 44px` MOD04 / WCAG touch target). | Bound `width` & `height` to `var(--taxpay-modal-close-size, 44px)`. | `logs/04-rev14-tables-dock-modals.txt` (`320x568` & `649px` `>= 44px`) |
| `src/styles/taxpay-taxpayer-reference.css:1099, 1202-1228` | `.taxpayer-transaction-detail` fired mobile bottom-sheet styles at `@media(max-width:700px)` instead of `650px`, applied `16px 16px 0 0` top radius, `padding: 0 0 2px`, and `40px` heading tracks at `440px`. | Aligned to `@media(max-width:650px)`, `var(--taxpay-modal-radius-sheet)` (`18px 18px 0 0`), `var(--taxpay-modal-max-height-sheet)`, `padding: 0`, and `44px` tracks. | `logs/04-rev14-tables-dock-modals.txt` + `screenshots/mobile-650-sheet-details.png` & `desktop-651-dialog-details.png` |
| `src/styles/taxpay-citizen.css:2944-2951` | `.beneficiary-workflow-modal` below `650px` used `1rem 1rem 0 0` (`16px`) top sheet radius and `max-height: 90dvh`. | Bound to `var(--taxpay-modal-radius-sheet)` (`18px 18px 0 0`) and `var(--taxpay-modal-max-height-sheet)`. | `logs/04-rev14-tables-dock-modals.txt` (`BeneficiaryAddModal @ 320/649/650`) |
| `src/components/screens/NotificationsView.tsx` | `TaxPayDataGrid` cells used `text-sm` (`14px`) instead of unified `16px` body scale; authenticated amount lacked explicit right align. | Upgraded primary cell text/amounts to `text-base` (`16px`) and right-aligned authenticated amount column. | `logs/04-rev14-tables-dock-modals.txt` (Notifications table contract) |
| `src/components/screens/AuthenticatedDashboardPosition.tsx` | `<tr>` inside `TaxPayUnifiedTable` carried conflicting `border-b border-taxpay-border`. | Removed conflicting row border class so unified card-row separation (`border-spacing: 0 2px`) applies cleanly. | `npm run build` + `logs/04-rev14-tables-dock-modals.txt` |
| `src/components/screens/Beneficiaries.tsx` | Import table rows had conflicting `bg-white` / `border-t` overrides on unified table rows. | Removed conflicting row utility overrides while preserving `taxpay-unified-table`. | `tests/unifiedTaxPayTables.test.ts` + `logs/04-rev14-tables-dock-modals.txt` |

---

## 4. Verification Summary & Skip Reconciliation Table

### Automated Checks Executed on Final Tree (`logs/`)
- `00-phase1-audit-verify.txt`: `phase1-audit.mjs verify` -> **`allPassed: true`** (`d0`, `g04`, `hygiene`, `negativeTamperSelfTest`)
- `01-domain-tests.txt`: `npm run test:domain` -> **859 / 859 passed, 0 failed, 0 skipped**
- `02-lint.txt`: `npm run lint` (`tsc --noEmit`) -> **exit 0**
- `03-build.txt`: `npm run build` -> **exit 0**
- `04-ghpages-build.txt`: `GITHUB_PAGES=true npm run build` -> **exit 0**
- `04-rev14-tables-dock-modals.txt`: `tests/e2e/rev14-unified-tables-dock-and-modals.spec.ts` -> **8 passed, 10 project-gated skips, 0 failed**
- `05a-p2-services-journey.txt`: `citizen-copy-cleanup` + `account-tax-journey-private` + `dashboard-v11-journey-month` -> **36 passed, 4 project-gated skips, 0 failed**
- `05b-p2-ledger-certs-notifs.txt`: `event-based-ledger-payment-history` + `package05-notifications-certificates-footers` + `taxpay-notification-register-ux` -> **38 passed, 16 feature/project skips, 0 failed**
- `05b-pkg05-full-enabled.txt`: `package05-notifications-certificates-footers.spec.ts` (`VITE_RECIPIENT_NOTICE_FEED_ENABLED=true`) -> **16 passed, 0 skipped, 0 failed** *(closes all Package 05 flag-gated cases)*
- `05c-p2-beneficiaries-workspace.txt`: `beneficiaries-activity-parity` + `secure-workspace-correction-retry` -> **16 passed, 4 project-gated skips, 0 failed**
- `06a-mod10-receipt-walkin.txt`: `receipt-modal-unification` + `walkin-challan-document-modal` -> **12 passed, 0 skipped, 0 failed**
- `06a-mod10-login-popup.txt`: `taxpayer-login-popup` (`VITE_SUPABASE_DISABLED=true`) -> **14 passed, 4 project-gated skips, 0 failed**
- `06b1-mod10-travel-parity.txt`: `travel-receipt-modal-parity` -> **8 passed, 0 skipped, 0 failed**
- `06b2-mod10-gift-resume.txt`: `gift-tax-ui-parity` + `payment-login-resume` -> **18 passed, 0 skipped, 0 failed**
- `07-p1-correction-regression.txt`: `priority01-correction-modal-contract` -> **9 passed, 1 project-gated skip, 0 failed**

### Skip Reconciliation (Zero Unexplained Skips)
- Every `skipped` count above is strictly `test.skip(info.project.name !== ...)` project-deduplication across `mobile-320` / `mobile-375` / `desktop-1280` (so multi-viewport matrix tests run once per run without redundant triplets) EXCEPT the 12 env-gated `VITE_RECIPIENT_NOTICE_FEED_ENABLED !== 'true'` cases in `05b`, which were **separately executed 16/16 (`0 skipped`)** in `05b-pkg05-full-enabled.txt`.

---

## 5. Honest Explicit Handoffs (`UNVERIFIED` Outside Gemini Frontend Sandbox)
1. **ChatGPT Backend Handoff**: `CorrectionInquiries.tsx` authenticated typed 10-field parity (backend SQL schema/RPC contract in frozen files untouched by Gemini).
2. **Hosted Production / Live CI**: GitHub Actions (`Node 24.21.0`), GitHub Pages live deployment, and hosted Supabase live environment were not executed from this isolated sandbox.
3. **Physical Mobile Hardware & Design Sign-off**: Physical iOS/Android hardware touch/keyboard verification and Arif Sir's final design sign-off remain open outside headless Chromium.

---

## 6. WHAT IS DONE / RESUME FROM HERE
- **WHAT IS DONE**: Priorities 1 (regression-verified), 2 (P2-05/07/08/09/10/13 + measured dock clearance), 3 (reconciled 45 active modal instances across 34 consumers, 3 real CSS fixes, 649/650/651 + 320px + uncovered MOD10 specs green), 4 (unified table CSS fixes & EN/BN desktop + mobile verification), and 5 (7 dead files deleted & guarded), plus final dual builds, `phase1-audit.mjs verify`, clean source ZIP, and extracted parity check.
- **RESUME FROM HERE**: Integrate Rev14 clean source archive into Main/CI (`Node 24.21.0`), deploy ChatGPT's backend correction migration if applicable, verify LIVE smoke checks + physical device sweep, and request Arif Sir sign-off.
