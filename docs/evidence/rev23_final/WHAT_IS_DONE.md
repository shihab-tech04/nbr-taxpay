# WHAT IS DONE — SOHOJKOR TAXPAYER V1 (REV23 FINAL — ZIP26 RESIDUAL CLOSEOUT)

Date: 11 December 2026 (Asia/Dhaka)  
Base preserved: ZIP26 / Rev22 Final (`1,190` source files, tree SHA-256 `f5e7ad694ac47cd2684501167216529ed03fceb46acb73b6924cd92421bfe855`; all Lane A 4 P0 fixes, shared shells/cards/tables/modals, 7 protected deletions, and concurrent engineering SQL/API/contract/service/workflow/Office files untouched)  
Rev23 candidate tree SHA-256: `947d0bd441dc7c1ec72d6148a2c90ea292611114d07257b98d3919e0e096bfee` (`1,190` source files, `phase1-audit.mjs verify` `allPassed: true`)

## Residual Queues Closed in Rev23 (Q1–Q3 Only)

1. **Q1 — Dead-Code & Package Audit Closeout (`58–64`, `CNP01–08/DC01–10`)**:
   - Saved strict ZIP26 compiler inventory (`logs/01a-pre-cleanup-tsc-unused.txt`: `46` diagnostics) and post-cleanup proof (`logs/01b-post-cleanup-tsc-unused.txt`: `4` justified KEEPs remaining — `OfficeSourceLoginSlider.tsx` [Office UI], `confirmedPaymentCertificate.ts` [frozen `src/services/`], `AuthorizationRequestPopup.tsx` & `SharedReviewRequests.tsx` [G04 baseline AST boundary]).
   - Safely removed **`42` unused bindings**: `24` unused default `React` imports under `"jsx": "react-jsx"` and `18` non-React unused bindings across `10` screen/layout files (`PublicHelpChat.tsx`, `AccountCenter.tsx`, `AccountReviewHistory.tsx`, `BentoPaymentAnalytics.tsx`, `DemoPaymentActivity.tsx`, `GiftTaxEntryModal.tsx`, `GuestPayment.tsx`, `NotificationsView.tsx`, `TravelTax.tsx`, `User1DemoExperience.tsx`).
   - Migrated dormant source-text assertions in `tests/unifiedTaxPayTables.test.ts` from checking unused imports to checking rendered `<TaxPayOfficeRegisterToolbar`, `<TaxPayOfficeRegisterFilters`, `<TaxPayOfficeRegisterFooter`, and `TaxPayDataTable.tsx` ownership (**885/885 domain tests PASS**).
   - Completed factual `package.json` audit (`logs/01c-package-audit.json` + dynamic `import()` verification): confirmed `html2canvas-pro` and `jspdf` are active via dynamic imports (`universalCertificateExport.ts`, `receiptDocumentExport.ts`); reported `6` zero-reference packages (`@google/genai`, `express`, `dotenv`, `motion`, `autoprefixer`, `@types/express`) to ChatGPT without altering `package.json` or `package-lock.json`.

2. **Q2 — Matched Account/View & Selected Identity Equivalence (`01–21, 46–48, 60, 87`)**:
   - Recaptured and visually inspected all `11` live Chromium screenshots (`docs/evidence/rev23_final/screenshots/` + `matched-account-identity-matrix-rev23.json`) with **`errorAlerts: 0`**, `loginDialogs: 0`, and `overflowX: 0`:
     - Matched-state populated (`৳ 25,000` / `৳ ২৫,০০০.০০`) & clean zero-error empty states across `User1`, `User2`, and linked `Real-Auth` (`1280px` EN, `1280px` BN, `375px` EN with responsive rail collapse `railVisible: false`).
     - Matched **selected** `TaxpayerIdentityCard` across Main Payment (`Taxpayer name Us** 1 · Individual TIN 111*********`), Gift Tax (`U*** * 111********* Change Remove`), and Travel Tax (`1 SAMPLE BANGLADESHI PASSENGER · Bangladeshi ••••3456`).

3. **Q3 — Affected Consumer, Table/Modal/A11y/Bilingual & Integrated Final Gates (All PASS post-cleanup)**:
   - `dashboard-unified-preview.spec.ts` + `priority01-correction-modal-contract.spec.ts` (**12 passed / 0 failed**, `logs/04a-dashboard-and-correction.txt`).
   - `dashboard-bento-layout-regression.spec.ts` + `gift-tax-entry.spec.ts` + `travel-tax-taxpayer-ui-parity.spec.ts` (**23 passed / 0 failed / 1 GIFT-01 skip** under `VITE_SUPABASE_DISABLED=true`, `logs/04b-bento-gift-travel.txt`; **GIFT-01 separately passed 1/1** under `VITE_SUPABASE_DISABLED=false` in `logs/04e-rev14-mobile375-and-gift01.txt`).
   - `account-dashboard-private-activity.spec.ts` (**24 passed / 0 failed**, `logs/04c1-private-activity.txt`).
   - `rev14-unified-tables-dock-and-modals.spec.ts` + `rev15-authenticated-states.spec.ts` (`desktop-1280`: **10 passed / 0 failed / 2 mobile-only skips**, `logs/04c2-rev14-rev15.txt`; `rev14` `mobile-375`: **3 passed / 0 failed / 3 desktop-only skips**, `logs/04e-*`).
   - `package05-notifications-certificates-footers.spec.ts` (**8 passed / 0 failed**, `logs/04d-package05-notifications-certificates.txt`).
   - `public-home-quick-access.spec.ts` (`desktop-1280`: **24 passed / 0 failed / 2 skips**, `logs/04e-*`).
   - `taxpay-modal-reference-parity.spec.ts` + `taxpay-three-table-parity.spec.ts` + `citizen-navigation.spec.ts` (`desktop-1280` **23 passed / 6 mobile skips** + `mobile-375` **10 passed / 3 desktop skips**, including `@axe-core/playwright` zero serious violations & EN/BN parity, `logs/04f-tables-modals-a11y-bilingual.txt`).
   - `npm run lint` (`logs/02-lint.txt`): **PASS**.
   - `npm run test:domain` (`logs/03-domain-tests.txt`): **885 passed / 0 failed**.
   - Normal `npm run build` (`logs/05a-*`) + `GITHUB_PAGES=true npm run build` (`logs/05b-*`, `/nbr-taxpay/assets/`): **PASS**.
   - `node scripts/ci/check-public-startup-budget.mjs` (`logs/06-startup-budget.txt`): **PASS** (`JS 186.2 KiB, CSS 57.7 KiB, 6` preloads).
   - `GITHUB_PAGES=true npx playwright test -c playwright.production.config.ts` (`logs/07-production-boundary.txt`): **8 passed / 0 failed**.
   - `node docs/evidence/phase1/phase1-audit.mjs freeze final && verify` (`logs/08-phase1-audit-verify.txt`): **`allPassed: true`**.
