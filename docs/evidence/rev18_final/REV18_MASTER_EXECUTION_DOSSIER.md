# Sohojkor Taxpayer V1 — Rev18 FINAL Master Execution Dossier

**Mandate:** `SOHOJKOR TAXPAYER V1 — GEMINI REV18 FINAL: HOMEPAGE-FIRST, BACKEND-PRESERVED ACCELERATED UX/UI CLOSURE MASTER` (`10 December 2026`)  
**Repository:** `shihab-tech04/nbr-taxpay` (V1 only; Main baseline `29a95fab7ff4cbd40b8cca75537ed45aec9b32a6` + preserved concurrent snapshot)  
**Runtime Environment:** Container Node `v22.23.5` (Node 24 CI parity marked `UNVERIFIED`)

---

## 1. Before / After Home2 Computed Geometry Proof (`home2-before-after-geometry-rev18.json`)

| Metric | BEFORE (`1280×900` EN) | AFTER (`1280×900` EN) | AFTER (`1280×900` BN) |
| --- | ---: | ---: | ---: |
| Document height | `1260px` | **`1078px`** (`-182px`) | **`950px`** |
| Hero height | `372.5px` | **`326px`** (`-46.5px`) | compact |
| `#features-title` top | `508px` | **`431px`** (`-77px`) | above fold |
| `All tax payments` top → bottom | `565.5px → 951.8px` (clipped below 900px) | **`473px → 822.5px`** (100% above fold!) | 100% above fold |
| Copy-to-chips gap inside `All tax payments` | `61.8px` (+ `min-h-28` void) | **`12px`** (dead void eliminated) | `12px` |
| Font stack (`.home2-v2-type`) | `"Plus Jakarta Sans", "Hind Siliguri"` | **`Poppins, "Noto Sans Bengali"`** | **`"Noto Sans Bengali", Poppins`** |
| Guide button / History row / Card body font size | `13px` / `12.5px` / `14px` | **`14px` / `14px` / `14px`** | **`>= 14px`** |
| Tablet `768×1024` container & height | `430px` phone trap (`169px` side gutters), `2018px` | Full-width responsive (`max-w-[920px]`), **`1513px`** (`-505px`) | full-width |
| 13-Viewport Horizontal Overflow (`320..1920`) | `0px` (with tablet trap) | **`0px` across all 13 viewports** | **`0px`** |

---

## 2. Exact Rev18 Changed & Created Files (Zero Frozen Backend/Contract Edits)

- **Created (Pure Presentation):**
  - `src/components/layout/PublicShellShared.tsx` (single public brand lockup, Home2 header/footer bars, canonical `PUBLIC_FOOTER_LINKS`)
  - `src/components/screens/DashboardSharedComposition.tsx` (shared dashboard metric strip, Follow-ups shell, My tax journey shell, empty state)
- **Modified (Batch A — Home2 & Public Shell):**
  - `src/components/screens/home2.css`
  - `src/components/screens/home2/slider2.css`
  - `src/components/screens/home2/HeaderBrand.tsx`
  - `src/components/screens/home2/shared.tsx`
  - `src/components/screens/home2/views/DesktopView.tsx`
  - `src/components/screens/home2/views/MobileView.tsx`
  - `src/components/layout/PublicHomeHeader.tsx`
  - `src/components/layout/CitizenFooter.tsx`
- **Modified (Batch B — Narrow Presentation-Only Dashboard Convergence per Section 4):**
  - `src/components/screens/PreviewDashboardBento.tsx`
  - `src/components/screens/User1DemoExperience.tsx`
  - `src/components/screens/TaxpayerDashboard.tsx`
- **Modified (Batch C — Single Authoritative Identity Card Convergence):**
  - `src/components/ui/TaxpayerIdentityCard.tsx`
  - `src/components/ui/TaxpayerTinLookup.tsx`
  - `src/components/screens/SignedInPaymentEnhancements.tsx`
  - `src/components/screens/TravelTax.tsx`
- **Modified (Batch D/E — Audit & Evidence-Backed Typography Alignment):**
  - `docs/evidence/phase1/phase1-audit.mjs` (added `docs/evidence/rev18_final` to `EVIDENCE_ROOTS` and documented Rev18 Section 4 narrow rationale)
  - `tests/e2e/public-homepage-redesign.spec.ts` (updated only superseded sub-14px font-size assertions on L158–161 & L276 per H02/H09; zero behavioral relaxation)
- **Deleted (Hygiene):**
  - `public/assets/aistudio/Sohojkor_V1_Gemini_Rev18_Homepage_First_Backend_Preserved_UX_UI_Closure_Master_FINAL_0a3e0803.txt` (platform upload removed so `public/` & `dist/` have zero leaks)

---

## 3. Post-Final-Edit Verification Summary (`docs/evidence/rev18_final/logs/`)

| Gate / Suite | Log File | Result |
| --- | --- | --- |
| TypeScript check (`npm run lint`) | `01-lint.txt` | **PASS** (0 errors) |
| Domain unit tests (`npm run test:domain`) | `02-domain-tests.txt` | **PASS (885 / 885)** |
| Exact `pages.yml` build (`NODE_ENV=production GITHUB_PAGES=true`) | `03-ghpages-build.txt` | **PASS** (`/nbr-taxpay/assets/`) |
| Published startup budget (`check-public-startup-budget.mjs`) | `05-startup-budget.txt` | **PASS** (JS `186.1/195 KiB`, CSS `57.7/82 KiB`, `6/10` preloads) |
| Production auth boundary (`playwright.production.config.ts`) | `04-production-boundary.txt` | **PASS (8 / 8)** |
| Phase 1 audit (`phase1-audit.mjs verify`) | `06-phase1-audit.txt` | **PASS** (`allPassed: true`, `d0: true`, `g04: true`, `hygiene: true`, `negativeTamperSelfTest: true`) |
| Home2 redesign E2E (`desktop-1280` & `mobile-375`) | `07a-e2e-public-home2-desktop.txt`, `07b-e2e-public-home2-mobile.txt` | **PASS (56 / 56; 4 skipped)** |
| Public shell parity & Group 03 single-homepage E2E | `08a-e2e-public-shell-and-group03.txt` | **PASS (23 / 23; 7 skipped)** |
| Navigation integrity & screenshot UX repair E2E | `08b-e2e-nav-and-ux-repair.txt` | **PASS (43 / 43; 13 skipped)** |
| Rev14/Rev15 unified tables, dock, modals & auth states E2E | `09b-e2e-rev14-rev15-desktop.txt`, `09c-e2e-rev14-rev15-mobile375.txt` | **PASS (22 / 22; 10 skipped)** |
| Dashboard unified preview & Priority 01 correction modal E2E | `10a-e2e-dashboard-unified-and-correction.txt` | **PASS (21 / 21; 3 skipped)** |
| Disconnected recipient, Bento regression & Gift Tax E2E | `10b-e2e-bento-and-gift-tax.txt` | **PASS (44 / 44; 2 skipped)** |
| Travel Tax 2026 journeys E2E (`desktop-1280`) | `11a-e2e-travel-tax-desktop.txt` | **PASS (35 / 35; 3 skipped)** |
| Taxpayer reference design E2E (`desktop-1280` & `mobile-375`) | `11b-e2e-taxpayer-reference-design.txt` | **PASS (22 / 22; 6 skipped)** |
| Clean source ZIP build + reopen + extract + audit proof | `13-zip-verification.txt` | **PASS** (external `.sha256` recorded) |

---

## 4. Concise 97-Item Master Closure Register (IDs 01–97 & X01–X14 Crosswalk)

| Scope Group | IDs & Legacy Crosswalk | Status | Evidence Reference |
| --- | --- | --- | --- |
| **Homepage Compact Composition, Fonts & Responsive (Batch A)** | **IDs 71–79, 03, 80, 81, 89** (`H01–H09`, `P09`, `P1-01..06`, `P2-01..04`) | **VERIFIED** (exact concept artwork pixel sign-off & HP-06/07 CTA placement conflict: **`UNVERIFIED`** pending recovered image) | `home2-before-after-geometry-rev18.json`, `screenshots/before/*`, `screenshots/after/home2-*`, `07a/07b`, `08a` |
| **Private Workspace Shared Shell & Composition (Batch B)** | **IDs 01–21, 60, 87** (`P01–P03`, `P07`, `P1-15..23`, `P2-05..13`, `RA1`) | **VERIFIED** | `DashboardSharedComposition.tsx`, `frozen-file-diff-proof-rev18.json`, `screenshots/after/workspace-user1-overview-1280.png`, `09b/09c`, `10a/10b`, `11b` |
| **Single Authoritative Identity Card — Main + Gift + Travel (Batch C1)** | **IDs 22–34** (`C1`, `P04`, `GT01..02`, `TT01..02`) | **VERIFIED** | `TaxpayerIdentityCard.tsx`, `TaxpayerTinLookup.tsx`, `SignedInPaymentEnhancements.tsx`, `GiftTaxEntryModal.tsx`, `TravelTax.tsx`, `screenshots/after/identity-travel-lookup-1280.png`, `10b`, `11a`, `11b` |
| **Unified Tables, Modals, Controls & Correction Modal (Batch C2–C5)** | **IDs 35–57, 65–68** (`C2–C5`, `P05–P06`, `P08`, `MOD-*`, `P3-*`, `CNP-*`, `DC-*`) | **VERIFIED** (modal shell `TaxPayModal.tsx` & `taxpay-modal-system.css` strictly untouched) | `08b`, `09b/09c`, `10a`, `10b`, `11a`, `11b` |
| **Global Residuals, Masking, 12h AM/PM, Accessibility & Hygiene (Batch D)** | **IDs 58–59, 61–64, 69–70, 82–86, 88, 90–97** (`X01–X14` in-container checks) | **VERIFIED** (in-container); **EXTERNAL `UNVERIFIED`**: Node 24 CI (`X06`), live hosted Supabase/Pages/Office (`X07–X09`), physical mobile/real AT (`X11`), client linguistic sign-off (`X12`) | `01-lint.txt`, `02-domain-tests.txt`, `03-ghpages-build.txt`, `04-production-boundary.txt`, `05-startup-budget.txt`, `06-phase1-audit.txt`, `13-zip-verification.txt` |

---

## 5. Screenshot Index (`docs/evidence/rev18_final/screenshots/`)
- **BEFORE:** `before/home2-desktop-1280-vp-en.png`, `before/home2-desktop-1280-full-en.png`, `before/home2-tablet-768-vp-en.png`, `before/home2-mobile-375-vp-en.png`
- **AFTER:** `after/home2-desktop-1280-vp-en.png`, `after/home2-desktop-1280-full-en.png`, `after/home2-desktop-1280-full-bn.png`, `after/home2-tablet-768-vp-en.png`, `after/home2-tablet-768-full-en.png`, `after/home2-mobile-375-vp-en.png`, `after/home2-mobile-320-vp-en.png`, `after/public-user-guide-desktop-1280.png`, `after/public-report-desktop-1280.png`, `after/workspace-user1-overview-1280.png`, `after/identity-travel-lookup-1280.png`
