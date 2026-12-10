# WHAT IS DONE — SOHOJKOR TAXPAYER V1 (REV17)

## Completed Frontend Implementation (Batches A–D)

1. **Batch A — Mobile Transaction Detail Sheet Height Fix (`ID 41`, `ID 91`)**:
   - Updated `.taxpay-citizen-shell .taxpay-modal.taxpayer-transaction-detail` under `@media(max-width:650px)` in `src/styles/taxpay-taxpayer-reference.css` to `max-height: min(85dvh, var(--taxpay-modal-max-height-sheet))`.
   - Verified with original `tests/e2e/screenshot-ux-repair.spec.ts` (`21/21` active tests PASS across `mobile-320`, `mobile-375`, `desktop-1280`) and live Chromium measurement (`612px` at `320x720` = `0.85 * vh`, `690.2px` at `375x812` = `0.85 * vh`, both strictly `< 0.87 * vh`).

2. **Batch B — Dashboard Duplicate Register Removal & Unified `TaxpayerPageShell` (`IDs 07, 09, 10, 13, 14, 16, 19, 20, 60`)**:
   - Exported shared `TaxpayerPageShell` in `src/components/layout/TaxpayerPageStructure.tsx` and adopted it across all 13 P2 signed-in workspace views (`Overview`, `Beneficiaries`, `Transactions`, `Received payments`, `Tax journey`, `Issues & corrections`, `Tax ledger`, `Tax credit certificates`, `Receipts & certificates`, `Notifications`, `Taxpayer profile`, `Profile settings`, `Payment services`).
   - Removed standalone `<ReceivedPaymentNoticeRegister context="dashboard" />` from all three dashboard branches (`User1DemoExperience.tsx`, `PreviewDashboardBento.tsx`, `TaxpayerDashboard.tsx`) while keeping the exclusive full register in `Activity > Received payments` (`context="activity"`) and preserving unread popup dismissal, owner isolation, and summary metrics.
   - Unified `TaxpayerDashboard.tsx` width from `max-w-[1510px]` to `taxpayer-workspace mx-auto max-w-7xl`.
   - Updated `tests/e2e/disconnected-recipient-dashboard-activity.spec.ts` to assert absence of `recipient-dashboard-payments` on Overview and full register/read-unread/reload/isolation behavior in Activity (`PASS` in EN & BN).

3. **Batch C — Shared Identity Card, Copy Cleanup & Production Login Gating (`IDs 46, 47, 79, 81`)**:
   - Created `src/components/ui/TaxpayerIdentityCard.tsx` and adopted it in `GiftTaxEntryModal.tsx` (confirmed donor/donee cards) and `TravelTax.tsx` (confirmed passenger cards) with typed slots preserving existing classes, test IDs, edit/remove actions, and validation (`15/15` Gift Tax PASS, `35/35` Travel Tax PASS).
   - Fixed verb copy `logout` -> `log out` / `Logout` -> `Log out` in `GiftTaxEntryModal.tsx` and `TaxpayerLoginDialog.tsx`.
   - Gated preview account dropdown & recovery password hint in `TaxpayerLoginDialog.tsx` behind `!import.meta.env.PROD || import.meta.env.VITE_SUPABASE_DISABLED === 'true'` (`8/8` `production-auth-boundary.spec.ts` PASS on exact `GITHUB_PAGES=true` build).

4. **Batch D — Public Home2 & Unified Public Supporting Shell (`IDs 73, 74, 76`)**:
   - Updated `src/components/screens/home2/i18n.ts` (EN & BN) so the Payment history card explicitly displays **Payment activity**, **Tax ledger**, and **Payment certificates**.
   - Removed the floating white capsule from `.home2-slider2__controls` in `src/components/screens/home2/slider2.css` while preserving subtle accessible buttons, focus rings, and mobile swipe.
   - Unified `PublicHomeHeader.tsx` (removed center nav; fixed desktop right-alignment in `src/styles/taxpay-citizen.css`) and `CitizenFooter.tsx` (unified Home2 links & included `glossary`) across User guide, Report, Glossary, and public supporting pages (`30/30` Home2 PASS, `26/26` mobile public shell PASS, `6/6` Group 03 PASS, `16/16` navigation integrity PASS).

5. **Batch E — Verification, Translations, Clean Source Archive & Integrity Audit (Post-Concurrent-Snapshot Reconciled)**:
   - Preserved all concurrent engineering allocation-jurisdiction / single-recipient identity snapshot hunks untouched and confirmed all Rev17 UI fixes remained intact alongside them.
   - Refreshed the EN/BN translation inventory (`docs/evidence/rev17_final/rev17-translation-inventory.xlsx` with `3,017` pairs + `docs/evidence/rev17_final/rev17-changed-translations.csv` isolating the `14` Rev17 changed pairs marked `PENDING_CLIENT_REVIEW`).
   - Built, reopened, extracted, and verified ONE clean source archive (`/tmp/sohojkor-v1-rev17-clean-source.zip` — outside the workspace so zero nested ZIPs exist inside the repo) with external post-creation SHA-256 (`docs/evidence/rev17_final/sohojkor-v1-rev17-clean-source.zip.sha256`) and full extraction/CRC/per-file-hash/extracted-audit proof (`docs/evidence/rev17_final/logs/13-zip-verification.txt`).
   - Post-final-edit gates all PASS locally: `tsc --noEmit` (`0` errors), `npm run test:domain` (`885/885` PASS), `GITHUB_PAGES=true npm run build` (`/nbr-taxpay/assets/` verified), startup budget (`JS 185.6 KiB, CSS 57.8 KiB, 6 preloads`), `production-auth-boundary.spec.ts` (`8/8` PASS), targeted Playwright E2E suites including `gift-tax-entry` (`15/15`), `priority01-correction-modal-contract` (`5/5`), `amar-kor-brand` (`4/4`), and `other-tax-batch-v11` (`10/10`) with `0` failures, `12` clean live Chromium screenshots covering desktop/mobile/public/User1/Activity-Received/User2 views, and `phase1-audit.mjs verify` (`allPassed: true`, `d0/g04/hygiene/negativeTamperSelfTest: true`, tree SHA-256 `b3fe10569c22d6be57e6a843de4f12fcded871602aeba23670a21566caeb7730`).
