# SOHOJKOR TAXPAYER V1 — GEMINI PHASE 1 CONTINUOUS IMPLEMENTATION MASTER (REV05) EXECUTION LEDGER

- **Target Workspace**: `shihab-tech04/nbr-taxpay` Taxpayer V1 (`/app/applet`)
- **Baseline Manifest (`phase1-baseline-manifest.json`)**:
  - Captured At: `2026-12-08T19:59:32.515Z` (immutable pre-edit baseline)
  - File Count: `1200`
  - Tree SHA-256: `59d2fad4798ec81020c33a756ad6b26648ee62f4940febd41ff8002a1200c7fb`
  - Frozen Files Checked: `377` (`0` frozen files modified)
- **Final Manifest (`phase1-final-manifest.json`)**:
  - File Count: `1199` (`16` modified files, `0` added source files, `1` prompt `.txt` file removed from `public/assets/aistudio/`)
  - Tree SHA-256: `556d901b0f5d95456e56f3b911e513eaf54269b5ca4785080eb3a5a2ae6dfcae`

---

## 1. Batch & Requirement Completion Matrix (`B01–B06`, `P1-01..30`, `P1-C`)

| Batch | Requirement IDs | Scope & Implementation Summary | Verification Status |
| :--- | :--- | :--- | :--- |
| **`B01`** | `P1-01..06`, `RA1-01..04`, `D2` | Desktop Grid Shell (`max-width: 1752px`, `16px` outer inset, centered above `1752px`), sticky 4-block left rail (`height: calc(100dvh - 32px)`, `196px+20px` @ `901–1000px`, `224px+32px` @ `>=1001px`, `12px` vertical block gap, `16px` card radius, `12px` control radius, internal `--nav` scroll + `max-height: 540px` fallback), flexible `main#main-content`, removed standalone `manage_authorization` shortcut from `AccountActivitySummary.tsx` while keeping route & contextual links intact. | **PASS** (`taxpayer-reference-design.spec.ts` 31 passed; `navigation-integrity.spec.ts --project=desktop-1280` 16 passed) |
| **`B02`** | `P1-07..10`, `RA1-05..06` | Signed-in mobile header (`<=900px`, `min-height: 68px`, non-overlapping `>=44x44px` Menu, Brand Logo, Notifications, Profile, and Language controls; public mobile header untouched), 5-cell bottom dock (`min-height: calc(76px + env(safe-area-inset-bottom))`, `22px` icons, `14px` wrap-safe labels, dynamic `ResizeObserver` `--taxpay-mobile-dock-clearance`), short landscape `@media (max-height: 450px)` handling, full-screen More drawer parity. | **PASS** (`citizen-navigation.spec.ts` + `connected-simulation-navigation.spec.ts` 22 passed; `navigation-integrity.spec.ts --project=mobile-375` 15 passed; `mobile-public-shell-parity.spec.ts` 9/9 passed) |
| **`B03`** | `P1-11..16`, `D0`, `RA1-07..08` | Locked Brand Palette (`--color-taxpay-primary: #2C5EAD`, `--color-taxpay-primary-hover: #24549D`, zero `#4548A5`), loaded font faces (`Poppins` EN, `Noto Sans Bengali` BN, `JetBrains Mono` numeric, `16px` base, `14px` floor, `400` body, `600–700` headings), unified `>=44px` controls, `2px` focus-visible rings, disabled state contrast, modal & print receipt isolation. | **PASS** (`d0-palette-gate-report.json` passed; `taxpay-real-typography-contract.spec.ts` 6/6 passed; `tableMinimumTypography.test.ts` + `tableStatusGroup.test.ts` passed) |
| **`B04`** | `P1-17..20`, `P1-C`, `RA1-09` | Unified table contract (`14px/400` `#334155` on `#F3F5F8` header with `4px` padding & `4px` radius; `16px/400` `#FFFFFF` body rows with `4px` padding, `4px` radius, `2px` vertical row gap, no vertical borders, content-driven row height with `>=44px` action buttons, right-aligned tabular `৳` amounts, 3-group semantic status badges, mobile card fallback `<768px`). | **PASS** (`taxpay-three-table-parity.spec.ts` 13 passed; `phase01-typography-colors-tables.spec.ts` 4/4 passed) |
| **`B05`** | `P1-21..30`, `RA1-10..11` | `timeFormat.ts` 12-hour uppercase `AM`/`PM` in `Asia/Dhaka` + strict calendar validation (`parseDateOnly` rejecting `2026-02-31` rollover) + `EventBasedTaxLedger.tsx`, `PaymentSearch.tsx`, `AccountRecentActivity.tsx` delegation; `nameMask.ts` first 2 + last 2 graphemes with `*` per intermediate grapheme + Unicode grapheme cluster fallback without `Intl.Segmenter`; 3,029-pair 3-column translation inventory (`phase1-translation-inventory.csv` & `.xlsx`); 22-grapheme single dark `#111827` tooltip contract. | **PASS** (`timeFormat.test.ts`, `nameMask.test.ts`, `frequentPaymentHeadShortcuts.test.ts` 16/16 passed; `ux-writing.spec.ts`, `shared-taxpayer-tin-lookup.spec.ts`, `tin-master-visual-privacy.spec.ts` 22 passed) |
| **`B06`** | `P1-G01..G10`, `RA1-12` | On-disk SHA-256 manifest verification, real ESTree TS/JSX AST gate via Vite `parseSync`, public/dist hygiene (`0` prompt `.txt` leaks), 6-case negative tamper self-test + positive control, `11b` regression (`account-beneficiary-history-date-filter.spec.ts` 2/2 passed), before/after screenshots (`390`, `900`, `901`, `1440px`), and verified clean source ZIP export. | **PASS** (`phase1-audit.mjs verify` `allPassed: true`; `npm run test:domain` 956/956 passed; `npm run lint` 0 errors; `npm run build` & GH Pages build succeeded) |

---

## 2. Gate Summary (`P1-G01..G10`)

- **`P1-G01` (Baseline & Final Manifest Integrity)**: **PASS** — `phase1-baseline-manifest.json` preserved untouched; `phase1-final-manifest.json` matches live on-disk SHA-256 across all 1,199 workspace files.
- **`P1-G02` (Desktop Shell & Rail Geometry `901..2048px`)**: **PASS** — Verified at `901`, `1000`, `1001`, `1024`, `1280`, `1440`, `1920`, `2048px`.
- **`P1-G03` (Mobile Header, 5-Cell Dock & Short Landscape `320..900px`)**: **PASS** — Verified across `320`, `360`, `375`, `390`, `412`, `430`, `768`, `900px` and `<=450px` short landscape.
- **`P1-G04` (Frozen Files SHA-256 & Real ESTree AST Gate + 6-Case Tamper Self-Test)**: **PASS** — All 377 frozen files have `0` byte drift; all 7 modified `src/**/*.ts(x)` files pass ESTree AST verification; all 6 negative tamper tests fail closed and positive control passes (`negative-tamper-self-test.json`).
- **`P1-G05` (`D0` Brand Palette & Token Lock)**: **PASS** — All 16 root tokens in `src/index.css` match `d0-baseline-tokens.json`; `0` instances of `#4548A5`.
- **`P1-G06` (Typography & Loaded Fonts)**: **PASS** — `Poppins` (EN) and `Noto Sans Bengali` (BN) verified via `document.fonts` and Canvas glyph metrics (`phase01-typography-colors-tables.spec.ts` & `taxpay-real-typography-contract.spec.ts`).
- **`P1-G07` (`P1-C` Unified Table System)**: **PASS** — `14px/400` header (`4px` padding, `4px` radius), `16px/400` body (`4px` padding, `4px` radius, `2px` row gap, content-driven height, `>=44px` action targets) verified in `taxpay-three-table-parity.spec.ts` and `phase01-typography-colors-tables.spec.ts`.
- **`P1-G08` (Time Formatting, Copy, 3-Column CSV/XLSX Inventory, Name Masking & Tooltip)**: **PASS** — Unit and E2E suites passed; `phase1-translation-inventory.csv` (618,347 bytes) and `phase1-translation-inventory.xlsx` (156,936 bytes) generated and verified.
- **`P1-G09` (`D3` Dashboard Preservation & `11b` Date-Filter Regression)**: **PASS** — `BentoPaymentAnalytics.tsx` and `PreviewDashboardBento.tsx` untouched (`0` byte diff); `account-beneficiary-history-date-filter.spec.ts` passed 2/2 (EN & BN).
- **`P1-G10` (Public/Dist Hygiene & Clean Source ZIP Export)**: **PASS** — `/public/assets/aistudio/` removed; `public/` contains only the 2 approved HTML previews; clean source ZIP verified via re-extraction and `phase1-audit.mjs verify`.
- **Live Hosted Supabase / Remote GitHub Actions Workflows**: **UNVERIFIED — LIVE SUPABASE CREDENTIALS & GITHUB TOKEN NOT PRESENT IN AI STUDIO CONTAINER** (all local unit, static, build, disconnected E2E, and connected-synthetic E2E gates executed and passed).

---

## 3. Engineering Handoffs (Frozen Scope Preserved)

1. **`src/services/receivedPaymentNoticePresentation.ts` (Frozen Service Layer)**:
   - Because `src/services/*` is frozen under `P1-G04`, `receivedPaymentNoticePresentation.ts` was not modified. Editable presentation consumers (`EventBasedTaxLedger.tsx`, `PaymentSearch.tsx`, `AccountRecentActivity.tsx`, plus existing `timeFormat.ts` consumers) all route through `src/utils/timeFormat.ts`. When the service layer is opened in a backend-authorized slice, `receivedPaymentNoticePresentation.ts` can delegate its timestamp formatting helper directly to `formatUiDateTime` in `src/utils/timeFormat.ts`.
