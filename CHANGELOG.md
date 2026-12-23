# Changelog

## Unreleased
- Removed the extra debug token prompt from the transcript dashboard. The existing Hub owner sign-in now guards the page and API through separate owner-only path rules. Updated the pinned Prisma `mysql2` development dependency so the deployment audit passes.
- Use one short Ava Connect greeting on web and phone calls. Keep admin transcripts and the on-screen privacy notice.
- Expand public shelter and intake matching for adults, including unrestricted call-first leads. Preserve confidential address screening.
- Ava Connect is the brand and Ava 72 is its local resource service. Phone and browser calls share one introduction. Browser audio waits for longer greetings.

- Remove concurrent session and rolling start limits for browser voice and text guests. Phone limits remain unchanged.

- Add a one-time resource text for Live SIP callers who confirm their mobile number and give separate spoken consent. The feature requires an approved Twilio Messaging Service and explicit runtime activation.

- Open the private emergency shelter pilot with provider-reviewed Phoenix and Mesa referrals.
- Give the published probation and parole office address first. Plan from a supplied public starting point without repeating location confirmation for a named Phoenix or Mesa office.
- Add administrator-controlled category overrides for private web and inbound SIP, with independent persisted switches.

- Show separate private web and 480 phone access, current gates, and operator enablement steps in Knowledge & scope.

- Enabled metro Phoenix AA and NA meeting search on inbound GPT-Live SIP calls using the existing pilot catalog and freshness gate.

- Added four verified outpatient opioid treatment locations in Phoenix and Mesa.

- Added five verified outpatient opioid treatment locations in Glendale, Peoria, Tempe and Phoenix.

- Added Recovia Deer Valley, I-17 & Northern and Midtown to the metro Phoenix outpatient substance-use directory.

- Added five provider-verified outpatient locations in Tempe, Mesa and Phoenix. Documented the Meadows Scottsdale suite conflict and Terros Javelina’s published probation referral pathway.

- Added Terros University Health Center and seven more verified metro Phoenix outpatient and residential locations.

- Added Monte Vista Gardens with its phone-confirmed intake address and nine more provider-reviewed metro Phoenix treatment sites.

- Added fourteen provider-reviewed metro Phoenix treatment sites and distinguished inpatient detox from ambulatory withdrawal management.

- Added nine provider-verified AHCCCS and SAMHSA metro Phoenix treatment sites, with level-of-care filtering and a separate verified intake address where applicable.

- Prepared the 211 substance-use gate with nine provider-reviewed records, current contact details, and record-level exclusions.

- Show live AA and NA availability separately from imported meeting inventory and 211 service status in the private demo.

- Added official Phoenix, East Valley and West Valley NA service-area coverage to the daily snapshot and private meeting search.

- Automated the daily private Phoenix AA and NA refresh with validation before publication and last-good snapshot retention.

- Added private metro Phoenix AA and NA meeting search with source freshness, directory fallback, and bus arrival estimates against the published meeting start.

### Changed
- 2026-11-27: Switched Ava’s default voice connection to GPT-Live `gpt-live-1.1` with `gpt-6-sol` for delegated Luna tools, separate conversation/backend prompts, streaming captions, constrained frontend events and Live shutdown. Kept explicit full Realtime rollback and existing resource/transit gates.

### Added

- 2026-12-08: Added microphone-free text conversations with written Ava replies, follow-up context and the existing Luna findings, resource gates and optional transit planner.

- 2026-11-21: Added optional private OpenTripPlanner/Valley Metro bus journeys through Ava, including session-scoped location confirmation, current resource-gate checks, walking limits and specific entrances, fresh GTFS updates with scheduled fallback, source-backed route cards and deterministic comparison against caller-confirmed intake deadlines with a ten-minute buffer. Added pinned regional graph build tooling, a prepared isolated routing service, public-landmark geocoding limits and 12 transit regression tests.

- 2026-11-21: Added a separate official Phoenix/Maricopa County directory with 17 Averhealth, adult probation and state community-supervision contacts. Enabled 16 behind three administrator gates; held the Mesa office for conflicting official numbers. Added source-aware Luna/voice results, jurisdiction and assignment clarifications, a searchable contact review dashboard, runtime read-only views and import/gate commands. Existing 127 meal listings remain enabled; other 211 services and all meetings remain gated.

- 2026-11-21: Read-only Knowledge & scope dashboard with current database/gate counts, searchable enabled provider records, staged meeting source summaries, source freshness, feature scope and local/hosted instance labels. Added aggregate-only meeting inventory view and shared Luna/browser gate policy; private origin/access controls and raw meeting restrictions remain enforced. Added dynamic refresh, keyboard tabs, responsive layout and regression checks.

- 2026-11-21: Imported the full downloaded 211 workbook into an isolated PostgreSQL catalog with lossless provenance, transactional validation and server-enforced service gates. Enabled only the 127 meal-related listings and updated Ava/browser output for real call-first records and current time.
- 2026-11-21: Reused existing Arizona meeting feed adapters to stage 2,955 validated AA/NA/CMA schedules under disabled source/record gates; preserved timezone provenance, stripped meeting access credentials, and recorded MA HTTP 403 and two rejected Phoenix AA schedules. Added import/gate runbook, isolated catalog setup, CI and regression coverage.

- 2026-11-21: Added current Mermaid browser call-flow and Ava information-source diagrams, checked against the live release and current prompt/catalog code.
- 2026-11-20: Private GitHub repository and checked-build VPS delivery workflow, with isolated PostgreSQL CI, restricted SSH deployment, service health checks and rollback.
- 2026-11-20: Dedicated Ava systemd service, private HTTPS testing path, login recovery file outside Git and deployment runbook.

- 2026-11-20: Independent Ava First 72 first guest voice slice. Added architecture and read-only receptionist source audit, a loopback Express API, React/Vite microphone client, server-key OpenAI Realtime exchange, capability-scoped temporary sessions, strict Luna tool dispatch and reviewed fictional resource lookup. Added arbitrary loaded-category matching, deterministic intake/eligibility screening, source provenance, primary/backup results and explicit unavailable routing. Added an optional isolated PostgreSQL/Prisma catalog and tests. No phone, SMS, account, saved-plan, production identity or dashboard implementation.
- 2026-11-20: Added runbook, runtime feature documentation, input hashes and validation evidence. Verified 34 tests including the separate PostgreSQL catalog, JavaScript syntax, production build, Prisma schema/client, zero reported npm audit vulnerabilities and a live OpenAI model/tool/result exchange. Physical microphone and human audible acceptance remain pending; transit/combined plans/continuity remain later increments.

### Changed

- 2026-11-20: Updated the existing private testing login to the user-selected password for phone access; verified the new login and rejection of the former password. Secret values remain outside Git and project records.
- 2026-11-20: Configurable trusted HTTPS origin, subpath-aware browser assets/API calls and separate guest-capability header compatible with HTTP Basic testing access.

### Fixed

- 2026-11-20: Fixed `origin_not_allowed` when opening the private app from a phone chat or email link. Allow top-level GET navigation to the landing document while preserving host checks, private login and API origin checks.
- 2026-11-20: Reset service failure counters during deployment and wait for the restored release's health check during rollback.

- 2026-11-20: Bound the browser fetch receiver after a real-browser failure, protected canceled microphone/SDP setup cleanup and tool-response sequencing, and added regression coverage. Selected patched Effect 3.22.1 for Prisma configuration's transitive dependency and verified Prisma compatibility. Kept the final live smoke microphone silent to prevent artificial VAD interruptions; the application's speech VAD remains enabled.
