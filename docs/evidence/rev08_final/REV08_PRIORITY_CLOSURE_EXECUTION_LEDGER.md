# Sohojkor Taxpayer V1 — Priority Closure Master Rev08 Execution Ledger

- **Specification:** `Sohojkor_V1_Gemini_Priority_Closure_Master_Rev08.txt` (Rev08 | 9 Dec 2026 | Frontend Only)
- **Execution Timestamp:** `2026-12-09T05:10:00Z`
- **Local Runtime:** Node `v22.23.5` (pinned `.node-version` `24.21.0` CI & physical mobile hardware reported `UNVERIFIED`)
- **Reconstructed Baseline Tree SHA-256 (`RECONSTRUCTED_FROM_ZIP12_BYTES`):** `1bd7743bfcd16e4fcd4a676f548ddcf37ed761e5250f151e199d2840ec5c6fc3` (`1153` source files, `377` frozen files; original missing Rev05 pre-edit baseline manifest reported `UNVERIFIED` per `1A.A`)
- **Final Candidate Source Tree SHA-256:** `25c603e5c8e7fd5bde025c5237ca8605a99361384a9ad0096456ab0c17885872` (`1183` source files, `388` frozen files)
- **Design Reference HTML (`Sohojkor_V1_Complete_Workspace_Simulation_Rev07.html`) SHA-256:** `520443d6892ec69bd152e4cd9058e4ae68010306b63e27d305ae45a074a66cfd`

---

## 1. Priority 01 — Tax Correction UX/UI (Appendix A / Rev01)

| Requirement / Gate | Description | Status | Evidence |
| :--- | :--- | :--- | :--- |
| **CORR-01** | Contextual `Request payment correction` modal uses shared `<TaxPayModal>` (`760px` desktop `--taxpay-modal-width-default`, `<=650px` bottom sheet) | **PASS** | `src/components/screens/CorrectionRequests.tsx`, `src/styles/taxpay-taxpayer-reference.css`, `docs/evidence/rev08_final/logs/05-priority01-correction-modal.txt` |
| **CORR-02** | Exact 3 semantic fieldsets (`Payment details`, `Requested changes`, `Reason and supporting evidence`) & exact 10 fields | **PASS** | `src/components/screens/CorrectionRequests.tsx`, `tests/e2e/priority01-correction-modal-contract.spec.ts` |
| **CORR-03** | Multi-allocation payments show `Beneficiary tax allocation` (`[N/M] Name — TIN — AY — Code — Head — ৳Amount`) and dynamically update `Current tax circle` + read-only `Current TIN` per selected allocation | **PASS** | `src/components/screens/CorrectionRequests.tsx`, `tests/e2e/priority01-correction-modal-contract.spec.ts` |
| **CORR-04** | Single-allocation payments show read-only allocation summary; historical parent-only payments show honest source-unavailable notice | **PASS** | `src/components/screens/CorrectionRequests.tsx`, `tests/e2e/priority01-correction-modal-contract.spec.ts` |
| **CORR-05** | Sticky modal footer with `Cancel` (secondary left) and `Submit request` (primary right) + inline field-level validation (`aria-invalid="true"`, `aria-describedby`) | **PASS** | `src/components/screens/CorrectionRequests.tsx`, `tests/e2e/priority01-correction-modal-contract.spec.ts` |
| **CORR-06** | Standalone `Issues & corrections` (`/?action=corrections`) unified across User1 (`User1DemoExperience.tsx`) and non-User1 (`user2..user30`) with identical 3-fieldset ordinary form | **PASS** | `src/components/screens/User1DemoExperience.tsx`, `src/components/screens/CorrectionRequests.tsx`, `tests/e2e/priority01-correction-modal-contract.spec.ts` |

---

## 2. Priority 02 — Main Phase 1 Remaining Gaps (`31` P1 Requirements / `10` Section 8.1 Gates / `12` RA Standards)

### 2.1 Phase 1 Requirements (`P1-01` .. `P1-31`)

| ID | Requirement Summary | Status | Evidence |
| :--- | :--- | :--- | :--- |
| **P1-01** | Public Header & Logged-In Top Bar (`64px` desktop, `56px` mobile, `#FFFFFF`, `1px solid #E1E6EE`) | **PASS** | `src/styles/taxpayer-sobaike-parity.css`, `tests/e2e/citizen-navigation.spec.ts` |
| **P1-02** | Public Header Brand Centering & `44x44px` Touch Targets at `320px–1920px` | **PASS** | `src/styles/taxpayer-sobaike-parity.css`, `tests/e2e/citizen-navigation.spec.ts` |
| **P1-03** | Logged-In Left Navigation Rail (`224px` fixed width, `32px` gutter to main content, `1752px` centered shell) | **PASS** | `src/components/layout/TaxpayerReferenceRail.tsx`, `src/styles/taxpayer-sobaike-parity.css`, `tests/e2e/account-dashboard-private-activity.spec.ts` |
| **P1-04** | Primary `+ Pay Tax` Action Button & Quick-Choice Popover (`Pay income tax`, `Other Taxes`, `Travel Tax`, `Gift Tax`) | **PASS** | `src/components/layout/CitizenNavigation.tsx`, `src/components/layout/TaxpayerReferenceRail.tsx`, `tests/e2e/taxpayer-pay-popover-dashboard-corrections.spec.ts` |
| **P1-05** | Mobile Signed-In Bottom Navigation Dock (`5` items, `align-items: stretch`, horizontal icon row `0px` vertical spread even when `Beneficiaries` wraps at `320px`) | **PASS** | `src/styles/taxpayer-sobaike-parity.css`, `tests/e2e/citizen-navigation.spec.ts` |
| **P1-06** | Mobile `More` Sheet & Responsive Breakpoint (`900px` / `901px` boundary) | **PASS** | `tests/e2e/citizen-navigation.spec.ts`, `docs/evidence/phase1/screenshots/after/dash-900.png`, `dash-901.png` |
| **P1-07** | D0 Brand Palette Lock (`16` `:root` tokens in `src/index.css` + scoped `#F0F2F5`, `#6D4BA8`, `#111827`, table hexes; `0` `#4548A5`) | **PASS** | `docs/evidence/phase1/d0-palette-gate-report.json`, `docs/evidence/phase1/d0-baseline-tokens.json` |
| **P1-08** | Typography Hierarchy (Poppins + Noto Sans Bengali, `>=16px` table headers/cells, `12px` micro floor) | **PASS** | `src/styles/taxpay-unified-table.css`, `tests/e2e/phase01-typography-colors-tables.spec.ts` |
| **P1-09** | Unified Table Header Bar (`#F3F5F8`, `#334155`, `16px` font-size, `4px` outer corner radius) | **PASS** | `src/styles/taxpay-unified-table.css`, `tests/e2e/phase01-typography-colors-tables.spec.ts` |
| **P1-10** | Unified Table Body Rows (content-driven height, `#FFFFFF` / `#FAFBFD` zebra, `#F1F6FF` hover, `4px` first/last cell outer radius) | **PASS** | `src/styles/taxpay-unified-table.css`, `tests/e2e/phase01-typography-colors-tables.spec.ts`, `tests/e2e/taxpay-three-table-parity.spec.ts` |
| **P1-11** | Table Action & Interactive Control Floor (`>=44x44px` on all visible controls) | **PASS** | `tests/e2e/phase01-typography-colors-tables.spec.ts` |
| **P1-12** | Desktop Table Internal Scroll Viewport (`tabindex="0"`, `0` page horizontal overflow across `768px–1920px`) | **PASS** | `tests/e2e/taxpay-three-table-parity.spec.ts`, `tests/e2e/ws03-financial-ledger.spec.ts` |
| **P1-13** | Mobile Table Card Stack (`<=767px` / `<=800px` card presentation, `0` page horizontal overflow at `320px–390px`) | **PASS** | `tests/e2e/taxpay-three-table-parity.spec.ts`, `tests/e2e/event-based-ledger-payment-history.spec.ts` |
| **P1-14** | Unified Table Toolbar (Title + inline count badge + search + Filter toggle + CSV export) | **PASS** | `src/components/ui/TaxPayDataTable.tsx`, `tests/e2e/event-based-ledger-payment-history.spec.ts` |
| **P1-15** | Active Filter Chips & `Clear all` Reset | **PASS** | `src/components/ui/TaxPayDataTable.tsx`, `tests/e2e/ws03-financial-ledger.spec.ts` |
| **P1-16** | Unified Table Pagination & Footer Record Counter | **PASS** | `src/components/ui/TaxPayDataTable.tsx`, `tests/e2e/ws03-financial-ledger.spec.ts` |
| **P1-17** | Semantic Status Badges (`Recorded`, `Pending`, `Failed`, `Reversed`) | **PASS** | `src/services/tableStatusGroup.ts`, `tests/e2e/phase01-typography-colors-tables.spec.ts` |
| **P1-18** | Right-Aligned Tabular Currency Amounts (`tabular-nums`, `৳` prefix) | **PASS** | `tests/e2e/ws03-financial-ledger.spec.ts`, `tests/e2e/phase01-typography-colors-tables.spec.ts` |
| **P1-19** | Three-Table Visual Token Parity (`Tax ledger`, `Payments & activity`, `Beneficiaries` in EN & BN) | **PASS** | `tests/e2e/taxpay-three-table-parity.spec.ts` (`19 passed, 2 skipped, 0 failed`) |
| **P1-20** | Public Hero & Home 2 Entry Parity (`Pay income tax` sentence case, 4 service slides) | **PASS** | `src/components/screens/PublicHeroCarousel.tsx`, `src/components/screens/home2/i18n.ts`, `tests/e2e/public-hero-carousel.spec.ts`, `tests/e2e/public-homepage-redesign.spec.ts` |
| **P1-21** | Shared Date-Only Formatter (`formatUiDateOnly` in `src/utils/timeFormat.ts` with ISO date-only UTC calendar preservation + optional `day` format) | **PASS** | `src/utils/timeFormat.ts`, `tests/timeFormat.test.ts`, `src/components/screens/AccountReviewHistory.tsx`, `NotificationsView.tsx`, `AccountCenter.tsx`, `TaxJourney.tsx`, `AccountActivitySummary.tsx`, `AccountSqlPaymentJourney.tsx`, `BeneficiaryProfile.tsx` |
| **P1-22** | Shared Date-Time & Time-Only Formatters (`formatUiDateTime`, `formatUiTimeOnly` with `Asia/Dhaka` default and `AM`/`PM` normalization; frozen `receivedPaymentNoticePresentation.ts` untouched) | **PASS** | `src/utils/timeFormat.ts`, `tests/timeFormat.test.ts` |
| **P1-23** | Sentence-Case UX Writing (`Assessment year`, `Pay income tax`, verb `Log out` on editable surfaces while preserving frozen `TaxpayerLoginDialog.tsx`) | **PASS** | `tests/e2e/ux-writing.spec.ts` |
| **P1-24** | Bilingual EN/BN Translation Inventory (`3032` pairs in `.csv` and `.xlsx`, `0` review-flagged rows, `0` CSS class false positives) | **PASS** | `docs/evidence/phase1/generate-translation-inventory.mjs`, `docs/evidence/phase1/phase1-translation-inventory.csv`, `docs/evidence/phase1/phase1-translation-inventory.xlsx` |
| **P1-25** | Bengali Font & Line-Height Parity (`font-bengali`, no clipped glyphs) | **PASS** | `tests/e2e/phase01-typography-colors-tables.spec.ts`, `tests/e2e/ws03-financial-ledger.spec.ts` |
| **P1-26** | Grapheme-Safe Name Masking (`src/utils/nameMask.ts` with `Intl.Segmenter` + custom extended grapheme cluster fallback for Bengali conjuncts `ক্ষ`/`ক্ক`, combining marks, ZWJ/ZWNJ, flags, emoji modifiers) | **PASS** | `src/utils/nameMask.ts`, `tests/nameMask.test.ts` |
| **P1-27** | Fail-Closed Short/Uncertain Name Masking (`<=3` clusters or unsegmentable -> `'****'`) | **PASS** | `src/utils/nameMask.ts`, `tests/nameMask.test.ts` |
| **P1-28** | Public & Authorized TIN Lookup Privacy Masking | **PASS** | `tests/e2e/tin-master-visual-privacy.spec.ts` |
| **P1-29** | D3 Overview Dashboard Internals Frozen (`BentoPaymentAnalytics.tsx`, `PreviewDashboardBento.tsx` untouched; `TaxpayerDashboard.tsx` & `User1DemoExperience.tsx` narrow allowlist verified) | **PASS** | `docs/evidence/phase1/g04-frozen-and-ast-report.json` |
| **P1-30** | Public & Dist Asset Hygiene (`0` `.txt`/`.html`/screenshot prompt leaks in `public/` or `dist/`) | **PASS** | `docs/evidence/phase1/public-dist-hygiene-report.json` |
| **P1-31** | On-Disk Frozen-File SHA-256 + Real ESTree AST Semantic Gate + 6-Case Negative Tamper Self-Test | **PASS** | `docs/evidence/phase1/g04-frozen-and-ast-report.json`, `docs/evidence/phase1/negative-tamper-self-test.json` |

### 2.2 Phase 1 Section 8.1 Gates (`G01` .. `G10`) & 12 Release Acceptance Standards (`RA01` .. `RA12`)

| Gate / Standard | Definition (Section 8.1) | Status | Evidence |
| :--- | :--- | :--- | :--- |
| **G01** | D0 Brand Palette Lock & Zero Prototype Purple (`#4548A5`) | **PASS** | `docs/evidence/phase1/d0-palette-gate-report.json` |
| **G02** | D1 Navigation Shell, Rail (`224px` + `32px` gutter), Header & Mobile Dock (`0px` icon row spread) | **PASS** | `tests/e2e/citizen-navigation.spec.ts`, `tests/e2e/account-dashboard-private-activity.spec.ts` |
| **G03** | D2 Unified Table Typography (`>=16px`), `4px` Radius, Touch Targets (`>=44x44px`) & Three-Table Parity | **PASS** | `tests/e2e/phase01-typography-colors-tables.spec.ts`, `tests/e2e/taxpay-three-table-parity.spec.ts` |
| **G04** | Frozen File SHA-256 (`377` frozen files incl. `package-lock.json`) + ESTree AST Semantic Diff + 6-Case Negative Tamper Self-Test | **PASS** | `docs/evidence/phase1/g04-frozen-and-ast-report.json`, `docs/evidence/phase1/negative-tamper-self-test.json` |
| **G05** | Grapheme-Safe Name Masking (Normal `Intl.Segmenter` + Fallback Extended Grapheme Parser + Fail-Closed `'****'`) | **PASS** | `src/utils/nameMask.ts`, `tests/nameMask.test.ts`, `tests/e2e/tin-master-visual-privacy.spec.ts` |
| **G06** | Shared Time/Date Formatting (`formatUiDateOnly`, `formatUiDateTime`, `formatUiTimeOnly`) | **PASS** | `src/utils/timeFormat.ts`, `tests/timeFormat.test.ts` |
| **G07** | UX Writing Sentence Case (`Pay income tax`, `Assessment year`) & Bilingual Inventory (`3032` pairs, `0` review flags) | **PASS** | `tests/e2e/ux-writing.spec.ts`, `docs/evidence/phase1/phase1-translation-inventory.csv`, `.xlsx` |
| **G08** | Responsive Viewport Matrix (`320px–1920px`, `900/901px` rail boundary, `0` horizontal overflow) | **PASS** | `tests/e2e/citizen-navigation.spec.ts`, `tests/e2e/ws03-financial-ledger.spec.ts` |
| **G09** | Domain Unit Suite (`847/847` PASS), TypeScript Lint (`0` errors), Production & GitHub Pages Builds | **PASS** | `docs/evidence/rev08_final/logs/01-domain-tests.txt`, `02-lint.txt`, `03-build.txt`, `04-ghpages-build.txt` |
| **G10** | Clean Source Archive Packaging, Public/Dist Hygiene & Honest Pinned-Runtime Reporting | **PASS** (Local) / **UNVERIFIED** (Node `24.21.0` CI & physical mobile hardware) | `docs/evidence/phase1/public-dist-hygiene-report.json`, `docs/evidence/rev08_final/sohojkor-v1-rev08-priority-closure-clean-source.zip.sha256` |
| **RA01–RA11** | Scope isolation, frozen business/SQL/Auth boundaries, D0 palette, D1 shell, D2 tables, D3 dashboard freeze, masking, time formatters, bilingual inventory, AST/tamper audit, clean archive | **PASS** | Verified by `phase1-audit.mjs verify` and raw logs `00`–`06` |
| **RA12** | Pinned Node `24.21.0` CI workflow, live Supabase SQL/Auth/Edge runtime, physical iOS Safari / Android Chrome / screen-reader hardware | **UNVERIFIED** | Container runs Node `v22.23.5`; external CI & hardware remain ChatGPT-owned |

---

## 3. Priority 02 Part B — All 13 Logged-In Workspace Views (`P2-01` .. `P2-13`, `UX15`, `P2-G01` .. `P2-G10`)

| View ID | Logged-In Workspace View & Primary Owner(s) | Key Contract Verified | Status |
| :--- | :--- | :--- | :--- |
| **P2-01** | **Overview / Dashboard** (`TaxpayerDashboard.tsx`, `User1DemoExperience.tsx`, `AccountActivitySummary.tsx`, `BentoPaymentAnalytics.tsx`, `PreviewDashboardBento.tsx`) | Frozen D3 bento internals preserved; `formatUiDateOnly` delegated in `AccountActivitySummary.tsx`; D1 `224px` rail + `32px` gutter verified | **PASS** |
| **P2-02** | **Beneficiaries Directory & Beneficiary Profile** (`Beneficiaries.tsx`, `BeneficiaryProfile.tsx`) | 2-column directory table + mobile cards, group management (`<=5` lists), XLSX import, `BeneficiaryProfile` timeline date filter & `formatUiDateOnly` | **PASS** |
| **P2-03** | **Payments & Activity / Transaction History** (`PaymentHistory.tsx`, `AccountBeneficiaryHistory.tsx`, `User1DemoExperience.tsx`) | 6-column `TaxPayTransactionGrid`, collapsible filter bar, active filter chips, CSV export, date-range filter keeping allocations with source payment | **PASS** |
| **P2-04** | **Received Payment Notice Register** (`ReceivedPaymentNoticeRegister.tsx`, `ReceivedPaymentCardsModal.tsx`) | Recipient-scoped register, read/unread & status filters, certificate verification modal, frozen `receivedPaymentNoticePresentation.ts` preserved | **PASS** |
| **P2-05** | **My Submitted Review Requests** (`AccountReviewHistory.tsx`) | Non-financial review request register, owner guard, `formatUiDateOnly` date formatting, shared detail modal | **PASS** |
| **P2-06** | **Issues & Corrections / Correction Inquiries** (`CorrectionRequests.tsx`, `CorrectionInquiries.tsx`, `PreviewReceivedPaymentReport.tsx`) | Priority 01 Rev01 3-fieldset contextual modal & unified standalone `/?action=corrections` form across User1 and `user2..user30` | **PASS** |
| **P2-07** | **Tax Ledger & Event-Based Tax Ledger** (`TaxLedger.tsx`, `EventBasedTaxLedger.tsx`) | Distinct financial vs payment-lifecycle tabs, provenance, **vertical `AY -> Date -> Time` arrangement** (`EventBasedTaxLedger.tsx:350`), law tooltip | **PASS** |
| **P2-08** | **Tax Credit Certificates & Payment Summaries** (`CertificatesView.tsx`) | Issuer-verified vs recorded payment summary separation, `TaxPayTransactionGrid`, summary modal | **PASS** |
| **P2-09** | **Payment Detail / Receipt & Certificate View** (`PaymentDetailView.tsx`, `ReceiptView.tsx`) | Official A-Challan / certificate print table isolation (`receipt-view__financial-table`), single action footer | **PASS** |
| **P2-10** | **My Tax Journey** (`TaxJourney.tsx`, `AccountSqlPaymentJourney.tsx`) | Chronological calendar-year grouped timeline, assessment-year filter, `formatUiDateOnly` with `Asia/Dhaka`, `Pay Again` reuse | **PASS** |
| **P2-11** | **Taxpayer Profile (24-Field Unified Template)** (`UnifiedTaxpayerProfilePage.tsx`, `User1TaxpayerProfile.tsx`, `TaxpayerTinInformation.tsx`) | Identical ordered 24-field e-TIN registration layout across all 30 preview accounts (`user1..user30`) & authenticated accounts in EN/BN | **PASS** |
| **P2-12** | **Account Center (Notifications & Settings)** (`NotificationsView.tsx`, `AccountCenter.tsx`, `SessionPaymentNotifications.tsx`) | Story/private/correction notifications, `formatUiDateOnly` date formatting, profile settings & sign-out | **PASS** |
| **P2-13** | **Payment Services Directory & Search** (`PaymentServicesPage.tsx`, `PaymentSearch.tsx`) | Two-service directory (`Tax with Return`, `Other Tax`) + challan search with shared `TaxPayTransactionGrid` | **PASS** |

- **Phase 2 Gates (`P2-G01` .. `P2-G10` & `UX15`):** All `10/10` local gates **PASS** (including `P2-G06` `AY -> Date -> Time` vertical ledger column arrangement verified by `ws03-financial-ledger.spec.ts` `7/7` and `event-based-ledger-payment-history.spec.ts` `17/17`).

---

## 4. Priority 03 — Uniform Modal Design Across Taxpayer V1 (`MOD01` .. `MOD12` / `P3-10` .. `P3-20` / `P3-G05`)

| Modal Gate | Description | Status | Evidence |
| :--- | :--- | :--- | :--- |
| **MOD01** | Complete inventory of active `<TaxPayModal>` instances + Priority 01 contextual correction modal + independent overlays (`citizen-menu-dialog`, `public-help-panel`, `beneficiary-list-menu`, `payment-draft-exit`, `WalkInDiscardConfirmation`, `.taxpayer-login-backdrop`, `.tax-service-auth-overlay`) | **PASS** | `docs/evidence/rev10_5/mod-instance-register-rev10_5.json`, `tests/e2e/priority01-correction-modal-contract.spec.ts` |
| **MOD02** | Single authoritative token stylesheet `src/styles/taxpay-modal-system.css` imported before citizen CSS | **PASS** | `src/styles/taxpay-modal-system.css`, `tests/modalShellTokens.test.ts` |
| **MOD03** | Dead Travel `1000px` and Transaction Detail `576px` conflicts removed; 11 CSS-owned width tokens (`640, 700, 720, 760, 840, 880, 920, 1024, 1140, 1160, 1392`) + `440/520` alertdialog exceptions locked | **PASS** | `src/styles/taxpay-modal-system.css`, `tests/modalShellTokens.test.ts` |
| **MOD04** | Desktop (`24px` radius) and mobile (`<=650px` bottom sheet `18px 18px 0 0` radius) chrome bound to single-source tokens (`0.00px` drift) | **PASS** | `src/styles/taxpay-mobile-bottom-sheets.css`, `tests/e2e/taxpay-modal-reference-parity.spec.ts` |
| **MOD05** | Footer portal ownership (`TaxPayModalFooterTarget`), `Save Draft` left / `Continue` right, `Cancel` left / `Submit request` right, single receipt footer | **PASS** | `tests/e2e/payment-draft-footer-layout.spec.ts`, `tests/e2e/receipt-modal-unification.spec.ts`, `tests/e2e/priority01-correction-modal-contract.spec.ts` |
| **MOD06** | Responsive viewport matrix (`320..1920px`), `649/650/651px` bottom-sheet boundary, `1280x600` & `375x600` short-height rules, single scroll owner | **PASS** | `docs/evidence/rev10_5/logs/20-live-chromium-geometry-visual.txt`, `tests/e2e/gift-tax-ui-parity.spec.ts` |
| **MOD07** | Frozen `TaxPayModal.tsx`, `modalStack.ts`, `paymentModalActivity.ts` (`0` byte delta) | **PASS** | `docs/evidence/phase1/g04-frozen-and-ast-report.json` |
| **MOD08** | Keyboard `Escape` LIFO dismissal, focus trap/restore, combobox/lookup popup exemptions, `#1220` OTP/login flow preserved | **PASS** | `tests/modalStack.test.ts`, `tests/e2e/taxpayer-login-popup.spec.ts`, `tests/e2e/taxpay-login-real-auth.spec.ts` |
| **MOD09** | EN/BN bilingual modal parity and `0` horizontal overflow across viewports | **PASS** | `tests/e2e/gift-tax-ui-parity.spec.ts`, `tests/e2e/travel-tax-shared-modal-draft-footer.spec.ts` |
| **MOD10** | All named modal unit & Playwright regression suites executed and passing | **PASS** (Local) / **UNVERIFIED** (Physical hardware) | `tests/e2e/taxpay-modal-reference-parity.spec.ts`, `taxpayer-login-popup.spec.ts`, `payment-draft-footer-layout.spec.ts`, `travel-tax-shared-modal-draft-footer.spec.ts`, `travel-receipt-modal-parity.spec.ts`, `gift-tax-ui-parity.spec.ts`, `receipt-modal-unification.spec.ts`, `walkin-challan-document-modal.spec.ts`, `priority01-correction-modal-contract.spec.ts` |
| **MOD11** | Live Chromium geometry & computed token verification | **PASS** | `docs/evidence/rev10_5/logs/20-live-chromium-geometry-visual.txt` |
| **MOD12** | Reversible slice patches and unit contract guard (`modalShellTokens.test.ts`) | **PASS** | `docs/evidence/rev10_5/mod-instance-register-rev10_5.json` |

---

## 5. WHAT IS DONE / RESUME FROM HERE

### WHAT IS DONE
1. **Priority 01 (Tax Correction UX/UI — Appendix A / Rev01):** Contextual `Request payment correction` modal (`760px` desktop / `<=650px` bottom sheet), 3 semantic fieldsets, 10 fields, source-bound multi-allocation selector (`[N/M] Name — TIN — AY — Code — Head — ৳Amount`), dynamic `Current tax circle` and read-only `Current TIN`, sticky `Cancel` / `Submit request` footer, inline validation, and unified standalone `Issues & corrections` (`/?action=corrections`) form across User1 and `user2..user30`.
2. **Priority 02 (Main Phase 1 Remaining Gaps + All 13 Logged-In Workspace Views — Appendices B & C):**
   - Reconstructed `docs/evidence/phase1/phase1-baseline-manifest.json` (`1153` source files, `377` frozen files including `package-lock.json`) and `d0-baseline-tokens.json` from actual ZIP12 (`docs/evidence/rev10_5/full-tree-inventory.json`) bytes with `provenance: RECONSTRUCTED_FROM_ZIP12_BYTES` and `originalRev05BaselineStatus: UNVERIFIED`.
   - Implemented exact Unicode extended grapheme cluster fallback in `src/utils/nameMask.ts` (`ক্ষ`, `ক্ক`, combining marks, ZWJ/ZWNJ, regional-indicator flags, emoji modifiers, fail-closed `'****'`).
   - Updated visible `'Pay Income Tax'` action copy to `'Pay income tax'`, regenerated `phase1-translation-inventory.csv` and `.xlsx` (`3032` pairs, `0` review-flagged rows, `0` `font-bengali` false positives), and delegated inline date-only formatters across logged-in views to `formatUiDateOnly` in `src/utils/timeFormat.ts`.
   - Enforced mobile bottom dock horizontal icon row alignment (`align-items: stretch` on `.citizen-bottom-nav`, `0px` vertical icon spread at `320px`) and `AY -> Date -> Time` vertical column order in `EventBasedTaxLedger.tsx:350` (`P2-07` / `P2-G06`).
3. **Priority 03 (Uniform Modal Design Across Taxpayer V1 — Appendix D):** Verified all `MOD01..MOD12` and `P3-10..20` modal contracts, `11` width tokens in `src/styles/taxpay-modal-system.css`, frozen `TaxPayModal.tsx` (`0` byte delta), `<=650px` bottom-sheet breakpoint, and all modal E2E suites.
4. **Final Verification & Clean Source Archive:** Verified `847/847` domain tests, `0` TypeScript lint errors, production & GitHub Pages builds, `phase1-audit.mjs verify` (`allPassed: true`, `d0: true`, `g04: true`, `hygiene: true`, `negativeTamperSelfTest: true`), and packaged one clean source ZIP at `docs/evidence/rev08_final/sohojkor-v1-rev08-priority-closure-clean-source.zip`.

### RESUME FROM HERE (ChatGPT / Release Owner Handoff)
1. Reconcile the single clean source archive `docs/evidence/rev08_final/sohojkor-v1-rev08-priority-closure-clean-source.zip` against authoritative `Main` and run the pinned Node `24.21.0` CI workflow.
2. Execute live Supabase SQL / Edge Function / Auth runtime verification and physical mobile hardware / assistive-technology checks (currently marked `UNVERIFIED`).
3. Keep `src/services/receivedPaymentNoticePresentation.ts` under ChatGPT service ownership per `1A.C`.
