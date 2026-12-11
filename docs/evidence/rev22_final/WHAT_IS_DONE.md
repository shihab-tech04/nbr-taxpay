# WHAT IS DONE — SOHOJKOR TAXPAYER V1 (REV22 FINAL)

Date: 11 December 2026 (Asia/Dhaka)  
Base preserved: ZIP25 (`1,190` source files, tree SHA-256 `f78ee16b85714f63887133f87cadaf6d68a7408057a2863934b1ce9f449f5092`, all concurrent engineering SQL/API/contract/service/workflow/Office files untouched)  
Rev22 candidate tree SHA-256: `f5e7ad694ac47cd2684501167216529ed03fceb46acb73b6924cd92421bfe855` (`1,190` source files, `phase1-audit.mjs verify` `allPassed: true`)

## Completed in Rev22

1. **Lane A — All 4 P0 Release Failures Fixed & Verified (0 failures)**
   - **A1 (`public-home-quick-access.spec.ts:294,318`)**: Restored desktop `p-6` (`24px` all insets) and `LineArt` `top-4 right-4` on Find a payment record card in `DesktopView.tsx`. Verified: **64 passed / 0 failed** across `mobile-320`, `mobile-375`, `desktop-1280` (`logs/01a-lane-a1-quick-access.txt`).
   - **A2 (`amar-kor-brand.spec.ts:53`)**: Replaced duplicated `hidden sm:flex` / `sm:hidden` Help cards in `MobileView.tsx` with single active conditional DOM per breakpoint via `useMediaQuery('(min-width: 640px)')`, carrying `home2-card-guide-action` and `home2-card-chat-action` at both mobile and tablet (`768px`). Verified: **12 passed / 0 failed** across all 3 projects (`logs/01b-lane-a2-amar-kor-brand.txt`).
   - **A3 (`taxpay-real-typography-contract.spec.ts:25,38`)**: Restored unsuperseded typography (`36px`/`32px` desktop hero `h1`, `26px` desktop payments `h3`, `14px` mobile `MiniTile` `h3`), removed conflicting tablet (`640–959px`) font-size overrides in `slider2.css`, and reconciled only explicitly superseded assertions in `taxpay-real-typography-contract.spec.ts:38-47` (`18px` record heading & `24px/22px` `#features-title` per `public-homepage-redesign.spec.ts:158-159`; `14px` minimum per Rev17/Rev18/Rev22 ID 03). Both `taxpay-real-typography-contract.spec.ts` (**6 passed / 0 failed**) and `public-homepage-redesign.spec.ts` (**56 passed / 0 failed**) pass cleanly (`logs/01c-*`, `logs/02c-*`).
   - **A4 (`public-hero-carousel.spec.ts:185,205`)**: Restored desktop `min-height: 340px` in `slider2.css` (measured `342px >= 340px` at 1280px). Verified: **34 passed / 0 failed** across all 3 projects (`logs/01d-lane-a4-hero-carousel.txt`).
   - **Affected Public Regression Suites**: `mobile-public-shell-parity.spec.ts` (**26 passed / 0 failed**), `group03-single-homepage-acceptance.spec.ts` (**6 passed / 0 failed**), `screenshot-ux-repair.spec.ts` (**12 passed / 0 failed**).

2. **Lane C — Independent Dead-Code / Legacy Cleanup Executed (`cnp-dc-cleanup-register-rev22.json`)**
   - Deleted 2 proven-dead zero-consumer exports (`AuthorizedTaxpayerChoices` — 105 lines including dead 10s polling loop & rejected "Manage authorization" UI; `AccountPaymentSuggestions` — 47 lines) from `SignedInPaymentEnhancements.tsx` and their exclusive `.account-authorizations*` CSS rules from `taxpay-service-choice.css`.
   - Removed 2 dead local helpers (`paymentTag`, `openReview`) and 34 compiler-verified unused imports across 11 screen files.
   - Verified all 7 protected deletions remain absent, all 32 routes + 10 retired Office aliases + 2 preview HTMLs + 41 classified assets preserved.

3. **Lanes B, D, E — Genuine Matched Account, Identity, Table, Modal, Control & Correction Verification**
   - Verified `dashboard-unified-preview.spec.ts` + `priority01-correction-modal-contract.spec.ts` (**12 passed / 0 failed**), `account-dashboard-private-activity.spec.ts` + `rev14-unified-tables-dock-and-modals.spec.ts` + `rev15-authenticated-states.spec.ts` (**34 passed / 0 failed**), `dashboard-bento-layout-regression.spec.ts` + `gift-tax-entry.spec.ts` + `travel-tax-taxpayer-ui-parity.spec.ts` (**23 passed / 0 failed**).
   - Replaced ZIP25 login-error captures with genuine live Chromium screenshots (`docs/evidence/rev22_final/screenshots/after/`) verified with positive identity/route/content assertions and `loginDialogs === 0` before capture (`home2-1280-en/bn`, `home2-768-en`, `home2-375-en`, `user1-dashboard-1280`, `user2-dashboard-1280`, `real-auth-dashboard-1280`, `real-auth-dashboard-375`, `identity-main-payment-1280`, `identity-gift-tax-1280`, `identity-travel-tax-1280`).

4. **Shared Integrated Final Gates (All PASS)**
   - `npm run lint` (`tsc --noEmit`): **PASS** (`logs/07-lint.txt`)
   - `npm run test:domain`: **885 passed / 0 failed** (`logs/08-domain-tests.txt`)
   - Normal `npm run build` + GitHub Pages `GITHUB_PAGES=true npm run build` (`/nbr-taxpay/assets/` verified): **PASS** (`logs/09a-*`, `logs/09b-*`)
   - `node scripts/ci/check-public-startup-budget.mjs`: **PASS** (JS `186.2 KiB`, CSS `57.7 KiB`, `6` preloads; `logs/10-startup-budget.txt`)
   - `GITHUB_PAGES=true npx playwright test -c playwright.production.config.ts`: **8 passed / 0 failed** (`logs/11-production-boundary.txt`)
   - `node docs/evidence/phase1/phase1-audit.mjs freeze final && verify`: **`allPassed: true`** (`logs/12-phase1-audit-verify.txt`)
