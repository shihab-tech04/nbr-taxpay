# Sohojkor Taxpayer V1 — Rev18 FINAL: What Is Done

**Date:** 10 December 2026  
**Scope:** Homepage-First, Backend-Preserved Accelerated UX/UI Closure (`shihab-tech04/nbr-taxpay`, V1 only; Main baseline `29a95fab7ff4cbd40b8cca75537ed45aec9b32a6` + preserved concurrent snapshot edits).

## 1. Batch A — Public Homepage (Home2) & Shared Public Shell (P0)
- **Compact Desktop Home2 (`DesktopView.tsx`, `slider2.css`)**: Eliminated the dead blue vertical void inside `All tax payments` (gap from copy to chips reduced from `61.8px` to `12px`; step cards cleanly fill the lower tile), tightened desktop hero height (`372.5px → 326px`) and total EN document height (`1260px → 1078px`; BN `950px`), bringing the entire top bento row (`All tax payments` bottom `951.8px → 822.5px`) cleanly inside a `1280×900` first viewport.
- **Design-System Typography (`home2.css`, `shared.tsx`, `DesktopView.tsx`, `MobileView.tsx`, `PublicShellShared.tsx`)**: Removed the redundant `Plus Jakarta Sans` / `Hind Siliguri` `@import` (0 remaining consumers in `src/`) and unified Home2 onto `Poppins` (EN) and `Noto Sans Bengali` (BN) with `>= 14px` body, card description, chip, button, and footer link copy (preserving compact `12px` micro-eyebrow/step numeral and `11px` 5-item mobile dock label for 320px fit).
- **Tablet & 13-Viewport Responsive Continuity (`MobileView.tsx`, `slider2.css`)**: Removed the `max-w-[430px]` tablet trap so `431px–959px` renders a balanced full-width responsive tablet layout (`768px` doc height `2018px → 1513px`) with 2-column Search + Guide and 6-column bento grid. Verified `0px` horizontal overflow across all 13 viewports (`320, 375, 390, 430, 431, 768, 900, 959, 960, 1024, 1280, 1440, 1920`).
- **Single Shared Public Shell Owner (`PublicShellShared.tsx`, `HeaderBrand.tsx`, `PublicHomeHeader.tsx`, `CitizenFooter.tsx`)**: Consolidated the official NBR + Sohojkor lockup (`PublicBrandLockup`), Home2 desktop/mobile header bar (`Home2HeaderBar`), and canonical 5-link public footer metadata (`PUBLIC_FOOTER_LINKS`, `Home2DesktopFooterBar`) across Home2 and supporting public pages (`User guide`, `Report`, `Glossary`, `Verify`).

## 2. Batch B — Private Workspace Shared Presentation Composition
- Created `src/components/screens/DashboardSharedComposition.tsx` (`DashboardSummaryMetricStrip`, `DashboardFollowupsShell`, `DashboardJourneySectionShell`, `DashboardEmptyState`).
- Consolidated `PreviewDashboardBento.tsx`, `User1DemoExperience.tsx`, and `TaxpayerDashboard.tsx` onto this shared presentation owner while preserving all distinct data providers, owner isolation, scenario/recorded boundaries, and duplicate-register removal.

## 3. Batch C — Authoritative Single Identity Card Convergence (C1–C5)
- Elevated `src/components/ui/TaxpayerIdentityCard.tsx` (`TaxpayerIdentityCard` + `TaxpayerIdentityDetailCard`) as the single authoritative pure presentation identity card derived from main payment's taxpayer card.
- Migrated all main (`TaxpayerTinSearchResultCard` in `TaxpayerTinLookup.tsx`, `SignedInTaxpayerCard` in `SignedInPaymentEnhancements.tsx`), Gift Tax (`GiftTaxEntryModal.tsx` lookup + confirmed), and Travel Tax (`TravelTax.tsx` passport lookup + confirmed) identity surfaces to consume it (`data-shared-identity-card="true"`).

## 4. Batch D & E — Verification, Hygiene, Audit & Clean Source ZIP
- Deleted platform-saved prompt attachment from `public/assets/aistudio/` so `public/` and `dist/` remain 100% leak-free.
- Updated only evidence-backed superseded sub-14px font-size expectations in `tests/e2e/public-homepage-redesign.spec.ts` (L158–161 & L276 per H02/H09); kept all behavioral, layout, overflow, radius, slide, and action checks strict.
- Verified post-final-edit gates: `npm run lint` PASS, `npm run test:domain` **885/885 PASS**, `NODE_ENV=production GITHUB_PAGES=true npm run build` PASS (`/nbr-taxpay/assets/`, startup budget **JS 186.1 KiB / 195 KiB, CSS 57.7 KiB / 82 KiB, 6/10 preloads**), `production-auth-boundary.spec.ts` **8/8 PASS**, Playwright E2E suites **261 passed, 0 failed**, `phase1-audit.mjs verify` **`allPassed: true`**, and verified clean source ZIP `/tmp/sohojkor-v1-rev18-clean-source.zip` (hash in `sohojkor-v1-rev18-clean-source.zip.sha256`).
