# RESUME FROM HERE — CHATGPT / ENGINEERING HANDOFF (REV17)

This file records every externally owned, hosted, CI, or unrecovered-artifact item that remains **UNVERIFIED** after Gemini's local frontend closure. Do **NOT** treat local Chromium tests or source SHA-256 manifests as LIVE production, hosted Auth/SQL, or pixel-perfect visual sign-off.

## 1. Engineering / ChatGPT Owned Actions (`IDs 69, 70, 90–97`)

1. **GitHub PR & Branch Reconciliation (`ID 70`, `ID 90`)**:
   - No `.git` metadata or GitHub credentials exist inside the AI Studio sandbox.
   - Reconcile this Rev17 frontend source candidate cleanly against refreshed `main` and active PRs `#1223`, `#1224`, `#1226` while preserving concurrent engineering work and Nadia-owned isolation.
   - Confirm exact Node `24.21.0` CI parity (sandbox runtime is `Node v22.23.5`; `.node-version` `24.21.0` was preserved unmodified).

2. **CI Workflow & Static Preview Verification (`ID 91`, `ID 92`)**:
   - Re-run GitHub Actions workflows (including prior runs `48447872380`, `48447872415`, public/signed-in journey job `148440491820` where Batch A fixed `screenshot-ux-repair.spec.ts:20`, and static preview job `148450031730`).
   - Verify the hosted `/nbr-taxpay/` GitHub Pages artifact and startup transfer budget on CI (`GITHUB_PAGES=true npm run build` passed locally with `JS 184.2 KiB, CSS 57.7 KiB, 6 preloads`).

3. **Hosted Authentication, SQL, Edge & Office Synchronization (`ID 69`, `ID 79`, `ID 96`, `X09`)**:
   - Verify real Supabase Auth sessions (not mocked `page.route` or preview `user1..user30`) across Overview, Activity, Received payments, Ledger, Certificates, Profile, Settings, and CorrectionInquiries.
   - Execute real Taxpayer <-> SQL/Edge <-> Office Super Admin correction initiation, approval, rejection, and readback synchronization (`ID 69`).
   - Inspect live hosted production DOM/config to verify preview-account identifiers/dropdown remain suppressed in production (`ID 79`).
   - Verify real e-Return SSO/API integration (`X09`) and official Gift Tax channel/settlement (`X02`) when backend contracts are scheduled.

4. **Release Governance, Backup & Canonical Library Update (`ID 93`, `ID 94`, `ID 96`, `ID 97`)**:
   - Verify branch protection and required release gates (`ID 93`).
   - Capture independent off-GitHub pre-release Git/source history backup with SHA-256 + isolated restore/`git fsck` (`ID 94`).
   - Execute authorized protected merge, production Pages deployment, and live served URL/SHA verification (`ID 96`).
   - Update the canonical Library master with final verified evidence (`ID 97`).

## 2. Unrecovered Visual References, Historical Registers & Device Coverage (`UNVERIFIED`)

- **Visual Pixel Sign-Off (`ID 01`, `ID 71`)**: `V3_desktop_payment_history.webp` was used strictly directionally (preserving official blue palette, real logos, and Poppins/Noto Sans Bengali typography); the exact approved visual reference for logged-in workspace and the supplied public Home2 concept image were not available in the workspace and remain **UNVERIFIED** for pixel sign-off.
- **Historical 119-Row & 32-Group Itemization**: Not fully recovered; no rows were fabricated.
- **Planned `30 × 13 × 2 × 2 = 1,560` Cell Matrix (`ID 95`)**: Reconciled honestly in `workspace-views-and-cell-reconciliation-rev17.json` across all 3 code branches and all 13 P2 views; full per-account hosted matrix execution remains **UNVERIFIED**.
- **Physical Hardware & Assistive Technology (`ID 02`, `ID 40`, `ID 45`, `ID 89`, `X14`)**: Physical iOS Safari, Android Chrome, VoiceOver/NVDA/TalkBack screen-reader sessions, and live client linguistic review of Bangla copy (`X11`) remain **UNVERIFIED**.
