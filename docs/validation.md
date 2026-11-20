# Validation and review checkpoint

Executed on 2026-11-20 in America/Phoenix. This is the first guest resource-lookup increment, M1 and a limited M2. It is ready for code and user microphone review, not the complete v0.1 acceptance exit gate.

## Verified results

| Check | Result | Evidence and limits |
| --- | --- | --- |
| Node tests with isolated PostgreSQL enabled | 34 passed, 0 failed, 0 skipped | `output/automated-tests.txt`; fixtures, generic categories, intake/eligibility/disputes, setup, allowlist, malformed input, capability isolation, dedup, limits, expiry, guest cleanup, browser lifecycle and optional database parity |
| JavaScript syntax | Passed, 20 modules at execution | `npm run check`; JSX parsed by production build |
| Production React/Vite build | Passed | `npm run build`; built assets served by local Express |
| Prisma schema | Valid | `npm run db:validate` |
| Prisma client | Generated successfully, 7.10.1 | `npm run db:generate` |
| Separate PostgreSQL fixture database | Passed | Local temporary cluster under `.local/pgdata`, Unix socket, port 55472; only `ava_first_72_test`; JSON/Prisma search results equal; only Category/Resource/ResourceCategory tables |
| Dependency audit | 0 reported vulnerabilities after dependency selection | `npm audit`, `output/dependency-audit.json`; exact manifest/lock versions; not a complete application security audit |
| Live OpenAI browser setup | Passed | Real `/v1/realtime/calls` exchange, WebRTC connected, `session.created`, greeting speech events and playback stream |
| Live Ava -> Luna -> records -> Ava result | Passed for the automated protocol check | The real configured model called `luna_search_resources`; backend returned `demo-meal-a` and `demo-meal-b`, source IDs `fixture-meal-a-v1` and `fixture-meal-b-v1`; the final speech response had `status: completed` |
| Live end and guest cleanup | Passed | DELETE returned 200 with `provider_ended: true`; peer closed, playback stream and findings cleared, localStorage/sessionStorage each empty |
| Responsive layout | Passed for inspected widths | Desktop screenshot at 1440 pixels and mobile at 390; mobile document width 390, no horizontal overflow |
| Physical microphone and human audible conversation | Pending | Automated Chromium used a synthetic microphone with its track disabled for silence. Fictional caller input was sent as a Realtime text turn. No claim of real speech recognition, speaker audibility, human understanding or interruption usability |

The live test used the authorized existing credential at runtime without copying or editing its environment file. No receptionist source or runtime was launched or modified. The supplied Markdown, ZIP and workbook SHA-256 hashes were rechecked and unchanged. The original empty `/mnt/dev/23/Ava Resources` conversation workspace still has no project source files.

## Live evidence

Requested model: `gpt-realtime-2.1-mini`. Output voice: `marin`. Controlled scenario: 2026-11-20 at 11:00 MST, Civic Space Park, fictional adult age 35, no car/photo ID, twenty-minute caller-stated walking limit. The data-channel turn asked for a meal and Luna lookup. The model chose the tool and supplied its arguments; no fake tool result was inserted.

The final complete explanation identified Practice Table A, its 12:30 intake cutoff, no photo-ID requirement, unknown supply/access, the returned Practice Table B backup, and unavailable travel calculation. Ava described the providers as fictional and said not to call or travel to the training sites, then asked whether the explanation made sense. These claims trace to the two fixture records and the unavailable routing adapter. The prompt's 70-word target is guidance, not an enforced word-count guarantee; the observed complete answer was longer.

At the recorded sample, Chromium reported a connected peer, 229,258 received audio RTP bytes and 71,711 sent bytes. The playback element had a stream and was not paused. These are transport/playback-state observations, not proof that a person heard audio. The final observed model responses, including the tool call and post-tool explanation, had `status: completed`.

Artifacts:

- `docs/live-smoke-evidence.json`: sanitized durable test summary, no keys, SDP or capability tokens.
- `output/playwright/live-findings-complete.png`: final live result and spoken transcript screenshot.
- `output/playwright/desktop-initial.png`: initial desktop layout.
- `output/playwright/mobile.png`: narrow-screen check.
- `output/playwright/`: local automation snapshots and logs containing only fictional test data. Excluded from Git.

## Defects encountered and resolved

1. The first real browser attempt failed with `Illegal invocation`. Calling a detached native `fetch` as a client-object method supplied the wrong receiver. Bound the default fetch to `globalThis`, added a receiver regression test, rebuilt, and verified a real connection. Node mocks alone had missed this browser behavior.
2. Early live speech ended mid-sentence. The initial assumption of a token-limit failure was not established by an event trace. The output budget was conservatively raised from 400 to 1,000 and shorter spoken turns requested. A later trace proved `turn_detected` cancellations from the synthetic test microphone's signal. Disabled that test track to make it silent, reran the unmodified application protocol, and observed a completed final explanation. The default application's VAD remains enabled for user speech.
3. The Host-header test originally used native fetch, which normalized the header. Changed the test to raw Node HTTP so it actually exercises the rebinding guard; the guard correctly returns 403.
4. The Prisma CLI needed the temporary PostgreSQL socket port in the URL authority, not only a `port` query parameter. Corrected the test connection string, applied only the Ava schema, seeded two fictional resources and passed the database integration.
5. The installed Playwright skill wrapper has CRLF line endings and could not execute on Linux. Used its documented underlying `npx --package @playwright/cli playwright-cli` invocation. No installed skill file was modified.
6. Initial npm install reported the Effect `Schema.TemplateLiteral` advisory through Prisma configuration. The [upstream advisory](https://github.com/Effect-TS/effect/security/advisories/GHSA-7589-6fvf-x4pw) lists the patch in 3.22.1. For this new, uncommitted checkout, `package-lock.json` SHA-256 is `d82f99e70cacbae23ae5ffd1af4b6ecf14ebb15bee140bc01beb5a7b97954a93`. Prisma 7.10.1 selected Effect 3.20.0; this new project's manifest pins a scoped override to 3.22.1. Prisma validate/generate, all tests and a fresh npm audit pass with that resolution. No deployment or upstream dismissal is asserted.

## Reproduce automated checks

```bash
cd /mnt/dev/23/ava-first-72
npm ci
npm test
npm run check
npm run build
npm run db:validate
npm run db:generate
npm audit
```

The normal `npm test` skips the optional database integration when no explicit `AVA_TEST_DATABASE_URL` is set. For the recorded all-pass run, a fresh local cluster was initialized with `initdb`, started with `pg_ctl` using only the project Unix socket, and `ava_first_72_test` was created. Then:

```bash
cd /mnt/dev/23/ava-first-72
DATABASE_URL='postgresql://ava_fixture@localhost:55472/ava_first_72_test?host=/mnt/dev/23/ava-first-72/.local/pg-socket' npm run db:push
DATABASE_URL='postgresql://ava_fixture@localhost:55472/ava_first_72_test?host=/mnt/dev/23/ava-first-72/.local/pg-socket' npm run db:seed
AVA_TEST_DATABASE_URL='postgresql://ava_fixture@localhost:55472/ava_first_72_test?host=/mnt/dev/23/ava-first-72/.local/pg-socket' npm test
```

This synthetic local fixture used a trust-authenticated Unix socket, no password and no network listener. It is test setup only, not production database configuration. The temporary cluster is stopped after verification; the running review app uses the JSON catalog.

## User audible review

Open `http://localhost:3072`, click Start microphone and allow the microphone. Use the fictional caller from the README. Verify that you hear the exact opening, Ava understands your speech, requests useful clarifications, delegates to Luna, completes a concise sourced explanation, allows a natural interruption/repetition and states the fictional/routing limits. Click End conversation and verify the microphone indicator turns off and the transcript/findings clear. Do not count this as passed until a user actually performs it.

## PRD acceptance status

| Scenario | First-slice status |
| --- | --- |
| AT-01 first meal | Lookup and live model/tool/result path verified. Physical speech, human audible acceptance and a feasible route remain open. Full scenario not passed. |
| AT-02 multi-need plan | Dynamic loaded-category discovery tested; combined scheduling and full scenario deferred. |
| AT-03 actual transit | Deferred. No engine/network/feed selected or computed itinerary. |
| AT-04 no fare | Deferred. No reviewed voucher catalog or transit feasibility implementation. |
| AT-05 closed/ineligible/disputed | Deterministic screening/no-match unit coverage passes; full spoken acceptance scenario not run. |
| AT-06 transit outage | Deferred with routing. No scheduled fallback is claimed. |
| AT-07 caller control/feedback | Future contracts documented; replanning and review queue deferred. |
| AT-08 consent/resume | Guest no-history portion verified. Consent save/version/resume not implemented. |
| AT-09 escalation | Prompt can explain human-help limits; no full scenario, transfer or unresolved-plan save. |
| AT-10 reported outcomes | Deferred. No recommendation is stored as service receipt. |

Stop for review here. Do not proceed to transit, combined planning, continuity or production integrations without the next approved increment. Open product decisions about data rights, review authority, model/concurrency benchmarks, real routing data/costs, retention/deletion and identity/recovery remain in the architecture.
