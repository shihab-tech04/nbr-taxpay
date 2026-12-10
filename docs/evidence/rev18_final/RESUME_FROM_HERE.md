# Sohojkor Taxpayer V1 — Rev18 FINAL: Resume / Engineering Handoff

## Remaining External / Environment-Gated Items (Honestly Marked `UNVERIFIED`)
1. **Proposed Homepage Concept Artwork Pixel Sign-Off & HP-06/HP-07 CTA Conflict**: No proposed homepage concept image file was present in the workspace or attachments. All independently feasible H01–H09 improvements (compact desktop bento, `Poppins`/`Noto Sans Bengali` >=14px typography, tablet responsive layout, shared public shell) are implemented and verified. Once the concept artwork is recovered, compare `docs/evidence/rev18_final/screenshots/after/home2-*.png` against it for final visual pixel sign-off and resolve the HP-06/HP-07 hero CTA placement question.
2. **Node 24 CI Parity (`engines.node: 24.x`)**: This sandbox runs Node `v22.23.5`. Re-run `npm ci`, `npm run lint`, `npm run test:domain`, `GITHUB_PAGES=true npm run build`, `node scripts/ci/check-public-startup-budget.mjs`, and GitHub Actions workflows on Node 24 in engineering CI.
3. **Live Hosted Supabase / GitHub Pages Deploy & Paired Office Verification**: Container has no live Supabase admin access, live GitHub Pages deployment credentials, or paired Office repo checkout (`NBR-Officemanagment-UI-V2`). Run live/paired backend checks (`g05-paired-backend.yml`, `phase02-local-supabase.yml`, `verify-live-public-search.mjs`) in engineering CI after integrating this clean source snapshot.
4. **Physical Mobile Devices, Real Assistive Technology & Client Linguistic Sign-Off**: Browser automation verified Chromium desktop/tablet/mobile viewports (`320px–1920px`), keyboard navigation, ARIA roles/labels, and zero overflow; final physical iOS/Android, NVDA/VoiceOver, and native client EN/BN copy sign-off remain external human sign-off items.

## Clean Source Artifact & Integration
- Clean cumulative source ZIP (built outside repo): `/tmp/sohojkor-v1-rev18-clean-source.zip`
- External post-creation SHA-256 proof: `docs/evidence/rev18_final/sohojkor-v1-rev18-clean-source.zip.sha256`
- Reopen + extraction + CRC + per-file SHA-256 + extracted audit log: `docs/evidence/rev18_final/logs/13-zip-verification.txt`
- Concurrent engineering snapshot edits (`.github/workflows/phase02-local-supabase.yml`, `scripts/verify-live-public-search.mjs`, `src/contracts/*`, `src/services/*`, `supabase/*`) are preserved untouched.
