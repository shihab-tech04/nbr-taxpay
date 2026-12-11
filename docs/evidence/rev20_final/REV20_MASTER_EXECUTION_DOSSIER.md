# Sohojkor Taxpayer V1 — Rev20 Master Execution Dossier (`REV20_MASTER_EXECUTION_DOSSIER.md`)

- **Date**: 2026-12-10
- **Authoritative Baseline Preserved**: ZIP24 (`f455f3531fe2338652d75abf995525bd1f0eff84878a167ddc0ec4d40164457f`) + concurrent engineering Main snapshot (`d57dfc04c04800ae72790c59d2f4ffae762e8eda`).
- **Final Source Tree**: `1190` files, tree SHA-256 `f78ee16b85714f63887133f87cadaf6d68a7408057a2863934b1ce9f449f5092`.
- **Audit Gate (`docs/evidence/rev20_final/logs/06-phase1-audit.txt`)**: `allPassed: true` (`d0Palette: PASS`, `g04FrozenAst: PASS`, `publicDistHygiene: PASS`, `negativeTamper: PASS`).
- **Runtime**: Container Node `v22.23.5` (`.node-version` untouched at `24.21.0`; CI Node `24.21.0` parity explicitly marked `UNVERIFIED`).

---

## 1. Exact Scope & Modified File Inventory (Rev20 Delta on ZIP24)

| File | Scope / Batch | Purpose |
|---|---|---|
| `src/components/screens/DashboardSharedComposition.tsx` | Batch B | Extended `DashboardSummaryMetricStrip` (`variant="cards"`), `DashboardFollowupsShell` (`variant="stacked"`), `DashboardJourneySectionShell` (`wrapperClassName`, `headingTag`, `sectionTestId`, `ariaBusy`, `headerSubtitle`), and `DashboardEmptyState` (`icon="help"`, `testId`). |
| `src/components/screens/AccountActivitySummary.tsx` | Batch B | Real-auth dashboard status strip, recent activity frame, and empty state migrated onto `DashboardSharedComposition`. |
| `src/components/screens/AuthenticatedDashboardPosition.tsx` | Batch B | Real-auth unavailable coverage & tax credit cards migrated onto `DashboardEmptyState`. |
| `src/components/screens/TaxpayerDashboard.tsx` | Batch B (narrow allowlist) | Wrapped real-auth `CorrectionInquiries` + `DashboardPaymentDrafts` in `DashboardFollowupsShell` (`variant="stacked"`). Zero new effects/fetches/state. |
| `src/components/ui/TaxpayerIdentityCard.tsx` | Batch C (C1) | Added optional `identifierTag` and `footer` slots for main-payment selected rail parity. |
| `src/components/screens/UnifiedTaxpayerWorkspace.tsx` | Batch C (C1) | Migrated main-payment selected-identity rail items onto `TaxpayerIdentityCard` (`data-shared-identity-card="true"`). |
| `src/components/screens/home2/views/DesktopView.tsx` | Batch A | Removed internal white vertical stretch inside the 3 `All tax payments` step tiles while keeping compact height. |
| `src/components/layout/PublicShellShared.tsx` | Batch A | Adjusted `Home2DesktopFooterBar` horizontal spacing so EN & BN both render on one crisp single row at `1280px+` (`minFooterPx: 14px`). |
| `docs/evidence/phase1/phase1-audit.mjs` | Batch E | Registered `docs/evidence/rev20_final` in `EVIDENCE_ROOTS` and documented Rev20 Batch B narrow presentation convergence on `TaxpayerDashboard.tsx`. |

All strictly frozen files (`TaxPayModal.tsx`, `taxpay-modal-system.css`, `src/index.css`, `package.json`, `package-lock.json`, `.node-version`, `.github/workflows/*`, `supabase/*`, `src/services/*`, `src/contracts/*`, `src/data/*`, `src/types/*`, `scripts/verify-live-public-search.mjs`, `User1DemoExperience.tsx`, `PreviewDashboardBento.tsx`) remain byte-for-byte unchanged (`frozen-file-diff-proof-rev20.json`).

---

## 2. Reconciled Verification Matrix (Exact Deduplicated Counts — Zero Unsupported Aggregates)

### 2.1 Core Build, Lint, Domain & Audit Gates (All Executed Post-Final-Edit)
| Log File | Command / Gate | Result |
|---|---|---|
| `logs/01-lint.txt` | `npm run lint` (`tsc --noEmit`) | **PASS** (0 errors) |
| `logs/02-domain-tests.txt` | `npm run test:domain` (`node:test`) | **PASS** (`885` passed, `0` failed, `0` skipped) |
| `logs/03-ghpages-build.txt` | `NODE_ENV=production GITHUB_PAGES=true npm run build` | **PASS** (`/nbr-taxpay/assets/` verified in `dist/index.html`) |
| `logs/05-startup-budget.txt` | `node scripts/ci/check-public-startup-budget.mjs` | **PASS** (`JS 186.2 KiB`, `CSS 57.7 KiB`, `6` preloads) |
| `logs/06-phase1-audit.txt` | `node docs/evidence/phase1/phase1-audit.mjs verify` | **PASS** (`allPassed: true`, `1190` source files) |
| `logs/13-zip-verification.txt` | Clean ZIP build + reopen + extract + per-file SHA-256 + extracted audit | **PASS** (see `sohojkor-v1-rev20-clean-source.zip.sha256`) |

### 2.2 Playwright E2E Logs (13 Raw Logs — 0 Failures, 0 Duplicate Cases)
> Provenance note: Logs `07a`, `07b`, and `08a` cover public Home2 / public shell (`DesktopView.tsx`, `MobileView.tsx`, `PublicShellShared.tsx`), which were not edited afterward; only a 1-line `<span>` removal inside real-auth `DashboardSharedComposition.tsx` (`variant="cards"`) occurred before `09c`, `01`–`06`, `08b`, `08c`, `09a`, `09b`, `10a`, `10b`, `11a`, `11b`.

| Log File | Spec(s) & Project(s) | Passed | Skipped (Guarded) | Failed |
|---|---|---:|---:|---:|
| `logs/04-production-boundary.txt` | `production-auth-boundary.spec.ts` (`production-desktop`, `production-mobile`) | 8 | 0 | 0 |
| `logs/07a-e2e-public-home2-desktop.txt` | `public-homepage-redesign.spec.ts` (`desktop-1280`) | 30 | 0 | 0 |
| `logs/07b-e2e-public-home2-mobile.txt` | `public-homepage-redesign.spec.ts` (`mobile-375`) | 26 | 4 | 0 |
| `logs/08a-e2e-public-shell-and-group03.txt` | `mobile-public-shell-parity.spec.ts`, `group03-single-homepage-acceptance.spec.ts` (`desktop-1280`, `mobile-375`) | 23 | 7 | 0 |
| `logs/08b-e2e-screenshot-ux-repair-and-reference.txt` | `screenshot-ux-repair.spec.ts`, `taxpayer-reference-design.spec.ts` (`desktop-1280`, `mobile-375`) | 34 | 14 | 0 |
| `logs/08c-e2e-screenshot-ux-repair-mobile320.txt` | `screenshot-ux-repair.spec.ts` (`mobile-320`) | 9 | 1 | 0 |
| `logs/09a-e2e-rev14-rev15-desktop.txt` | `rev14-unified-tables-dock-and-modals.spec.ts`, `rev15-authenticated-states.spec.ts`, `rev15-residual-acceptance.spec.ts` (`desktop-1280`) | 13 | 3 | 0 |
| `logs/09b-e2e-rev14-rev15-mobile375.txt` | `rev14`, `rev15-authenticated-states`, `rev15-residual-acceptance` (`mobile-375`) | 9 | 7 | 0 |
| `logs/09c-e2e-account-dashboard-private.txt` | `account-dashboard-private-activity.spec.ts` (`desktop-1280`) | 24 | 0 | 0 |
| `logs/10a-e2e-dashboard-unified-and-correction.txt` | `dashboard-unified-preview.spec.ts`, `priority01-correction-modal-contract.spec.ts` (`desktop-1280`, `mobile-375`) | 21 | 3 | 0 |
| `logs/10b-e2e-bento-and-gift-tax-desktop.txt` | `disconnected-recipient-dashboard-activity.spec.ts`, `dashboard-bento-layout-regression.spec.ts`, `gift-tax-entry.spec.ts` (`desktop-1280`) | 22 | 1 | 0 |
| `logs/11a-e2e-travel-tax-desktop.txt` | `travel-tax-2026-journeys.spec.ts` (`desktop-1280`) | 35 | 3 | 0 |
| `logs/11b-e2e-beneficiaries-and-identity-rail.txt` | `beneficiaries-activity-parity.spec.ts` (`desktop-1280`) | 9 | 0 | 0 |
| **Deduplicated Total Across All 13 Logs** | **Unique `[project] › spec › test` entries** | **263** | **43** | **0** |

---

## 3. Home2 & Workspace Live Geometry Summary (`home2-and-workspace-geometry-rev20.json`)

- **Container selector fixed** (measuring actual `header > div` and main section wrapper, not skip link): centered `1240px` at `1280px` (`left: 20`), `1440px` (`left: 100`), `1920px` (`left: 340`); `920px` at `959px` (`left: 20`); full-width `0` overflow across all 17 viewports (`320×740`, `360×800`, `375×812` EN/BN, `375×600`, `390×844`, `430×932`, `431×932`, `768×1024`, `900×900`, `959×900`, `960×900`, `1280×800` EN/BN, `1280×680`, `1440×900`, `1920×1080`).
- **Fonts (`document.fonts`)**: `8` font faces loaded in EN, `4` font faces loaded in BN.
- **Desktop Footer single-row parity**: `1280×800` EN (`78px`, `footerSingleRow: true`, `minFooterPx: 14`), `1280×800` BN (`65px`, `footerSingleRow: true`, `minFooterPx: 14`), `1280×680` (`78px`, `footerSingleRow: true`), `1440×900` (`78px`, `footerSingleRow: true`), `1920×1080` (`78px`, `footerSingleRow: true`).
- **Real-auth `TaxpayerDashboard` production-bundle DOM verification** (`real-auth-dashboard-1280.png`, `real-auth-dashboard-375.png`): `overflowX: 0`, `sharedMetrics: 1`, `sharedJourney: 1`, `sharedFollowups: 1`, `sharedEmpty: 2`, `hasAuthPosition: true`.
- **Signed-in Home2** (`home2-signedin-1280.png`): `overflowX: 0`, header buttons `["বাংলা", "Dashboard"]`.

---

## 4. C2 Tables & C3 Per-Instance Modal Runtime Mapping

### 4.1 Operational Tables (`src/` `<table` Audit)
- Every operational Taxpayer V1 data table renders through `TaxPayUnifiedTable` (`src/components/ui/TaxPayDataTable.tsx`): `TaxpayerDashboard`, `AuthenticatedDashboardPosition`, `User1DemoExperience`, `PreviewDashboardBento`, `Beneficiaries`, `BeneficiaryProfile`, `CertificatesView` (register), `CorrectionInquiries`, `CorrectionRequests`, `DashboardPaymentDrafts`, `DemoPaymentActivity`, `DemoServiceRecordsPanel`, `EventBasedTaxLedger`, `NotificationsView`, `AccountCenter`, `AccountBeneficiaryHistory`, `AccountReviewHistory`, `PaymentHistory`, `ReceivedPaymentNoticeRegister`, `RecoveredStoryHistory`, `TaxLedger`.
- Non-unified `<table` elements in `src/` are strictly excluded or printable A4 documents: `GiftTaxSampleDocument.tsx`, `CertificatesView.tsx` (printed certificate table), `UnreconciledPaymentDetails.tsx`, `PaymentCertificateDocument.tsx`, excluded `OfficeControls.tsx`, and `qrcode.mjs` vendor.

### 4.2 Per-Instance Modal Runtime Mapping (45 `<TaxPayModal` Call Sites Across 34 Consumers + 5 Independent Overlays)
- **Frozen shell owner**: `src/components/ui/TaxPayModal.tsx` (`96d74750...`) + `src/styles/taxpay-modal-system.css` (`2cd0aa7f...`) — untouched byte-for-byte.
- **34 `<TaxPayModal>` consumer files (45 call sites)**:
  1. `Beneficiaries.tsx` (8 sites: entry choice, create list, edit list, delete list, single/import flow, edit person, bulk remove, delete person) — verified `rev15-authenticated-states` (`09a`).
  2. `AccountCenter.tsx` (2 sites) — verified `09a`.
  3. `CertificatesView.tsx` (2 sites: summary + nested receipt `#modal-1`/`#modal-2`) — verified `09a`, `09b`.
  4. `PublicServiceModal.tsx` (2 sites: other tax + income/public `#modal-1`/`#modal-2`) — verified `09a`.
  5. `User1DemoExperience.tsx` (2 sites: payment detail + contextual correction) — verified `09a`, `10a`.
  6. `AccountBeneficiaryHistory.tsx` (1), `AccountReviewHistory.tsx` (1), `AuthenticatedReceivedPaymentPopup.tsx` (1), `BeneficiaryProfile.tsx` (1), `CorrectionInquiries.tsx` (1), `CorrectionRequests.tsx` (1), `DashboardPaymentDrafts.tsx` (1), `DemoPaymentActivity.tsx` (1), `DemoServiceRecordsPanel.tsx` (1), `EventBasedTaxLedger.tsx` (1), `GiftTaxEntryModal.tsx` (1), `GuestPayment.tsx` (1), `NotificationsView.tsx` (1), `ParityRegisterModal.tsx` (1), `PaymentDetailView.tsx` (1), `PaymentHistory.tsx` (1), `PaymentServiceChoiceDialog.tsx` (1), `PaymentWizard.tsx` (1), `PreviewCorrectionNotifications.tsx` (1), `PreviewDashboardBento.tsx` (1), `PreviewReceivedPaymentReport.tsx` (1), `ReceivedPaymentCardsModal.tsx` (1), `ReceivedPaymentNoticeRegister.tsx` (1), `ReceivedPayments.tsx` (1), `ReceiptView.tsx` (1), `RecoveredStoryHistory.tsx` (1), `SessionPaymentNotifications.tsx` (1), `TaxLedger.tsx` (1), `TaxpayerLoginDialog.tsx` (1), `TravelTax.tsx` (1) — runtime verified across `04`, `09a`, `09b`, `10a`, `10b`, `11a`, `11b`.
- **5 independent non-`TaxPayModal` overlays**: `CitizenNavigation.tsx` (mobile drawer `role="dialog"`), `PublicHelpChat.tsx` (help popover `role="dialog"`), `Beneficiaries.tsx` (list picker popover `role="dialog"`), `PaymentServiceChoiceDialog.tsx` (`payment-draft-exit-overlay` `role="alertdialog"`), `WalkInDiscardConfirmation.tsx` (`role="alertdialog"`) — verified in `08a`, `09a`, `09b`, `11a`.
- **1 excluded Office overlay**: `OfficeControls.tsx` (untouched).

---

## 5. Individual Row-Level Acceptance Register — All 97 Original IDs (`01–97`)

> Strict honesty rule: Every single ID has an individual disposition (`PASS`, `FAIL`, `UNVERIFIED`, or `not-applicable`). Zero grouped `VERIFIED` shortcuts. Every human, external-hosted, artwork, physical-device, or CI-Node-24 item is honestly marked `UNVERIFIED`.

### 5.1 Dashboard Convergence & Overview (`IDs 01–21`)
| ID | Scope / Requirement | Status | Primary Evidence |
|---|---|---|---|
| 01 | Overview page shell (`TaxpayerPageShell` + `TaxpayerPageHeading`) across auth & preview | PASS | `TaxpayerDashboard.tsx`, `User1DemoExperience.tsx`, `PreviewDashboardBento.tsx`; `09a`, `09c`, `10a` |
| 02 | Authenticated `TaxpayerDashboard` shares `DashboardSharedComposition` primitives without fake balances | PASS | `AccountActivitySummary.tsx`, `AuthenticatedDashboardPosition.tsx`, `TaxpayerDashboard.tsx`; `09c` (24/24), `real-auth-dashboard-1280.png` |
| 03 | Responsive centered desktop shell (`1752px` private / `1240px` public Home2) & zero overflow | PASS | `09c` (case #20), `home2-and-workspace-geometry-rev20.json` |
| 04 | Bilingual greeting & returning-taxpayer salutation (EN/BN) | PASS | `TaxpayerDashboard.tsx`, `09c`, `08b` |
| 05 | Single assessment-year filter driving dashboard projections | PASS | `09c` (cases #1–#3), `10a` |
| 06 | 3-metric overview summary strip (`Completed payments`, `Saved drafts`, `Correction requests`) shared across auth & preview | PASS | `DashboardSummaryMetricStrip` (`bento` + `cards`); `09c`, `10a`, `10b` |
| 07 | Honest simulation disclosure on completed payments; no fabricated zero liability/credit | PASS | `09c` (cases #3–#7), `04` |
| 08 | Fail-closed unlinked / empty / error / retry states on real-auth & preview dashboards | PASS | `09c` (cases #21–#23), `10a` (case #17), `09a` |
| 09 | Real-auth `AccountActivitySummary` payer vs beneficiary role totals (parent counted once) | PASS | `09c` (cases #1, #5, #6) |
| 10 | Monthly payment activity bar chart scoped to selected assessment year | PASS | `09c` (case #1) |
| 11 | Scenario activity by payment category breakdown | PASS | `09c`, `10a` |
| 12 | Beneficiary tag spending breakdown (`Family`, `Friends`, `Clients`, `Others`, `Own/unassigned`) | PASS | `09c`, `10a`, `11b` |
| 13 | Recent payment activity / My tax journey section frame (`DashboardJourneySectionShell`) | PASS | `AccountActivitySummary.tsx`, `User1DemoExperience.tsx`, `PreviewDashboardBento.tsx`; `09c`, `10a` |
| 14 | Follow-ups shell (`DashboardFollowupsShell`) for Saved drafts & Correction requests | PASS | `TaxpayerDashboard.tsx` (`stacked`), `User1DemoExperience.tsx` (`bento`), `PreviewDashboardBento.tsx` (`unified`); `09c`, `10a`, `10b` |
| 15 | Dashboard empty states standardized onto `DashboardEmptyState` | PASS | `AccountActivitySummary.tsx`, `AuthenticatedDashboardPosition.tsx`, `TaxpayerDashboard.tsx`, `User1DemoExperience.tsx`, `PreviewDashboardBento.tsx`; `09c`, `10a` |
| 16 | Duplicate dashboard notice register removed (single Notifications route + Bell/modal entry) | PASS | `09a`, `09c`, `06-phase1-audit.txt` |
| 17 | Authenticated `AuthenticatedDashboardPosition` preserves fail-closed coverage & credit notices | PASS | `AuthenticatedDashboardPosition.tsx`; `09c` (case #3), `09a` (case #11) |
| 18 | Travel tax separated from income-tax credits/liabilities on dashboard | PASS | `09c`, `08c`, `10b` |
| 19 | User1 populated vs User2 empty dashboard parity inside same shared layout | PASS | `10a` (cases #16–#18), `10b` |
| 20 | Auto-refresh of mounted `AccountActivitySummary` on payment recovery events without page reload | PASS | `09c` (case #24) |
| 21 | Dashboard bento mobile/tablet/desktop stacking (`320`..`1440`) with zero horizontal overflow | PASS | `09c`, `08c`, `10b`, `real-auth-dashboard-375.png` |

### 5.2 Unified Tables (`IDs 22–33`, Batch C2)
| ID | Scope / Requirement | Status | Primary Evidence |
|---|---|---|---|
| 22 | Single `TaxPayUnifiedTable` implementation across all operational Taxpayer V1 registers | PASS | `src/` `<table` audit + `TaxPayDataTable.tsx` |
| 23 | Table header typography `14px/400` and `#F3F5F8` fill | PASS | `09a`, `09b` (`assertFullTableContract`) |
| 24 | Table body typography `16px/400`, `4px` cell padding/radius, `0px 2px` column spacing | PASS | `09a`, `09b` |
| 25 | Right-aligned `৳` tabular currency columns | PASS | `09a`, `09b`, `08b` |
| 26 | Horizontal scroll wrapper (`taxpay-table-viewport`, keyboard `tabIndex={0}`) on narrow screens | PASS | `09a`, `09b`, `08b` |
| 27 | `EventBasedTaxLedger` All & Payment lifecycle tabs unified table contract | PASS | `09a` (case #16) |
| 28 | `AuthenticatedDashboardPosition` By assessment year table (`>= 44px` year buttons) | PASS | `09a` (case #11), `09b` (case #11) |
| 29 | `Beneficiaries` & `BeneficiaryProfile` tables unified | PASS | `09a` (case #9, #12), `11b` |
| 30 | `CertificatesView` populated register unified (printed A4 certificate table legitimately separate) | PASS | `09a` (case #9), `09b` (case #9) |
| 31 | `CorrectionInquiries` & `CorrectionRequests` tables unified | PASS | `09a` (case #10, #12), `10a` |
| 32 | `AccountReviewHistory`, `AccountBeneficiaryHistory`, `AccountCenter` notification registers unified | PASS | `09a` (case #12) |
| 33 | `DashboardPaymentDrafts`, `DemoServiceRecordsPanel`, `RecoveredStoryHistory` tables unified | PASS | `09a` (cases #8, #10), `09b` (case #8) |

### 5.3 Unified Modals & Overlays (`IDs 34–45`, Batch C3)
| ID | Scope / Requirement | Status | Primary Evidence |
|---|---|---|---|
| 34 | Frozen `TaxPayModal.tsx` and `taxpay-modal-system.css` untouched byte-for-byte | PASS | `frozen-file-diff-proof-rev20.json`, `06-phase1-audit.txt` |
| 35 | Modal stacking (`#modal-1` / `#modal-2`) and topmost-only `Escape` dismissal | PASS | `09a` (cases #9, #15, #16), `02-domain-tests.txt` (`modalStack`) |
| 36 | Focus management, dialog `role="dialog"`, `aria-modal`, and accessible close button | PASS | `09a`, `09b`, `10a` |
| 37 | Public login modal (`TaxpayerLoginDialog`) preserves User ID / Password / OTP & hides dev hints in prod | PASS | `04-production-boundary.txt` (8/8) |
| 38 | Payment entry & `PaymentServiceChoiceDialog` + `payment-draft-exit-overlay` (`>= 44px` actions) | PASS | `09a` (cases #11, #15) |
| 39 | `PublicServiceModal` (`#modal-1`/`#modal-2`) for Pay income tax & Other Tax | PASS | `09a` (case #15), `07a` |
| 40 | `GiftTaxEntryModal` + `WalkInDiscardConfirmation` overlay boundaries | PASS | `09a` (case #15), `10b` |
| 41 | `TravelTax` modal, short-height dropdown hit-testing, and walk-in discard confirmation | PASS | `11a` (cases #35–#38) |
| 42 | `Beneficiaries` 8 CRUD/import/list modals on `TaxPayModal` | PASS | `09a` (case #10), `04` |
| 43 | Receipt / certificate / payment detail modals (`ReceiptView`, `PaymentDetailView`, `CertificatesView`, `RecoveredStoryHistory`) | PASS | `09a` (cases #8–#12), `09b` |
| 44 | Notification & received-payment popup modals (`ReceivedPaymentCardsModal`, `AuthenticatedReceivedPaymentPopup`, `SessionPaymentNotifications`, `PreviewCorrectionNotifications`) | PASS | `09a` (cases #10, #14) |
| 45 | Mobile bottom-sheet / responsive `649/650/651` modal viewport boundary & independent overlays (`CitizenNavigation`, `PublicHelpChat`) | PASS | `10a` (case #24), `08a` |

### 5.4 Shared Identity Cards (`IDs 46–48`, Batch C1)
| ID | Scope / Requirement | Status | Primary Evidence |
|---|---|---|---|
| 46 | Single authoritative `TaxpayerIdentityCard` + `TaxpayerIdentityDetailCard` shared across Main (`UnifiedTaxpayerWorkspace`, `OtherTaxTaxpayerList`, `TaxpayerTinSearchResultCard`, `SignedInTaxpayerCard`), Gift (`GiftTaxEntryModal`), and Travel (`TravelTax`) | PASS | `TaxpayerIdentityCard.tsx`, `UnifiedTaxpayerWorkspace.tsx`; `10b`, `11a`, `11b` |
| 47 | Masked TIN and masked third-party names without raw PII leakage in titles/ARIA/DOM | PASS | `10a` (case #19), `11b` (cases #7–#9), `02-domain-tests.txt` (`nameMask`) |
| 48 | Edit / Remove / Cancel / Undo identity state hygiene (no silent drop of selected identity) | PASS | `10b` (`gift-tax-entry` cases #15, #21, #23), `11a`, `11b` |

### 5.5 Reusable Controls, Search, Filters & Tooltips (`IDs 49–57`, Batch C4)
| ID | Scope / Requirement | Status | Primary Evidence |
|---|---|---|---|
| 49 | Reusable `TaxpayerTinLookup` segmented TIN search across Main, Gift, Beneficiaries, Auth | PASS | `10b`, `11b`, `09a` |
| 50 | Reusable `SelectedIdentityRail` across Main, Gift, and Travel payment flows | PASS | `UnifiedTaxpayerWorkspace.tsx`, `GiftTaxEntryModal.tsx`, `TravelTax.tsx`; `10b`, `11a`, `11b` |
| 51 | Single accessible dark frequent-head tooltip (`role="tooltip"`, `aria-describedby`, `hover`/`focus`/`Escape`, zero duplicate native `title`) | PASS | `FrequentPaymentHeadShortcuts.tsx` audit + `02-domain-tests.txt` |
| 52 | `PaymentHeadLawInfo` accessible law-reference tooltip (`Escape` does not close parent modal) | PASS | `PaymentHeadLawInfo.tsx`, `02-domain-tests.txt` |
| 53 | Consistent search/filter bars across Activity, Beneficiaries, History, Ledger, Dashboard | PASS | `08b`, `08c`, `09c`, `11b` |
| 54 | Touch targets `>= 44px` on primary interactive controls and modal actions | PASS | `09a`, `09b`, `08a` |
| 55 | Mobile bottom dock clearance across all 6 primary routes (EN, BN, `320px` wrapped, `375×420` short) | PASS | `09b` (case #13) |
| 56 | Disabled primary CTA until required taxpayer/passenger is added | PASS | `11a` (case #36), `10b` |
| 57 | Keyboard navigation (`Tab`, `Arrow`, `Home`/`End`, `Escape`, skip link) on public & private shells | PASS | `08b` (cases #46, #48), `10b`, `11a` |

### 5.6 Global Typography, Brand, Navigation, Notifications & Settings (`IDs 58–64`)
| ID | Scope / Requirement | Status | Primary Evidence |
|---|---|---|---|
| 58 | Brand palette lock (D0 tokens in `src/index.css` untouched, no legacy emerald styling) | PASS | `06-phase1-audit.txt` (`d0Palette: PASS`), `08b` (case #41) |
| 59 | EN/BN font stack separation (`Noto Sans` / `Noto Sans Bengali` / guest `IBM Plex Mono`) | PASS | `08b` (cases #43–#44), `home2-and-workspace-geometry-rev20.json` (`document.fonts`) |
| 60 | Unified public shell lockup & footer metadata (`PublicShellShared.tsx`) shared across Home2 & public supporting pages | PASS | `PublicShellShared.tsx`, `07a`, `07b`, `08a` |
| 61 | Language switcher persistence across authenticated settings (`PUT /auth/v1/user`), preview (`#taxpayer-preview-language`, `#taxpay-demo-language`), and public pages | PASS | `09a` (cases #11, #14), `09b` (case #14) |
| 62 | Signed-in Sohojkor logo returns to Home2 and `Dashboard` CTA restores private overview (F-122 EN/BN) | PASS | `09c` (cases #18, #19), `home2-signedin-1280.png` |
| 63 | 12-hour AM/PM time formatting & `Assessment year` sentence-case consistency | PASS | `02-domain-tests.txt` (`timeFormat`), `src/components/` grep (0 `Assessment Year`/`Tax Year` mismatches) |
| 64 | Public startup bundle budget & clean `public/` + `dist/` hygiene (zero prompt/doc leaks) | PASS | `05-startup-budget.txt` (JS `186.2 KiB`, CSS `57.7 KiB`, `6` preloads), `06-phase1-audit.txt` |

### 5.7 Ordinary Correction Modal & Form (`IDs 65–68`, Batch C5)
| ID | Scope / Requirement | Status | Primary Evidence |
|---|---|---|---|
| 65 | Connected contextual correction modal enforces 3 groups, 10 fields, EN/BN Appendix A labels | PASS | `10a` (cases #20, #24) |
| 66 | Source-bound multi-allocation TIN/circle & ambiguous duplicate head/amount (`Not recorded`) fail-closed handling | PASS | `10a` (cases #20, #21, #24) |
| 67 | Non-User1 (`user2`) standalone Issues & corrections route uses same 3-fieldset ordinary form | PASS | `10a` (case #22) |
| 68 | Authenticated `CorrectionInquiries` uses shared 3-fieldset presentation while preserving SQL contract | PASS | `10a` (case #23), `09a` (case #12) |

### 5.8 External Artwork / Product Conflict / Home2 (`IDs 69–79`, Batch A)
| ID | Scope / Requirement | Status | Primary Evidence |
|---|---|---|---|
| 69 | External concept artwork pixel-exact designer sign-off | UNVERIFIED | Requires human visual comparison against external source PNG/Figma outside container |
| 70 | Resolution of HP-06/07 CTA placement conflict (hero CTAs vs alternate placement) | UNVERIFIED | Product owner sign-off required; current build preserves existing approved bilingual hero CTAs (`Pay income tax`, `Other Tax`) |
| 71 | Home2 desktop hero, search panel, guide/chat card & `Everything in one place` grid (`1280`/`1440`/`1920`) | PASS | `07a` (30/30), `home2-1280-en.png`, `home2-1280-bn.png`, `home2-1440-en.png` |
| 72 | Home2 `All tax payments` compact 3-step cards (zero internal white void) | PASS | `DesktopView.tsx`, `home2-1280-en.png`, `home2-1280-bn.png` |
| 73 | Home2 desktop footer single horizontal row at `1280px+` EN & BN (`>= 14px` text, Help clearance) | PASS | `PublicShellShared.tsx`, `home2-and-workspace-geometry-rev20.json` (`footerSingleRow: true`), `home2-1280-en.png` |
| 74 | Home2 mobile compact single-row header at `320px`, `390px`, `430px` EN & BN | PASS | `07a`/`07b` (cases #26–#28), `home2-320-en.png`, `home2-375-en.png` |
| 75 | Home2 mobile bottom navigation (`Home`, `Pay income tax`, `Guide`, `Report`, `Help`) & Help sheet | PASS | `07b`, `08a` |
| 76 | Home2 mobile footer compact row above floating controls (`320px` BN, `375px`, `426px`) | PASS | `08a` (cases #24–#26), `home2-375-en.png` |
| 77 | Home2 breakpoint transitions (`430`/`431`, `768`, `900`, `959`/`960`) with zero horizontal overflow | PASS | `home2-and-workspace-geometry-rev20.json` (`overflowX: 0` on all 17 viewports) |
| 78 | Home2 short-height viewports (`1280×680`, `375×600`) preserve hero & search usability | PASS | `home2-1280x680-en.png`, `home2-375x600-en.png`, `home2-and-workspace-geometry-rev20.json` |
| 79 | Home2 live CMS banner fetch + Office publish round-trip on hosted Supabase | UNVERIFIED | Local fallback/slider tested (`07a`), live hosted Supabase CMS round-trip requires external environment |

### 5.9 Global Residuals, Accessibility, Copy & Hygiene (`IDs 80–89`, Batch D)
| ID | Scope / Requirement | Status | Primary Evidence |
|---|---|---|---|
| 80 | Zero horizontal overflow (`<= 2px`) across desktop, tablet, and mobile (`320px`..`1920px`) | PASS | `08c`, `09c`, `home2-and-workspace-geometry-rev20.json` |
| 81 | Visible container alignment verified (skip link excluded from container width metrics) | PASS | `home2-and-workspace-geometry-rev20.json` (`mainW: 1240` at `1280/1440/1920`) |
| 82 | Zero dead/unused imports or TypeScript strict errors (`tsc --noEmit`) | PASS | `01-lint.txt` (0 errors) |
| 83 | Zero console/runtime errors in verified desktop/mobile Playwright suites | PASS | 13 Playwright raw logs (`263` passed, `0` failed) |
| 84 | Bilingual EN/BN parity across modified screens (no untranslated keys in Rev20 scope) | PASS | `07a`, `07b`, `08a`, `09c`, `10a`, `10b`, `11b` |
| 85 | Production auth boundary blocks query-param sign-in & private Beneficiary leakage | PASS | `04-production-boundary.txt` (8/8) |
| 86 | Real assistive-technology (NVDA / VoiceOver / TalkBack) manual screen-reader audit | UNVERIFIED | ARIA/keyboard semantics verified in Chromium; physical AT testing requires human QA |
| 87 | Concurrent engineering contracts (`recordedAllocationJurisdiction`, `singleRecipientPaymentIdentity`, `accountActivity`) preserved intact | PASS | `02-domain-tests.txt` (885/885), `06-phase1-audit.txt` |
| 88 | Physical iOS/Android hardware touch, Safari/Chrome mobile keyboard & 200% zoom testing | UNVERIFIED | Emulated Chromium viewports verified; physical device sign-off requires human QA |
| 89 | Public supporting routes (`User guide`, `Report`, `Glossary`, `Verify`) retain shared header/footer & keyboard access | PASS | `08a`, `08b` (cases #45–#48) |

### 5.10 External CI, Hosted Services & Human Release Gates (`IDs 90–97`)
| ID | Scope / Requirement | Status | Primary Evidence / Honest Handoff |
|---|---|---|---|
| 90 | CI execution on pinned Node `24.21.0` | UNVERIFIED | Container runs Node `v22.23.5`; `.node-version` preserved at `24.21.0` |
| 91 | Live GitHub Pages deployment (`https://shihab-tech04.github.io/nbr-taxpay/`) smoke & asset check | UNVERIFIED | Local `GITHUB_PAGES=true` build & `/nbr-taxpay/assets/` verified (`03-ghpages-build.txt`); live Pages deploy external |
| 92 | Live hosted Supabase Auth/RLS/RPC/Edge verification (`g05-paired-backend`, `phase02-local-supabase`) | UNVERIFIED | Mocked Supabase & unit SQL contract tests pass; live hosted Supabase project verification external |
| 93 | Live `verify-live-public-search.mjs` & `verify-live-gift-tax.mjs` execution against hosted backend | UNVERIFIED | Scripts preserved byte-for-byte; live hosted execution external |
| 94 | Paired Office UI (`NBR-Officemanagment-UI-V2`) live end-to-end sync verification | UNVERIFIED | Outside Taxpayer V1 frontend repo scope (ChatGPT / Office owner) |
| 95 | Real mobile device & cross-browser (Safari/Firefox/Edge) QA matrix | UNVERIFIED | Chromium headless verified in container; cross-browser/physical hardware QA external |
| 96 | Client / Arif Sir Bangla copy sign-off & product release acceptance | UNVERIFIED | Requires human stakeholder review |
| 97 | Final PR integration onto GitHub `main` via `scripts/ci/ready-pr-update.mjs` | UNVERIFIED | Container has no GitHub write access; clean verified source ZIP exported for release owner |

---

## 6. X01–X14 Clarifications & Original Framework Crosswalk (`53 / 20 / P1 / RA1 / P2 / MOD / P3 / CNP / DC`)

| Clarification / Series | Disposition | Mapping & Notes |
|---|---|---|
| `X01–X03` (Preservation of ZIP24, concurrent SQL/API/contracts, frozen modal/tokens) | **PASS** | `06-phase1-audit.txt`, `frozen-file-diff-proof-rev20.json`, `02-domain-tests.txt` (885/885) |
| `X04–X06` (Actual consumer convergence: real-auth dashboard, `UnifiedTaxpayerWorkspace` identity rail, operational tables) | **PASS** | Batches B & C (`09a`, `09c`, `10a`, `10b`, `11a`, `11b`) |
| `X07–X09` (Home2 desktop step-card void fix, single-row `1280px` EN/BN footer, corrected container + `document.fonts` metrics) | **PASS** | Batch A (`07a`, `07b`, `home2-and-workspace-geometry-rev20.json`, `home2-1280-en.png`) |
| `X10–X11` (Honest deduplicated test reporting, `10b` bento/gift log included, zero grouped `VERIFIED`) | **PASS** | Section 2 (`263` unique passed, `43` guarded skipped, `0` failed across 13 logs) & Section 5 (all 97 individual rows) |
| `X12–X14` (External CI Node `24.21.0`, hosted Supabase/Pages/Office, physical AT/devices, Arif Sir / artwork sign-off) | **UNVERIFIED** | Explicitly tracked in `IDs 69–70, 79, 86, 88, 90–97` and `RESUME_FROM_HERE.md` |
| `53` atomic criteria & `20` roadmap packages | **PASS (in-container frontend) / UNVERIFIED (external CI/hosted/human)** | Mapped 1:1 to `IDs 01–89` (frontend `PASS`) and `IDs 69–70, 79, 86, 88, 90–97` (`UNVERIFIED`) |
| `P1-01..30 / P1-C` & `RA1-01..12` | **PASS** | `06-phase1-audit.txt` (`allPassed: true`), `09a`, `09b`, `09c`, `10a` |
| `P2-01..13` (13 P2 review views) | **PASS** | Verified across `07a`, `08b`, `09a`, `09b`, `09c`, `10a`, `10b`, `11a`, `11b` |
| `MOD01..12` (Modal & overlay contracts) | **PASS** | Section 4.2 + `04`, `09a`, `09b`, `10a`, `10b`, `11a` (`TaxPayModal.tsx` untouched) |
| `P3-10..20`, `CNP01..08`, `DC01..10` | **PASS (frontend contracts) / UNVERIFIED (live hosted/Office/human)** | All frontend presentation & contract tests pass (`02-domain-tests.txt`, `09a–11b`); hosted/Office/client items remain `UNVERIFIED` |
