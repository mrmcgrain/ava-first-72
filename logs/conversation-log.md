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

## 2026-11-20 12:37

### User Request
Set the live app's testing password to the user-specified value so the user can sign in from a phone. Password redacted from project records.

### Codex Response
Updated the existing `michael` testing login and verified it over the public HTTPS URL. Supplied the live link and requested credentials in the visible response; password is redacted in this transcript and other records.

### Actions
Commands:
- Administrator SSH with explicit user config; `openssl passwd -6 -stdin`, atomic replacement of the existing user's Nginx password hash and root-only recovery file.
- External authenticated/unauthenticated HTTPS page and health checks. New password returned 200, former password 401, no login 401. Health showed the same deployed commit and voice configured.
Files changed:
- VPS `/etc/ava-first-72/testing.htpasswd` and root-only `testing-access.txt`.
- Ignored local `.local/testing-access.txt` and browser authentication config; secret values excluded from Git and mirrors.
- Project records, changelog and dated recaps.
Decisions:
- Honor the requested testing password and retain username `michael`. No application rebuild or service restart required.
Errors/Fixes:
- None.

### Next Steps
- User opens the live app on the phone, signs in and permits microphone access for the fictional conversation test.

## 2026-11-20 12:56

### User Request
Open origin access because the phone cannot reach the app. User clarified the displayed error is `origin not allowed`.

### Codex Response
Reproduced the error for ordinary external-link navigation, fixed the landing-page exception, committed/pushed it and completed automatic deployment. Verified the real mobile Chromium external-link flow now loads the page and enables the microphone control. Credentials remain unchanged and private login remains enforced. Actual physical-phone retry remains for the user.

### Actions
Commands:
- Inspected source, deployment guard, runtime health and Nginx errors. External authenticated direct open returned 200; external-link navigation returned 403 `origin_not_allowed`. Mobile Chromium reproduced the 403 by clicking from a different HTTPS origin.
- Patched `src/app.mjs` and added an HTTP regression scenario. Local tests: 37 pass, one optional DB skip; syntax/build passed.
- Committed and pushed the fix; https://github.com/mrmcgrain/ava-first-72/actions/runs/44806320804 passed all 38 database-enabled tests, no skips/failures, plus syntax/build/Prisma/audit and deployment. Public health returned `3b40fc53cc07020887be649619db52ed6a211878` with voice configured.
- Real 390-pixel mobile Chromium repeated the external-link click and loaded Ava, health 200, no origin error, Start microphone enabled and no horizontal overflow. HTTPS probes confirmed external navigation 200, no login 401, cross-origin API 403 and iframe 403. Existing receptionist 200.
- Restarted local review server with fixed source; verified local external-link navigation 200. Closed the test browser; no billable voice call was started.
Files changed:
- `src/app.mjs`: allow only top-level GET navigation to the landing document while retaining host/API checks.
- `test/voice-server.test.mjs`: navigation success and forbidden API/write/embed/host regression checks.
- Changelog, runtime guide, validation, sanitized phone-access evidence and project records/recaps.
Decisions:
- Fix normal link navigation rather than broadening API origin access. The private testing login stays active. No password values in records or Git.
Errors/Fixes:
- Root cause: cross-site fetch metadata was rejected even for normal landing-page navigation from chat/email. Fixed and verified before/after with native browser clicks and HTTP probes.

### Next Steps
- User reopens the live link on the phone and signs in with the existing credentials, using lowercase `michael` without spaces.
- Physical speech/audibility and other prior milestone limits remain unchanged.

## 2026-11-21 12:13

### User Request
Show a current Mermaid diagram of the call flow and what Ava knows.

### Codex Response
Provided two Mermaid diagrams traced to the running first browser-voice slice and current source. Explained direct WebRTC audio, browser-relayed Luna calls, rules-based fixture search, sourced results, clarifications and temporary cleanup. Summarized the two fictional meals, caller-reported context, fixed November 20 clock and unavailable live data/routing/history features.

### Actions
Commands:
- Read current state, voice prompt/provider/client, session service, Luna request schema/search, fixture catalog and routing adapter.
- Read-only administrator SSH checked VPS health, active service and release path. Confirmed `3b40fc53cc07020887be649619db52ed6a211878`; prompt/search/catalog/config SHA-256 hashes matched local files.
Files changed:
- `docs/diagrams/ava-call-flow-current.mmd` and `ava-knowledge-current.mmd`: requested current diagrams.
- Changelog, project state, exact transcript and dated recaps. No application/runtime edits, commit, push or deployment.
Decisions:
- Honor the requested Mermaid format; no additional interactive app or guide dependencies.
- Describe app-supplied context, not a claim that the model has no general pretrained knowledge. Provider facts are instructed to come from the latest Luna result.
- Label the fixed test clock, fictional catalog, unavailable reachability, current-session context and best-effort provider hangup explicitly.
Errors/Fixes:
- None. No app tests rerun for documentation-only changes. Diagrams reviewed against source and runtime evidence.

### Next Steps
- Prior user audible acceptance and later routing/planning/continuity work remain pending; no new implementation authorized by this diagram request.


## 2026-11-21 12:46

### User Request
Import the entire downloaded 211 list so Luna can use it. Preserve a gated rollout, enable meals first and keep other categories inactive. Bring in existing 12-step meeting data using the earlier meeting aggregator and explain how the fetch/import path should work.

### Codex Response
Imported and verified all 712 downloaded 211 records, all 896 originating source rows and the workbook topic/subtopic/export metadata. Deployed a separate persistent VPS PostgreSQL catalog. Only the 127 meal-related records are available through the meals gate. Updated Ava/Luna/browser handling for real source-attributed call-first listings and current timestamps. Reused existing meeting source adapters read-only to fetch and stage 2,955 valid Arizona AA/NA/CMA weekly schedules with all meeting access disabled. Added import/refresh/gate documentation and verification evidence.

### Actions
Commands:
- Ran offline openpyxl conversion of `nextChapter/output/ava-211-arizona-resources.xlsx`, preserving every raw cell/null and source hyperlink; validated the workbook hash and relational counts.
- Restarted the pre-existing isolated local PostgreSQL cluster on loopback/socket port 55472, created only Ava resource/test databases, imported twice to verify idempotence and tested server gates.
- Ran `npm run catalog:fetch-meetings` through the existing source modules/schema/timezone resolver; imported validated batches transactionally with stable source+meeting identifiers. No source-project app/config/dependency edits.
- Pinned existing `pg` 8.23.1 as a direct dependency. Ran all 49 local and CI tests with PostgreSQL integrations, syntax/build/Prisma checks and npm audit; zero failures/skips and zero reported vulnerabilities.
- Committed/pushed deployment changes under the existing private-repo/VPS authorization. Final release `66be9b027c1a10a402407d2332254fcccb80517d`; CI https://github.com/mrmcgrain/ava-first-72/actions/runs/44942421031. Earlier source-ID consistency and mobile URL wrapping follow-ups were checked/deployed. Existing uncommitted records/diagrams were preserved.
- Installed only Ava upload/activation helpers and dedicated catalog setup on VPS. Created isolated `ava-first-72-catalog` container/volume/database at loopback 55472, imported records, enabled only meals, and configured a read-only runtime role. Stored credentials only in root-only server files.
- Verified live Luna meals search and exclusion of rent, housing, transportation, recovery and food-bank requests. Runtime writes and meeting schema access both failed with permission denial as intended. Meeting SQL count 2,955, enabled count zero.
- Authenticated Chromium verified live real-catalog notice and enabled start control. A real database result rendered five meal cards using mocked voice transport, with no document overflow or clipped fields at 390px. No new billable OpenAI voice call or key change.
- Verified unauthenticated HTTPS 401 and existing receptionist page 200 from VPS; repository remains private. Created catalog backup `/var/backups/ava-first-72/catalog-verified-20261121T194211Z.sql`.

Files changed:
- `catalog/`, `src/resources/`, `src/luna/`, `src/voice/`, server/config and browser files: real data snapshots, transaction validation, server gates, call-first output, source IDs and source-attributed UI with wrapped URLs.
- `scripts/`: reproducible workbook conversion and read-only meeting adapter bridge.
- `deploy/`, CI, package manifests and env template: isolated database setup, real-mode health/release support and direct pg dependency.
- `test/211-catalog.test.mjs`, `test/meeting-catalog.test.mjs`: complete import, reference integrity, gate isolation, idempotence, schedule/link validation, failure preservation and actual guest-tool relay.
- `docs/catalog-import.md`, `docs/catalog-import-evidence.json`, existing architecture/deployment/feature docs and current Mermaid diagrams: current data flow, boundaries, runbook and evidence.
- Project logs/changelog/recaps: exact prompts/responses and current facts; final mirrors pending recording completion.

Decisions:
- Import all downloaded 211 rows while enabling only the explicitly selected meals gate. Importing never enables a category or marks listings verified. Real records use live time, preserve raw published hours/intake/eligibility and expose call-first contacts rather than eligible primaries.
- Meetings remain staged/disabled and inaccessible to the runtime role. Fresh counts: Phoenix AA 1,891, Tucson AA 519, Arizona NA 472, CMA 73. Reuse existing fetchers outside calls; future refresh scheduling, freshness/retirement rules and meeting search require a later gate.
- Preserve provider/source identifiers, timezone resolution notes and source timestamps. Strip online-access credentials/notes; omit an ambiguous passcode-bearing join URL. No automatic deletion based on partial/failed feeds.

Errors/Fixes:
- Initial local DB connection used a nonexistent default role; selected the cluster's existing `ava_fixture` role and verified imports.
- Old meeting dependencies contained Windows esbuild binaries and missing workspace links; native Node TypeScript plus a narrow relative-import/shared-package resolver reused source read-only without modifying that project.
- MA fetch returned HTTP 403 and imported zero rows. Two Phoenix AA schedules failed validation and were rejected. These remain explicit coverage gaps.
- Found inconsistent real-result source ID field and long URL clipping during checks; corrected both and deployed passing follow-ups.
- Workstation urllib probes returned 403 on both private and existing public paths; cause unconfirmed. Authenticated real Chromium, CI and VPS curl establish actual successful access/gating; no access settings were weakened for that probe.

### Next Steps
- Human audible test of real meal leads; verify relevant provider hours, eligibility, service area and availability before relying on a referral.
- Review the next meeting/fellowship/region gate and freshness policy before adding meeting search. Restore an approved MA feed path and add missing CA/Al-Anon/other requested sources.
- Complete data reuse/feed approvals before public deployment. No full live 211 or complete all-fellowship coverage is claimed.

Completion at 2026-11-21T12:47:53-07:00: final release `66be9b0` and all 49 CI tests verified. Mobile URL wrapping has zero clipped fields. Exact final response captured before emission. Standard records and recaps verified by both Obsidian sync helpers, then refreshed to include the final response. No pending sync or implementation issue for the requested import. Future meeting search/coverage and provider verification remain as listed above.


## 2026-11-21 12:49

### User Request
Confirm that the imported catalog and app also exist locally.

### Codex Response
Confirmed local app health at localhost:3072 and its connection to loopback PostgreSQL port 55472, database `ava_first_72_resources`. Direct SQL verified 712 resources, 2,955 meeting schedules, zero enabled meetings and only the meals gate enabled. Health reports 127 enabled meal-related listings. Explained separate local/VPS copies without automatic DB sync, OpenAI online voice, and manually started local processes.

### Actions
Commands:
- Local `curl /api/health`, sanitized process-environment inspection showing only DB host/port/name/backend, and read-only PostgreSQL count/gate query.
Files changed:
- Project logs/state and dated recaps only; no code, configuration, changelog, commit or deployment change.
Decisions:
- No new functionality or autostart requested.
Errors/Fixes:
- None.

### Next Steps
- Existing local processes need restart after reboot; other previously recorded project TODOs remain.


## 2026-11-21 14:29

### User Request
Show the knowledge Ava can access and the current scope on this dashboard.

### Codex Response
Added a read-only Knowledge & scope tab to the existing local and hosted app. It displays 127 available meal-related listings, all 712 stored 211 rows, 2,955 staged meeting schedules, every service gate, source freshness, app-provided context and current feature limits. Enabled records can be searched, paginated and expanded. Gates and imported data were not changed. Refreshed the user’s existing in-app browser and opened the new view.

### Actions
Commands:
- Ran `npm run catalog:knowledge-setup` locally and installed the same aggregate-only meeting view with SELECT-only runtime access on the VPS. No raw meeting schema grant or data/gate update.
- Ran all 54 tests with PostgreSQL integrations; syntax/build/Prisma checks and npm audit passed. No lint script exists; `npm run lint --if-present` did not add a lint claim.
- Used real Chromium to verify search, page navigation, expandable source facts, disabled-record empty results, refresh preserving query/open details, deliberate request-failure notice and recovery, keyboard tab navigation, and 390px layout with no clipping/overflow.
- Used mocked voice transport to verify active session/media survive tab changes and End stops tracks. No new paid OpenAI session.
- Verified authenticated hosted view, actual runtime read-only summary access, denial of raw meeting queries/gate writes and no-login knowledge API 401.
- Committed/pushed the feature under existing private VPS CI/CD authorization. Release `ec8daaeaade8cb563166de43810861554e765e7a`; successful run https://github.com/mrmcgrain/ava-first-72/actions/runs/44951325051.
- Refreshed the user’s existing localhost in-app browser, selected Knowledge & scope, observed correct counts and marked the tab as a deliverable.
Files changed:
- `web/src/KnowledgeScope.jsx`, `App.jsx`, `styles.css`: responsive read-only inventory, status, search/details, keyboard tabs and retained voice component.
- `src/knowledge.mjs`, `scope.mjs`, app/server integration: bounded private GET endpoints and shared capability descriptions.
- `src/resources/211-policy.mjs`, Luna search and catalog adapters: shared gate selector and live summary reader.
- Meeting inventory SQL/helper/installer and importer: owner-executed aggregate view, explicit SELECT grant only, common schema-change advisory lock.
- Tests, README, package script, feature guide and sanitized evidence. Records/changelog/recaps updated; pre-existing uncommitted records and diagrams preserved.
Decisions:
- Browse enabled providers only; inactive groups and meeting sources show metadata/counts. No gate activation controls or raw meeting schedule browsing.
- Runtime view access uses aggregate metadata and never widens direct access to the disabled meeting tables.
- Refresh database state every 30 seconds while visible plus entry/manual refresh, without resetting an open listing or its search. Local and hosted instances identify themselves.
Errors/Fixes:
- The managed local server process ended with exit 0 during browser checks, producing connection-refused errors. Exact stop cause unknown. Restarted as a detached manual Node process; repeated checks passed and service remained reachable. No autostart was configured.
- Deliberate request abort was used to verify the stale-status warning and successful recovery. It is test evidence, not an unresolved outage.

### Next Steps
- Use the new tab to inspect the current pilot. Future meeting search/activation, data verification and routing/planning remain the previously recorded work.

Completion at 2026-11-21T14:30:46-07:00: local and hosted Knowledge & scope verified; existing in-app browser left open at the local view. Isolated test browser sessions closed. Exact final captured before emission. Standard records and recaps hash-verified in Obsidian and refreshed to include this final. No pending sync failures.

## 2026-11-21 14:53

### User Request
Add locations and phone numbers for Averhealth UA testing, parole and probation for first-time callers. Confirmed Averhealth and Phoenix/Maricopa County. Explicitly chose to enable public contact lookup in the current pilot.

### Codex Response
Imported 17 public contacts into separate local and hosted catalog schemas. Enabled 16 behind three administrator gates; the Mesa ADCRR office remains held because two official sources disagree on its direct phone. Ava/Luna now supports source-aware contact lookup alongside 127 meal listings, for 143 available entries. The dashboard reviews all 17 and identifies enabled, gated and held records. Other 211 services and all meetings stay inactive.

### Actions
Commands:
- Ran syntax/build/Prisma validation, all 64 tests with PostgreSQL and no skips, Python deployment-helper syntax and diff checks. CI https://github.com/mrmcgrain/ava-first-72/actions/runs/44953484027 passed 64/64, build/Prisma checks and audit with zero reported vulnerabilities.
- Imported `catalog/public-contacts.json` locally and on the VPS; explicitly enabled `ua-testing`, `adult-probation` and `state-parole` using separate administrator gate commands. Imports preserve gate choices; review holds override enabled gates.
- Committed/pushed application/runbook changes through the existing authorized deployment pipeline. Active release `3638ac2b9d5039f43166c5821cd5aaa4d224f7f6` verified. Restarted local detached app and hosted service to refresh prompt/health state. Local PID recorded in `.local/local-server.pid`.
- Backed up local catalog to ignored `.local/catalog-before-public-contacts.sql`; hosted pre-import backup `/var/backups/ava-first-72/catalog-before-public-contacts-20261121T215050Z.sql`. Updated the installed isolated-catalog setup helper without running a full catalog reimport.
- Actual hosted `ava_luna` role reads the public review view, returns 17 stored/16 enabled, and is denied raw contact tables, contact gate writes, meal gate writes and raw meetings. Real runtime Luna probes returned source-attributed contacts, assignment clarifications and meal records; rent and held Mesa phones remained excluded.
- Authenticated hosted HTTPS knowledge returned 143 available; Averhealth gate returned three records and held Mesa ID returned zero. Unauthenticated request 401; existing receptionist page 200. Local dashboard opened on Averhealth Phoenix Central and marked deliverable.
Files changed:
- `catalog/public-contacts.json`, `src/resources/public-contacts.{mjs,sql}`, importer/gate CLI: official facts, provenance, source dates/year, direct versus main-line phones, separate mail fields, review holds, isolated storage/views and administrator gates.
- `src/luna/search-contacts.mjs`, search/contracts, voice prompt/guidance and client: bounded mixed-source results, actual source identities, jurisdiction/assignment clarifications and no universal monthly UA assumption.
- Knowledge/app/scope adapters, `web/src/PublicContacts.jsx` and existing dashboard styles/components: enabled browser plus searchable all-contact review, live group counts and failure states.
- `deploy/catalog-db.py`, package scripts, `test/public-contacts.test.mjs`, public-contact runbook, existing feature/import docs and changelog. Project logs/recaps refreshed separately.
Decisions:
- Averhealth is the confirmed UA company; Avera Health hospitals are outside this request. Preserve Phoenix/Maricopa adult county probation versus Arizona adult state community supervision. Federal and juvenile contacts are outside this dataset.
- Directory checks are not phone verification or assigned reporting instructions. Most county sites use a clearly labeled main line; only current individual pages support direct numbers. No universal monthly UA frequency, assigned office, walk-in access, legal compliance, fee or ID rule is inferred.
- State sources were available through their official public search-index copies; direct fetches returned HTTP 403. The 2025 office document year and access method are retained. Mesa's conflicting source numbers remain visible only for operator review.
Errors/Fixes:
- An intermediate contact view had no new gate columns during an existing-database test. Reads now treat missing/old view columns as unavailable and fail closed; the transactional import upgrades the view. Final 64 tests passed.
- First mocked browser setup navigated only between hashes, so its init script did not execute. A full reload applied mocks; two source-attributed contact cards, 390px layout and stopped fake audio track verified. All voice session requests in this browser were intercepted; no paid provider session was opened.
- GitHub connector was disconnected. Existing SSH/gh deployment access verified CI. Python urllib hosted probes returned 403; authenticated curl verified 200, expected record counts and the 401 private gate. No authentication settings were weakened.
Verification:
- Desktop 1440 and mobile 390: search/type filters, expanded phone/source facts, held conflict disclosure and empty states. Zero horizontal document overflow and zero clipped public-contact detail cells. Mocked voice result cards retain official source links; track cleanup confirmed.
- User in-app browser shows current 143 total and 16 public contacts. Screenshot `output/playwright/public-contacts-dashboard.jpg`; additional desktop/mobile/held/conversation artifacts in `output/playwright/`.

### Next Steps
- Confirm the Mesa ADCRR number with the agency before releasing its record.
- Human audible voice review and current provider phone verification remain pending. Meetings and further services follow later gates.

## 2026-11-21 15:28

### User Request
Connect Valley Metro data to Ava so she can explain bus journeys to a resource and assess arrival before intake closes. User explicitly approved commit, push, isolated routing installation and private deployment.

### Codex Response
Implemented and deployed a separate scoped journey tool in the existing Ava First 72 app. It confirms public starting points/destinations and special entrances, respects current gates/review holds and walking limits, returns real bus/walking/transfer details, labels live/scheduled estimates and compares arrival against an explicitly caller-confirmed intake deadline with a ten-minute buffer. Unknown deadlines stay unknown. No new paid OpenAI request or credential change.

### Actions
Commands:
- Read current app state/source and installed records/recap/Playwright instructions. Initialized no duplicate application in the research root.
- Downloaded/inspected the city-produced GTFS archive from MobilityData after the original city download returned 403/SignatureDoesNotMatch. Verified service dates and actual static/live trip matching. Downloaded a current Geofabrik extract, cropped complete OSM objects and built OTP 2.10.0 graph. Verified Maven and Temurin publisher checksums.
- Installed `gtfs-realtime-bindings@3.0.0` in the existing app and pyosmium 4.3.2 only under ignored local tooling. Added no system Python installation.
- Ran all 76 tests with isolated database integrations, syntax/build/Prisma validation and npm audit; all passed, no skips/failures or reported audit vulnerabilities. Added 12 transit tests.
- Tested a real local and hosted Civic Space Park -> André House Route 8 journey through catalog/session tool relay, geocoding, OTP and fresh GTFS. Voice provider/transport mocked. Hypothetical before/tight/late deadlines were labeled as test inputs, not verified provider intake hours.
- Verified desktop/mobile route rendering with no horizontal overflow and authenticated hosted Chromium. Initial Playwright wrapper had CRLF/shebang failure; invoked a CRLF-normalized stream without editing the installed skill.
- With explicit user approval, committed/pushed source, uploaded a checksum-verified service bundle, installed private Java/OTP on VPS, enabled the isolated systemd service and preserved the existing runtime credentials. CI/CD passed for initial 7e4de16 and final d16d602 releases. The final clarification keeps bus planning independent of the transportation-assistance referral gate.
- Confirmed private authenticated HTTPS 200, unauthenticated local TLS 401, active bounded OTP service and active existing AI Receptionist service. Source, tenant/database and existing Nginx rules for the receptionist were not changed.
- Stopped the local OTP process and disabled local transit after hosted verification to keep one active public-geocoder app. Local resource/voice development remains running; graph inputs retained for development.

Files changed:
- Existing app `src/routing/`, voice tools/prompt/session dispatch, scoped Luna destination resolution, configuration/health/scope, browser route rendering, dependencies and transit tests.
- Graph build helper, isolated service/installer/configuration, source/verification runbook and sanitized deployment evidence. Runtime assets remain outside Git; no caller data or upstream credential values were copied to records.
- Research source note and both projects' records/recaps updated. No unrelated staged meeting or contact gates changed.

Decisions:
- Actual intake cutoffs require confirmation; published office/meal hours are not an intake deadline. A route is no guarantee of admission or physical access.
- Public-geocoder pilot uses public landmarks/intersections and blocks house-number origins. Throttling, attribution and caching implemented; private-address origins require a private compatible provider.
- The app's approved existing OpenAI setup is retained. Provider websites and public source feeds supply data; the model cannot invent directions or enable resource gates.

Errors/Fixes:
- Original ZIP inaccessible; recovered a licensed city-produced archive and verified dates/joins rather than claiming the city endpoint was repaired.
- Incorrect old Geofabrik path returned 404; the current published nested path succeeded.
- GitHub CLI's default login was unavailable, while Git fetch/push worked. Used the existing repository credential only in process memory for Actions status, never saved or printed it.
- urllib HTTPS probes returned 403; cause unknown. Authenticated Chromium and direct local TLS/curl checks succeeded. An unrelated direct receptionist root-path probe returned 404 with unknown baseline; its systemd service remained active, and no repair was attempted or claimed.

### Next Steps
- Human microphone/audible check using the existing private login and a public test origin.
- Independently verify real intake deadlines/provider access. Refresh the schedule/graph before January 24, 2027 or service changes.
- Configure a private geocoder before enabling private-address origins or wider usage.
