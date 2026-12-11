# Sohojkor Taxpayer V1 — Rev20 Final (`RESUME_FROM_HERE.md`)

## Current Verified State
- **Cumulative source tree**: `1190` files, tree SHA-256 `f78ee16b85714f63887133f87cadaf6d68a7408057a2863934b1ce9f449f5092`.
- **Clean cumulative source ZIP**: `/tmp/sohojkor-v1-rev20-clean-source.zip` (SHA-256 recorded in `docs/evidence/rev20_final/sohojkor-v1-rev20-clean-source.zip.sha256` and verified in `docs/evidence/rev20_final/logs/13-zip-verification.txt`).
- **Frontend UI/UX convergence status**: All in-container frontend implementation batches (`B`, `C`, `A`, `D`, `E`) are complete and verified with `0` failing tests (`885/885` domain tests, `263` unique Playwright project-cases passed across 13 raw logs, `phase1-audit.mjs verify` `allPassed: true`).

## Remaining External / Engineering / Human-Sign-Off Handoffs (Honestly `UNVERIFIED` in Container)
Do **not** treat any item below as closed until verified outside the AI Studio sandbox:

1. **Node `24.21.0` CI parity (`ID 90`, `ID 97`)**: Container ran Node `v22.23.5` (`.node-version` untouched at `24.21.0`). Run `npm ci`, `npm run lint`, `npm run test:domain`, `GITHUB_PAGES=true npm run build`, `check-public-startup-budget.mjs`, and Playwright on CI Node `24.21.0`.
2. **Hosted Supabase / GitHub Pages / Office live verification (`ID 91`, `ID 92`, `ID 93`, `ID 94`)**: Re-verify live `https://shihab-tech04.github.io/nbr-taxpay/`, live Supabase Auth/RLS/RPC/Edge (`g05-paired-backend.yml`, `phase02-local-supabase.yml`, `verify-live-public-search.mjs`, `verify-live-gift-tax.mjs`), and paired Office sync (`NBR-Officemanagment-UI-V2`).
3. **Physical device & real assistive technology testing (`ID 95`, `ID 86`, `ID 88`)**: Verify on physical Android/iOS phones and real screen readers (NVDA / VoiceOver / TalkBack), including mobile zoom and virtual keyboard clearance.
4. **Human visual / artwork / product-decision sign-off (`ID 69`, `ID 70`, `ID 71`, `ID 79`, `ID 96`)**:
   - Concept artwork pixel sign-off against external designer PNGs/Figma.
   - Explicit product resolution of the known HP-06/07 CTA placement conflict (current Home2 preserves approved bilingual hero CTAs `Pay income tax` + `Other Tax`).
   - Client/Arif Sir Bangla linguistic review and final release owner acceptance (`docs/RELEASE_READY_DEVELOPMENT.md`).
5. **Reconciling with GitHub Main**: Integrate cleanly against current `main` once via release owner workflow (`node scripts/ci/ready-pr-update.mjs`), preserving all concurrent SQL/API/Office commits and never weakening required checks.
