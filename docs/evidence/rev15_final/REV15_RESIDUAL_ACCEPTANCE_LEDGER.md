# SOHOJKOR TAXPAYER V1 — REV15 RESIDUAL ACCEPTANCE LEDGER

- **Governing Brief**: `Sohojkor_V1_Gemini_Residual_Acceptance_Master_Rev15.txt` + binding `Sohojkor_V1_Frozen_Requirements_Reference_A-D.txt`
- **Scope**: **Frontend ONLY** (`Taxpayer V1`). Frozen backend/services/contracts/data/config/workflows/tokens preserved unmodified. Office UI (`src/components/office-ui/*`, `src/styles/office-*.css`), Citizen V2, Nadia-owned work, and hosted LIVE production untouched.
- **Audit Gate (`docs/evidence/phase1/phase1-audit.mjs verify`)**: `allPassed: true` (`d0: true`, `g04: true`, `hygiene: true`, `negativeTamperSelfTest: true`)
  - **Baseline Tree SHA-256**: `1bd7743bfcd16e4fcd4a676f548ddcf37ed761e5250f151e199d2840ec5c6fc3`
  - **Final Tree SHA-256**: `15ee5fd603d51916cb445780fd2b9a5d01fd4dc4d822ac314ad003d93aa1979c`
  - **Live Tree SHA-256**: `15ee5fd603d51916cb445780fd2b9a5d01fd4dc4d822ac314ad003d93aa1979c` (`fileCount: 1181`, `frozenFileCount: 391`)

---

## 1. Executive Summary Across Priorities 1–5

| Priority | Title | Local Frontend Status | Key Proof & Changes |
| :--- | :--- | :--- | :--- |
| **Priority 1** | Tax Correction (`P1-20..30`, `RA1-01..12`) | **LOCAL VERIFIED (LOCKED & PRESERVED)** | Preserved `src/utils/correctionAttribution.ts`; `tests/e2e/priority01-correction-modal-contract.spec.ts` **12 passed, 3 project-gated skips, 0 failed** (`logs/06c-p1-correction.txt`). `CorrectionInquiries.tsx` authenticated backend parity remains an external backend handoff. |
| **Priority 2** | Logged-In View 100% (`P1`, `P2-01..13`, `P2-G01..10`) | **LOCAL VERIFIED** | Verified signed-in Home/Overview, Activity, Tax Ledger (`EventBasedTaxLedger`), Tax Journey, Certificates, Notifications, Beneficiaries, Private Payment Services EN/BN (`P2-13`), language settings, linked `user1`/`user2` states, and `--taxpay-mobile-dock-clearance` (`logs/05`, `06`, `06b`, `08a`, `08b`, `08c`, `08d`). |
| **Priority 3** | Unified Modals (`MOD01-12` / `P3-10..20`) | **LOCAL VERIFIED** | Reconciled `45` active reachable `<TaxPayModal>` instances across `34` consumers + `1` retired `ParallelTaxpayerDraftDialog` + `5` active independent overlays + `1` Office (`6` classified) + `10` active & `1` reserved (`1140px`) width tokens (`mod-instance-register-rev15.json`). Fixed nested `#modal-8`/`#modal-3b` Escape & `payment-draft-exit-overlay` coverage in `rev15-authenticated-states.spec.ts` (`14 passed, 4 skipped`, `logs/06b-rev15-auth-states.txt`) + all MOD10 suites (`logs/07a`–`07d`). |
| **Priority 4** | Unified Tables (`P1-C`, `P1-G04`) | **LOCAL VERIFIED (1 REAL CSS FIX)** | Fixed `.beneficiary-directory__header-select` `min-height: 24px -> 44px` in `src/styles/taxpay-unified-table.css:1680`. Verified `border-collapse: separate`, `0px 2px` spacing, `#F3F5F8`/`#FFFFFF`, `14px`/`16px` typography, `>= 44px` interactive controls, right-aligned amount, and mobile cards (`logs/05`, `06`, `07d`). |
| **Priority 5** | Dead Code & Hygiene Audit | **COMPLETE (0 REMOVABLE LEFT)** | AST reachability scan across `378` files in `src/`: `322` reachable from `src/main.tsx` + `src/App.tsx`, `56` retained guarded unreachable (`8` Office UI + `5` frozen service/data modules + `41` historical unused image assets + `2` vendor docs). All `7 RETIRED_DEAD_FILES` stay deleted and guarded in `tests/modalShellTokens.test.ts`. |

---

## 2. Priority 5 — AST Dead-Code & Hygiene Audit

### Retired Dead Files Removed & Guarded (`7 / 7`)
1. `src/components/layout/Footer.tsx`
2. `src/components/screens/AuditTrail.tsx`
3. `src/components/screens/OfficerHome.tsx`
4. `src/components/screens/OfflineEvidence.tsx`
5. `src/components/screens/ParallelTaxpayerDraftDialog.tsx`
6. `src/components/screens/PaymentSearch.tsx`
7. `src/styles/taxpay-parallel-taxpayer-draft.css`

### Retained Guarded Unreachable Categories (`56 / 56`)
- **8 Office UI files (out-of-scope)**: `OfficeControls.tsx`, `OfficeLayout.tsx`, `OfficeTheme.tsx`, `OfficeSourceLoginSlider.tsx`, `index.ts`, `themes.ts`, `office-auth-source.css`, `office-design.css`
- **5 Frozen service/data modules**: `demoPaymentTransactions.ts`, `nbrLogoData.ts`, `adapters.ts`, `disconnectedSupabaseSdk.ts`, `headApplicability.ts`
- **41 Historical unused image assets**: `src/assets/*` & `src/components/screens/home2/assets/hero.webp`
- **2 Vendor docs**: `src/vendor/qrcode-generator/LICENSE`, `src/vendor/qrcode-generator/README.md`

---

## 3. Defects Fixed & Verified in Rev15

| Artifact | Fix Applied | Verification Proof |
| :--- | :--- | :--- |
| `src/styles/taxpay-unified-table.css:1680` | Updated `.taxpay-taxpayer-reference .beneficiary-register-frame .beneficiary-directory__header-select` `min-height` from `24px` to `44px`. | `logs/05-rev14-spec.txt`, `logs/06-rev15-residual.txt` |
| `tests/e2e/rev15-residual-acceptance.spec.ts` | Updated public Walk-in payment entry from `home-2` (`Pay income tax` -> `Walk-in payment` -> `WalkInDiscardConfirmation`). | `logs/06-rev15-residual.txt` (**6 passed, 6 skipped, 0 failed**) |
| `tests/e2e/rev15-authenticated-states.spec.ts` | Fixed mocked API contracts (`/corrections`, `/corrections/notices`, `received-notices`), `user2` routes, nested `#modal-8`/`#modal-3b` Escape assertions, and signed-in `payment-draft-exit-overlay` coverage. | `logs/06b-rev15-auth-states.txt` (**14 passed, 4 skipped, 0 failed**) |

---

## 4. Visual Screenshots (`docs/evidence/rev15_final/screenshots/`)

1. `desktop-home2-en.png` — Public Home2 desktop EN landing (`0` console errors/warnings)
2. `desktop-home2-bn.png` — Public Home2 desktop BN landing (`0` console errors/warnings)
3. `desktop-user1-dashboard-en.png` — Signed-in `user1` overview desktop dashboard
4. `desktop-event-ledger-table.png` — Unified Event Ledger desktop table (`14px`/`16px`, `0px 2px` row spacing, right-aligned amount)
5. `desktop-modal-verify.png` — Shared `<TaxPayModal>` desktop verify modal (`920px` width token)
6. `mobile-375-modal-verify.png` — Shared `<TaxPayModal>` mobile `375px` bottom sheet (`<= 650px`)
7. `mobile-375-services-dock-clearance.png` — Mobile `375px` bottom dock clearance (`paddingBottom >= dockHeight + 20px`)

---

## 5. Automated Verification Logs (`docs/evidence/rev15_final/logs/`)

- `01-domain-tests.txt`: `npm run test:domain` -> **859 passed, 0 failed, 0 skipped**
- `02-lint.txt`: `npm run lint` (`tsc --noEmit`) -> **exit 0**
- `03-build.txt`: `npm run build` -> **exit 0**
- `04-ghpages-build.txt`: `VITE_BASE_PATH=/taxpay/ npm run build` -> **exit 0** (restored `/` `dist/` build cleanly)
- `05-rev14-spec.txt`: `tests/e2e/rev14-unified-tables-dock-and-modals.spec.ts` -> **8 passed, 10 project-gated skips, 0 failed**
- `06-rev15-residual.txt`: `tests/e2e/rev15-residual-acceptance.spec.ts` -> **6 passed, 6 project-gated skips, 0 failed**
- `06b-rev15-auth-states.txt`: `tests/e2e/rev15-authenticated-states.spec.ts` -> **14 passed, 4 project-gated skips, 0 failed**
- `06c-p1-correction.txt`: `tests/e2e/priority01-correction-modal-contract.spec.ts` -> **12 passed, 3 project-gated skips, 0 failed**
- `07a-mod10-login-receipt.txt`: `receipt-modal-unification` + `taxpayer-login-popup` (`VITE_SUPABASE_DISABLED=true`, `DISABLE_HMR=true`) -> **24 passed, 4 project-gated skips, 0 failed**
- `07b-mod10-travel-gift.txt`: `travel-receipt-modal-parity` + `gift-tax-ui-parity` -> **18 passed, 0 skipped, 0 failed**
- `07c-mod10-walkin-resume-parity.txt`: `walkin-challan-document-modal` + `payment-login-resume` + `taxpay-modal-reference-parity` -> **28 passed, 0 skipped, 0 failed**
- `07d-mod10-draft-footer-and-tables.txt`: `travel-tax-shared-modal-draft-footer` + `payment-draft-footer-layout` (**17 passed, 16 skipped, 0 failed**) & `taxpay-three-table-parity` (**19 passed, 2 skipped, 0 failed**)
- `08a-account-and-notices.txt`: `authenticated-received-notice-mount` (**12 passed, 0 failed**) & `independent-received-notice-state` + `taxpay-notification-register-ux` + `dashboard-v11-journey-month` (**12 passed, 0 failed**)
- `08b-pkg05-full-enabled.txt`: `package05-notifications-certificates-footers.spec.ts` (notice flags enabled) -> **16 passed, 0 skipped, 0 failed**
- `08c-account-journey-beneficiaries.txt`: `account-tax-journey-private` + `beneficiaries-activity-parity` -> **40 passed, 6 project-gated skips, 0 failed**
- `08d-ledger-workspace-cleanup.txt`: `event-based-ledger-payment-history` + `secure-workspace-correction-retry` + `citizen-copy-cleanup` -> **38 passed, 6 project-gated skips, 0 failed**
- `09-phase1-audit-verify.txt`: `phase1-audit.mjs freeze final && phase1-audit.mjs verify` -> **`allPassed: true`**
- `10-zip-verification.txt`: Clean source archive integrity, SHA-256 parity across extracted files, and extracted `phase1-audit.mjs verify` -> **passed**

### Skip Reconciliation
- Every `skipped` entry across `05`, `06`, `06b`, `06c`, `07a`, `07d`, `08c`, and `08d` is strictly `test.skip(info.project.name !== ...)` viewport/device deduplication across `mobile-320`, `mobile-375`, and `desktop-1280` (except 1 `mobile-375` mobile/desktop viewport split where the counterpart executes on `desktop-1280`). Zero unexplained feature skips exist (`08a` & `08b` executed with all notice rollout flags enabled).

---

## 6. Honest External Handoffs (`UNVERIFIED` Outside Local Sandbox)
1. **Backend Integration Parity**: `CorrectionInquiries.tsx` authenticated backend parity and live Edge/RPC migrations remain external backend scope.
2. **Hosted CI & GitHub Pages**: Full GitHub Actions (`Node 24.21.0`) workflows and live GitHub Pages deployment were not triggered from this isolated sandbox.
3. **Physical Mobile Hardware & Design Sign-off**: Physical iOS Safari, Android Chrome, screen reader, and Arif Sir final visual sign-off remain outside headless Chromium emulation.
