# Project state

## Objective
Independent Ava First 72 private browser voice resource navigator. Ava talks with the caller and delegates lookup to Luna. The full downloaded 211 catalog is stored, with only meal-related listings enabled. A separate official directory adds 16 enabled Averhealth, county adult probation and state community-supervision contacts; one Mesa office is held for conflicting phone sources. Recovery meeting schedules are staged and disabled. A read-only Knowledge & scope dashboard shows current connected data and pilot capabilities. Full PRD acceptance remains incomplete.

## Architecture
React/Vite browser -> private HTTPS testing login -> loopback Express -> OpenAI Realtime/Ava. Capability-scoped `luna_search_resources` reads gated 211/public-contact data from isolated PostgreSQL; source-backed results remain call-first information. Audio uses browser/OpenAI WebRTC. Real searches use current time; fixtures retain their isolated scenario clock.

`luna_plan_journey` uses a session resource allowlist, fresh gate/review checks, confirmed public origin/destination/entrance -> private OTP 2.10.0 walking/bus graph -> validated live/scheduled itinerary -> deterministic comparison against a caller-confirmed intake deadline with a ten-minute buffer. A separate loopback bridge filters GTFS updates and feeds protobuf to OTP. Unknown intake remains unknown. No saved personal plan or combined itinerary.

## Important files
- `src/routing/`, `test/transit.test.mjs`, `web/src/TransitJourney.jsx`: journey schema, public-location geocoding, filtered GTFS bridge, private OTP adapter, intake comparison and browser route results.
- `scripts/build-transit-graph.py`, `deploy/transit/`, `docs/transit-planning.md`, `docs/transit-validation-evidence.json`: regional graph build/provenance, isolated service installation, operating limits and sanitized verification.
- `catalog/public-contacts.json`, `src/resources/public-contacts.{mjs,sql}`, `import-public-contacts.mjs`, `set-contact-gate.mjs`, `src/luna/search-contacts.mjs`, `docs/public-contacts.md`, `docs/public-contacts-evidence.json`: 17 official public contacts, provenance/phone purpose, separate administrator gates, review holds, source-aware lookup and current evidence.
- `web/src/KnowledgeScope.jsx`, `src/knowledge.mjs`, `src/scope.mjs`, `docs/features/knowledge-scope.md`, `docs/knowledge-scope-evidence.json`: read-only knowledge/scope view, enabled-listing browser, current capability declarations and evidence.
- `src/resources/knowledge-inventory.{mjs,sql}`, `install-knowledge.mjs`: aggregate-only meeting source view; runtime still cannot read raw meeting tables.
- `docs/catalog-import.md`, `docs/catalog-import-evidence.json`: source coverage, gates, import/refresh commands, deployment, rollback and verification.
- `catalog/211-arizona.json`: unchanged workbook snapshot, 712 unique listings, 896 source rows, eight exports, 11 topics, 54 subtopics and nine topic/export crosswalks. All source fields and nulls retained.
- `catalog/meetings.json`: fresh normalized Arizona AA/NA/CMA batch, source adapter hashes, fetch/validation results and timezone provenance; no meeting access passwords.
- `src/resources/211-{contracts,policy,postgres}.mjs`, `211-schema.sql`: validation, candidate gate membership, isolated catalog transactions and read adapter.
- `src/resources/import-211.mjs`, `set-211-gate.mjs`, `meeting-catalog.mjs`, `import-meetings.mjs`: explicit operator-only imports/gate commands. No HTTP/model write tools.
- `scripts/extract-211-workbook.py`: offline lossless workbook conversion with openpyxl.
- `scripts/fetch-meeting-catalog.ts`, `meeting-source-loader.mjs`: read-only reuse of existing meeting adapters and timezone validation, Node 24+; no changes to the reference project.
- `src/luna/`, `src/voice/`, `web/src/`: gated search, voice instructions, ephemeral sessions and source-attributed browser results.
- `.github/workflows/deploy.yml`, `deploy/`, `docs/deployment.md`: checked-build VPS delivery and isolated database setup/recovery.
- `docs/diagrams/`: current call-flow and information-source Mermaid diagrams updated for real gated data.
- `fixtures/resources.json`, `prisma/schema.prisma`: two reviewed synthetic meals and optional isolated fictional catalog for repeatable tests. They are not the live dataset.
- `logs/prompt-log.md`: canonical exact available prompt and visible response transcript. Earlier delivery/history uncertainty remains labeled.
- `dailyprompt.md`, `weeklyprompt.md`, `allPrompts.md`: Phoenix-date recaps and transcript index.

## Services
- `ava-first-72-transit.service`: private VPS OTP 2.10.0 and Temurin 25.0.5.1, loopback 3082, enabled at boot, 3 GB memory cap and 150% CPU limit. App bridge on loopback 3083. No public router port.
- Runtime assets `/srv/ava-first-72-transit`; 207 MB graph from city-produced GTFS mirrored by MobilityData and a cropped Geofabrik OSM extract. Schedule valid through January 24, 2027; manifest records input/graph hashes. Rebuild before expiry.
- Public Nominatim is used for moderate user-triggered public landmarks/intersections, with process-wide throttling, attribution and caching. House-number origin queries are blocked; `AVA_GEOCODER_URL` can select a private compatible endpoint for private-address origins. Only the hosted app is active for public-geocoder journeys.
- Private app: https://receptionist.nullcorp.dev/ava-first-72/. Existing testing login remains in ignored `.local/testing-access.txt` and root-only VPS recovery files. Never copy credentials into records or Git.
- `ava-first-72.service`: separate unprivileged user, loopback 3072, automatic restart and boot enablement; starts after Docker. No receptionist application/database integration.
- Dedicated VPS `ava-first-72-catalog` PostgreSQL 17 container: own persistent volume, only `127.0.0.1:55472`, restart unless stopped. Database `ava_first_72_catalog`.
- `luna211`: all 712 real listings. Nine server-owned gates, only `meals` enabled. 127 candidate meal listings explicitly mention meals/breakfast/lunch/dinner/soup kitchen in their source name or description and belong to Food Resources. This is scope classification, not provider verification.
- `luna_contacts`: 17 public contacts, 16 enabled. Gates `ua-testing`, `adult-probation` and `state-parole` enabled by explicit user choice. Three Averhealth sites, ten county probation locations plus department assistance, two ADCRR offices plus division assistance. Mesa ADCRR remains held. Runtime reads owner-executed public views in `luna211`, not raw contact tables or gate writes.
- `luna_meetings`: 2,955 weekly schedule records, all source and record flags disabled. Runtime role has no direct access to this schema and no meeting search feature is enabled. It can read aggregate source counts through `luna211.meeting_inventory` for the dashboard.
- Runtime DB role `ava_luna` has read-only access to `luna211`, including the public-contact review and gate views. It has no direct `luna_contacts` access. Imports and gate commands use a separate administrator credential. Root-only credentials under `/etc/ava-first-72`; backups under `/var/backups/ava-first-72`. No secret values in source/release/CI/records.
- Private GitHub source https://github.com/mrmcgrain/ava-first-72, `main`. Successful code pushes deploy through restricted SSH. Root-owned upload/activation scripts support catalog files and real-mode health checks.
- OpenAI model `gpt-realtime-2.1-mini`, voice `marin`, transcription `gpt-4o-mini-transcribe`. Previously authorized existing key remains server-only; this turn made no paid voice request or key change.
- Local http://localhost:3072 uses the same real catalog/gate mode with its separate local `ava_first_72_resources` DB and existing authorized external key file. Local PostgreSQL cluster and app are manually running, not configured for boot. Local and VPS databases are separate copies with no automatic database synchronization.
- Source workbook: `/mnt/dev/23/nextChapter/output/ava-211-arizona-resources.xlsx`, downloaded 2026-11-18. SHA-256 `44d2c5c05b96d0a0b4909ea97d88f1bc0c6b9a24bd773a5cfd33367012dd4f57`.
- Source meeting implementation: `/mnt/dev/23/nextChapter/NextChapterAssignments/ReEntryApp/meetAggergator`, read-only reuse. No caller history, phone, SMS, transfers, accounts or saved plans. The requested read-only knowledge/scope dashboard is now available.

## Environment
Local Linux, Node 26.13.1/npm 11.20.0. VPS Node 22.22.3, Nginx/systemd and dedicated PostgreSQL 17 Docker container. CI Ubuntu 24.04/Node 22.22.3/PostgreSQL 17. Existing Express/React/Vite/Zod/Prisma pins retained; direct `pg` dependency pinned to installed 8.23.1. Meeting fetch bridge needs Node 24+ native TypeScript support plus the existing project's installed pure-JavaScript dependencies. Offline workbook conversion uses bundled Python/openpyxl.

## Decisions
- Real root `/mnt/dev/23/ava-first-72`; `/mnt/dev/23/Ava Resources` holds transit source-research notes and records only. All application changes remain in this existing repository; no duplicate app was created.
- User authorized private repository and VPS CI/CD for remote testing. November 21 explicitly requested all downloaded 211 rows in the DB, corrected scope to gated rollout, and selected meals first with other categories inactive.
- The user explicitly enabled public contact lookup for confirmed Averhealth and Phoenix/Maricopa County on November 21. Current available total is 143, combining 127 meal listings and 16 official contacts. Other 211 categories and all meeting schedules remain gated.
- Public contacts distinguish adult county probation, adult state parole/community supervision and UA testing; no federal/juvenile coverage or individual assignment inference. Main versus direct phones and physical versus mail addresses are explicit. Source-checked call-first information is not telephone verification, assigned instructions or legal advice. No universal monthly testing frequency is encoded.
- Storing/importing data never enables a service. Gate choices survive repeat imports. Server filtering also protects name/ID lookups; caller/model inputs cannot enable a gate.
- Real imported providers are never presented as fictional or automatically reviewed. Hours/intake/eligibility are preserved as source text; no opening, eligibility, service-area, capacity or travel guarantee. `primary`/`backup` remain null; `call_first` is distinct.
- All original 211 fields and source memberships retained. Exact directory subtopic membership and full live-directory coverage are unverified. Crosswalks are planning relationships only.
- Reuse the existing meeting feed adapters/schema/timezone resolver; normalize outside calls, upsert by source key plus meeting ID, preserve provenance and previous data on feed failure. No refresh schedule or deletion policy configured.
- Fresh meeting batch: Phoenix AA 1,891 plus Tucson AA 519, Arizona NA 472 and CMA 73. MA fetch returned HTTP 403. Recovery Dharma remains a separate program outside this 12-step batch; CA/Al-Anon and other unconnected fellowships remain gaps.
- Existing receptionist source, tenant configuration and database remain separate. Its page still returned 200 after deployment.
- Guest conversation and tool state are memory-only and clear at end. No raw audio, transcript or personal plan persistence. Existing session/time/tool limits remain.

## Known issues
- Actual provider intake cutoffs are not established by the imported hours text. Routing compares only an explicitly caller-confirmed date/time, remains conditional, and never proves access/admission.
- Journey search is bounded to two transfers, a two-hour departure window and the walking tolerance. Accessibility, physical access and temporary street conditions remain unverified. Public-geocoder/private-address limitations and manual schedule refresh are documented.
- The local managed server ended cleanly during dashboard checks; exact stop cause is unconfirmed. The current server runs as a detached manual process and passed subsequent checks; local boot autostart is still not configured.
- Mesa ADCRR office has conflicting official phones and remains held. State office addresses/direct numbers come from a 2025 official document retrieved through the public search index after direct HTTP 403; source age/access notes are retained. General Community Reentry assistance is enabled. Current office details, assignment, appointment and testing requirements need agency/provider confirmation.
- All 211 listings remain imported/unverified and dated November 18. Live availability, source reuse rights and recurring-feed access remain unresolved.
- Meals-only scope uses explicit source text classification, not provider approval. Mixed-service providers may only be discussed for meals; relevant eligibility/intake requirements still need confirmation.
- MA directory/feed returned HTTP 403 from the fetch environment. Two Phoenix AA schedules failed validation. These are reported; no unsupported meeting rows were invented.
- 2,955 rows are source weekly schedules, not unique groups or exhaustive Arizona/national 12-step coverage. CA, Al-Anon and other feeds need separate adapters/review. Meeting search remains unimplemented/disabled.
- Local meeting Docker access was denied and its dependencies included Windows esbuild/workspace links. Fetch bridge safely reuses source modules with native TypeScript and a narrow resolver; source project was not repaired or modified.
- Health catalog counts remain a startup snapshot. The Knowledge & scope view and resource browser read current gates on entry, manual refresh and every 30 seconds while visible; a restart is unnecessary for that view.
- A smaller future 211 snapshot with extra stored rows deliberately fails transaction comparison; retirement/reconciliation policy needs a separate change. Meeting imports never delete or deactivate prior listings based only on missing rows.
- Physical microphone/human audible acceptance remains pending. No new paid voice conversation was run for this data import. Prior provider-end confirmation/incomplete-answer observations remain in validation docs.
- Single-resource bus/walking routing is implemented. Combined planning, save/resume/consent/versioning, identity, SMS and full PRD AT-01 through AT-10 remain incomplete.

## Current work
Transit feature is deployed and a hosted Civic Space Park -> André House Route 8 journey passed against the actual PostgreSQL catalog, private OTP graph and fresh GTFS feeds. Voice transport was mocked for protocol/browser checks; human audible acceptance remains pending. The final voice-guidance release `d16d602e26ed8307af8879d070035eb6b83f0acd` passed CI/CD and authenticated hosted-browser health verification. Bus planning is explicitly independent of the gated transportation-assistance referral category.

Hosted routing is the active instance. Local port 3072 retains resource/voice development with transit disabled and its local OTP process stopped to avoid multiple active public-geocoder instances. Local graph inputs are retained under ignored `.local/transit`; no local boot service was installed. Existing catalog/service gates remain 127 meals plus 16 enabled contacts; the Mesa hold and staged meetings remain in place.

## TODO
- Human microphone test of bus directions and the cutoff confirmation flow using public test locations.
- Refresh/rebuild the transit graph before January 24, 2027 or an intervening schedule change. Confirm actual provider intake deadlines separately; use a private geocoder for private-address origins.
- Confirm the correct Mesa ADCRR office phone with the agency and review the held record before activation.
- Human microphone test of real, source-attributed meal leads using the existing private login.
- Confirm provider details and appropriate data terms before live referrals/public reuse.
- Review the meeting gate, freshness thresholds and next fellowship/region scope before implementing/enabling meeting lookup.
- Restore an approved MA feed path; add missing requested fellowships separately. Decide refresh cadence and stale/retirement behavior before scheduling a sync.
- Later increments: combined plans and consent continuity; private-address geocoding requires a private provider.

## Last known working state
- 2026-11-21: All 76 local tests passed with database integrations and zero failures/skips; syntax, browser build, Prisma validation and npm audit passed. Initial transit release `7e4de164765fbc3bc3c4efc00d6c8e8623fabe7b` passed CI/deployment. Actual hosted tool returned a live Route 8 journey and correctly unknown intake; authenticated HTTPS returned 200 and unauthenticated local TLS gate returned 401. OTP runs under its 3 GB cap. Final release `d16d602e26ed8307af8879d070035eb6b83f0acd` passed https://github.com/mrmcgrain/ava-first-72/actions/runs/44956491647; hosted Chromium returned HTTP 200 with routing and voice configured.
- 2026-11-21T14:53:18-07:00: Active local and hosted public-contact release `3638ac2b9d5039f43166c5821cd5aaa4d224f7f6`. CI https://github.com/mrmcgrain/ava-first-72/actions/runs/44953484027 passed all 64 tests with zero failures/skips, syntax/build/Prisma checks and zero reported audit vulnerabilities.
- Both databases: original 712 211 rows, 127 enabled meals, 17 public contacts with 16 enabled/one held, 2,955 disabled meeting schedules. Current dashboard total 143. Contact gate changes survive repeat imports; review-held Mesa numbers never enter enabled browsing or Luna responses.
- Actual hosted runtime role passed source-attributed UA/probation/parole/ambiguous-PO/meal lookups, blocked rent and held Mesa facts, and was denied raw contact/meeting reads and all tested gate writes. Authenticated knowledge HTTPS 200; protected unauthenticated API 401; existing receptionist page 200.
- Desktop/mobile public-contact filters, details, review hold and empty states verified. No document overflow/clipped detail cells at 390px. Mocked voice cards cite official sources; fake track stopped on End. No paid provider call.
- Hosted pre-contact backup `/var/backups/ava-first-72/catalog-before-public-contacts-20261121T215050Z.sql`. Local app is a detached manual process; current PID is in `.local/local-server.pid`. No automatic local/VPS database sync or local boot start. Earlier delivery evidence remains in the conversation log.

## Records and mirror
Project files are authoritative. Obsidian destination `/mnt/data/Obsidian/SecondBrain/01-Projects/ava-first-72`. Standard records plus the three recaps/index are mirrored with hash-verifying helpers. Both helpers verified the current records; the final response is included in the final sync. No pending conflicts or sync failures. Credentials, application source, database and runtime files are never mirrored. Final response is saved before emission and reconciled next turn.
