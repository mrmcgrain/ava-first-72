# Conversation log

Persistent project logging begins here. No earlier implementation history is asserted.

## 2026-11-20 11:47

### User Request
Build a new independent Ava First 72, inspect supplied documents and read-only receptionist ZIP, create architecture and reuse audit first, then implement a fictional guest browser voice -> Luna -> reviewed resource -> spoken result slice. Preserve modular boundaries for later routing, plans and consent persistence. Reuse of the existing OpenAI key is authorized without modifying the receptionist project.

### Codex Response
Validated canonical root access, read handoff/PRD/voice prompt and record skills, checked credential presence without printing values, and recovered the user's key-reuse choice. Created this independent project and initialized records.

### Actions
Commands:
- Read supplied Markdown files, inspected ZIP entry names, checked runtime versions and safe credential presence.
Files changed:
- `logs/prompt-log.md`, `logs/conversation-log.md`, `logs/project-state.md`: initialize records from observed facts.
Decisions:
- Use `/mnt/dev/23/ava-first-72`; no app implementation in the empty conversation workspace.
- Load the reused credential at runtime without copying or editing the source environment file.
Errors/Fixes:
- API credential skill paused the initial turn before scaffolding; explicit reuse choice now resolves that gate.

### Next Steps
- Complete source audit and architecture, implement minimal slice, run tests and record actual results, synchronize records.

## 2026-11-20 12:07

### User Request
Continue the independent first-slice build after authorization to reuse the existing OpenAI key without modifying the receptionist project.

### Codex Response
Created architecture and source-reuse audit first, then implemented guest browser voice, strict server-side Luna dispatch, reviewed fictional primary/backup lookup, schema/time/eligibility checks and source/unknown disclosures. Provided optional isolated PostgreSQL catalog, runbook, feature docs and test evidence. Stopping at the first slice; actual routing, combined planning and consent persistence are deferred and not claimed working.

### Actions
Commands:
- `git init -b main /mnt/dev/23/ava-first-72`; npm install with pinned versions/lockfile, `npm run build`, `npm run check`, Prisma validate/generate and `npm audit`.
- Initialized project-only temporary PostgreSQL cluster using `initdb`/`pg_ctl`; pushed only the Ava catalog schema, seeded two synthetic records, ran tests with `AVA_TEST_DATABASE_URL`; stopped that cluster afterward.
- Ran 34 Node tests with zero failed or skipped in the database-enabled run.
- Started local app with the authorized external key path; used Playwright CLI and real Chromium/OpenAI to verify SDP, WebRTC, model-chosen Luna call, source-backed output, complete spoken-response events and confirmed remote end. Silent synthetic mic and text input, not a physical-speech/human audible acceptance test.
- Rechecked original input hashes unchanged; confirmed no source in the original empty conversation workspace.
Files changed:
- `src/`, `web/`, `fixtures/`, `prisma/`, `scripts/`, `test/`, manifests/lockfile and `.env.example`: independent implementation, only fictional records; no live key file.
- `docs/architecture.md`, `docs/source-reuse-audit.md`, runtime guide, validation and sanitized live evidence, README and changelog.
- Project records, exact transcript and recaps, no credentials.
Decisions:
- JSON read-only catalog default; separate PostgreSQL optional and guarded by Ava database name.
- Guest state only in memory, strict allowlist, capabilities, bounded sessions/tools; no saved history.
- All category keys/labels/aliases loaded from data. No real workbook import or complete 211 claim.
Errors/Fixes:
- Browser native fetch receiver error fixed with bound default and regression test; real connection then passed.
- Early spoken interruption initially misattributed to token limit without proof; later trace confirmed synthetic-device `turn_detected` cancellations. Kept conservative 1,000-token cap, muted synthetic test track, verified final `completed` explanation. No physical-speech result invented.
- Host-guard test corrected from fetch-normalized headers to raw HTTP; PostgreSQL test socket URL port corrected.
- Read-only dependency assessment identified Effect advisory through Prisma config; selected patched 3.22.1 for the new project and verified Prisma/test/audit compatibility.
- Playwright skill wrapper CRLF failure bypassed with its documented underlying CLI command, no skill-file edit.

### Next Steps
- Verify records/recap mirrors, then stop for user review.
- User audible microphone test still pending. Do not claim full PRD exit gate or real routing/planning/persistence success.

Completion verification at 2026-11-20T12:08:38-07:00: project records and all three recap/index files mirrored to the documented Obsidian folder with helper SHA-256 verification. Actual key value absent from all scanned project/test artifacts. Temporary PostgreSQL cluster and synthetic browser closed; loopback review app remains running. Final response captured before emission; human audible acceptance remains pending.

## 2026-11-20 12:35

### User Request
Get this app into a private repository and set up VPS CI/CD for testing away from home.

### Codex Response
Published private `mrmcgrain/ava-first-72`, configured isolated automatic deployment and made the fictional voice slice available at https://receptionist.nullcorp.dev/ava-first-72/. Testing login is in an ignored local file, never copied into records. Verified two successful hosted pipelines, all 37 tests with the isolated PostgreSQL catalog, production build/Prisma/audit, exact deployed commit, private HTTPS gate and a real OpenAI/Luna browser round trip. Human audible acceptance and provider-cleanup confirmation for the VPS sample remain open.

### Actions
Commands:
- Inspected actual Ava source/state, existing VPS services, SSH and GitHub authorization. Used `ssh -F /home/null/.ssh/config` and the already authenticated VPS GitHub CLI. Created the repository with private visibility, committed and pushed source and deployment changes.
- `npm test`, `npm run check`, root and subpath Vite builds, YAML parsing and `bash -n` locally. Hosted CI seeded separate PostgreSQL 17 and passed all 37 tests, Prisma validate/generate, build and zero reported audit vulnerabilities. Final run: https://github.com/mrmcgrain/ava-first-72/actions/runs/44802901381.
- Installed a dedicated systemd service, restricted deployment upload/activation commands, dedicated SSH key and repository deployment secrets. Key values were never printed. Verified the existing authorized OpenAI key matches the VPS key and configured only that credential in the isolated root-readable runtime env.
- Added and tested the Nginx private HTTPS path with a configuration backup. Verified the receptionist remains HTTP 200. No receptionist source or source env mutation.
- External checks verified unauthenticated/wrong-password 401, authenticated page/health 200 and foreign-Origin 403. Real Chromium verified WebRTC, actual Luna invocation, both synthetic records and completed short explanation; mobile width 390 had no horizontal overflow.
- Dedicated key rejected shell execution; upload rejected a traversal archive. Deliberately failing release restored the previous version; hardened and retested health verification. Installed activation hash matched source and the probe was removed.
- Restored the local root-path browser build and restarted the local review app with current source; loopback health voice configured. Closed synthetic browser session.
Files changed:
- `.github/workflows/deploy.yml`, `deploy/`: checked-build deployment, restricted upload, service and health-verified rollback.
- `src/config.mjs`, `src/app.mjs`, browser/Vite files, `.env.example`, and three test files: trusted HTTPS origin, release ID, subpath support and guest-capability header compatible with the testing login.
- README, architecture/runtime/deployment/validation docs, sanitized deployment evidence and changelog.
- Project state, exact transcript, conversation history and root recaps/index.
Decisions:
- Use existing HTTPS hostname under an isolated `/ava-first-72/` location; no DNS change. Separate Ava service/account and fixture catalog, independent of the home computer and receptionist database.
- OpenAI key stays on VPS; CI only receives restricted deployment access. Testing credential and key files remain ignored and excluded from mirrors.
- Keep actual routing, combined plans, persistence and production integrations deferred. Remote hosting does not claim full PRD acceptance.
Errors/Fixes:
- Existing local system SSH include permission failure bypassed with explicit approved user config; no system SSH edits.
- Bootstrap initially rejected an ambiguous repeated `server_name`; tightened its anchor to the intended HTTPS server block before the Nginx mutation. `nginx -t` and existing routes verified.
- First rollback restored the old release but the immediate verification request raced startup. Added failure-counter reset and readiness wait for the restored release, reran deliberately failed startup and verified healthy recovery.
- One long live answer was incomplete, reason uncaptured; requested short restatement completed. Provider end returned false confirmation, while local tracks/peer/UI cleared and the app warned correctly. No confirmed remote termination claim.

### Next Steps
- User tests a fictional spoken conversation on the intended remote device and saves the private testing login for that device.
- Investigate provider cleanup/incomplete answers if reproduced. Review first slice before further milestones.
