# Sohojkor Taxpayer V1 — Priority Closure Execution Ledger (Rev10 Final)

- **Document Standard**: `Sohojkor_V1_Gemini_Priority_Closure_Master_Rev10` (9 December 2026 | COMPLETE REPLACEMENT | FRONTEND ONLY)
- **Archived Reference**: `docs/evidence/rev10_final/reference/Sohojkor_V1_Gemini_Priority_Closure_Master_Rev10.txt` (removed from `public/assets/aistudio/` prior to final builds and audits)
- **Execution Runtime**: Node `v22.23.5` (Linux x64 container, Playwright Chromium headless + `playwright-cli`)
- **Final Source Tree SHA-256**: `ee163770d8f07eec8f07e2c7b8ee092f51b432ef4fae7e5a0c66c2993cbfe4a9` (`1,185` tracked source files; `391` frozen files checked)
- **Reconstructed ZIP12 Baseline Tree SHA-256**: `1bd7743bfcd16e4fcd4a676f548ddcf37ed761e5250f151e199d2840ec5c6fc3` (original Rev05 pre-edit baseline manifest remains **UNVERIFIED**)
- **Design Reference SHA-256**: `520443d6892ec69bd152e4cd9058e4ae68010306b63e27d305ae45a074a66cfd`

---

## 0. Honest Execution Boundary & Explicit `UNVERIFIED` / ChatGPT Handoff Items

No item is reported `PASS` or `LIVE` unless directly executed and verified in this workspace. The following items remain **`UNVERIFIED`** and are explicitly handed off to ChatGPT / CI / QA engineering:

| Item | Status | Reason / Handoff Owner |
|---|---|---|
| Pinned Node `24.21.0` CI execution (`.node-version`) | **UNVERIFIED** | Container runs Node `v22.23.5`; run full CI matrix on GitHub Actions Node `24.21.0` |
| Hosted Supabase Auth, RLS, Edge Functions & Live SQL | **UNVERIFIED** | Frontend-only workspace; no hosted Supabase credentials or live SQL runtime executed |
| Authenticated 10-field typed ordinary correction parity (`CorrectionInquiries` -> multi-change SQL + Office sync) | **UNVERIFIED** | **ChatGPT SQL+API Handoff**: backend RPC currently accepts single `change_kind/old_value/new_value`, `desiredOutcome`, `evidenceNote`, and `UNSOLICITED_PAYMENT_REPORT`; frontend preserved 100% of the SQL contract while aligning visual fieldset order to Appendix A |
| Original Rev05 pre-edit baseline manifest digest | **UNVERIFIED** | Missing from prior ZIP13 snapshot; ZIP12 bytes reconstructed and labeled separately |
| Physical iOS/Android hardware & screen readers (VoiceOver / TalkBack / NVDA) | **UNVERIFIED** | Verified in desktop/mobile headless Chromium (`1440x900`, `1280x800`, `390x844`, `375x812`, `320x720`) only |

### Concurrent Engineering Snapshot Files Preserved Untouched
- `.github/workflows/pages.yml`, `.github/workflows/office-cms-bridge.yml`, `.github/workflows/phase02-local-supabase.yml`, `.github/workflows/taxpayer-super-admin-direct-candidate.yml`
- `scripts/verify-live-ledger.mjs`, `scripts/verify-live-gift-tax.mjs`
- `tests/e2e/taxpayer-pay-popover-dashboard-corrections.spec.ts`
- `src/services/accountActivity.ts`, `supabase/config.toml`, `supabase/functions/*`, `supabase/migrations/*`

---

## 1. Automated Gate & Build Verification Summary

| Gate / Command | Result | Evidence Log |
|---|---|---|
| `npm run test:domain` (`node:test`) | **PASS** (`855 / 855` passed, `0` failed, `0` skipped, `35.1s`) | `docs/evidence/rev10_final/logs/01-domain-tests.txt` |
| `npm run lint` (`tsc --noEmit`) | **PASS** (`0` errors) | `docs/evidence/rev10_final/logs/02-lint.txt` |
| `npm run build` | **PASS** | `docs/evidence/rev10_final/logs/03-build.txt` |
| `GITHUB_PAGES=true npm run build` | **PASS** | `docs/evidence/rev10_final/logs/04-ghpages-build.txt` |
| `node docs/evidence/phase1/phase1-audit.mjs freeze final` | **PASS** (`1,185` files, `391` frozen) | `docs/evidence/rev10_final/logs/00a-phase1-freeze-final.txt` |
| `node docs/evidence/phase1/phase1-audit.mjs verify` | **PASS** (`allPassed: true`, `d0: true`, `g04: true`, `hygiene: true`, `negativeTamperSelfTest: true` 6/6) | `docs/evidence/rev10_final/logs/00-phase1-audit-verify.txt` |

---

## 2. Priority 1 — Tax Correction UX/UI & Source Attribution (Rev10 Sections 1–2, Appendix A)

### Root Causes Fixed in Rev10
1. **Mobile Cancel & Focus Restoration (`src/components/screens/User1DemoExperience.tsx`)**: Opening `Request payment correction` from inside the `Payment details` modal previously cleared `selected` before mounting the correction modal, detaching the button `TaxPayModal`'s `previousFocusRef` had stored so closing via `Cancel` / `X` / `Escape` dropped focus to `document.body`. Wrapped `setSelectedState` inside `setSelected` to record `detailOpenerRef` (while keeping exact `onViewRow={item=>setSelected(item)}` contract parity) and restore focus to the originating transaction row/card via `closeCorrectionModal`.
2. **Source Attribution & Strict Ownership (`src/utils/correctionAttribution.ts`, `src/components/screens/CorrectionRequests.tsx`)**:
   - **Exact display == submit TIN parity**: When an allocation is selected (single or multi-allocation), binds strictly to `selectedAllocation.taxpayerTin` with **no** parent TIN fallback; parent TIN is authoritative only on parent-only receipts (`allocations.length === 0`).
   - **Invalid contextual `allocationId` fail-closed**: Sets `invalidContextualAllocation: true`, `selectedIndex: -1`, empty source fields, disables submission (`formAvailable = false`), and renders an explicit alert instead of silently falling back to index `0`.
   - **Zero equal-array-length guessing**: `items` economic code lookup verifies exact `amountMinor` and `headNameEn` correspondence before mapping; otherwise returns `""` (`Not recorded`).
   - **Circle provenance**: If any allocation carries a per-allocation `taxCircle`, an allocation omitting `taxCircle` resolves to `""` (`Not recorded`) rather than inheriting parent `taxCircle`.
   - **Strict local ownership (`filterOwnedLocalCorrections`)**: Rejects blank TIN matches, enforces `scopedAllocationId` boundary in disconnected recipient mode, and checks `targetAllocationId` / `targetAllocationIndex` against the exact allocation TIN.
3. **Authenticated `CorrectionInquiries.tsx` Fieldset Alignment**: Reordered the 3 `<fieldset>` groups to Appendix A exact sequence (`Payment details` -> `Requested changes` -> `Reason and supporting evidence`) with live reason character count (`N/1,000 characters` EN/BN) while preserving every required SQL contract field (`caseKind`, `originalReference`, `changeKind`, `previousValue`, `proposedValue`, `reason`, `desiredOutcome`, `evidenceNote`, `UNSOLICITED_PAYMENT_REPORT`) and truthful unverified-inquiry disclosure.

### Appendix A 10-Field Ordinary Correction Contract Matrix
| # | Field | Group | Status |
|---|---|---|---|
| 1 | Payment reference / challan selector (or locked contextual receipt) | Payment details | **PASS** (Ordinary preview/local); **UNVERIFIED** (Auth 10-field parity -> ChatGPT SQL+API Handoff) |
| 2 | Allocation line selector (multi-allocation) / single-allocation summary | Payment details | **PASS** |
| 3 | Current taxpayer TIN & name (source-bound read-only) | Payment details | **PASS** (display == submit parity enforced) |
| 4 | Current assessment year (read-only) | Payment details | **PASS** |
| 5 | Current tax circle (read-only, provenance-safe) | Payment details | **PASS** |
| 6 | Current payment head & economic code (read-only, no index guessing) | Payment details | **PASS** |
| 7 | Proposed assessment year | Requested changes | **PASS** |
| 8 | Proposed tax circle | Requested changes | **PASS** |
| 9 | Proposed payment head / economic code | Requested changes | **PASS** |
| 10 | Reason for correction (`10–1,000` chars, live counter, inline validation) | Reason and supporting evidence | **PASS** |

### Priority 1 Verification Evidence
- `tests/correctionAttribution.test.ts`: **8 / 8 PASS** (included in `npm run test:domain` 855/855)
- `tests/e2e/priority01-correction-modal-contract.spec.ts` (`desktop-1280` + `mobile-375`): **8 / 8 PASS** (`0` fail, `0` skip, `37.4s`, including `320px` BN, `Cancel` >=44px & inside viewport, focus restored to originating row/card, 503 failure input retention + idempotent `requestKey` retry, authenticated `CorrectionInquiries` 3-fieldset order) — `logs/05-priority01-correction-modal.txt`
- `tests/e2e/taxpayer-correction-dashboard-api.spec.ts` (`desktop-1280`): **1 / 1 PASS** — `logs/05b-correction-regressions-connected.txt`
- `tests/e2e/taxpayer-pay-popover-dashboard-corrections.spec.ts` (`desktop-1280` + `mobile-375`): **5 / 5 PASS** (2 desktop + 3 mobile/BN) — `logs/05b-correction-regressions-connected.txt`, `logs/05e-correction-popover-mobile.txt`
- `tests/e2e/secure-workspace-correction-retry.spec.ts` (`desktop-1280`): **1 / 1 PASS** — `logs/05b-correction-regressions-connected.txt`
- `tests/e2e/disconnected-recipient-correction.spec.ts` (`desktop-1280`, EN + BN): **2 / 2 PASS** — `logs/05c-correction-regressions-native.txt`
- `tests/e2e/legacy-story-payment-recovery.spec.ts` (`desktop-1280`): **1 / 1 PASS** — `logs/05d-legacy-story-payment-recovery.txt`

---

## 3. Priority 2 — Logged-In Workspace & Phase 1 Shared Foundation (Rev10 Section 3, Appendices B & C)

### Typography & Table Contract Clarification (Correcting Prior Mislabeled Claims)
The approved Phase 1 table & typography standard is strictly enforced and live-verified in Chromium (`1440x900`, `1280x800`, `390x844`):
- **Table headers (`thead th`)**: **`14px` / weight `400`** (NOT `16px`)
- **Table & workspace body cells (`tbody td` / body)**: **`16px` / weight `400`**
- **Table cell padding & corner radius**: **`4px`**, **row gap**: **`2px`**
- **D0 Brand Palette**: Primary `#2C5EAD`, Workspace `#F0F2F5`, Surface `#FFFFFF`, Text `#172033`, Muted `#5F6B7A`, zero `#4548A5` prototype purple leaks.

### Received-Notice Timestamp Adoption & E2E Defect Caught/Fixed
- Verified `ReceivedPaymentNoticeDetails.tsx:8` and `ReceivedPaymentNoticeRegister.tsx:315` both use `formatUiDateTime(..., language, { timeZone: 'Asia/Dhaka' })` from `src/utils/timeFormat.ts`.
- Caught and fixed a real meridiem-casing regression in `tests/e2e/authenticated-received-notice-mount.spec.ts:168` (`en, certificate`), which compared raw lowercase `pm` from Node `Intl.DateTimeFormat('en-GB')` against P1-21's approved uppercase `AM/PM` rendered by `PaymentCertificateDocument`. Re-verified **8 / 8 PASS** (`logs/06b-received-notices-flags.txt`).

### Exact Original Phase 1 Ledger (`P1-01..P1-30 + P1-C`, `P1-G01..P1-G10`, `RA1-01..12`)
| ID Range | Scope | Status | Evidence |
|---|---|---|---|
| `P1-01` – `P1-06` | D0 Brand Palette Lock, contrast, zero `#4548A5`, focus-visible, semantic status tones | **PASS** | `00-phase1-audit-verify.txt` (`d0: true`), `07-typography-writing-tin.txt` |
| `P1-07` – `P1-12` | Bilingual font loading (`Inter` / `Hind Siliguri` / `Plus Jakarta Sans`), `16px/400` body, `14px/400` table headers, no micro-text regression | **PASS** | `07-typography-writing-tin.txt` (4/4), live Chromium eval (`th 14px/400`, `td 16px/400`) |
| `P1-13` – `P1-18` | Unified 3-group table system (`TaxPayUnifiedTable` / `TaxPayTransactionGrid`), `4px` padding/radius, `2px` row gap, responsive mobile cards | **PASS** | `07c-three-table-parity.txt` (7/7), `07-typography-writing-tin.txt` |
| `P1-19` – `P1-24` | Unified `Asia/Dhaka` 12-hour `AM/PM` time formatter (`src/utils/timeFormat.ts`), `Assessment year` copy (never `Tax year`), TIN masking & visual privacy (`320px–1920px`) | **PASS** | `01-domain-tests.txt` (`timeFormat`, `nameMask`), `06b-received-notices-flags.txt` (8/8), `07-typography-writing-tin.txt` (15/15 TIN tests) |
| `P1-25` – `P1-30`, `P1-C` | Desktop left rail, mobile 5-cell persistent dock, public/signed-in shell parity, HP-MB-01 mobile hero banner, bilingual UX writing, zero horizontal overflow | **PASS** | `08c-mobile-shell-parity.txt` (9/9), `07b-three-table-and-ux-writing.txt`, `screenshots/rev10-*.png` |
| `P1-G01` – `P1-G10` | Audit gates (`G01`–`G10`): D0 palette, G04 frozen SHA-256 + real ESTree AST + 6-case negative tamper self-test, public/dist hygiene, domain tests, lint, dual builds | **PASS** (`G01`–`G04`, `G06`–`G10`); **UNVERIFIED** (`G05` live hosted/Node 24.21.0 CI) | `00-phase1-audit-verify.txt`, `01`–`04` logs |
| `RA1-01` – `RA1-12` | Responsive & accessibility checks (`320px`, `375px`, `390px`, `480px`, `768px`, `1280px`, `1440px`, `1920px`), keyboard navigation, focus containment | **PASS** (headless Chromium); **UNVERIFIED** (physical mobile hardware / assistive tech) | `05`–`09` E2E logs + live `playwright-cli` screenshots |

### Exact Original Priority 2 Logged-In Workspace Ledger (`P2-01..P2-13`, `P2-G01..P2-G10`)
| ID | Logged-In Workspace View / Gate | Status | Evidence |
|---|---|---|---|
| `P2-01` | Overview / Bento dashboard (`taxpayer_home`, 3 counters, Recorded vs Examples separation, interactive bars) | **PASS** | `08-workspace-views-dashboard-profile.txt` (5/5), `screenshots/rev10-desktop-overview.png` |
| `P2-02` | Activity — Transactions register (`history`, Convay columns, filters, CSV, detail modal) | **PASS** | `07c-three-table-parity.txt`, `05d-legacy-story-payment-recovery.txt`, `screenshots/rev10-desktop-transactions.png` |
| `P2-03` | Activity — Received payments register & details (`ReceivedPaymentNoticeRegister`, `ReceivedPaymentNoticeDetails`, timestamp, read/unread, report) | **PASS** | `06b-received-notices-flags.txt` (8/8 EN/BN legacy/gift/certificate + preview recipient report) |
| `P2-04` | Activity — Tax journey (`journey`, no fabricated obligations/credit) | **PASS** | `07b-three-table-and-ux-writing.txt` (`ux-writing` tax journey check) |
| `P2-05` | Activity — Issues & corrections (`corrections`, contextual & standalone ordinary + authenticated `CorrectionInquiries`) | **PASS** (Frontend); **UNVERIFIED** (Auth 10-field SQL parity -> ChatGPT handoff) | `05-priority01-correction-modal.txt` (8/8) |
| `P2-06` | Activity — Receipts & certificates (`certificates`, receipt lookup & certificate document) | **PASS** | `09a-priority03-modals-core.txt` (5/5 receipt modal), `06b-received-notices-flags.txt` |
| `P2-07` | Beneficiaries list, groups, date-filter & beneficiary profile timeline (`beneficiaries`) | **PASS** | `06-received-notices-and-date-filter.txt` (3/3), `07c-three-table-parity.txt` |
| `P2-08` | Tax ledger (`ledger`, WS03 6-column financial-only ledger, tooltips, pagination, chronological sort, EN/BN) | **PASS** | `08-workspace-views-dashboard-profile.txt` (7/7 WS03) |
| `P2-09` | Tax credit certificates (`certificates` route & download/detail state) | **PASS** | `01-domain-tests.txt`, `06b-received-notices-flags.txt` |
| `P2-10` | Notifications (`account_notifications`, 4-column semantic register & mobile cards) | **PASS** | `07c-three-table-parity.txt` (EN/BN notification rows) |
| `P2-11` | Taxpayer profile (`account_profile`, approved 24-field taxpayer profile contract) | **PASS** | `01-domain-tests.txt` (test #834: 30 fictional identities share exact 24-field profile shape), `08-workspace-views-dashboard-profile.txt` |
| `P2-12` | Profile settings (`account_settings`, route isolation, sign-out hygiene) | **PASS** | `08-workspace-views-dashboard-profile.txt`, `08b-account-center-offline.txt` |
| `P2-13` | Public return while signed in & logout cleanup | **PASS** | `08b-account-center-offline.txt`, `08c-mobile-shell-parity.txt` |
| `P2-G01` – `P2-G10` | Workspace gates: no private leakage to guests, no hardcoded totals on empty SQL, bilingual parity, responsive zero-overflow, frozen service/contract integrity | **PASS** (Frontend/mocked transport); **UNVERIFIED** (Live hosted Supabase runtime) | `00-phase1-audit-verify.txt`, `06`–`08` logs |

---

## 4. Priority 3 — Uniform Modal Design (`MOD01..MOD12`, `P3-10..P3-20`, Rev10 Section 4 & Appendix D)

- **Frozen Shared Shell**: `src/components/ui/TaxPayModal.tsx` and `src/styles/taxpay-modal-system.css` are 100% byte-identical to baseline (`G04` verified).
- **Live Consumer Inventory**: **`46` `<TaxPayModal>` instances across `35` consumer files** (exact baseline parity).
- **CSS-Owned Width Tokens (11)**: `640, 700, 720, 760, 840, 880, 920, 1024, 1140, 1160, 1392` px; `440/520` px alertdialog exceptions (`WalkInDiscardConfirmation`, discard/confirm dialogs); `<=650px` bottom-sheet presentation.

| ID | Modal Contract Requirement | Status | Evidence |
|---|---|---|---|
| `MOD01` – `MOD03` | Single shared `TaxPayModal` shell, light-surface header/body/footer geometry, left-aligned heading + reserved Back/Close chrome | **PASS** | `09a-priority03-modals-core.txt` (23/23), `01-domain-tests.txt` (`modalShellTokens`, `paymentModalContainerRegression`) |
| `MOD04` – `MOD06` | Progressive Pay Tax choice modal, Login modal parity across standalone/embedded entry points, floating QA account selector without layout resize | **PASS** | `09a-priority03-modals-core.txt` |
| `MOD07` – `MOD09` | Payment draft footer layout (`Save Draft` left, `Continue` right, `375px` & `1280px`), discard confirmation on backdrop/`Escape`/`X`, Travel Tax shared modal & BN parity | **PASS** | `09b-priority03-modals-drafts.txt` (6/6), `09c-priority03-modals-mobile.txt` (6/6) |
| `MOD10` – `MOD12` | Receipt/certificate modal unification, contextual correction form-only modal (`footer` portal, white primary CTA, `Cancel` focus restoration), `<=650px` mobile bottom sheet | **PASS** | `09a-priority03-modals-core.txt`, `05-priority01-correction-modal.txt` (8/8), `screenshots/rev10-mobile-correction-modal-bn.png` |
| `P3-10` – `P3-20` | Focus trap, `Escape` / stack manager (`modalStack.ts`), scroll locking, reduced motion, zero duplicate dialogs, short-height modal usability (`>=44px` tap targets) | **PASS** (headless Chromium); **UNVERIFIED** (physical mobile hardware) | `01-domain-tests.txt` (`modalStack`), `07-typography-writing-tin.txt`, `05-priority01-correction-modal.txt` |

---

## 5. Live Visual Inspection (`playwright-cli`, `0` Console Errors / `0` Warnings)

Screenshots archived in `docs/evidence/rev10_final/screenshots/`:
- `rev10-desktop-public.png` (`1440x900` EN public homepage)
- `rev10-desktop-overview.png` (`1440x900` EN signed-in Overview — `#2C5EAD`, `#F0F2F5`, `overflowX: 0`)
- `rev10-desktop-transactions.png` (`1440x900` EN Transactions — `th 14px/400`, `td 16px/400`, `overflowX: 0`)
- `rev10-desktop-correction-modal.png` (`1440x900` EN modal detail chrome)
- `rev10-mobile-transactions.png` (`390x844` EN signed-in mobile cards + 5-cell persistent dock, `overflowX: 0`)
- `rev10-mobile-corrections-bn.png` (`390x844` BN mobile public/HP-MB-01 banner + 5-cell dock, `overflowX: 0`)
- `rev10-mobile-correction-modal-bn.png` (`390x844` BN mobile bottom-sheet modal, `overflowX: 0`)

---

## 6. Clean Source ZIP Deliverable & Integrity Verification

- **Artifact Path (retained on disk)**: `docs/evidence/rev10_final/sohojkor-v1-rev10-priority-closure-clean-source.zip`
- **SHA-256 Digest File**: `docs/evidence/rev10_final/sohojkor-v1-rev10-priority-closure-clean-source.zip.sha256`
- **Python Re-Open Integrity Proof**: `docs/evidence/rev10_final/logs/10-zip-verification.txt` (`testzip() is None`, `1,185 / 1,185` manifest entries matched by exact byte length and SHA-256, zero forbidden build/env/cache/nested-ZIP artifacts).
