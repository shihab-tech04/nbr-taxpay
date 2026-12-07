# Sohojkor Taxpayer V1 — Rev09 Complete Transformation Execution Ledger

**Generated:** 2026-12-07  
**Repository:** `shihab-tech04/nbr-taxpay` (Taxpayer V1 Frontend Candidate)  
**Approved Presentation Reference Archived:** `docs/evidence/rev09_candidate/reference/Sohojkor_V1_Complete_Workspace_Simulation_Rev07.html`  
**Reference SHA-256:** `520443d6892ec69bd152e4cd9058e4ae68010306b63e27d305ae45a074a66cfd`

> **Input Provenance Note (Honest Accounting):** Only `Sohojkor_V1_Complete_Workspace_Simulation_Rev07__1__520443d6.html` was attached in the current turn; no separate `Rev09` text attachment or `d2fcb137` archive file existed in the container filesystem. Execution proceeded directly on the current reconciled workspace baseline (preserving all prior verified CP01 safe cleanup, CP02 Gift Tax parity, Home2/login layout corrections, and Rev08 active navigation work) against the archived Rev07 presentation reference and all automated acceptance gates.

---

## 1. Separated Status Summary

| Gate Track | Status | Scope & Notes |
|---|---|---|
| **UI IMPLEMENTATION** | **COMPLETE** | All 5 Rev09 presentation upgrades & defect fixes implemented cleanly across CSS and shared shell/toolbar primitives; zero frozen files modified; prototype HTML archived out of `public/` and `dist/`. |
| **FRONTEND ACCEPTANCE** | **PASSED** | `npm run lint`, `npm run build`, `GITHUB_PAGES=true npm run build`, `826/826` domain unit tests, `44/44` Gift Tax unit tests, D0 Palette Lock, G04 Frozen SHA-256 + AST (`374/374` Rev09 + `370/370` Rev08), Public/Dist Hygiene, G02A Selectors/Routes, `3/3` Negative Tamper self-tests, connected/disconnected Desktop & Mobile Playwright E2E suites, and headless Chromium visual verification (`0` console errors, `0px` horizontal overflow) all passed. |
| **PRODUCTION ACCEPTANCE (H12)** | **DEFERRED / WORK-OWNED** | Live hosted Supabase Auth/SQL/Edge end-to-end tests (`taxpayer-layout-1150` live login, `gift-tax-entry` live walk-in readback, `group03` live logout), GitHub Pages release deployment, and production verification remain Work-owned and were intentionally not deployed or fabricated. |

---

## 2. Source Tree Checksums & Modified Files

- **Rev09 Pre-Edit Baseline Tree SHA-256:** `ab1bdc36646a86ef42c2e321b7cb23d1a5d66a7c02edfaacb4aa504124060075` (`1147` files, `374` frozen)
- **Rev09 Final Candidate Tree SHA-256:** `7484f77366841e13ae44d81cc6ce62c1abbc68701b87a8298b4e5d229ba6d264` (`1147` files, `374` frozen)
- **Frozen File Violations:** `0` across `374/374` Rev09 frozen paths (including all 4 Overview dashboard files, `src/services/*`, `src/contracts/*`, `src/data/*`, `src/config/*`, `src/types/*`, `supabase/*`, `.github/*`, `package.json`, `package-lock.json`, `src/index.css`, `TaxPayModal.tsx`, `taxpay-modal-system.css`, `payment-certificate-document.css`) and `370/370` historical Rev08 frozen paths.

### Modified Presentation Files (5 Total — All AST-Verified Clean)
1. `src/components/layout/TaxpayerReferenceRail.tsx` — Extended `aria-current="page"` on rail bottom `Profile` button to cover both `account_profile` and `account_settings` while preserving exact rail button count/order.
2. `src/components/ui/TaxPayDataTable.tsx` — Grouped toolbar heading and count pill inside `.taxpay-office-register__title-row` above optional description so count pills stay inline with headings instead of wrapping below subtitles.
3. `src/styles/taxpayer-sobaike-parity.css` — Added locked active styling (`#EAF2FF` surface, `#1E4484` text, `#2C5EAD` icon) for `.taxpayer-reference-rail-bottom button[aria-current="page"]`; elevated non-Overview Ledger/Corrections KPI metric values to `24px / 32px` tabular-nums; tightened `<=900px` bottom dock label fit for Bengali.
4. `src/styles/taxpay-taxpayer-reference.css` — Kept `.taxpayer-account-tabs` visible at `>=1440px` so Profile/Settings/Notifications tabs remain reachable across all desktop widths; upgraded legacy `12px`/`13px` secondary text and mobile account tab rules to `14px` minimum.
5. `src/styles/taxpay-unified-table.css` — Widened desktop register search box to `304px` (`min-width: 200px`, `max-width: 340px`) eliminating mid-word placeholder clipping across Activity, Certificates, and Corrections; left-aligned column identity title/description blocks inside `.taxpay-office-register-frame`; flush-integrated ledger category filter strip; enforced single-line `white-space: nowrap` on `Amount (৳)` headers.

### Asset Hygiene
- Removed `public/assets/aistudio/Sohojkor_V1_Complete_Workspace_Simulation_Rev07__1__520443d6.html` and empty `public/assets/` directory; archived safely under `docs/evidence/rev09_candidate/reference/`.
- Verified `0` `.txt` prompt files or prototype `.html` files in `public/` or `dist/` (only the 2 approved static previews remain in `public/`).

---

## 3. Executed Verification Evidence

| Check / Suite | Mode | Result | Evidence Artifact |
|---|---|---|---|
| ESLint (`npm run lint`) | Static | **PASS** | `docs/evidence/rev09_candidate/logs/rev09-01-lint.txt` |
| Production Build (`npm run build`) | Standard | **PASS** | `docs/evidence/rev09_candidate/logs/rev09-02-build.txt` |
| GitHub Pages Build (`GITHUB_PAGES=true npm run build`) | Base-path | **PASS** | `docs/evidence/rev09_candidate/logs/rev09-03-ghpages-build.txt` |
| Domain Unit Tests (`npm run test:domain`) | Node Test | **826/826 PASS** | `docs/evidence/rev09_candidate/logs/rev09-04-domain-tests.txt` |
| Gift Tax Unit Tests (`tests/giftTax*.test.ts`) | Node Test | **44/44 PASS** | `docs/evidence/rev09_candidate/logs/rev09-05-gift-tax-unit.txt` |
| Automated Gates (`rev09-audit.mjs verify`) | Automated | **5/5 GATES PASS** | `d0-palette-gate-report.json`, `g04-frozen-and-ast-report.json`, `public-dist-hygiene-report.json`, `g02a-selector-and-route-report.json`, `negative-tamper-self-test.json` |
| Layout, Typography, Colors & Tables E2E | Disconnected (Desktop 1280) | **19 PASS** (2 live-auth tests deferred to hosted H12; 3 skipped) | `docs/evidence/rev09_candidate/logs/rev09-06-e2e-layout-typography-tables.txt` |
| Tables & Beneficiaries Parity E2E | Connected Mock (Desktop 1280) | **16/16 PASS** | `docs/evidence/rev09_candidate/logs/rev09-09b-e2e-connected-tables-beneficiaries.txt` |
| Connected CNP08 + Rev9 Recovery E2E | Connected Mock (Desktop 1280) | **17/17 PASS** (2 skipped) | `docs/evidence/rev09_candidate/logs/rev09-10-e2e-connected-cnp08-rev9.txt` |
| Mobile 375 Reference, Tables & Gift Parity E2E | Connected Mock (Mobile 375) | **21/21 PASS** (5 skipped) | `docs/evidence/rev09_candidate/logs/rev09-12-e2e-mobile375-connected.txt` |
| Post-Fix Three-Table Parity E2E | Connected Mock (Desktop 1280) | **7/7 PASS** | `docs/evidence/rev09_candidate/logs/rev09-13-e2e-post-fix-tables.txt` |
| Headless Chromium Visual Verification (`playwright-cli`) | Live Dev Server (Desktop 1280 + Mobile 375 EN/BN) | **PASS** (`0` console errors, `0` warnings, `0px` overflow across 8 views) | `docs/evidence/rev09_candidate/screenshots/*.png` |

---

## 4. Packaging
- Clean updated source ZIP created at `docs/evidence/rev09_candidate/sohojkor-v1-rev09-candidate-source.zip` (excluding `node_modules`, `dist`, `.playwright-cli`, `test-results`, `playwright-report`, and nested `.zip` archives). Exact SHA-256 recorded in `rev09-acceptance-ledger.json` and the delivery summary.
