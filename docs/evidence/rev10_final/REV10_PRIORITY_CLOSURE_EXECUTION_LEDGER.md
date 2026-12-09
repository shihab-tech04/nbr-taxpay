# Sohojkor Taxpayer V1 — Priority Closure Execution Ledger (Rev10 Final)

- **Governing Brief**: `Sohojkor_V1_Gemini_Priority_Closure_Master_Rev10` (9 December 2026 | COMPLETE REPLACEMENT | FRONTEND ONLY)
- **Archived Brief Reference**: `docs/evidence/rev10_final/reference/Sohojkor_V1_Gemini_Priority_Closure_Master_Rev10.txt` (removed from `public/assets/aistudio/` prior to final builds and audits)
- **Execution Runtime**: Node `v22.23.5` (Linux x64 container, Playwright Chromium headless + `playwright-cli`)
- **Final Source Tree SHA-256 (Handoff ID)**: `ee163770d8f07eec8f07e2c7b8ee092f51b432ef4fae7e5a0c66c2993cbfe4a9` (`1,185` tracked source files; `391` frozen files checked)
- **Reconstructed ZIP12 Baseline Tree SHA-256**: `1bd7743bfcd16e4fcd4a676f548ddcf37ed761e5250f151e199d2840ec5c6fc3` (original Rev05 pre-edit baseline manifest remains **UNVERIFIED**)
- **Design Reference (`Sohojkor_V1_Complete_Workspace_Simulation_Rev07.html`) SHA-256**: `520443d6892ec69bd152e4cd9058e4ae68010306b63e27d305ae45a074a66cfd`
- **Translation Inventory (3-column Arif Sir format, `3,049` pairs)**: `docs/evidence/rev10_final/rev10-translation-inventory.csv` & `docs/evidence/rev10_final/rev10-translation-inventory.xlsx`

---

## WHAT IS DONE / RESUME FROM HERE (Section 9 Handoff Summary)

### WHAT IS DONE
1. **Priority 1 — Tax Correction UX/UI & Source Attribution**:
   - Diagnosed and fixed `mobile-375` / `desktop-1280` `Cancel` focus restoration bug in `src/components/screens/User1DemoExperience.tsx` (`setSelected` captures `detailOpenerRef` while preserving `onViewRow={item=>setSelected(item)}`; `closeCorrectionModal` restores focus to the originating row/card).
   - Added pure decoupled attribution & ownership module `src/utils/correctionAttribution.ts` + unit tests `tests/correctionAttribution.test.ts` (`8/8 PASS`) wired into `src/components/screens/CorrectionRequests.tsx`: exact display == submit TIN parity (zero parent TIN fallback for selected allocation with empty source TIN), zero equal-array-length guessing for economic code, fail-closed on invalid contextual `allocationId`, strict per-allocation circle provenance, and strict `filterOwnedLocalCorrections` ownership boundary.
   - Aligned authenticated `src/components/screens/CorrectionInquiries.tsx` to Appendix A exact 3-fieldset visual order (`Payment details` -> `Requested changes` -> `Reason and supporting evidence`) with live reason character counter (`N/1,000 characters` EN/BN) while preserving every required SQL field (`caseKind`, `originalReference`, `changeKind`, `previousValue`, `proposedValue`, `reason`, `desiredOutcome`, `evidenceNote`, `UNSOLICITED_PAYMENT_REPORT`) and truthful unverified-inquiry disclosure.
   - Verified `tests/e2e/priority01-correction-modal-contract.spec.ts` (**8/8 PASS** across `desktop-1280` & `mobile-375` including `320px` BN, `Cancel` >=44px & focus restoration, 503 failure input retention + identical `requestKey` idempotent retry) and all related correction regressions (`taxpayer-correction-dashboard-api`, `taxpayer-pay-popover-dashboard-corrections` desktop+mobile/BN, `secure-workspace-correction-retry`, `disconnected-recipient-correction`, `legacy-story-payment-recovery`).
2. **Priority 2 — Logged-In Workspace & Phase 1 Shared Foundation**:
   - Verified received-notice timestamp formatter adoption (`ReceivedPaymentNoticeDetails.tsx:8`, `ReceivedPaymentNoticeRegister.tsx:315` -> `formatUiDateTime(..., { timeZone: 'Asia/Dhaka' })`) and caught/fixed the `AM/PM` meridiem assertion mismatch in `tests/e2e/authenticated-received-notice-mount.spec.ts:168` (**8/8 PASS** across EN/BN legacy/gift/certificate + preview recipient report).
   - Verified all 13 Appendix C workspace views (`P2-01`..`P2-13`), 24-field taxpayer profile contract across all 30 preview users in EN/BN (`unified-taxpayer-profile-30-users.spec.ts`), `AY -> Date -> Time` vertical ledger order (`EventBasedTaxLedger.tsx:350`, `ws03-financial-ledger.spec.ts`), three-table parity (`taxpay-three-table-parity.spec.ts` 7/7), typography/palette/table system (`phase01-typography-colors-tables.spec.ts` 4/4, `taxpay-responsive-typography.spec.ts` 1/1), dashboard bento/historical/monthly analytics (21/21), Home2 redesign (30/30), TIN lookup/privacy (15/15), secure workspace locale (2/2), and mobile shell parity (9/9).
   - Corrected prior ledger misstatements: approved unified table header is **`14px/400`**, body is **`16px/400`**, cell padding/corners **`4px`**, row gap **`2px`** (live Chromium verified).
3. **Priority 3 — Uniform Modal Design (Approved Modal Subset `MOD01–MOD12`, `P3-10..20`)**:
   - Preserved frozen `TaxPayModal.tsx`, `taxpay-modal-system.css`, 11 CSS-owned width tokens, `440/520` alertdialog exceptions, `<=650px` bottom sheet, and **46 `<TaxPayModal>` instances across 35 consumer files**.
   - Verified all MOD10 modal suites (`taxpay-modal-reference-parity`, `receipt-modal-unification`, `taxpayer-login-popup`, `payment-draft-footer-layout`, `travel-tax-shared-modal-draft-footer` desktop+mobile-375, `payment-login-resume`, `gift-tax-ui-parity`, `travel-receipt-modal-parity`, `walkin-challan-document-modal`).
4. **Gates, Hygiene, Live Visual Checks & Verified Clean Source ZIP**:
   - Removed uploaded prompt `.txt` from `public/assets/aistudio/` into `docs/evidence/rev10_final/reference/`; preserved all concurrent engineering snapshot files untouched.
   - `npm run test:domain`: **855/855 PASS**; `npm run lint`: **PASS**; `npm run build` & `GITHUB_PAGES=true npm run build`: **PASS**; `phase1-audit.mjs verify`: **`allPassed: true`** (`d0`, `g04`, `hygiene`, `negativeTamperSelfTest` 6/6).
   - Regenerated `3,049`-pair translation inventory (`rev10-translation-inventory.csv` / `.xlsx`), captured live desktop (`1440x900`) and mobile (`390x844`) EN/BN `playwright-cli` screenshots (`0` console errors/warnings), built ONE clean source ZIP (`docs/evidence/rev10_final/sohojkor-v1-rev10-priority-closure-clean-source.zip`), verified CRC + 1,185/1,185 manifest SHA-256 parity, AND re-ran `phase1-audit.mjs verify` on the extracted archive (`logs/10-zip-verification.txt`).

### RESUME FROM HERE (Explicit ChatGPT / CI / QA Engineering Handoffs — `UNVERIFIED`)
1. **ChatGPT SQL + Edge Function Handoff (Authenticated 10-Field Typed Ordinary Correction Parity)**: Extend authenticated correction SQL/RPC & Office sync to support multi-field typed ordinary changes (AY/circle/head alongside `desiredOutcome`/`evidenceNote`), then wire `CorrectionInquiries.tsx` to the new RPC without losing `UNSOLICITED_PAYMENT_REPORT`.
2. **Pinned Node `24.21.0` CI & Protected Merge (`Rev04 FINAL`)**: Upload `docs/evidence/rev10_final/sohojkor-v1-rev10-priority-closure-clean-source.zip` (exact tree SHA-256 `ee163770d8f07eec8f07e2c7b8ee092f51b432ef4fae7e5a0c66c2993cbfe4a9`) to ChatGPT for exact-head reconciliation and GitHub Actions Node `24.21.0` CI matrix execution (`G05` paired backend + full E2E shards + real local Supabase).
3. **Hosted Supabase Runtime & Physical Mobile QA**: Execute hosted Auth/RLS/SQL verification, physical iOS Safari / Android Chrome keyboard + safe-area checks, and assistive-technology (VoiceOver/TalkBack/NVDA) testing.
4. **Arif Sir Translation Review & Downstream Phase 3 Payment Items**: Review `rev10-translation-inventory.xlsx` (3,049 pairs) and schedule remaining non-modal Phase 3 payment items (`P3-01..09`, `P3-B` compact Final Preview, Gift Withdraw claim removal, e-Return TIN/password genuine integration, Travel official rates/medical rules).

---

## 1. Rev10 Actual Changed/Added Files (Frontend-Only Scoped Diff)

| File | Change Type | Scope / Reason | Semantic & AST Gate |
|---|---|---|---|
| `src/utils/correctionAttribution.ts` | Added | Pure source-attribution & local ownership filtering helper (`resolveCorrectionSourceAttribution`, `filterOwnedLocalCorrections`) | `G04` AST PASS (`0` side effects) |
| `tests/correctionAttribution.test.ts` | Added | 8 deterministic `node:test` unit tests covering TIN parity, invalid contextual `allocationId`, economic code correspondence, circle provenance, and cross-owner isolation | `8/8 PASS` (`01-domain-tests.txt`) |
| `src/components/screens/CorrectionRequests.tsx` | Modified | Wired `resolveCorrectionSourceAttribution` & `filterOwnedLocalCorrections`, unified display/submit TIN, fail-closed invalid allocation alert, preserved `sessionPaymentUnifiedTable` contract | `G04` AST PASS |
| `src/components/screens/CorrectionInquiries.tsx` | Modified | Aligned 3-fieldset order to Appendix A (`Payment details` -> `Requested changes` -> `Reason and supporting evidence`) + live character counter; preserved all SQL contract fields | `G04` AST PASS |
| `src/components/screens/User1DemoExperience.tsx` | Modified (Allowlisted narrow) | Captured `detailOpenerRef` inside `setSelected` wrapper + `closeCorrectionModal` focus restoration to originating row/card (`onViewRow={item=>setSelected(item)}` preserved) | `G04` AST PASS |
| `tests/e2e/priority01-correction-modal-contract.spec.ts` | Modified | Verified mobile/desktop Cancel bounding box & focus restoration, `320px` BN Cancel, `user2` 503 retention + idempotent `requestKey` retry, and `CorrectionInquiries` 3-fieldset order | `8/8 PASS` (`05-priority01-correction-modal.txt`) |
| `tests/e2e/authenticated-received-notice-mount.spec.ts` | Modified | Fixed line 168 certificate date assertion meridiem casing (`AM/PM`) to align with approved P1-21 `formatUiDateTime` | `8/8 PASS` (`06b-received-notices-flags.txt`) |
| `docs/evidence/phase1/phase1-audit.mjs` | Modified (Evidence tooling) | Added `docs/evidence/rev10_final` to `EVIDENCE_ROOTS` so Rev10 evidence artifacts stay excluded from `phase1-final-manifest.json` | Verified (`allPassed: true`) |

---

## 2. Core Build, Lint, Domain Test & Audit Gate Matrix

| Command | Result | Evidence Log |
|---|---|---|
| `npm run test:domain` | **PASS** (`855/855`, `0` fail, `0` skip, `35.1s`) | `logs/01-domain-tests.txt` |
| `npm run lint` (`tsc --noEmit`) | **PASS** (`0` errors; note per `RA1-11`: typecheck only, not ESLint React Hooks plugin) | `logs/02-lint.txt` |
| `npm run build` | **PASS** | `logs/03-build.txt` |
| `GITHUB_PAGES=true npm run build` | **PASS** | `logs/04-ghpages-build.txt` |
| `node docs/evidence/phase1/phase1-audit.mjs freeze final` | **PASS** (`1,185` files, `391` frozen, `treeSha256: ee163770d8...`) | `logs/00a-phase1-freeze-final.txt` |
| `node docs/evidence/phase1/phase1-audit.mjs verify` | **PASS** (`allPassed: true`, `d0: true`, `g04: true`, `hygiene: true`, `negativeTamperSelfTest: true` 6/6) | `logs/00-phase1-audit-verify.txt` |

---

## 3. Priority 1 — Appendix A 10-Field Ordinary Correction & Regression Evidence

| # | Field / Control | Group | Ordinary Preview/Local | Authenticated (`CorrectionInquiries`) |
|---|---|---|---|---|
| 1 | Payment reference / challan selector (or locked contextual receipt) | Payment details | **PASS** | **UNVERIFIED** (Single-change SQL contract preserved; 10-field parity -> ChatGPT Handoff) |
| 2 | Allocation line selector (multi-allocation) / single-allocation summary | Payment details | **PASS** (fail-closed on invalid `allocationId`) | **UNVERIFIED** (ChatGPT Handoff) |
| 3 | Current taxpayer TIN & name (source-bound read-only) | Payment details | **PASS** (display == submit TIN parity, zero parent fallback) | **PASS** (account-owned read-only context) |
| 4 | Current assessment year (read-only) | Payment details | **PASS** | **UNVERIFIED** (ChatGPT Handoff) |
| 5 | Current tax circle (read-only, per-allocation provenance) | Payment details | **PASS** | **UNVERIFIED** (ChatGPT Handoff) |
| 6 | Current payment head & economic code (read-only, no array-length guessing) | Payment details | **PASS** | **UNVERIFIED** (ChatGPT Handoff) |
| 7 | Proposed assessment year | Requested changes | **PASS** | **PASS** (via `changeKind`/`previousValue`/`proposedValue` + `desiredOutcome`) |
| 8 | Proposed tax circle | Requested changes | **PASS** | **PASS** (via `changeKind`/`previousValue`/`proposedValue`) |
| 9 | Proposed payment head / economic code | Requested changes | **PASS** | **PASS** (via `changeKind`/`previousValue`/`proposedValue`) |
| 10 | Reason for correction (`10–1,000` chars, live counter, inline validation) | Reason and supporting evidence | **PASS** | **PASS** (live counter + `evidenceNote` preserved) |

### Priority 1 Executed Test Logs
- `tests/correctionAttribution.test.ts`: **8/8 PASS** (`logs/01-domain-tests.txt`)
- `tests/e2e/priority01-correction-modal-contract.spec.ts` (`desktop-1280`, `mobile-375`, `320px` BN): **8/8 PASS** (`logs/05-priority01-correction-modal.txt`)
- `tests/e2e/taxpayer-correction-dashboard-api.spec.ts` (`desktop-1280`): **1/1 PASS** (`logs/05b-correction-regressions-connected.txt`)
- `tests/e2e/taxpayer-pay-popover-dashboard-corrections.spec.ts` (`desktop-1280` + `mobile-375`): **5/5 PASS** (`logs/05b-correction-regressions-connected.txt`, `logs/05e-correction-popover-mobile.txt`)
- `tests/e2e/secure-workspace-correction-retry.spec.ts` (`desktop-1280`): **1/1 PASS** (`logs/05b-correction-regressions-connected.txt`)
- `tests/e2e/disconnected-recipient-correction.spec.ts` (`desktop-1280`, EN+BN): **2/2 PASS** (`logs/05c-correction-regressions-native.txt`)
- `tests/e2e/legacy-story-payment-recovery.spec.ts` (`desktop-1280`): **1/1 PASS** (`logs/05d-legacy-story-payment-recovery.txt`)

---

## 4. Phase 1 Individual Row-by-Row Ledger (`P1-01`..`P1-30` + `P1-C`)

| ID | Batch | Requirement | Primary Source Owner(s) | Status | Executed Verification & Artifact |
|---|---|---|---|---|---|
| `P1-01` | B01 | Four separated desktop rail blocks (logo / Pay tax / primary nav / account) | `TaxpayerReferenceRail.tsx`, `taxpay-taxpayer-reference.css` | **PASS** | `logs/07-typography-writing-tin.txt`, `screenshots/rev10-desktop-overview.png` |
| `P1-02` | B01 | Preserve CMS logo/provider, aspect ratio, Home2 action, no extra request | `SiteLogo.tsx`, `TaxpayerReferenceRail.tsx` | **PASS** | `logs/00-phase1-audit-verify.txt`, `logs/11c-profile-30-users-and-home2.txt` |
| `P1-03` | B01 | Desktop rail width `224px` (`>=1001`), `196px` (`901–1000`), hidden `<=900` | `taxpay-taxpayer-reference.css`, `taxpayer-sobaike-parity.css` | **PASS** | `logs/07-typography-writing-tin.txt`, `logs/08-workspace-views-dashboard-profile.txt` |
| `P1-04` | B01 | D1 outer workspace width/gutters (`max 1752px`), short-height internal nav scroll | `taxpay-taxpayer-reference.css`, `taxpayer-sobaike-parity.css` | **PASS** | `logs/07-typography-writing-tin.txt` (B+C+D+E), `screenshots/rev10-desktop-transactions.png` |
| `P1-05` | B01 | Full-width existing `Pay tax` handler/menu, signed-in vs guest distinctions | `TaxpayerReferenceRail.tsx`, `PaymentServiceChoiceDialog.tsx` | **PASS** | `logs/05b-correction-regressions-connected.txt`, `logs/05e-correction-popover-mobile.txt` |
| `P1-06` | B01 | Exact D2 active-state rules (certificates rail vs Activity tab, profile/settings) | `TaxpayerReferenceRail.tsx`, `TaxpayerPageStructure.tsx` | **PASS** | `logs/01-domain-tests.txt` (`routeContract`), `logs/08-workspace-views-dashboard-profile.txt` |
| `P1-07` | B02 | Signed-in 5-cell mobile dock (Overview/Activity/Pay tax/Beneficiaries/More), `>=76px`, `22px` icons | `CitizenNavigation.tsx`, `taxpay-citizen.css` | **PASS** | `logs/08c-mobile-shell-parity.txt` (9/9), `screenshots/rev10-mobile-transactions.png` |
| `P1-08` | B02 | Mobile `More` includes all D2 destinations; separate active highlight, no duplicate | `CitizenNavigation.tsx` | **PASS** | `logs/08c-mobile-shell-parity.txt`, `logs/05e-correction-popover-mobile.txt` |
| `P1-09` | B02 | Remove desktop-only hide for mobile Profile settings; preserve permissions | `CitizenNavigation.tsx`, `taxpay-citizen.css` | **PASS** | `logs/08c-mobile-shell-parity.txt`, `logs/08-workspace-views-dashboard-profile.txt` |
| `P1-10` | B02 | Mobile destinations, Back, reload, deep link, logout, header `>=68px`, `44px` targets | `CitizenNavigation.tsx`, `App.tsx` | **PASS** (Chromium); **UNVERIFIED** (physical iOS/Android safe-area hardware) | `logs/08c-mobile-shell-parity.txt`, `logs/08b-account-center-offline.txt` |
| `P1-11` | B03 | D0 Brand-Palette Lock (`#2C5EAD`, `#F0F2F5`, `#E4E6EB`/`#050505`, service & table tokens, zero `#4548A5`) | `src/index.css` (frozen), `taxpayer-sobaike-parity.css`, `taxpay-design-transfer.css`, `taxpay-unified-table.css` | **PASS** | `logs/00-phase1-audit-verify.txt` (`d0: true`), `logs/07-typography-writing-tin.txt` |
| `P1-12` | B03 | Actual loaded `Poppins` and `Noto Sans Bengali` faces in EN/BN | `index.html`, `src/index.css` | **PASS** | `logs/07-typography-writing-tin.txt` (M01+M02+M04+M05 loaded font check) |
| `P1-13` | B03 | Base `16px/400`, secondary readable `>=14px`, headings `600–700`, responsive H1 (`24/28/32`) | `taxpay-responsive-typography.css`, `taxpay-citizen.css` | **PASS** | `logs/07-typography-writing-tin.txt`, `logs/11a-responsive-typography-and-locale.txt` |
| `P1-14` | B03 | `4px` spacing grid for shared layout (preserving `2px` table row gap exception) | `taxpay-unified-table.css`, `taxpay-taxpayer-reference.css` | **PASS** | `logs/07-typography-writing-tin.txt`, `logs/07c-three-table-parity.txt` |
| `P1-15` | B03 | Shared primary/secondary button variants | `src/components/ui/Controls.tsx` | **PASS** | `logs/07-typography-writing-tin.txt`, `logs/05-priority01-correction-modal.txt` |
| `P1-16` | B03 | Retain legitimate destructive/quiet/icon actions | `src/components/ui/Controls.tsx`, screen consumers | **PASS** | `logs/07-typography-writing-tin.txt`, `logs/09a-priority03-modals-core.txt` |
| `P1-17` | B03 | Shared inputs/labels/select/search/dropdowns/filters/textareas & validation rules | `Controls.tsx`, `SearchableSelect.tsx`, `TaxPayDataTable.tsx` | **PASS** | `logs/07b-three-table-and-ux-writing.txt`, `logs/05-priority01-correction-modal.txt` |
| `P1-18` | B03 | Hover/focus-visible/active/disabled/loading, keyboard, `>=44px` targets, long BN wrapping | `Controls.tsx`, `TaxPayDataTable.tsx`, `CorrectionRequests.tsx` | **PASS** | `logs/07-typography-writing-tin.txt`, `logs/05-priority01-correction-modal.txt` |
| `P1-19` | B03 | Preserve existing 3 semantic status groups & labels (official doc exceptions intact) | `src/services/tableStatusGroup.ts` (frozen) | **PASS** | `logs/01-domain-tests.txt` (`tableStatusGroup`), `logs/07-typography-writing-tin.txt` |
| `P1-20` | B03 | Clear CSS cascade ownership, no blanket `!important` or global leakage | `src/styles/*.css` | **PASS** | `logs/00-phase1-audit-verify.txt`, `logs/07c-three-table-parity.txt` |
| `P1-C` | B04 | Unified 3-group table system: **`14px/400` header, `16px/400` body, `4px` cell padding/radius, `2px` row gap**, tabular `৳` right-aligned, mobile cards, toolbar/pagination | `TaxPayDataTable.tsx`, `TaxPayTransactionGrid.tsx`, `taxpay-unified-table.css` | **PASS** | `logs/07-typography-writing-tin.txt`, `logs/07c-three-table-parity.txt` (7/7), live Chromium (`th 14px/400`, `td 16px/400`) |
| `P1-21` | B05 | Consolidated pure typed 12-hour `AM/PM` time formatter across all consumers (incl. Received notices) | `src/utils/timeFormat.ts`, `ReceivedPaymentNoticeDetails.tsx:8`, `ReceivedPaymentNoticeRegister.tsx:315`, `EventBasedTaxLedger.tsx:12`, `User1DemoExperience.tsx` | **PASS** | `logs/01-domain-tests.txt` (`timeFormat`), `logs/06b-received-notices-flags.txt` (8/8) |
| `P1-22` | B05 | Preserve raw timestamp, `Asia/Dhaka` timezone/date semantics, sorting/filtering & stored API values | `src/utils/timeFormat.ts`, `AccountBeneficiaryHistory.tsx`, `EventBasedTaxLedger.tsx` | **PASS** | `logs/06-received-notices-and-date-filter.txt` (3/3), `logs/08-workspace-views-dashboard-profile.txt` (WS03 TL-12) |
| `P1-23` | B05 | Visible `Tax year` -> `Assessment year` / `করবর্ষ` system-wide (preserving legal/internal IDs) | `src/components/screens/home2/i18n.ts`, `User1DemoExperience.tsx`, screen dictionaries | **PASS** | `logs/07-typography-writing-tin.txt`, `logs/07b-three-table-and-ux-writing.txt` |
| `P1-24` | B05 | Grammar & sentence case (`Log in`/`Log out`, `Login`, `Set up`, `Pay income tax`, `Gift tax`, `Travel tax`) | `home2/i18n.ts`, `CitizenNavigation.tsx`, `CorrectionRequests.tsx` | **PASS** | `logs/07b-three-table-and-ux-writing.txt`, `logs/11c-profile-30-users-and-home2.txt` |
| `P1-25` | B05 | EN/BN parity + complete 3-column translation inventory (`Existing English text \| Existing Bengali translation \| Comments`) | `docs/evidence/rev10_final/rev10-translation-inventory.{csv,xlsx}` (`3,049` pairs) | **PASS** (inventory generated; Arif Sir review + runtime hosted CMS strings **UNVERIFIED**) | `generate-translation-inventory.mjs` (`3,049` pairs), `logs/11f-secure-workspace-locale.txt` |
| `P1-26` | B05 | Exact TIN lookup name masking: first 2 & last 2 visible, literal `*` for middle chars | `src/utils/nameMask.ts`, `TaxpayerTinLookup.tsx`, `TaxpayerTinSearchResultCard.tsx` | **PASS** | `logs/01-domain-tests.txt` (`nameMask`), `logs/07-typography-writing-tin.txt` (15/15) |
| `P1-27` | B05 | Preserve TIN validation, selected identity/IDs, eligibility & access policies | `TaxpayerTinLookup.tsx`, `src/services/*` (frozen) | **PASS** | `logs/07-typography-writing-tin.txt` (4/4 `shared-taxpayer-tin-lookup`) |
| `P1-28` | B05 | Grapheme-aware EN/BN masking, no full-name leak in `title`/`aria`/DOM; short-name fail-closed | `src/utils/nameMask.ts`, `TaxpayerTinSearchResultCard.tsx` | **PASS** (Frontend); **UNVERIFIED** (backend disclosure policy -> engineering) | `logs/01-domain-tests.txt` (`nameMask`), `logs/07-typography-writing-tin.txt` (11/11 `tin-master-visual-privacy`) |
| `P1-29` | B05 | No duplicate native frequent-head `title`/tooltip | `FrequentPaymentHeadShortcuts.tsx` | **PASS** | `logs/01-domain-tests.txt` (`frequentPaymentHeadShortcuts`) |
| `P1-30` | B05 | Retain 22-grapheme limit (`Intl.Segmenter`), single `role=tooltip`, `#111827`/white, hover/focus/Escape | `FrequentPaymentHeadShortcuts.tsx`, `taxpay-category-directory.css` | **PASS** | `logs/01-domain-tests.txt` (`frequentPaymentHeadShortcuts`), `logs/00-phase1-audit-verify.txt` |

---

## 5. Phase 1 Gates (`P1-G01`..`P1-G10`) & React Architecture (`RA1-01`..`RA1-12`)

### Phase 1 Gates (`P1-G01`..`P1-G10`)
| Gate | Criterion | Status | Evidence |
|---|---|---|---|
| `P1-G01` | Floating desktop rail geometry & short-height reachable controls | **PASS** | `logs/07-typography-writing-tin.txt`, `screenshots/rev10-desktop-overview.png` |
| `P1-G02` | Mobile 5-cell dock, `More` destinations, header & safe-area | **PASS** (Chromium); **UNVERIFIED** (physical mobile hardware) | `logs/08c-mobile-shell-parity.txt` (9/9), `screenshots/rev10-mobile-transactions.png` |
| `P1-G03` | Route/active-state/local tabs/session/back/reload/logout/recovery unchanged | **PASS** | `logs/08b-account-center-offline.txt`, `logs/05d-legacy-story-payment-recovery.txt` |
| `P1-G04` | Unified table computed `14/400` header, `16/400` body, `4px` pad/radius, `2px` gap, alignment, mobile cards | **PASS** | `logs/07-typography-writing-tin.txt`, `logs/07c-three-table-parity.txt` (7/7), live Chromium eval |
| `P1-G05` | Root/scoped palette identical, loaded EN/BN fonts, approved typography/contrast | **PASS** | `logs/00-phase1-audit-verify.txt` (`d0: true`), `logs/07-typography-writing-tin.txt`, `logs/11a-responsive-typography-and-locale.txt` |
| `P1-G06` | Shared controls EN/BN, focus/keyboard/touch, hover/active/disabled/loading, validation | **PASS** | `logs/07-typography-writing-tin.txt`, `logs/05-priority01-correction-modal.txt`, `logs/07b-three-table-and-ux-writing.txt` |
| `P1-G07` | Time/AY/copy/translation tests & actual 3-column inventory (`3,049` pairs) | **PASS** (Automated + inventory); **UNVERIFIED** (Arif Sir sign-off) | `rev10-translation-inventory.{csv,xlsx}`, `logs/01-domain-tests.txt`, `logs/06b-received-notices-flags.txt` |
| `P1-G08` | Authorized TIN lookup masking (`first 2 + * + last 2`), EN/BN/short-name, no leak | **PASS** (Frontend); **UNVERIFIED** (Backend disclosure policy) | `logs/07-typography-writing-tin.txt` (15/15), `logs/01-domain-tests.txt` |
| `P1-G09` | Component ownership, pure presentation diff, AST semantic proof, frozen SHA-256 + 6-case negative tamper | **PASS** | `logs/00-phase1-audit-verify.txt` (`g04: true`, `negativeTamperSelfTest: true`) |
| `P1-G10` | Affected workspace/public/payment/document regressions | **PASS** (Node `v22.23.5` headless Chromium); **UNVERIFIED** (Node `24.21.0` CI / hosted Supabase) | `logs/01`–`11f` |

### React Architecture Standard (`RA1-01`..`RA1-12`)
- `RA1-01` **PASS** (4 meaningful rail blocks in `TaxpayerReferenceRail.tsx`, existing coordinator retained)
- `RA1-02` **PASS** (shared typed route metadata via frozen `routeContract.ts`)
- `RA1-03` **PASS** (pure active-state matching across desktop rail & mobile dock/More)
- `RA1-04` **PASS** (reused `CitizenNavigation.tsx` menu presentation & existing callbacks)
- `RA1-05` **PASS** (reused `Controls.tsx`, `SearchableSelect.tsx`, `TaxpayerPageStructure.tsx`)
- `RA1-06` **PASS** (single shared table owner `TaxPayDataTable.tsx` / `TaxPayTransactionGrid.tsx` / `taxpay-unified-table.css`)
- `RA1-07` **PASS** (pure `src/utils/timeFormat.ts` + pure `src/utils/correctionAttribution.ts`)
- `RA1-08` **PASS** (shared approved `Assessment year` / `করবর্ষ` terminology)
- `RA1-09` **PASS** (pure `src/utils/nameMask.ts` presentation adapter, zero payload mutation)
- `RA1-10` **PASS** (preserved consolidated `FrequentPaymentHeadShortcuts.tsx` tooltip)
- `RA1-11` **PASS** (`npm run lint` explicitly documented as `tsc --noEmit`; Rules of Hooks and effect dependencies audited manually on all changed TSX files with zero violations)
- `RA1-12` **PASS** (no duplicate CSS introduced; cascade preserved and verified by `G04` & `D0`)

---

## 6. Priority 2 — Exact Appendix C 13-View Ledger (`P2-01`..`P2-13`) & Gates (`P2-G01`..`P2-G10`)

### All 13 Logged-In Workspace Views (`P2-01`..`P2-13`, Exact Appendix C IDs)
| ID / UX | View | Source Owners | Status | Evidence |
|---|---|---|---|---|
| `P2-01` / `UX02` | Overview | `TaxpayerDashboard`, `User1DemoExperience`, `PreviewDashboardBento`, `AccountActivitySummary` | **PASS** (Frontend/mock); **UNVERIFIED** (Hosted Auth live SQL) | `logs/08-workspace-views-dashboard-profile.txt` (5/5), `logs/11b-dashboard-bento-historical-monthly.txt` (21/21), `screenshots/rev10-desktop-overview.png` |
| `P2-02` / `UX03` | Beneficiaries | `Beneficiaries`, `BeneficiaryProfile` | **PASS** | `logs/06-received-notices-and-date-filter.txt` (3/3), `logs/07c-three-table-parity.txt` (7/7) |
| `P2-03` / `UX04` | Transactions | `PaymentHistory`, `AuthenticatedHistorySwitch`, `DemoPaymentActivity`, `AccountBeneficiaryHistory`, `AccountReviewHistory`, `TaxPayTransactionGrid` | **PASS** | `logs/07c-three-table-parity.txt`, `logs/05d-legacy-story-payment-recovery.txt`, `screenshots/rev10-desktop-transactions.png` |
| `P2-04` / `UX05` | Received payments | `ReceivedPaymentNoticeRegister`, `ReceivedPaymentNoticeDetails`, `ReceivedPaymentCardsModal`, `ReceiptView` | **PASS** | `logs/06b-received-notices-flags.txt` (8/8 EN/BN legacy/gift/certificate + preview recipient report) |
| `P2-05` / `UX06` | Tax journey | `TaxJourney`, `PreviewSqlPaymentJourney`, `AccountSqlPaymentJourney` | **PASS** | `logs/07b-three-table-and-ux-writing.txt` (`ux-writing` tax journey check) |
| `P2-06` / `UX07` | Issues & corrections | `CorrectionInquiries`, `CorrectionRequests`, `PreviewReceivedPaymentReport` | **PASS** (Preview/Local + Auth 3-fieldset order); **UNVERIFIED** (Auth 10-field SQL parity -> ChatGPT Handoff) | `logs/05-priority01-correction-modal.txt` (8/8), `logs/05b`–`05d` |
| `P2-07` / `UX08` | Tax ledger | `TaxLedger`, `EventBasedTaxLedger` (verified `AY -> Date -> Time` vertical order at `EventBasedTaxLedger.tsx:350`) | **PASS** | `logs/08-workspace-views-dashboard-profile.txt` (7/7 WS03 ledger) |
| `P2-08` / `UX09` | Tax credit certificates | `CertificatesView`, account variants | **PASS** | `logs/01-domain-tests.txt`, `logs/06b-received-notices-flags.txt` |
| `P2-09` / `UX10` | Receipts & certificates | `CertificatesView`, `ReceiptView`, `PaymentDetailView` | **PASS** | `logs/09a-priority03-modals-core.txt` (5/5 receipt modal), `logs/11e-travel-and-walkin-modals.txt` |
| `P2-10` / `UX11` | Notifications | `AccountCenter`, `NotificationsView`, `PreviewCorrectionNotifications`, `SessionPaymentNotifications` | **PASS** | `logs/07c-three-table-parity.txt` (EN/BN 4-col notification rows), `logs/01-domain-tests.txt` |
| `P2-11` / `UX12` | Taxpayer profile | `UnifiedTaxpayerProfilePage`, `User1TaxpayerProfile`, `TaxpayerTinInformation`, `AccountCenter` (exact 24-field contract) | **PASS** | `logs/11c-profile-30-users-and-home2.txt` (30 preview accounts EN + BN), `logs/01-domain-tests.txt` (test #834) |
| `P2-12` / `UX13` | Profile settings | `AccountCenter`, `User1DemoExperience` | **PASS** | `logs/08-workspace-views-dashboard-profile.txt`, `logs/08b-account-center-offline.txt`, `logs/08c-mobile-shell-parity.txt` |
| `P2-13` / `UX14` | Payment services | `PaymentServicesPage`, `PaymentServiceChoiceDialog` | **PASS** | `logs/09a-priority03-modals-core.txt`, `logs/05e-correction-popover-mobile.txt` |

### Phase 2 Gates (`P2-G01`..`P2-G10`)
| Gate | Criterion | Status | Evidence |
|---|---|---|---|
| `P2-G01` | All 13 review views pass applicable presentation | **PASS** (Frontend); **UNVERIFIED** (Hosted Supabase / full 1,560-cell matrix -> Phase 3) | `logs/05`–`11f` |
| `P2-G02` | Linked subviews & context actions/returns preserved (`UX15`) | **PASS** | `logs/05d-legacy-story-payment-recovery.txt`, `logs/06-received-notices-and-date-filter.txt`, `logs/08b-account-center-offline.txt` |
| `P2-G03` | Exact source dashboard internals verified across distinct branches | **PASS** | `logs/11b-dashboard-bento-historical-monthly.txt` (21/21), `logs/08-workspace-views-dashboard-profile.txt` (5/5) |
| `P2-G04` | No User1 fallback, data leaks or fake values | **PASS** | `logs/11b-dashboard-bento-historical-monthly.txt`, `logs/01-domain-tests.txt` (`correctionAttribution` + `accountActivityPage`) |
| `P2-G05` | Transactions and Received retain distinct scopes | **PASS** | `logs/06b-received-notices-flags.txt` (8/8), `logs/07c-three-table-parity.txt` |
| `P2-G06` | Ledger `AY/Date/Time` and financial semantics correct | **PASS** | `EventBasedTaxLedger.tsx:350`, `logs/08-workspace-views-dashboard-profile.txt` (7/7 WS03) |
| `P2-G07` | All 24 profile fields & profile actions retained | **PASS** | `logs/11c-profile-30-users-and-home2.txt` (all 30 accounts EN+BN), `logs/01-domain-tests.txt` (#834) |
| `P2-G08` | Redundancy removed only where authorized; shared owners reused | **PASS** | `logs/00-phase1-audit-verify.txt` (`g04: true`), `logs/01-domain-tests.txt` (`unifiedTaxPayRegisterMigration`) |
| `P2-G09` | EN/BN and responsive workspace coverage | **PASS** (Headless Chromium); **UNVERIFIED** (Physical mobile devices) | `logs/08c`, `logs/11a`, `logs/11f`, `screenshots/rev10-*.png` |
| `P2-G10` | Account, navigation & relevant functional regressions pass | **PASS** (Local/mocked transport); **UNVERIFIED** (Node `24.21.0` CI / Hosted Auth) | `logs/01`–`11f` |

---

## 7. Priority 3 — Uniform Modal Design (`MOD01`..`MOD12`, `P3-10`..`P3-20`)

### Exact Live Modal Inventory (`MOD01` / `MOD12`)
- **Shared `<TaxPayModal>` Instances**: **`46` retained instances across `35` consumer files** (`0` removed, `0` competing shells introduced, `100%` baseline parity):
  `App` (1), `ReceiptView` (1), `AccountBeneficiaryHistory` (1), `AccountReviewHistory` (1), `AccountSqlPaymentJourney` (1), `AuthenticatedReceivedPaymentPopup` (1), `AuthorizationRequestPopup` (2), `Beneficiaries` (8), `BeneficiaryProfile` (1), `CertificatesView` (2), `CorrectionInquiries` (1), `CorrectionRequests` (1), `DashboardPaymentDrafts` (1), `DemoPaymentActivity` (1), `DemoServiceRecordsPanel` (1), `EventBasedTaxLedger` (1), `GiftTaxEntryModal` (1), `NotificationsView` (1), `ParallelTaxpayerDraftDialog` (1), `ParityRegisterModal` (1), `PaymentHistory` (1), `PaymentServiceChoiceDialog` (1), `PaymentWizard` (1), `PreviewCorrectionNotifications` (1), `PreviewDashboardBento` (1), `PreviewReceivedPaymentReport` (1), `PublicServiceModal` (2), `ReceivedPaymentCardsModal` (1), `ReceivedPaymentNoticeRegister` (1), `RecoveredStoryHistory` (1), `SessionPaymentNotifications` (1), `TaxJourney` (1), `TaxLedger` (1), `TaxpayerLoginDialog` (1), `User1DemoExperience` (2).
- **Explicitly Classified Independent Overlays (Retained Exceptions per `MOD01`)**:
  `CitizenNavigation.tsx` (`citizen-menu-dialog`), `PublicHelpChat.tsx` (`public-help-panel`), `Beneficiaries.tsx` (`beneficiary-list-menu`), `PaymentServiceChoiceDialog.tsx` (`payment-draft-exit` alertdialog, `440/520px`), `WalkInDiscardConfirmation.tsx` (alertdialog, `440/520px`), `OfficeControls.tsx` (`om-dialog`/`om-drawer` — inactive Office-only, untouched).
- **11 CSS-Owned Width Tokens (`taxpay-modal-system.css`, frozen)**: `640, 700, 720, 760, 840, 880, 920, 1024, 1140, 1160, 1392` px + `<=650px` mobile bottom sheet.

### `MOD01`..`MOD12` & `P3-10`..`P3-20` Individual Row Status
| ID | Requirement | Status | Evidence |
|---|---|---|---|
| `MOD01` | Baseline 46-instance / 35-consumer map & independent overlay classification | **PASS** | Live AST/JSX scan (`46` instances / `35` consumers) |
| `MOD02` | Frozen `taxpay-modal-system.css` & `TaxPayModal.tsx` DOM/selector contracts | **PASS** | `logs/00-phase1-audit-verify.txt` (`g04: true`, byte-identical) |
| `MOD03` | 11 width tokens + `440/520` alertdialog + `880`/`1160`/`760` stage sizes | **PASS** | `logs/01-domain-tests.txt` (`modalShellTokens`), `logs/11e-travel-and-walkin-modals.txt` |
| `MOD04` | Shared header, Back/Close controls, `44px` targets, progress stages | **PASS** | `logs/09a-priority03-modals-core.txt` (23/23), `logs/09b-priority03-modals-drafts.txt` |
| `MOD05` | Shared footer portals (`TaxPayModalFooterTarget`), `Save Draft`/`Continue` alignment, form association | **PASS** | `logs/09b-priority03-modals-drafts.txt` (6/6), `logs/09c-priority03-modals-mobile.txt` (6/6), `logs/05-priority01-correction-modal.txt` |
| `MOD06` | Single scroll owner, `<=650px` bottom sheet, ResizeObserver/motionKey, short-height usability | **PASS** (Chromium); **UNVERIFIED** (physical mobile keyboard/Safari) | `logs/07-typography-writing-tin.txt`, `logs/09c-priority03-modals-mobile.txt`, `screenshots/rev10-mobile-correction-modal-bn.png` |
| `MOD07` | Frozen `modalStack.ts`, `paymentModalActivity.ts`, `PaymentDraftExitContext`, focus trap/restore, Escape/backdrop | **PASS** | `logs/01-domain-tests.txt` (`modalStack`), `logs/05-priority01-correction-modal.txt` (Cancel focus restore), `logs/09b` |
| `MOD08` | Payment/account groups preserved (Login/OTP, Walk-in, Other/All/Travel/Gift, receipts/certs, beneficiaries) | **PASS** | `logs/09a`, `logs/11d-mod10-modal-regressions.txt` (`gift-tax-ui-parity`, `payment-login-resume`), `logs/11e-travel-and-walkin-modals.txt` (5/5) |
| `MOD09` | Visual acceptance screenshots & computed boxes (`EN/BN`, desktop/mobile) | **PASS** (Headless Chromium); **UNVERIFIED** (Physical Safari/iOS/Android + full 19-width cross-product) | `screenshots/rev10-*.png`, `logs/09a`–`09c`, `logs/11e` |
| `MOD10` | All MOD10 regression suites executed cleanly | **PASS** (`modalStack`, `paymentModalContainerRegression`, `taxpay-modal-reference-parity`, `payment-draft-footer-layout`, `payment-login-resume`, `travel-tax-shared-modal-draft-footer`, `travel-receipt-modal-parity`, `gift-tax-ui-parity`, `receipt-modal-unification`, `walkin-challan-document-modal`, `taxpayer-login-popup`) | `logs/01`, `logs/09a`–`09c`, `logs/11d`–`11e` |
| `MOD11` | Zero replay of completed token migration; surgical Cancel/focus fix only | **PASS** | `logs/00-phase1-audit-verify.txt` |
| `MOD12` | Final register separating code convergence (`46/46` retained) vs runtime/device coverage | **PASS** (Code + Chromium); **UNVERIFIED** (Physical mobile devices) | Section 7 above + `logs/09a`–`11e` |
| `P3-10` – `P3-20` | Authorized Priority 3 modal subset (`P3-10` single shell, `P3-11` 11 widths, `P3-12` `<=650px` sheet, `P3-13` header/body/footer, `P3-14` single scroll owner, `P3-15` natural/short height, `P3-16` footer order/form assoc, `P3-17` nested confirms/stack, `P3-18` focus/Escape/backdrop/scroll-lock, `P3-19` dropdown/TIN containment, `P3-20` Cert Download/Print/QR/A4) | **PASS** (Headless Chromium); **UNVERIFIED** (`P3-01..09`, `P3-B` non-modal Phase 3 payment items deferred per Rev10 Section 4 & Appendix D; physical mobile hardware **UNVERIFIED**) | `logs/05`, `logs/06b`, `logs/09a`–`09c`, `logs/11d`–`11e` |

---

## 8. Final Clean Source ZIP & Extracted Archive Re-Verification

- **Clean Source ZIP (retained on disk)**: `docs/evidence/rev10_final/sohojkor-v1-rev10-priority-closure-clean-source.zip`
- **SHA-256 Checksum File**: `docs/evidence/rev10_final/sohojkor-v1-rev10-priority-closure-clean-source.zip.sha256`
- **Archive & Extracted-ZIP Audit Log**: `docs/evidence/rev10_final/logs/10-zip-verification.txt` (`testzip() is None`, `1,185/1,185` manifest entries matched by exact byte size and SHA-256, `0` forbidden artifacts, AND `node docs/evidence/phase1/phase1-audit.mjs verify` executed directly inside an extracted copy of the ZIP returning `allPassed: true`).
