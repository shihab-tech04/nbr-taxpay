# Sohojkor Taxpayer V1 — Rev08 Cumulative Execution Ledger

**Revision**: Rev08 Complete Transformation Master (7 December 2026)  
**Repository**: `shihab-tech04/nbr-taxpay`  
**Generated**: 2026-12-07T08:14:00Z  

---

## 1. Separated Honest Status Matrix

| Dimension | Status | Scope & Notes |
| --- | --- | --- |
| **UI IMPLEMENTATION** | **COMPLETE (VERIFIED)** | Safe dead-code & prompt cleanup (`CP01`), Gift Tax parity (`CP02`), and logged-in workspace shell/navigation/active-state alignment (`CP03`–`CP08`) verified with zero visual regressions. |
| **FRONTEND ACCEPTANCE** | **COMPLETE (VERIFIED LOCALLY)** | `npm run lint`, `npm run build`, `GITHUB_PAGES=true npm run build`, `826/826` domain unit tests, `44/44` Gift unit tests, targeted desktop/mobile Playwright E2E suites, automated D0/G04/D3.3/G02A/tamper gates, and headless Chromium visual checks (`0` console errors/warnings) all passed. |
| **PRODUCTION ACCEPTANCE** | **PENDING (WORK-OWNED `H12`)** | Live GitHub Pages deployment, hosted Supabase Edge/RLS verification, and production smoke checks remain owned by the release owner; no deployment or SQL/Edge mutation was executed. |

---

## 2. Checkpoint Manifests & Integrity Chain (`A → B → C`)

- **Checkpoint A (Baseline)**: `docs/evidence/rev08_candidate/checkpoint-a-manifest.json` — `1,162` source files, `370` frozen files, `treeSha256 = fbd6738e55a9d30172d8ac4c568ba68ad03e7079c85402c5703422bbf9b0d76c`.
- **Checkpoint B (Post-CP01/CP02)**: `docs/evidence/rev08_candidate/checkpoint-b-manifest.json` — `1,147` source files, `370` frozen files, `15` removed (12 proven zero-consumer dead `.tsx` files + 3 `.txt` prompt artifacts in `public/assets/aistudio/`), `0` modified, `0` frozen violations. Reversible patch stored at `docs/evidence/rev08_candidate/patches/cp01-dead-files-revert.patch`.
- **Checkpoint C (Final Candidate)**: `docs/evidence/rev08_candidate/checkpoint-c-manifest.json` — `1,147` source files, `370` frozen files, `treeSha256 = ab1bdc36646a86ef42c2e321b7cb23d1a5d66a7c02edfaacb4aa504124060075`, `0` frozen violations across `A→B`, `B→C`, and `A→C`.
- **Modified Source Files (`B → C`)**:
  1. `src/components/layout/TaxpayerReferenceRail.tsx` — normalized Activity active-state routing (`history`, `journey`, `corrections`, `verify`) while keeping `certificates` independently highlighted on the desktop rail.
  2. `src/components/layout/CitizenNavigation.tsx` — synchronized mobile bottom dock/menu active-state routing (`isCurrentAction`) across `taxpayer_home`/`dashboard` and Activity sub-routes.

---

## 3. Automated Gate Verification (`CP09`)

Executed via `node docs/evidence/rev08_candidate/verify-rev08-gates.mjs` (`logs/12-cp09-automated-gates.txt`):

1. **D0 Brand-Palette Lock (`d0-palette-gate-report.json`)**: **PASSED** — all locked `@theme` tokens in `src/index.css`, signed-in overrides in `taxpayer-sobaike-parity.css`, `#6D4BA8` withholding accent in `taxpay-design-transfer.css`, `#111827` tooltip in `taxpay-category-directory.css` intact; **0 occurrences** of prototype purple `#4548A5`.
2. **G04 Frozen-File SHA-256 & AST Gate (`g04-frozen-and-ast-report.json`)**: **PASSED** — `370/370` frozen files byte-identical `A → C`; `0` prohibited network/storage side effects in modified UI files.
3. **D3.3 Dashboard Preservation (`d33-comparison-report.json`)**: **PASSED** — `4/4` rendered viewport/state scenarios and `7/7` locked source assertions (`verifiedExternalTaxPositionReady = false`, `exampleMode = false`, DASH-02 always-visible cards, `BentoPaymentAnalytics`, `AuthenticatedDashboardPosition`, `AccountActivitySummary`) identical `B → C`.
4. **G02A Selector & Route Contract (`g02a-selector-and-route-report.json`)**: **PASSED** — `32` registered routes, `10` retired Office aliases (`home-2` fallback), `2` public HTML previews retained, and all `11/11` required UI selectors verified.
5. **Negative Tamper Self-Test (`negative-tamper-self-test.json`)**: **PASSED** — `3/3` synthetic fault injections (prototype purple `#4548A5`, frozen service SHA-256 mutation, D3.3 dashboard tamper) rejected non-zero.
6. **Build, Lint, Domain & Hygiene (`logs/13a`–`13d`)**: **PASSED** — `npm run lint` (`0` errors), `npm run build` (pass), `GITHUB_PAGES=true npm run build` (pass), `npm run test:domain` (`826/826` pass), `0` `.txt` prompt files or `.log` files in `public/` or `dist/`.

---

## 4. Visual Inspection (`playwright-cli` on `http://localhost:3000`)

Captured and inspected 8 rendered screenshots in `docs/evidence/rev08_candidate/screenshots/candidate-c/` (`0` console errors, `0` console warnings):
- `c-overview-desktop.png` (`1280x800`, EN): Preserved bento overview, hero donut, 3 KPI tiles, Payment relationships & Top beneficiaries cards, floating rail.
- `c-activity-desktop.png` (`1280x800`, EN): Rail highlights `Activity`; Activity tabs highlight `Transactions`; Convay unified table aligned.
- `c-certificates-desktop.png` (`1280x800`, EN): Dual active-state confirmed — desktop rail highlights `Tax credit certificates` while Activity tab highlights `Receipts & certificates`.
- `c-overview-mobile-bn.png` (`375x812`, BN): Compact mobile header, Noto Sans Bengali typography, bottom dock (`সংক্ষিপ্ত বিবরণ` active, `+ পরিশোধ` primary CTA), zero horizontal overflow.
- `c-journey-desktop.png`, `c-corrections-desktop.png`, `c-ledger-desktop.png`, `c-profile-desktop.png` (`1280x800`, EN): Verified `journey`/`corrections` highlight `Activity` on rail, `ledger` highlights `Tax ledger`, and unlinked demo profile guard renders cleanly.

---

## 5. Explicitly Recorded Gaps & Boundaries (Never Fabricated)

1. **`docs/evidence/rev10_4/logs/11-e2e-connected-cnp-rev9.txt`**: Absent from the Baseline A archive; recorded as `UNVERIFIED_HISTORICAL_LOG` and not fabricated.
2. **`tests/e2e/taxpayer-page-structure.spec.ts` (`verify` sub-tests)**: All `24/24` active signed-in route structure checks pass (`06d2-cp03-taxpayer-page-structure-active-routes.txt`). The legacy `verify` assertions expect standalone page markup, whereas `App.tsx` renders `?action=verify` as a `PublicServiceModal` overlay over `PublicLanding` (unchanged from Baseline A).
3. **`H12` Production Release Acceptance**: Owned by engineering/release owner; no production deployment or live Supabase mutation was executed.
