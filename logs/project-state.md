# Project state

## Objective
Independent Ava First 72 v0.1 fictional resource navigator. First guest browser voice -> Luna -> reviewed resource -> spoken explanation slice is implemented and available for private VPS testing. Full v0.1 acceptance is incomplete.

## Architecture
React/Vite browser -> HTTPS Nginx testing login -> loopback Express SDP exchange -> OpenAI Realtime / Ava. Ava's `luna_search_resources` -> capability-scoped backend -> deterministic Luna service -> schema-validated fictional JSON or optional separate PostgreSQL/Prisma catalog. Tool result returns over the actual Realtime data channel. Routing explicitly unavailable. Localhost remains supported.

## Important files
- `.github/workflows/deploy.yml`, `deploy/`, `docs/deployment.md`: checked-build CI/CD, one-time administrator setup, separate service and recovery runbook.
- `docs/deployment-evidence.json`, `docs/validation.md`, `docs/live-smoke-evidence.json`: sanitized local/remote evidence and incomplete acceptance gates.
- `README.md`: remote/local access and fictional caller review script.
- `docs/architecture.md`, `docs/source-reuse-audit.md`, `docs/features/browser-voice-luna.md`: service contracts, source provenance and current runtime behavior.
- `docs/input-manifest.json`: original supplied input hashes; inputs were not changed.
- `src/voice/`, `src/luna/`, `src/resources/`, `src/routing/`: separate voice, lookup, catalog and route boundaries.
- `fixtures/resources.json`: two reviewed synthetic meal records, one meals category, fixed 2026-11-20 intake date.
- `prisma/schema.prisma`: catalog only, Category/Resource/ResourceCategory. No caller/history tables.
- `logs/prompt-log.md`: canonical exact available user-prompt and visible assistant-response transcript. Prior delivery uncertainty is labeled.
- `dailyprompt.md`, `weeklyprompt.md`, `allPrompts.md`: dated recaps and transcript index.

## Services
- Private VPS app: https://receptionist.nullcorp.dev/ava-first-72/. HTTPS page and APIs require the testing login. Username `michael`; password only in ignored `.local/testing-access.txt` and root-only VPS recovery file. Never copy it into records or Git.
- VPS `ava-first-72.service`: separate `ava-first-72` user, loopback 3072, enabled at boot and restart on failure. Runtime catalog is JSON, independent of the home computer or receptionist database.
- Private GitHub source: https://github.com/mrmcgrain/ava-first-72, `main`. Code pushes and manual dispatch run CI/CD; record-only changes skip automatic runs.
- VPS releases: `/srv/ava-first-72/releases/<commit>` and root-managed `current` symlink. Restricted `ava72-deploy` SSH upload key; activation validates a full SHA, restarts only Ava, verifies health and restores the previous healthy release on failure.
- OpenAI requested model `gpt-realtime-2.1-mini`, voice `marin`, transcription `gpt-4o-mini-transcribe`.
- Previously approved reused key was confirmed identical on the VPS. Only that value was configured in root-readable `/etc/ava-first-72/runtime.env`. It is absent from the browser, Git and GitHub Actions. Existing receptionist source/env files are unchanged.
- Existing receptionist HTTPS virtual host has an additive Nginx Ava include, with its original configuration backed up. Receptionist `/app/` still returns 200.
- Local review app: http://localhost:3072, manually running with the current source and root-path build; not installed for local reboot persistence. It reads the existing authorized external env file.
- Optional isolated local PostgreSQL cluster under `.local/pgdata`, socket port 55472, stopped after initial tests. CI uses a separate disposable PostgreSQL 17 catalog.
- No phone, SMS, transfer, identity, saved-plan, booking or dashboard integrations.

## Environment
Local Linux, Node 26.13.1, npm 11.20.0, Python 3.14.8 observed. VPS Linux, Node 22.22.3, npm 10.9.8, Nginx and systemd. CI Ubuntu 24.04, Node 22.22.3 and PostgreSQL 17. Pinned Express 5.3.0, React 19.3.1, Vite 8.3.8, Zod 4.6.7, Prisma/client/pg-adapter 7.10.1; scoped Effect override 3.22.1. Real Chromium via Playwright CLI.

## Decisions
- Real project root `/mnt/dev/23/ava-first-72`; original `/mnt/dev/23/Ava Resources` remains an empty conversation workspace.
- User explicitly authorized a private repository, commits/pushes needed to publish it and VPS CI/CD for testing away from home. Later milestones remain unrequested.
- Reuse architectural/protocol/test patterns from the read-only source ZIP; no verbatim app-source copy or receptionist application changes.
- Categories are data. Only one loaded category now; workbook provider rows are not ingested and no complete 211 coverage is claimed.
- Fixed scenario clock `2026-11-20T11:00:00-07:00`. Reviewed means synthetic fixture consistency, not provider validation.
- Guest help has no account or persistence consent. Only temporary in-memory state. No history writes, server transcript logs, raw-audio recording, browser storage or save endpoints.
- Five-minute sessions, two concurrent, four creation attempts per fifteen minutes, eight unique tools, twenty browser-observed responses, 1,000 output tokens per response. These are not a guaranteed currency cap.
- Bind to loopback; allow local origins and exact configured HTTPS origin for APIs. Allow normal top-level GET navigation to the static landing document from external chat/email links; retain host validation and block cross-site API calls/iframes. Browser uses `X-Ava-Session-Token` so private HTTP Basic Authorization remains available. Vite base path handles local root and `/ava-first-72/` builds.
- CI has read-only repository permissions, SHA-pinned official actions and no OpenAI credential. Production dependency install skips lifecycle scripts because the remote runtime uses the fixture catalog.
- Privileged deployment scripts, service and Nginx files are installed by the administrator, never replaced by ordinary application deployment.
- Local Git credential helper invokes the already authenticated VPS GitHub CLI over SSH. No GitHub token saved locally. Explicit `-F /home/null/.ssh/config` bypasses a pre-existing system SSH include permission error without editing SSH settings.

## Known issues
- Physical microphone recognition, human audibility, understanding and natural interruptions remain unaccepted. Live checks used a muted synthetic microphone and fictional text turns.
- One remote longer answer was `incomplete`; its reason was not captured. A requested short restatement completed. The prompt's word target is guidance.
- The VPS smoke end returned 200 but `provider_ended: false`; the app correctly warned that remote shutdown was unconfirmed. Local peer/tracks closed and guest UI data cleared. Do not claim confirmed provider termination for that sample. Provider cleanup remains best effort on network/service failure.
- Routing, combined planning, consent save/resume/versioning, dispute review and reported outcomes are unimplemented. AT-01 through AT-10 full exit gate has not passed.
- Data licensing/freshness, review authority, retention/deletion, production identity/recovery, transit provider/feed/cost and concurrency benchmarks remain open.

## Current work
Private repository and automatic VPS deployment complete. Ready for the user's remote fictional microphone test. Testing login uses the user-selected password, kept outside records. Phone external-link origin rejection repaired and deployed at 2026-11-20T12:56:16-07:00; emulated mobile browser passes, actual phone retry pending.

## TODO
- Perform an audible fictional conversation on the intended remote phone/computer; verify recognition, natural interruptions and microphone-off behavior.
- Investigate repeated incomplete answers or unconfirmed provider cleanup if reproduced; the observed VPS sample is documented.
- Review architecture and first slice before M3. Later reviewed increments: real routing, combined itineraries, consent continuity, then all ten PRD acceptance scenarios.

## Last known working state
- 2026-11-20T12:56:16-07:00: Reproduced and fixed external-link `origin_not_allowed`. Live mobile Chromium link now loads Ava, health 200/expected release and microphone button enabled at width 390. Unauthenticated access 401, foreign API and iframe 403. Local review server restarted on the same fixed source. Evidence: `docs/phone-access-evidence.json`.
- 2026-11-20T12:37:47-07:00: Updated the existing `michael` testing password, root recovery file and ignored local login/browser configuration. New login accepted for page and health (200), former password rejected (401), unauthenticated access rejected (401). Deployed runtime unchanged.
- Deployed runtime `3b40fc53cc07020887be649619db52ed6a211878`; successful phone-fix CI/CD: https://github.com/mrmcgrain/ava-first-72/actions/runs/44806320804. All 38 tests passed with isolated PostgreSQL, zero failures/skips, syntax/build/Prisma and audit checks passed. Public authenticated health returned this exact SHA and voice configured.
- Private visibility confirmed. External no-login/wrong-login returned 401, valid page/health returned 200, foreign Origin returned 403. Existing receptionist returned 200.
- Live HTTPS Chromium connected to OpenAI, the real model called Luna, two fictional source-backed records returned and a short generated explanation completed. Browser local cleanup passed; remote hangup confirmation did not. Mobile width 390 had no horizontal overflow.
- Deployment key rejected a shell command, upload rejected a traversal archive, and a deliberately failed release restored and verified the prior healthy release. Probe removed. Installed activation script hash matched the checked source.
- Localhost root build and current server were restored and health returned voice configured. Earlier local database-enabled run passed 34 tests; deployment and phone-link regression tests raise the hosted total to 38.

## Records and mirror
Project files are authoritative. Obsidian destination: `/mnt/data/Obsidian/SecondBrain/01-Projects/ava-first-72`. Standard records plus the three recaps/index files are mirrored using hash-verifying helpers. No credentials, application source or runtime files are mirrored. The final response is captured before emission, with delivery to be reconciled next turn.
