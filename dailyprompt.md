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
