# SOHOJKOR TAXPAYER V1 — REV17 MASTER EXECUTION DOSSIER

- **Date**: 10 December 2026
- **Authority**: `SOHOJKOR TAXPAYER V1 — GEMINI MANDATORY UX/UI TRANSFORMATION AND CORRECTIVE CLOSURE MASTER — REV17`
- **Owner Scope**: Gemini frontend (React/HTML/CSS/pure display adapters + compatible frontend tests)
- **Runtime Disclosure**:
  - Actual execution runtime: `Node v22.23.5` (`.node-version` pins `24.21.0`; preserved unmodified; CI Node 24.21.0 parity is **UNVERIFIED** locally).
  - `npm run lint` runs `tsc --noEmit` (TypeScript compiler check only, not ESLint/React Hooks plugin).
  - Local headless Chromium E2E and mocked Supabase routes do **NOT** constitute hosted Auth, SQL, Edge, Office, CI, or LIVE production proof.
- **Manifest Integrity (`docs/evidence/phase1/phase1-audit.mjs verify`)**:
  - `baselineTreeSha256` (immutable ZIP12/Rev10.5 reconstructed baseline): `1bd7743bfcd16e4fcd4a676f548ddcf37ed761e5250f151e199d2840ec5c6fc3`
  - `finalTreeSha256` === `liveTreeSha256`: `b3fe10569c22d6be57e6a843de4f12fcded871602aeba23670a21566caeb7730` (`1,188` source files, `394` frozen files checked, preserving concurrent allocation-jurisdiction engineering snapshot)
  - Audit Gates: `allPassed: true`, `d0: true`, `g04: true`, `hygiene: true`, `negativeTamperSelfTest: true`
  - Public & Dist Hygiene: `0` leaks in `public/` or `dist/`; `2` preserved fixture HTMLs in `public/`.

---

## 1. Mandatory Product Outcomes (P01–P10) Dispositions

| Outcome | Summary | Status | Evidence Reference |
| --- | --- | --- | --- |
| **P01** | Logged-in desktop & mobile workspace (floating four-block rail, approved NBR/Sohojkor branding, Pay tax only in approved nav, mobile header/dock/More, safe-area clearance) | **LOCAL VERIFIED (Visual pixel sign-off UNVERIFIED pending recovered visual reference)** | `logs/10a-e2e-rev14-rev15-desktop.txt`, `logs/10b-e2e-rev14-rev15-mobile375.txt`, `logs/11c-e2e-reference-and-modal-parity.txt`, `screenshots/03-user1-overview-desktop-1280.png`, `screenshots/10-user1-overview-mobile-375.png` |
| **P02** | Taxpayer presentation uniformity across User1, User2–30, and authenticated accounts while preserving distinct data providers & permissions | **LOCAL VERIFIED (Hosted real Auth/SQL UNVERIFIED)** | `logs/09a-e2e-disconnected-and-bento.txt`, `logs/09b-e2e-dashboard-unified-and-correction.txt`, `logs/10a-e2e-rev14-rev15-desktop.txt`, `workspace-views-and-cell-reconciliation-rev17.json`, `screenshots/12-user2-overview-desktop-1280.png` |
| **P03** | Unified `TaxpayerPageShell` architecture adopted across all 13 P2 signed-in views (`TaxpayerPageStructure.tsx`) | **PASS (Frontend Local)** | `src/components/layout/TaxpayerPageStructure.tsx`, `workspace-views-and-cell-reconciliation-rev17.json`, `screenshots/03-user1-overview-desktop-1280.png`, `screenshots/04-user1-transactions-desktop-1280.png` |
| **P04** | Unified table system (`14px/400 #F3F5F8` header, `16px/400` white rows, `4px` padding/radius, `0px 2px` separate spacing, no vertical borders, right-aligned Taka, `>=44px` controls, labeled mobile cards) | **PASS (Frontend Local)** | `table-computed-measurements-rev17.json`, `logs/10a-e2e-rev14-rev15-desktop.txt`, `logs/10b-e2e-rev14-rev15-mobile375.txt`, `screenshots/04-user1-transactions-desktop-1280.png`, `screenshots/05-user1-transactions-mobile-375.png` |
| **P05** | Unified modal system + Batch A mobile transaction detail sheet fix (`min(85dvh, var(--taxpay-modal-max-height-sheet))` -> `690.2px` at `375x812` & `612px` at `320x720`, both `0.85 * vh < 0.87 * vh`) + all 46 modal denominator mapped | **PASS (Frontend Local)** | `logs/07-e2e-screenshot-ux-repair.txt`, `mod-instance-state-mapping-rev17.json`, `screenshots/06-mobile-tx-detail-sheet-375.png`, `screenshots/07-mobile-tx-detail-sheet-320.png` |
| **P06** | Shared `<TaxpayerIdentityCard>` primitive (`src/components/ui/TaxpayerIdentityCard.tsx`) adopted in Gift Tax (`GiftTaxEntryModal.tsx`) & Travel Tax (`TravelTax.tsx`) with typed slots preserving existing classes/handlers/validation | **PASS (Frontend Local)** | `src/components/ui/TaxpayerIdentityCard.tsx`, `logs/11a-e2e-gift-tax.txt` (15/15 PASS), `logs/11b-e2e-travel-tax.txt` (35/35 PASS) |
| **P07** | Dashboard & legacy cleanup: removed standalone `ReceivedPaymentNoticeRegister context="dashboard"` from all 3 dashboard branches (`User1DemoExperience`, `PreviewDashboardBento`, `TaxpayerDashboard`) while keeping exclusive full register in `Activity > Received payments` | **PASS (Frontend Local)** | `frozen-file-diff-proof-rev17.json`, `logs/09a-e2e-disconnected-and-bento.txt`, `logs/09b-e2e-dashboard-unified-and-correction.txt`, `screenshots/03-user1-overview-desktop-1280.png`, `screenshots/11-user1-received-payments-desktop-1280.png`, `screenshots/12-user2-overview-desktop-1280.png` |
| **P08** | Tax correction frontend (3 groups, 10 ordinary fields, source-bound TIN/circle, ambiguity `Not recorded`, EN/BN, Cancel/recovery, separate report path) | **LOCAL VERIFIED (Hosted SQL/API/Office sync UNVERIFIED — ChatGPT handoff)** | `logs/09b-e2e-dashboard-unified-and-correction.txt` (`priority01-correction-modal-contract.spec.ts` 5/5 PASS), `logs/10a-e2e-rev14-rev15-desktop.txt`, `screenshots/09-public-report-desktop-1280.png` |
| **P09** | Public Home2 & unified public header/footer (Payment activity + Tax ledger + Payment certificates inside Payment history card; removed white floating slider capsule; unified empty-center right-aligned header & Home2 footer across User guide/Report/Glossary; production gating of preview account dropdown/hint in `TaxpayerLoginDialog`) | **LOCAL VERIFIED (Exact unrecovered Home2 concept image & hosted LIVE DOM UNVERIFIED)** | `logs/04-production-boundary.txt` (8/8 PASS), `logs/08a-e2e-public-home2.txt` (30/30 PASS), `logs/08b-e2e-mobile-public-shell.txt` (26/26 PASS), `logs/08c-e2e-group03.txt` (6/6 PASS), `logs/08d-e2e-nav-integrity.txt` (16/16 PASS), `screenshots/01-home2-desktop-1280.png`, `screenshots/02-public-user-guide-desktop-1280.png`, `screenshots/08-public-footer-desktop-1280.png`, `screenshots/09-public-report-desktop-1280.png` |
| **P10** | Evidence package, refreshed translation inventory, verified clean source ZIP archive & ChatGPT handoff (no LIVE or 100% visual sign-off claim) | **COMPLETE (Frontend Handoff Ready; GitHub/CI/SQL/Backup/Release owned by ChatGPT)** | `docs/evidence/rev17_final/WHAT_IS_DONE.md`, `docs/evidence/rev17_final/RESUME_FROM_HERE.md`, `logs/06-phase1-audit.txt`, `logs/13-zip-verification.txt`, `sohojkor-v1-rev17-clean-source.zip.sha256`, `rev17-translation-inventory.xlsx`, `rev17-changed-translations.csv` |

---

## 2. Post-Final-Edit Verification Commands & Raw Log Summary

| Log File (`docs/evidence/rev17_final/logs/`) | Command Scope | Raw Result |
| --- | --- | --- |
| `01-lint.txt` | `npm run lint` (`tsc --noEmit`) | **PASS** (0 errors) |
| `02-domain-tests.txt` | `npm run test:domain` | **PASS** (`885` passed, `0` failed, `0` skipped) |
| `03-ghpages-build.txt` | `NODE_ENV=production GITHUB_PAGES=true ... npm run build` (exact `pages.yml` publishable env) | **PASS** (`/nbr-taxpay/assets/` emitted) |
| `04-production-boundary.txt` | `GITHUB_PAGES=true npx playwright test -c playwright.production.config.ts --workers=1` | **PASS** (`8/8` passed: desktop + mobile) |
| `05-prod-build-and-budget.txt` | `node scripts/ci/check-public-startup-budget.mjs` + ordinary `NODE_ENV=production npm run build` | **PASS** (`JS 185.6 KiB, CSS 57.8 KiB, 6 preloads`) |
| `06-phase1-audit.txt` | `node docs/evidence/phase1/phase1-audit.mjs freeze final && verify` | **PASS** (`allPassed: true`, `d0/g04/hygiene/negativeTamperSelfTest: true`) |
| `07-e2e-screenshot-ux-repair.txt` | `VITE_SUPABASE_DISABLED=true npx playwright test tests/e2e/screenshot-ux-repair.spec.ts --workers=1` | **PASS** (`21` passed, `9` viewport-skipped, `0` failed; Batch A `320` & `375` PASS) |
| `08a-e2e-public-home2.txt` | `public-homepage-redesign.spec.ts --project=desktop-1280` | **PASS** (`30/30` passed) |
| `08b-e2e-mobile-public-shell.txt` | `mobile-public-shell-parity.spec.ts` (all 3 projects) | **PASS** (`26` passed, `1` desktop-skipped) |
| `08c-e2e-group03.txt` | `group03-single-homepage-acceptance.spec.ts --project=desktop-1280` | **PASS** (`6/6` passed) |
| `08d-e2e-nav-integrity.txt` | `navigation-integrity.spec.ts --project=desktop-1280` | **PASS** (`16` passed, `2` mobile-skipped) |
| `08e-e2e-account-login.txt` | `taxpayer-account-center.spec.ts` + `taxpayer-login-popup.spec.ts` (`desktop-1280`) | **PASS** (`12` passed, `4` mobile-skipped) |
| `09a-e2e-disconnected-and-bento.txt` | `disconnected-recipient-dashboard-activity.spec.ts` + `dashboard-bento-layout-regression.spec.ts` (`desktop-1280`) | **PASS** (`7/7` passed) |
| `09b-e2e-dashboard-unified-and-correction.txt` | `dashboard-unified-preview.spec.ts` + `priority01-correction-modal-contract.spec.ts` (`desktop-1280`, mocked Edge URL) | **PASS** (`12/12` passed) |
| `10a-e2e-rev14-rev15-desktop.txt` | `rev14-unified-tables-dock-and-modals` + `rev15-authenticated-states` + `rev15-residual-acceptance` (`desktop-1280`, `https://nbr-taxpay-test.invalid`) | **PASS** (`13` passed, `3` mobile-skipped) |
| `10b-e2e-rev14-rev15-mobile375.txt` | `rev14-unified-tables-dock-and-modals` + `rev15-residual-acceptance` (`mobile-375`) | **PASS** (`5` passed, `5` desktop-skipped) |
| `11a-e2e-gift-tax.txt` | `gift-tax-entry.spec.ts` (`desktop-1280`, post-concurrent-snapshot) | **PASS** (`15` passed, `1` auth-only skipped) |
| `11b-e2e-travel-tax.txt` | `travel-tax-2026-journeys.spec.ts` (`desktop-1280`) | **PASS** (`35` passed, `3` mobile/bn skipped) |
| `11c-e2e-reference-and-modal-parity.txt` | `taxpayer-reference-design.spec.ts` + `taxpay-modal-reference-parity.spec.ts` (`desktop-1280`) | **PASS** (`21` passed, `2` mobile-skipped) |
| `12a-e2e-concurrent-correction-report.txt` | `priority01-correction-modal-contract.spec.ts` + `preview-recipient-report.spec.ts` (`desktop-1280`, post-concurrent-snapshot) | **PASS** (`5` passed, `2` local-supabase-only skipped) |
| `12b-e2e-concurrent-brand-and-report.txt` | `amar-kor-brand.spec.ts` + `preview-recipient-report.spec.ts` (`desktop-1280`, post-concurrent-snapshot) | **PASS** (`4` passed, `2` local-supabase-only skipped) |
| `12c-e2e-concurrent-other-tax-mocked.txt` | `other-tax-batch-v11.spec.ts` (`F-039`, reversible confirmation, walk-in self payer; `desktop-1280`, post-concurrent-snapshot) | **PASS** (`10/10` passed) |
| `13-zip-verification.txt` | Clean source archive `/tmp/sohojkor-v1-rev17-clean-source.zip` build, CRC test, extract-to-temp, per-file SHA-256 parity, extracted `phase1-audit.mjs verify`, external `.sha256` | **PASS** (0 nested ZIPs, 0 mismatches, extracted `allPassed: true`) |

---

## 3. Mandatory 97-Item Execution Register (IDs 01–97 Individual Dispositions)

| ID | Action | Consumer / Path | Result | Owner & Evidence / Constraint |
| --- | --- | --- | --- | --- |
| 01 | Verify/Fix | `CitizenNavigation.tsx`, `taxpayer-sobaike-parity.css`, `TaxpayerPageStructure.tsx` | **UNVERIFIED (Visual Sign-Off)** | Gemini (layout & rail verified locally in `03-user1-overview-desktop-1280.png`, `11c`; exact pixel sign-off awaits recovered approved visual reference; V3 is directional only) |
| 02 | Verify | `CitizenNavigation.tsx`, `taxpay-taxpayer-reference.css` | **PASS (Local)** | Gemini (`10b`, `08b`; physical iOS/Android safe-area hardware UNVERIFIED) |
| 03 | Verify | `src/index.css` (frozen), `taxpayer-sobaike-parity.css` | **PASS (Local)** | Gemini (`06-phase1-audit.txt` D0=true, `11c`) |
| 04 | Verify | `CitizenNavigation.tsx` | **PASS (Local)** | Gemini (`11c`, `03-user1-overview-desktop-1280.png`) |
| 05 | Verify | `CitizenNavigation.tsx` | **PASS (Local)** | Gemini (`08d`, `11c`) |
| 06 | Verify | `CitizenNavigation.tsx`, `Beneficiaries.tsx` | **PASS (Local)** | Gemini (`08d`, `10a`, `07`) |
| 07 | Fix/Verify | `TaxpayerPageStructure.tsx`, `TaxpayerDashboard.tsx` (unified `max-w-7xl` from `max-w-[1510px]`) | **PASS (Local)** | Gemini (`frozen-file-diff-proof-rev17.json`, `03-user1-overview-desktop-1280.png`, `04-user1-transactions-desktop-1280.png`) |
| 08 | Verify | `TaxpayerLoginDialog.tsx`, `User1DemoExperience.tsx`, `PreviewDashboardBento.tsx` | **PASS (Local)** | Gemini (`04-production-boundary.txt`, `09a`, `09b`; truthful simulation/financial uncertainty disclosures preserved) |
| 09 | Fix/Verify | `User1DemoExperience.tsx`, `PreviewDashboardBento.tsx`, `TaxpayerDashboard.tsx` | **PASS (Local; Hosted Auth UNVERIFIED)** | Gemini (`09a`, `09b`, `10a`, `workspace-views-and-cell-reconciliation-rev17.json`) |
| 10 | Fix/Verify | Same 3 dashboard branches + `TaxpayerPageShell` | **PASS (Local; Hosted SQL UNVERIFIED)** | Gemini (`09a`, `09b`, `10a`) |
| 11 | Fix/Verify | `PaymentHistory.tsx`, `TaxLedger.tsx`, `CertificatesView.tsx`, `DemoPaymentActivity.tsx` | **PASS (Local)** | Gemini (`10a`, `10b`) |
| 12 | Verify | All 13 P2 consumers | **PASS (Local Mocked; Hosted UNVERIFIED)** | Gemini (`09b`, `10a`) |
| 13 | Fix/Verify | Removed `ReceivedPaymentNoticeRegister context="dashboard"` from `User1DemoExperience.tsx`, `PreviewDashboardBento.tsx`, `TaxpayerDashboard.tsx` | **PASS (Local)** | Gemini (`09a-e2e-disconnected-and-bento.txt`, `frozen-file-diff-proof-rev17.json`, `03-user1-overview-desktop-1280.png`: `dashboardNoticeRegisterCount: 0`) |
| 14 | Verify | `User1DemoExperience.tsx` & `PaymentHistory.tsx` (`context="activity"`) | **PASS (Local)** | Gemini (`09a`, `10a`) |
| 15 | Verify | `disconnected-recipient-dashboard-activity.spec.ts`, `dashboard-unified-preview.spec.ts` | **PASS (Local; Hosted SQL UNVERIFIED)** | Gemini (`09a`, `09b`; real SQL isolation ChatGPT-owned) |
| 16 | Fix/Verify | Added & adopted `TaxpayerPageShell` in `TaxpayerPageStructure.tsx` across all 13 P2 views | **PASS (Local)** | Gemini (`workspace-views-and-cell-reconciliation-rev17.json`) |
| 17 | Verify | `User1DemoExperience.tsx`, `PaymentHistory.tsx` | **PASS (Local)** | Gemini (`08d`, `10a`, `04-user1-transactions-desktop-1280.png`) |
| 18 | Verify | `TaxPayTransactionGrid.tsx`, `TaxPayDataTable.tsx` | **PASS (Local)** | Gemini (`10a`, `04-user1-transactions-desktop-1280.png`) |
| 19 | Fix/Verify | `TaxpayerPageShell` + cards across all 13 P2 views | **PASS (Local)** | Gemini (`10a`, `03-user1-overview-desktop-1280.png`) |
| 20 | Fix/Verify | Removed duplicate dashboard registers & redundant wrapper widths | **PASS (Local)** | Gemini (`frozen-file-diff-proof-rev17.json`, `09a`) |
| 21 | Verify | `User1DemoExperience.tsx`, `PaymentHistory.tsx` (standalone registers); `DemoPaymentActivity.tsx` preserved for simulation contract tests | **PASS (Local)** | Gemini (`07`, `09b`, `10a`; note `DemoPaymentActivity.tsx` keeps simulation `New payment` required by `simulation-receipt-safety`/`citizen-navigation`) |
| 22 | Verify | `TaxPayDataTable.tsx`, `TaxPayTransactionGrid.tsx` | **PASS (Local)** | Gemini (`10a`, `table-computed-measurements-rev17.json`) |
| 23 | Verify | `taxpay-unified-table.css` | **PASS (Local)** | Gemini (`thFontSize: 14px`, `thFontWeight: 400`, `table-computed-measurements-rev17.json`) |
| 24 | Verify | `taxpay-unified-table.css` | **PASS (Local)** | Gemini (`tdFontSize: 16px`, `tdFontWeight: 400`, `table-computed-measurements-rev17.json`) |
| 25 | Verify | `taxpay-unified-table.css` | **PASS (Local)** | Gemini (`thBg: rgb(243,245,248)`, `trBg: rgb(255,255,255)`) |
| 26 | Verify | `taxpay-unified-table.css` | **PASS (Local)** | Gemini (`padding: 4px`, `radius: 4px`, `border-spacing: 0px 2px`) |
| 27 | Verify | `taxpay-unified-table.css` | **PASS (Local)** | Gemini (`borderLeft/Right: 0px`, content-driven wrapping) |
| 28 | Verify | `TaxPayTransactionGrid.tsx`, `TaxPayDataTable.tsx` | **PASS (Local)** | Gemini (`10a`, `04-user1-transactions-desktop-1280.png`) |
| 29 | Verify | Populated registers in `rev14`/`rev15-authenticated-states` | **PASS (Local)** | Gemini (`10a`, `10b`) |
| 30 | Verify | `taxpay-unified-table.css` + all populated registers | **PASS (Local)** | Gemini (`amountAlignments: ["right"]`, `table-computed-measurements-rev17.json`) |
| 31 | Verify | Status pill styles & domain mapping | **PASS (Local)** | Gemini (`02-domain-tests.txt`, `04-user1-transactions-desktop-1280.png`) |
| 32 | Verify | Desktop `1280x900` populated tables | **PASS (Local)** | Gemini (`overflow: 0`, `10a`) |
| 33 | Verify | Mobile `375x812` & `320x720` labeled cards | **PASS (Local)** | Gemini (`05-user1-transactions-mobile-375.png`, `10b`) |
| 34 | Fix/Verify | `mod-instance-state-mapping-rev17.json` (46 = 45 active + 1 retired + 5 independent + 1 Office) | **PASS (Local)** | Gemini (`mod-instance-state-mapping-rev17.json`) |
| 35 | Verify | 7 retired dead files preserved including `ParallelTaxpayerDraftDialog.tsx` | **PASS (Local)** | Gemini (`06-phase1-audit.txt`) |
| 36 | Verify | `TaxPayModal.tsx` (frozen) + all 34 consumers | **PASS (Local)** | Gemini (`10a`, `11c`) |
| 37 | Verify | `taxpay-modal-system.css` (frozen; 10 active + 1 reserved 1140px + 440/520 alert exceptions) | **PASS (Local)** | Gemini (`02-domain-tests.txt`, `10a`) |
| 38 | Verify | `PaymentWizard.tsx`, `GiftTaxEntryModal.tsx`, `TravelTax.tsx` | **PASS (Local)** | Gemini (`11a`, `11b`, `11c`) |
| 39 | Verify | 649/650/651 sheet boundary across consumers | **PASS (Local)** | Gemini (`09b`, `10a`) |
| 40 | Verify | Mobile bottom sheet geometry & keyboard/Escape | **PASS (Local; Physical iOS/Android UNVERIFIED)** | Gemini (`07`, `10a`, `10b`) |
| 41 | Fix/Verify | `src/styles/taxpay-taxpayer-reference.css:1220` (`max-height: min(85dvh, var(--taxpay-modal-max-height-sheet))`) | **PASS (Local)** | Gemini (`07-e2e-screenshot-ux-repair.txt` PASS on `mobile-320` 612px & `mobile-375` 690.2px; `screenshots/06`, `07`) |
| 42 | Verify | Single `.taxpay-modal__body` scroll owner (`overflowY: auto`) | **PASS (Local)** | Gemini (`07`, `10a`, `table-computed-measurements-rev17.json`) |
| 43 | Verify | Fixed header/footer reachability at short heights | **PASS (Local)** | Gemini (`10a`, `10b`, `11b`) |
| 44 | Verify | Cancel/Back/Close & nested WalkIn/Draft exit confirmations | **PASS (Local)** | Gemini (`10a`, `11a`, `11b`) |
| 45 | Verify | Focus trap/restore, Escape LIFO, inert background | **PASS (Local; Physical AT UNVERIFIED)** | Gemini (`02-domain-tests.txt`, `08b`, `10a`) |
| 46 | Fix/Verify | Created `src/components/ui/TaxpayerIdentityCard.tsx` | **PASS (Local)** | Gemini (`01-lint.txt`, `11a`, `11b`) |
| 47 | Fix/Verify | Adopted `<TaxpayerIdentityCard>` in `GiftTaxEntryModal.tsx` & `TravelTax.tsx` | **PASS (Local)** | Gemini (`11a-e2e-gift-tax.txt` 15/15 PASS, `11b-e2e-travel-tax.txt` 35/35 PASS) |
| 48 | Verify | `GiftTaxEntryModal.tsx`, `TravelTax.tsx`, `PaymentWizard.tsx` | **PASS (Local)** | Gemini (`11a`, `11b`) |
| 49 | Verify | `Beneficiaries.tsx` (max 5, tags, lists) | **PASS (Local)** | Gemini (`10a`, `02-domain-tests.txt`) |
| 50 | Verify | Form validation & labels across Payment/Gift/Travel/Corrections | **PASS (Local)** | Gemini (`09b`, `11a`, `11b`) |
| 51 | Verify | Shared search/filter controls in Activity/Ledger/Beneficiaries | **PASS (Local)** | Gemini (`07`, `10a`) |
| 52 | Verify | AY/date range selectors & timezone handling | **PASS (Local)** | Gemini (`02-domain-tests.txt`, `09a`, `11b`) |
| 53 | Verify | Approved button hierarchy & touch targets (`>=44px`) | **PASS (Local)** | Gemini (`10a`, `10b`, `11c`) |
| 54 | Verify | Frequent payment head accessible dark tooltip (`#111827`) | **PASS (Local)** | Gemini (`02-domain-tests.txt`, `06-phase1-audit.txt`) |
| 55 | Verify | Status tags & relationship chips | **PASS (Local)** | Gemini (`04-user1-transactions-desktop-1280.png`, `10a`) |
| 56 | Verify | Reusable cards, banners, pagination; CMS providers untouched | **PASS (Local)** | Gemini (`08a`, `10a`) |
| 57 | Verify | Consumer migration before retirement; zero forced folder moves | **PASS (Local)** | Gemini (`06-phase1-audit.txt`) |
| 58 | Verify | CNP01–08 & DC01–10 preserved | **PASS (Local)** | Gemini (`06-phase1-audit.txt`) |
| 59 | Verify | 32 routes + 10 compatibility Office aliases redirect cleanly to Home2 | **PASS (Local)** | Gemini (`08c-e2e-group03.txt` 6/6 PASS, `08d-e2e-nav-integrity.txt` 16/16 PASS) |
| 60 | Fix/Verify | Consolidated dashboard/workspace shell presentation via `TaxpayerPageShell` | **PASS (Local)** | Gemini (`frozen-file-diff-proof-rev17.json`, `workspace-views-and-cell-reconciliation-rev17.json`) |
| 61 | Fix/Verify | Targeted CSS fixes in `taxpay-taxpayer-reference.css`, `taxpay-citizen.css`, `home2/slider2.css` (no global `!important` stack) | **PASS (Local)** | Gemini (`06-phase1-audit.txt`, `07`, `08a`, `08b`) |
| 62 | Verify | `tsc --noEmit` + removed unused imports in modified dashboards | **PASS (Local)** | Gemini (`01-lint.txt`) |
| 63 | Verify | Package/lockfiles frozen & untouched (engineering-owned) | **PASS (Local; Dependency audit ChatGPT-owned)** | Gemini (`frozen-file-diff-proof-rev17.json`) |
| 64 | Verify | 7 verified deletions preserved intact | **PASS (Local)** | Gemini (`06-phase1-audit.txt`) |
| 65 | Verify | `priority01-correction-modal-contract.spec.ts` | **PASS (Local)** | Gemini (`09b-e2e-dashboard-unified-and-correction.txt` 5/5 PASS) |
| 66 | Verify | 10-field 3-group ordinary correction contract in `CorrectionRequests` & `CorrectionInquiries` | **PASS (Local Mocked; Hosted SQL UNVERIFIED)** | Gemini (`09b`, `10a`) |
| 67 | Verify | Validation, `Not recorded`, Cancel/recovery EN/BN | **PASS (Local)** | Gemini (`09b`) |
| 68 | Verify | Attribution helper (13 domain cases), ambiguity, privacy, retry | **PASS (Local)** | Gemini (`02-domain-tests.txt`, `09b`) |
| 69 | Handoff | Hosted Taxpayer/API/SQL/Office correction sync & readback | **UNVERIFIED (ChatGPT Handoff)** | ChatGPT / Engineering (cannot execute hosted Supabase/Office live sync from sandbox) |
| 70 | Handoff | Reconcile PR `#1223` conflicts/CI against refreshed Main | **UNVERIFIED (ChatGPT Handoff)** | ChatGPT / Engineering (no `.git`/GitHub access in container) |
| 71 | Fix/Verify | Compact Home2 direction implemented for independent items (`IDs 73/74/76`) | **UNVERIFIED (Exact Supplied Home2 Concept Image Unrecovered)** | Gemini (`08a`, `screenshots/01-home2-desktop-1280.png`; exact unrecovered concept image details marked UNVERIFIED) |
| 72 | Verify | Existing CMS banner slider & assets preserved | **PASS (Local)** | Gemini (`08a`, `06-phase1-audit.txt`) |
| 73 | Fix/Verify | Added **Payment activity**, **Tax ledger**, **Payment certificates** inside Payment history card (`src/components/screens/home2/i18n.ts` EN & BN) | **PASS (Local)** | Gemini (`08a-e2e-public-home2.txt` 30/30 PASS, `screenshots/01-home2-desktop-1280.png`) |
| 74 | Fix/Verify | Removed floating white capsule from `.home2-slider2__controls` (`src/components/screens/home2/slider2.css`), kept subtle accessible controls + mobile swipe | **PASS (Local)** | Gemini (`08a`, `screenshots/01-home2-desktop-1280.png`) |
| 75 | Verify | Mobile touch/swipe & responsive Home2 banner | **PASS (Local)** | Gemini (`08a`, `08b`) |
| 76 | Fix/Verify | Unified `PublicHomeHeader.tsx` (removed center nav, fixed desktop flex right-alignment in `taxpay-citizen.css`) & `CitizenFooter.tsx` (unified Home2 links + `glossary`) | **PASS (Local)** | Gemini (`08b`, `08c`, `08d`, `screenshots/02-public-user-guide-desktop-1280.png`, `screenshots/08-public-footer-desktop-1280.png`) |
| 77 | Verify | User guide & Report presentation & destinations | **PASS (Local)** | Gemini (`08a`, `08d`, `screenshots/02`) |
| 78 | Verify | CMS Save/Publish-only refresh (no polling/transport changes) | **PASS (Local)** | Gemini (`06-phase1-audit.txt` frozen services/CMS untouched) |
| 79 | Fix/Verify | Gated preview account dropdown & recovery password hint in `TaxpayerLoginDialog.tsx` (`!import.meta.env.PROD \|\| import.meta.env.VITE_SUPABASE_DISABLED === 'true'`) | **PASS (Local Prod Build; Hosted LIVE DOM UNVERIFIED)** | Gemini (`04-production-boundary.txt` 8/8 PASS; hosted LIVE check ChatGPT-owned) |
| 80 | Verify | EN/BN translation parity, Bangla numerals & refreshed translation inventory (`3,017` pairs + `14` Rev17 changed pairs) | **PASS (Local; Client linguistic sign-off UNVERIFIED)** | Gemini (`rev17-translation-inventory.xlsx`, `rev17-changed-translations.csv`, `02-domain-tests.txt`, `08a`, `08c`, `09a`, `09b`, `10a`, `11a`, `11b`) |
| 81 | Fix/Verify | Fixed `logout` -> `log out` / `Logout` -> `Log out` verbs in `GiftTaxEntryModal.tsx` & `TaxpayerLoginDialog.tsx` | **PASS (Local)** | Gemini (`08e`, `11a`, `frozen-file-diff-proof-rev17.json`) |
| 82 | Verify | Assessment year terminology preserved | **PASS (Local)** | Gemini (`02-domain-tests.txt`, `09a`, `10a`) |
| 83 | Verify | Shared 12-hour AM/PM formatting & ledger AY->Date->Time ordering | **PASS (Local)** | Gemini (`02-domain-tests.txt`, `10a`) |
| 84 | Verify | First/last-2 name masking (short names & Bengali graphemes, no title/ARIA leak) | **PASS (Local)** | Gemini (`02-domain-tests.txt`, `09b`) |
| 85 | Verify | Signed-in direct service entry, signed-out/expired/loading states | **PASS (Local)** | Gemini (`08d`, `08e`, `10a`) |
| 86 | Verify | Lawful guest continuation preserved; no rejected walk-in controls added | **PASS (Local)** | Gemini (`08b`, `11a`, `11b`) |
| 87 | Verify | Always-visible `By payment service` & `Payment relationships` cards (no `details/summary` collapse) | **PASS (Local)** | Gemini (`09b`, `03-user1-overview-desktop-1280.png`) |
| 88 | Verify | Certificate, receipt, payment & recovery journeys | **PASS (Local)** | Gemini (`08c`, `08d`, `10a`, `11a`, `11b`) |
| 89 | Verify | Automated keyboard/focus/responsive/state acceptance | **PASS (Local; Physical AT/iOS/Android UNVERIFIED)** | Gemini (`07`, `08b`, `08c`, `10a`, `10b`, `11c`) |
| 90 | Handoff | Reconcile PRs `#1223/#1224/#1226` against refreshed Main | **UNVERIFIED (ChatGPT Handoff)** | ChatGPT / Engineering |
| 91 | Fix/Verify | Fixed mobile `320`/`375` transaction detail sheet height regression (prior job `148440491820`) | **PASS (Local; Live GitHub CI Rerun UNVERIFIED)** | Gemini fix verified locally in `07-e2e-screenshot-ux-repair.txt`; ChatGPT reruns CI |
| 92 | Handoff | Static preview workflow failure (prior job `148450031730`) & candidate base-path verification | **LOCAL GH-PAGES BUILD PASS; CI RUN UNVERIFIED** | Gemini proved `GITHUB_PAGES=true npm run build` emits `/nbr-taxpay/assets/` (`03-ghpages-build.txt`, `05-prod-build-and-budget.txt`); ChatGPT executes CI |
| 93 | Handoff | Production branch protection & release gates | **UNVERIFIED (ChatGPT Handoff)** | ChatGPT / Engineering |
| 94 | Handoff | Independent off-GitHub pre-release Git/source backup, SHA-256 & restore/fsck | **UNVERIFIED (ChatGPT Handoff)** | ChatGPT / Engineering |
| 95 | Reconcile | Reconcile `30x13x2x2 = 1,560` planned cells + 300 profile checks | **PARTIAL / RECONCILED HONESTLY (Hosted/Full Matrix UNVERIFIED)** | `workspace-views-and-cell-reconciliation-rev17.json` |
| 96 | Handoff | Authorized merge, CI, publish, served URL/SHA & hosted behavior | **UNVERIFIED (ChatGPT Handoff)** | ChatGPT / Engineering |
| 97 | Handoff | Update canonical Library master with final evidence & continuation | **UNVERIFIED (ChatGPT Handoff)** | ChatGPT / Engineering (supplied via `WHAT_IS_DONE.md` & `RESUME_FROM_HERE.md`) |

---

## 4. X01–X14 Clarification Crosswalk

| ID | Requirement Summary | Status | Evidence / Handoff |
| --- | --- | --- | --- |
| **X01** | Compact final preview (Name then TIN; Circle/Range/Zone grouped; no Through/On Behalf) | **PASS (Local)** | `02-domain-tests.txt`, `11a`, `11b` |
| **X02** | Gift Tax single donor/donee, stage-1 relationship, exemption/role/zero-positive flow, shared `TaxpayerIdentityCard`, modal width parity | **PASS (Local; Official channel/settlement external)** | `11a-e2e-gift-tax.txt` (15/15 PASS) |
| **X03** | Travel Tax destination/rates/medical manual verification, shared `TaxpayerIdentityCard`, fixed preview scrolling | **PASS (Local)** | `11b-e2e-travel-tax.txt` (35/35 PASS), `07` |
| **X04** | Combined payment / recipient allocation / recovery | **PASS (Local; Hosted SQL UNVERIFIED)** | `02-domain-tests.txt`, `09a`, `09b` |
| **X05** | 450 Unicode code-point remarks without truncating history | **PASS (Local)** | `02-domain-tests.txt` (`challanRemarks.test.ts`) |
| **X06** | No obsolete reference input; source taxpayer type; Sec. labels | **PASS (Local)** | `02-domain-tests.txt`, `11c` |
| **X07** | Exact 24-field ordered taxpayer profile (`UnifiedTaxpayerProfilePage`) | **PASS (Local)** | `10a-e2e-rev14-rev15-desktop.txt` |
| **X08** | Notifications & certificates | **PASS (Local; Hosted SQL UNVERIFIED)** | `10a`, `09a` |
| **X09** | e-Return TIN/password + forgot redirect + notice (real SSO/API external) | **LOCAL UI PASS; REAL SSO/API UNVERIFIED** | `04-production-boundary.txt`, `08e` |
| **X10** | Demand/Refund notices reference authorized source only | **PASS (Local)** | `02-domain-tests.txt`, `07` |
| **X11** | Translation inventory & EN/BN parity | **LOCAL EN/BN PASS (Client linguistic sign-off UNVERIFIED)** | Refreshed `rev17-translation-inventory.xlsx` (`3,017` pairs) + `rev17-changed-translations.csv` (`14` Rev17 pairs, `PENDING_CLIENT_REVIEW`); updated `home2/i18n.ts`, `CitizenFooter.tsx`, `GiftTaxEntryModal.tsx`, `TaxpayerLoginDialog.tsx` |
| **X12** | Integrity (frozen files, D0 palette, tamper tests, no public/dist leaks) | **PASS** | `06-phase1-audit.txt` (`allPassed: true`) |
| **X13** | Cross-account refresh & reconciliation | **PASS (Local; Hosted SQL UNVERIFIED)** | `08e`, `09a`, `09b`, `10a` |
| **X14** | Accessibility (keyboard, focus trap, Escape LIFO, >=44px targets, skip links) | **PASS (Local Chromium; Physical AT UNVERIFIED)** | `08b`, `08c`, `10a`, `10b`, `11c` |

---

## 5. Fresh Post-Final-Edit Browser Screenshots (`docs/evidence/rev17_final/screenshots/`)

1. `01-home2-desktop-1280.png` — Public Home2 (`1280x900`): subtle hero slider controls (no white capsule) & updated Payment history card (`Payment activity`, `Tax ledger`, `Payment certificates`).
2. `02-public-user-guide-desktop-1280.png` — Public User guide (`1280x900`): unified empty-center header with flush-right `বাংলা` + `Log in ->` matching Home2.
3. `03-user1-overview-desktop-1280.png` — Signed-in User1 Overview (`1280x900`): floating four-block rail, `TaxpayerPageShell`, `dashboardNoticeRegisterCount === 0`, always-visible `Payment relationships` + `Top beneficiaries`.
4. `04-user1-transactions-desktop-1280.png` — Signed-in User1 Transactions (`1280x900`): populated unified table (`14px/400 #F3F5F8` header, `16px/400` white rows, `4px` padding/radius, `0px 2px` spacing, right-aligned Taka, `0px` overflow).
5. `05-user1-transactions-mobile-375.png` — Signed-in User1 Transactions (`375x812`): labeled mobile cards, desktop table hidden, bottom dock clear, `0px` overflow.
6. `06-mobile-tx-detail-sheet-375.png` — Mobile Transaction Detail Sheet (`375x812`): `690.2px` height (`0.85 * vh < 0.87 * vh`), internal scroll, visible close button.
7. `07-mobile-tx-detail-sheet-320.png` — Mobile Transaction Detail Sheet (`320x720`): `612px` height (`0.85 * vh < 0.87 * vh`), zero horizontal clipping.
8. `08-public-footer-desktop-1280.png` — Public User guide footer (`1280x900`): unified Home2 footer links (`Payment status & details`, `Payment records & corrections`, `Security & support`, `Report`, `NBR publications`).
9. `09-public-report-desktop-1280.png` — Public Report (`/?action=incident`, `1280x900`): unified empty-center right-aligned header matching Home2, `Report a problem` form, `0px` horizontal overflow.
10. `10-user1-overview-mobile-375.png` — Signed-in User1 Overview (`375x812`): unified mobile header, 5-cell bottom dock, `dashboardNoticeRegisterCount === 0`, `0px` overflow.
11. `11-user1-received-payments-desktop-1280.png` — Signed-in User1 `Activity > Received payments` (`1280x900`): `TaxpayerPageShell` (`hasPageShell === true`) hosting the exclusive full `ReceivedPaymentNoticeRegister` (`context="activity"`), `0px` overflow.
12. `12-user2-overview-desktop-1280.png` — Non-User1 account (`user2` / `Meghna Trading Ltd.`) Overview (`1280x900`): equivalent unified `TaxpayerPageShell` dashboard, `dashboardNoticeRegisterCount === 0`, honest unavailable/retry state, `0px` overflow.
