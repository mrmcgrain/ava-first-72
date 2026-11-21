# Daily accomplishments

## 2026-11-20

In progress. Last updated 2026-11-20T12:56:16-07:00 Coverage begins with the initial Ava First 72 request; no earlier project history or hours inferred.

- Created independent `/mnt/dev/23/ava-first-72`, wrote [architecture](docs/architecture.md) and [source audit](docs/source-reuse-audit.md) before application code. Kept supplied receptionist ZIP and existing source read-only.
- Built browser WebRTC/Ava -> separate Luna -> reviewed fictional meal record -> model explanation. Added source IDs, eligibility/intake screening, explicit route/supply unknowns, guest cleanup and optional separate PostgreSQL catalog.
- Verified 34 tests including database parity, build/syntax, Prisma schema/client and zero reported npm audit vulnerabilities. Fixed a real-browser fetch receiver defect and diagnosed synthetic-microphone VAD interruptions.
- Verified a real OpenAI model/tool/result round trip and completed generated speech response using silent test mic/text input. Physical speech and human audible acceptance remain pending. Provider shutdown and empty browser storage verified.
- Routing, combined plans, consent persistence and production integrations remain future increments. Stopped for first-slice review.


- Published [private GitHub source](https://github.com/mrmcgrain/ava-first-72) and configured checked-build deployment to [private VPS testing](https://receptionist.nullcorp.dev/ava-first-72/). HTTPS login, separate service/user, boot enablement, restricted deployment SSH key and secret-free CI are configured. The first hosted run passed all 37 tests with PostgreSQL, build/Prisma checks and zero reported audit vulnerabilities.
- Verified remote Chromium WebRTC, real Luna tool lookup and both fictional source records. A short spoken restatement completed. One longer response was incomplete, reason uncaptured. End stopped tracks, closed the peer and cleared guest state, but provider hangup confirmation was false and the app showed its warning. Physical microphone/audible acceptance remains open.
- Tested rejection of a shell command and path-traversal upload. A deliberate failing release restored the previous healthy app. Tightened rollback verification to wait for readiness and reset failure counters, then verified the recovery test. Final hosted CI/CD passed at [run 44802901381](https://github.com/mrmcgrain/ava-first-72/actions/runs/44802901381); runtime `19a765b` was verified externally. Records and recaps are mirrored to Obsidian with hash verification.

- Updated the live `michael` testing login to the user-selected password for phone access. Verified new-login 200, previous-password 401 and unauthenticated 401. Updated protected local/recovery credentials; no secret value recorded or mirrored.

- Fixed the phone `origin_not_allowed` bug for links opened from chat/email. Verified before 403 and after 200 using a real external-link click in mobile Chromium; private login and API guards retained. [CI](https://github.com/mrmcgrain/ava-first-72/actions/runs/44806320804) passed all 38 tests and deployed `3b40fc5`. Actual phone retry remains pending.

Evidence: [conversation log](logs/conversation-log.md), [validation](docs/validation.md), [exact transcript](logs/prompt-log.md).

Project records, transcript and recaps mirrored to the documented Obsidian folder with verified hashes.

## 2026-11-21

In progress. Last updated 2026-11-21T15:30:26-07:00. Coverage is limited to available project records.

- Inspected the current source, prompt, Luna schema/search and catalog, and checked the live VPS. At the earlier diagram check, active release was `3b40fc5`, with voice configured and the fictional JSON catalog active. Remote hashes of prompt, search, fixture and config matched local files.
- Created [current call flow](docs/diagrams/ava-call-flow-current.mmd) and [Ava information sources](docs/diagrams/ava-knowledge-current.mmd) in Mermaid. Traced direct browser/OpenAI audio, browser-relayed Luna calls, temporary state and best-effort provider cleanup.
- Documented the two meal fixtures, November 20 fixed scenario clock, caller-reported location and unavailable routing/live data/persistence. No app code, runtime configuration, deployment or paid voice request changed.

Evidence: [conversation log](logs/conversation-log.md), [exact transcript](logs/prompt-log.md), current Mermaid sources above.

- Imported every downloaded 211 resource into separate local and VPS PostgreSQL catalogs. Verified all 712 unique records, 896 source memberships, 11 topics and 54 subtopic links against the source snapshot. Enabled only the user-selected meals gate, covering 127 meal-related listings; all other service categories stay inactive.
- Updated Ava, Luna and the browser for real source-attributed call-first results and current time. Actual live searches return meals and no blocked-category providers; runtime DB writes and access to meeting tables are denied.
- Reused the existing meeting project's adapters, schema and timezone resolver without changing that project. Freshly staged 2,955 Arizona weekly AA/NA/CMA schedules, all disabled. Recorded two rejected Phoenix AA schedules and MA HTTP 403; no complete all-fellowship coverage claim.
- Passed all 49 tests with PostgreSQL and zero skips/failures, syntax/build/Prisma checks and zero reported npm audit vulnerabilities. Deployed through private CI/CD, verified HTTPS access and the existing receptionist page. Used database results with mocked voice transport for mobile result rendering; no new paid voice call.
- Added [catalog import/runbook](docs/catalog-import.md), [sanitized evidence](docs/catalog-import-evidence.json), refreshed the current Mermaid diagrams and took a private VPS catalog backup. Long provider URLs now wrap correctly; zero clipped cells or document overflow at 390px. Final CI/CD passed for release `66be9b0`.

- November 21 local confirmation: verified the running localhost app uses its own local PostgreSQL database with 712 resources, 127 enabled meal listings and 2,955 disabled meeting schedules. Clarified separate local/VPS copies, online OpenAI voice and manual local restart requirements. Read-only verification; no application changes.

- November 21 knowledge dashboard: added and deployed the read-only Knowledge & scope tab with current gate counts, searchable/expandable enabled provider facts, staged meeting summaries, source freshness and feature limits. Shared access policy with Luna and aggregate-only meeting view preserve gated data. All 54 tests and CI/build/audit passed; search, refresh/error recovery, keyboard/mobile layouts and mocked voice continuity verified. Opened the feature in the user’s local in-app browser. No gates/imported rows changed and no new paid voice call.

- November 21 public contacts: confirmed Averhealth and Phoenix/Maricopa County, then enabled public lookup by explicit user choice. Imported 17 official contacts to both databases; 16 are enabled and the Mesa ADCRR office is held for conflicting official numbers. Added source/phone-purpose details, assignment/jurisdiction clarifications and searchable dashboard review. Current total is 143, with 127 meal listings; other 211 services and all meetings remain gated. All 64 local/CI tests passed without skips, browser/mobile and actual runtime permissions verified, and hosted release `3638ac2` activated. No new paid voice request. Mesa confirmation and human audible review remain open.

- November 21 transit integration: implemented and privately deployed single-resource bus/walking journeys in the existing Ava app, including confirmed locations/entrances, fresh gates, walking limits, live/scheduled labeling and a ten-minute comparison against a caller-confirmed intake cutoff. Verified a real hosted Route 8 trip and unknown intake, 76 tests with database integrations, responsive browser results and private access controls. Final source `d16d602e26ed8307af8879d070035eb6b83f0acd` passed CI/CD. Runtime graph/JVM are isolated; source and runtime checksums recorded. Only the hosted public-geocoder instance remains active. Human audible acceptance, provider-verified cutoffs, private-address support and scheduled graph refresh remain open. [Runbook](/mnt/dev/23/ava-first-72/docs/transit-planning.md), [hosted evidence](/mnt/dev/23/ava-first-72/logs/transit-deployment-evidence.json).
