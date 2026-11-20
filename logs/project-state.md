# Project state

## Objective
Independent Ava First 72 v0.1 fictional resource navigator. First guest browser voice -> Luna -> reviewed resource -> spoken explanation increment implemented. Private VPS testing and GitHub CI/CD are now authorized; full v0.1 acceptance is incomplete.

## Architecture
React/Vite microphone client -> local Express SDP exchange -> OpenAI Realtime / Ava. Ava's `luna_search_resources` function -> capability-scoped backend -> separate deterministic Luna service -> schema-validated fictional JSON or optional PostgreSQL/Prisma catalog. Tool result returns over the actual Realtime data channel. Routing adapter explicitly unavailable.

## Important files
- `README.md`: local and remote run commands and fictional caller review script.
- `.github/workflows/deploy.yml`, `deploy/`, `docs/deployment.md`: CI/CD workflow, isolated VPS setup and recovery runbook.
- `docs/architecture.md`, `docs/source-reuse-audit.md`: written before app scaffolding, updated to final facts.
- `docs/features/browser-voice-luna.md`: runtime APIs, configuration, limits and failures.
- `docs/validation.md`, `docs/live-smoke-evidence.json`: verified evidence and incomplete PRD gates.
- `docs/input-manifest.json`: original input hashes, all rechecked unchanged.
- `src/voice/`, `src/luna/`, `src/resources/`, `src/routing/`: separate voice, research, catalog and route boundaries.
- `fixtures/resources.json`: two reviewed synthetic meal records, one meals category, fixed 2026-11-20 intake date.
- `prisma/schema.prisma`: catalog only, Category/Resource/ResourceCategory. No caller or history tables.
- `logs/prompt-log.md`: canonical exact prompt and visible response log, begins with this build request.
- Root `dailyprompt.md`, `weeklyprompt.md`, `allPrompts.md`: dated recaps and transcript index.

## Services
- Local review app running at `http://localhost:3072`, bound to 127.0.0.1. Started manually in this session; not an installed reboot-persistent service.
- OpenAI requested model `gpt-realtime-2.1-mini`, voice `marin`, transcription `gpt-4o-mini-transcribe`.
- Authorized existing OpenAI key read at runtime from an external env file or process env. No credential file copied into Ava. Existing receptionist project remains unchanged by this work.
- Optional isolated `ava_first_72_test` PostgreSQL cluster under `.local/pgdata`, Unix socket on port 55472, stopped after tests. Review app uses JSON, no DB service needed.
- No phone, SMS, real transfer, identity, saved-plan, booking or dashboard integrations.

## Environment
Linux. Node 26.13.1, npm 11.20.0, Python 3.14.8 observed. Express 5.3.0, React 19.3.1, Vite 8.3.8, Zod 4.6.7, Prisma/client/pg-adapter 7.10.1 pinned. Scoped Effect override 3.22.1. Chromium via Playwright CLI; bundled Python/openpyxl used read-only for workbook inspection.

## Decisions
- Real project root `/mnt/dev/23/ava-first-72`. The original `/mnt/dev/23/Ava Resources` conversation workspace remains empty.
- Source ZIP read directly without extraction or execution; reuse protocol/test patterns, no verbatim application-source copy.
- All categories are data, not a hardcoded six-category enum. Only one category loaded now; no full 211 coverage claim. Workbook real provider rows not ingested; rights/review/freshness unresolved.
- Fixed test clock `2026-11-20T11:00:00-07:00`. Reviewed means synthetic fixture consistency review, not real provider validation.
- Guest help requires no account or persistence consent. No personal-history writes, server transcript logs, raw audio recording, browser storage or save endpoints.
- Five-minute sessions, two concurrent, four attempts per fifteen minutes, eight unique tools, twenty browser-observed responses, 1,000 output tokens per response. Cost bounds are not a guaranteed currency cap.
- Generic routing/planning/consent interfaces documented for later increments, disabled now. Missing route returns no legs or feasibility assurance.
- Private repository created: https://github.com/mrmcgrain/ava-first-72. Origin configured. GitHub CLI authorization comes from the existing VPS connection; no GitHub token was saved locally.
- Local repository credential helper invokes the authenticated VPS GitHub CLI over administrator SSH. No system SSH configuration was modified.
- Remote testing path: https://receptionist.nullcorp.dev/ava-first-72/. Dedicated systemd service/account and restricted deploy user/key configured. First pipeline run pending.
- Testing login is in ignored `.local/testing-access.txt`; no password belongs in Git or Obsidian. Reused OpenAI credential was confirmed identical on the VPS and configured only in root-readable `/etc/ava-first-72/runtime.env`.
- Obsidian mirror `/mnt/data/Obsidian/SecondBrain/01-Projects/ava-first-72`; records and recaps synchronized with verified SHA-256 hashes at 2026-11-20T12:08:38-07:00.

## Known issues
- Physical microphone speech recognition, human speaker audibility, understandability and natural interruptions have not been accepted by the user. Automated live test used a silent synthetic microphone and a fictional text turn.
- Prompt's 70-word target is guidance; final observed answer was longer, but complete and grounded.
- Actual walking/Valley Metro routing, combined planning, consent save/resume/versioning, dispute review and reported-outcome collection are not implemented. AT-01..AT-10 full exit gate not passed.
- Data licensing/freshness, reviewer authority, retention/deletion, production identity/recovery, transit engine/feed/version/access cost and concurrency benchmarks remain open.
- Remote hangup is best effort when the provider/network fails. Local microphone cleanup is independent. Final live end did confirm provider shutdown.

## Current work
Deploying the first voice slice for private testing away from home. Repository and VPS infrastructure exist; push, hosted CI/CD run and external browser verification are in progress.

## TODO
- User performs an audible fictional conversation with their own microphone using the README script; record actual result on return.
- Review architecture/reuse audit and first slice before starting M3.
- Later reviewed increments: actual computed routing, combined itineraries, consent/continuity, then all ten PRD acceptance scenarios.

## Last known working state
34 automated tests passed, no failures/skips with isolated PostgreSQL enabled; syntax check, production build, Prisma validate/generate and npm audit passed, audit reported zero vulnerabilities. Real OpenAI WebRTC connected; Ava called Luna and returned the two source-backed fictional records; final model explanation completed with correct cutoff, ID rule and unknown travel/supply disclosure. Final live DELETE returned 200/provider_ended true; peer and playback stream closed, findings/transcript cleared and local/session storage empty. Mobile width390 had no horizontal overflow. User audible acceptance remains pending.
