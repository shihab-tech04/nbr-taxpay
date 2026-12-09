# Sohojkor Taxpayer V1 — Rev12 Execution-First Priority Closure Ledger

**Date:** 09 December 2026 | **Scope:** Gemini Frontend Only (`Sohojkor_V1_Gemini_Execution_First_Master_Rev12.txt`)  
**Status:** All independently feasible frontend fixes, missing Rev12 evidence gaps, and verification gates CLOSED. External backend/CI/production/physical-QA/translation-signoff items remain explicitly `UNVERIFIED` and handed off below.

---

## 1. Provenance, Build Identity & Hygiene
- **Reconstructed Baseline Tree SHA-256 (ZIP12):** `1bd7743bfcd16e4fcd4a676f548ddcf37ed761e5250f151e199d2840ec5c6fc3` (retained, not redefined).
- **Submitted Prior Manifest Tree (ZIP18):** `ee163770d8f07eec8f07e2c7b8ee092f51b432ef4fae7e5a0c66c2993cbfe4a9` (1,185 files).
- **Rev12 Final Manifest Tree SHA-256:** `a5a159a0753937adf6fd2bf318873f117a6ba0974c3b574a7932cbea5a998a98` (`fileCount: 1185`, `frozenFileCount: 391`, `liveTreeSha256 === finalTreeSha256`).
- **Approved Lockfile (`package-lock.json`):** Untouched byte-for-byte (`6de2b8d82b33d16392b9abfcf88e547951d2ab3b373f1c752e80bf7c3db2b776`). Competing unapproved `bun.lock` removed.
- **Public Hygiene:** `public/assets/aistudio/` removed; Rev12 governing prompt archived under `docs/evidence/rev12_final/reference/Sohojkor_V1_Gemini_Execution_First_Master_Rev12.txt`.
- **Runtime Environment (Honest Disclosure):** Executed on `Node v22.23.5` (`.node-version` pins `24.21.0`; pinned `Node 24.21.0` `npm ci` + CI verification handed off to ChatGPT/CI).
- **Audit Gate (`docs/evidence/rev12_final/logs/00-phase1-audit-verify.txt`):** `allPassed: true` (`d0: true`, `g04: true`, `hygiene: true`, `negativeTamperSelfTest: true`).
- **Core Verification Logs (Rev12 Post-Fix):**
  - Domain tests: `docs/evidence/rev12_final/logs/01-domain-tests.txt` — **860/860 PASS** (0 fail, 0 skipped; up from 855 via 5 new A1/A2 tests).
  - TypeScript typecheck (`npm run lint`): `docs/evidence/rev12_final/logs/02-lint.txt` — **PASS** (0 errors).
  - Default Vite build (`npm run build`): `docs/evidence/rev12_final/logs/03-build.txt` — **PASS**.
  - GitHub Pages build (`GITHUB_PAGES=true npm run build`): `docs/evidence/rev12_final/logs/04-ghpages-build.txt` — **PASS** (default build restored afterward).

---

## 2. Rev12 Changed Files (Delta vs ZIP18)
| File | Action | Requirement Mapping |
|---|---|---|
| `src/utils/correctionAttribution.ts` | Modified | **A1, A2**: Removed premature positional `reusableAccountingLines[selectedIndex]` fallback; require direct `allocation.economicCode` or unanimous consistent non-empty code across all matching accounting lines; suppressed multi-allocation parent AY/circle fallback; guarded single-allocation parent fallback by taxpayer TIN identity (`!parentTin \|\| parentTin === allocTin`); enforced owner isolation in `filterOwnedLocalCorrections`. |
| `tests/correctionAttribution.test.ts` | Modified | **A1, A2**: Preserved all 8 baseline tests and added 5 deterministic regression tests (exact Rev12 A1 duplicate head/amount reversed arrays, conflicting arrays / duplicate same code / partial unknown / direct code precedence, multi-allocation AY/circle suppression, single-allocation parent identity guard, non-User1 cross-owner isolation). |
| `tests/e2e/priority01-correction-modal-contract.spec.ts` | Modified | **A1, A2, A3, C2**: Updated multi-allocation circle assertion to enforce `Not recorded` (no parent `Circle 01` leak); added Rev12 E2E test verifying ambiguous duplicate head/amount accounting lines (`Not recorded` / `তথ্য নেই`), exact 10-field Appendix A EN/BN contract, live `649px/650px` bottom-sheet vs `651px` centered dialog boundary, and optional open correction modal screenshot capture (`REV12_CAPTURE_SHOTS=1`). |
| `docs/evidence/phase1/phase1-audit.mjs` | Modified | **D2**: Added `docs/evidence/rev12_final` to `EVIDENCE_ROOTS`. |
| `bun.lock` | Deleted | **D1**: Removed competing unapproved package-manager artifact while preserving `package-lock.json` byte-for-byte. |
| `docs/evidence/rev12_final/*` | Added | **D2, D3**: Rev12 raw logs, 4 verified open 10-field correction modal screenshots, archived governing brief, ledger, and clean source ZIP verification. |

Frozen files untouched (`src/services/*`, `src/contracts/*`, `src/data/*`, `src/config/*`, `src/types/*`, `supabase/*`, `.github/*`, `package.json`, `package-lock.json`, `.node-version`, `playwright.config.ts`, `src/index.css`, `TaxPayModal.tsx`, `taxpay-modal-system.css`, `public/branding/`, `scripts/verify-live-*.mjs`). Zero Nadia-owned, Office UI, or Citizen V2 files touched.

---

## 3. Workstream A — Tax Correction Closure (A1–A4)
- **A1 (Reproduced Defect — FIXED & VERIFIED):**
  - Pre-fix reproduction log (`docs/evidence/rev12_final/logs/00b-a1-a2-reproduction-before-fix.txt`): 8 pass / 5 fail — exact Rev12 A1 case failed with `'CODE-B' !== ''`, conflicting arrays failed with `'CODE-REUSABLE' !== ''`.
  - Post-fix unit log (`docs/evidence/rev12_final/logs/00c-a1-a2-unit-tests-after-fix.txt`): **13/13 PASS** (all 8 original + 5 new A1/A2 tests).
- **A2 (Parent AY/Circle Fallback & Owner Scoping — FIXED & VERIFIED):**
  - Contract audit confirmed `src/services/confirmedPaymentCertificate.ts:476` copies `first.allocation.circle` onto multi-allocation parent receipts, whereas `disconnectedRecipientNotices.ts:110-112` and `disconnectedDemoStory.ts:258` share parent circle only on single-allocation receipts matching `taxpayerTin`.
  - Multi-allocation receipts now never fall back to parent `taxCircle` or `assessmentYear` (`''` -> `Not recorded` / `তথ্য নেই`); parent-only historical review (`allocations.length === 0`) and matching single-allocation receipts preserved; `filterOwnedLocalCorrections` enforces owner TIN checks.
- **A3 (10-Field Ordinary Form, EN/BN & Post-Fix E2E — PASS):**
  - `docs/evidence/rev12_final/logs/05-priority01-correction-modal.txt` (`priority01-correction-modal-contract.spec.ts`, connected mode, `desktop-1280` + `mobile-375`): **9/9 executed PASS** (1 desktop-only boundary/capture test skipped on `mobile-375`). Covers 3 fieldsets (`Payment details`, `Requested changes`, `Reason and supporting evidence`), all 10 Appendix A fields, exact EN/BN labels & placeholders (`Not recorded` / `তথ্য নেই`), paired desktop rows & mobile stacking, required/no-op/short-reason validation, focus restore, 320px BN, retry idempotency (`requestKey`), non-User1 (`user2`) standalone route, single-allocation & parent-only historical modes, ambiguous duplicate head/amount lines, and zero added outcome/evidence/upload controls.
  - `docs/evidence/rev12_final/logs/05b-disconnected-recipient-correction.txt` (native disconnected mode, `desktop-1280`): **2/2 PASS** (EN & BN exact recipient allocation persistence + safe retry).
  - `docs/evidence/rev12_final/logs/05c-connected-correction-regressions.txt` (`desktop-1280`): **3/3 executed PASS** (`taxpayer-correction-dashboard-api` + desktop `taxpayer-pay-popover-dashboard-corrections`).
  - `docs/evidence/rev12_final/logs/05d-connected-correction-mobile375.txt` (`mobile-375`): **3/3 executed PASS** (mobile Pay popover & BN dashboard correction details).
  - **Visually Inspected Open 10-Field Correction Modal Screenshots (NOT Payment Details):**
    - `docs/evidence/rev12_final/screenshots/rev12-correction-modal-desktop-en.png` (`1440x900`, EN — title `Request payment correction`, 3 fieldsets, 10 fields, `Not recorded` on ambiguous head & circle, sticky `Cancel` + `Submit correction request`).
    - `docs/evidence/rev12_final/screenshots/rev12-correction-modal-desktop-bn.png` (`1440x900`, BN — title `পরিশোধ সংশোধনের আবেদন`, 3 BN legends, `তথ্য নেই`, `০/১,০০০ অক্ষর`, sticky `বাতিল করুন` + `সংশোধনের আবেদন জমা দিন`).
    - `docs/evidence/rev12_final/screenshots/rev12-correction-modal-mobile-en.png` (`390x844`, EN bottom sheet).
    - `docs/evidence/rev12_final/screenshots/rev12-correction-modal-mobile-bn.png` (`390x844`, BN bottom sheet).
- **A4 (Authenticated `CorrectionInquiries.tsx` — PRESERVED / BACKEND HANDOFF):**
  - Audited `src/services/*` and `supabase/migrations/20261209030000_taxpay_typed_correction_optional_evidence.sql`: that migration applies only to Office-initiated inbox receivers (`taxpay_correction_receive_office_initiation`, `taxpay_demo_correction_office_initiation`). No taxpayer-facing authenticated 10-field ordinary typed correction RPC exists in frontend services.
  - Preserved truthful unverified inquiry & unsolicited-payment report flows with shared 3-fieldset presentation (`05-priority01-correction-modal.txt` test 4 PASS); full authenticated typed 10-field parity remains **UNVERIFIED — Handed off to ChatGPT**.

---

## 4. Workstream B — Shared Foundation & All 13 Logged-In Views
All previously missing `logs/07-*` evidence and failed/skipped `P2-11` profile cells have been executed fresh with isolated `--output` directories; unchanged-source Rev10 logs are explicitly cited only where they exist on disk and match current unchanged components.

### Phase 1 Foundation (`P1-01..30`, `P1-C`, `RA1-01..12`, `P1-G01..10`)
| Group / Gate | Status | Executed Evidence (Raw Log + Mode/Project) |
|---|---|---|
| **P1-01..10 / RA1-01..06 / P1-G01–G03** (Shell geometry: 224/196/none rail, 68px mobile header, 5-item dock >=76px, 44px targets, desktop/mobile nav) | **PASS** (Automated) | `rev12_final/logs/07c-ux-writing-and-nav.txt` (`desktop-1280`, 9/9 executed), `rev12_final/logs/07d-citizen-nav-mobile375.txt` (`mobile-375`, 10/10 executed), `rev10_final/logs/08c-mobile-shell-parity.txt` (9/9). |
| **P1-11..15 / RA1-07..08 / P1-G04–G05** (Locked Poppins + Noto Sans Bengali loaded fonts, D0 palette lock, 16/14px typography floor, focus/hover) | **PASS** (Automated) | `rev12_final/logs/00-phase1-audit-verify.txt` (`d0: true`, `g04: true`), `rev12_final/logs/07a-phase01-typography-colors-tables.txt` (`desktop-1280`, 4/4 PASS), `rev10_final/logs/11a-responsive-typography-and-locale.txt` (1/1). |
| **P1-16..20 / RA1-09..10 / P1-G06** (Unified table system: 14/400 header, 16/400 body, 4px pad/radius, 2px gap, 3 status groups, right-aligned ৳, mobile cards) | **PASS** (Automated) | `rev12_final/logs/07a-phase01-typography-colors-tables.txt` (4/4), `rev10_final/logs/07c-three-table-parity.txt` (7/7). |
| **P1-21..25 / RA1-11..12 / P1-G07–G08** (UX writing, AM/PM + raw timezone, Assessment year copy, TIN lookup & visual privacy masking, no tooltip/aria leakage) | **PASS** (Automated) | `rev12_final/logs/07b-tin-lookup-and-privacy.txt` (`desktop-1280`, 15/15 PASS), `rev12_final/logs/07c-ux-writing-and-nav.txt` (ux-writing 4/4), `rev12_final/logs/01-domain-tests.txt` (`timeFormat` & `nameMask` domain tests inside 860/860). |
| **P1-26..30 / P1-C / P1-G09–G10** (Bilingual inventory 3,049 pairs, CMS preservation, zero frozen-file drift, negative tamper self-test) | **PARTIAL (External Sign-off)** | Automated gates PASS (`00-phase1-audit-verify.txt`; `docs/evidence/phase1/phase1-translation-inventory.{csv,xlsx}` = 3,049 rows, 3 columns). **UNVERIFIED:** Arif Sir translation review & hosted CMS strings. |

### Phase 2 Logged-In Views (`P2-01..13`, `P2-G01..10`)
| View ID | View Name | Status | Executed Evidence |
|---|---|---|---|
| **P2-01** | Overview (Dashboard) | **PASS** (Automated) | `rev10_final/logs/11b-dashboard-bento-historical-monthly.txt` (21/21 PASS), `rev10_final/logs/08-workspace-views-dashboard-profile.txt` (`user1-dashboard-financial-ux` 5/5). |
| **P2-02** | Beneficiaries | **PASS** (Automated) | `rev10_final/logs/06-received-notices-and-date-filter.txt` (date filter 2/2 + timeline 1/1), `rev10_final/logs/07c-three-table-parity.txt` (7/7). |
| **P2-03** | Transactions | **PASS** (Automated) | `rev12_final/logs/05-priority01-correction-modal.txt`, `rev10_final/logs/07c-three-table-parity.txt`, `rev10_final/logs/05d-legacy-story-payment-recovery.txt` (1/1). |
| **P2-04** | Received payments | **PASS** (Automated) | `rev10_final/logs/06b-received-notices-flags.txt` (`authenticated-received-notice-mount` 6/6 EN/BN + `preview-recipient-report` 2/2), `rev12_final/logs/05b-disconnected-recipient-correction.txt` (2/2). |
| **P2-05** | Tax journey | **PASS** (Automated) | `rev12_final/logs/07c-ux-writing-and-nav.txt` (`ux-writing` tax journey no fabricated obligations), `rev10_final/logs/08-workspace-views-dashboard-profile.txt`. |
| **P2-06** | Issues & corrections | **PASS (Connected/Local); PARTIAL (Auth)** | `rev12_final/logs/05-priority01-correction-modal.txt` (9/9), `05b` (2/2), `05c` (3/3), `05d` (3/3), `00c` (13/13). Auth 10-field ordinary typed RPC handed off to ChatGPT. |
| **P2-07** | Tax ledger | **PASS** (Automated) | `rev10_final/logs/08-workspace-views-dashboard-profile.txt` (`ws03-financial-ledger` 7/7), `rev12_final/logs/07a-phase01-typography-colors-tables.txt` (vertical AY/Date/Time & table checks). |
| **P2-08** | Tax credit certificates | **PASS** (Automated) | `rev10_final/logs/06b-received-notices-flags.txt`, `rev10_final/logs/08-workspace-views-dashboard-profile.txt`. |
| **P2-09** | Receipts & certificates | **PASS** (Automated) | `rev12_final/logs/07c-ux-writing-and-nav.txt` (standalone search + receipt access), `rev10_final/logs/05d-legacy-story-payment-recovery.txt`. |
| **P2-10** | Notifications | **PASS** (Automated) | `rev10_final/logs/06b-received-notices-flags.txt` (EN/BN legacy/gift/cert notices), `rev12_final/logs/05b-disconnected-recipient-correction.txt`. |
| **P2-11** | Taxpayer profile (30 accounts, 24-field `TAXPAYER_PROFILE_DISPLAY_FIELD_ORDER`) | **PASS** (Full Matrix Closed) | Desktop EN/BN + invalid ID: `rev10_final/logs/11c-profile-30-users-and-home2.txt` (3/3 + Home2 30/30). **Fresh Rev12 closure:** `rev12_final/logs/08d-profile-30-midsize.txt` (`desktop-1280` 390/430px 30×EN/BN **1/1 PASS**), `rev12_final/logs/08e-profile-30-mobile-320.txt` (`mobile-320` **1/1 PASS**), `rev12_final/logs/08e-profile-30-mobile-375.txt` (`mobile-375` **1/1 PASS**). |
| **P2-12** | Profile settings | **PASS** (Offline/Mock); **UNVERIFIED (Hosted Auth)** | `rev10_final/logs/08b-account-center-offline.txt` (1/1), `rev10_final/logs/11f-secure-workspace-locale.txt` (2/2). Hosted Supabase account persistence handed off to ChatGPT. |
| **P2-13** | Payment services | **PASS** (Fresh Rev12 Closure) | `rev12_final/logs/08f-p2-13-payment-services.txt` (`payment-service-choice.spec.ts` + `taxpay-direct-service-entry.spec.ts`, `desktop-1280`, **17/17 PASS**). |

---

## 5. Workstream C — Modal Uniformity (`MOD01..12`, `P3-10..20`)
- **Shared Shell Preserved:** `TaxPayModal.tsx` and `taxpay-modal-system.css` untouched (11 approved widths `640/700/720/760/840/880/920/1024/1140/1160/1392`, `440/520` alert exceptions, footer portal, focus trap/restore, Gift/Travel/Document widths preserved).
- **MOD01–MOD12 & P3-10..20 Runtime Evidence:**
  - Core modal suite (23/23): `rev10_final/logs/09a-priority03-modals-core.txt`.
  - Draft & Travel footers desktop (6/6) & `mobile-375` (6/6): `rev10_final/logs/09b-priority03-modals-drafts.txt`, `rev10_final/logs/09c-priority03-modals-mobile.txt`, `rev10_final/logs/11e-travel-and-walkin-modals.txt` (5/5).
  - **Fresh Rev12 `mobile-320` Draft & Travel closure:** `docs/evidence/rev12_final/logs/09d-modals-320.txt` (`VITE_SUPABASE_DISABLED=true`, `mobile-320`, **5/5 applicable PASS**, verified `PAYMENT_FOOTER_GEOMETRY` at 320px: 46px height, Save Draft left / Continue right, zero overflow).
  - **Fresh Rev12 `649px / 650px / 651px` bottom-sheet boundary closure:** `docs/evidence/rev12_final/logs/05-priority01-correction-modal.txt` (`align-items: flex-end`, `border-bottom-left-radius: 0`, full-width flush bottom at `649px` & `650px`; `align-items: center`, rounded bottom corners at `651px`; body-only scroll with fixed header/footer).
  - **Future P3 Obligations Preserved Untouched:** `P3-01..09`, `P3-B`, `P3-E` (Phase 3 payment-specific redevelopment intentionally not started).

---

## 6. WHAT IS DONE / RESUME FROM HERE & External Owner Handoffs
- **WHAT IS DONE (Gemini Frontend Scope — 100% of Independently Feasible Items):**
  - Reproduced and fixed A1 (positional `reusableAccountingLines[selectedIndex]` economic-code bug) and A2 (multi-allocation parent AY/circle fallback leak & `filterOwnedLocalCorrections` cross-owner guard) with 13/13 unit tests + 860/860 total domain tests passing.
  - Re-verified all correction E2E specs post-fix (`05`, `05b`, `05c`, `05d`), closed `649/650/651` modal boundary runtime verification, and captured & visually inspected 4 genuine open 10-field correction modal screenshots in EN/BN desktop & mobile.
  - Closed every missing/failed B2 & C2 gap: `P2-11` 30-account profile (`390/430`, `320`, `375`), `07a/07b/07c/07d` typography/colors/tables/TIN/UX-writing/citizen-nav, `P2-13` Payment services (`17/17`), and `mobile-320` Draft/Travel modal footers (`5/5`).
  - Removed unapproved `bun.lock` and `public/assets/aistudio/`, verified `npm run lint`, dual Vite builds, and `phase1-audit.mjs verify` (`allPassed: true`).
- **RESUME FROM HERE / External Engineering, QA & Product Handoffs (`UNVERIFIED`):**
  1. **ChatGPT / Backend & Release Engineering:**
     - Authenticated taxpayer-facing 10-field ordinary typed correction RPC + Office SQL parity (replacing unverified inquiry fallback in `CorrectionInquiries.tsx` once server contract is live).
     - Exact-head CI execution on pinned **Node `24.21.0`** (`npm ci`, full test & integration suites, Main reconciliation, protected release, independent recovery, hosted Supabase Auth/RLS/SQL verification, and live URL/SHA verification).
  2. **QA / Physical Hardware & Assistive Technology:**
     - Physical iOS/Android notch/safe-area testing, real touch ergonomics, and NVDA/VoiceOver/TalkBack screen-reader verification.
  3. **Product / Language Sign-Off (Arif Sir):**
     - Formal review & approval of the 3,049-pair translation inventory (`docs/evidence/phase1/phase1-translation-inventory.{csv,xlsx}`) and hosted CMS copy strings.
  4. **Future Scope (Not Started):** Original `P3-01..09`, `P3-B`, `P3-E` payment-specific redevelopment; Office UI; Citizen V2; Nadia-owned slices.
