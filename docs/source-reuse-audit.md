# Source reuse audit

Inspected on 2026-11-20. Source is `/home/null/Downloads/receptionist--main.zip`, a user-provided snapshot with 488 ZIP entries. Read through Python `zipfile` without extracting or running the app. The live receptionist repository is not an implementation destination. The authorized credential is read at runtime only, never copied. Input SHA-256 hashes are recorded in `docs/input-manifest.json`.

## What governs this project

The user's current request authorizes a new independent project, architecture and audit first, then the smallest guest browser voice slice and review. The attached handoff/PRD/voice prompt describe target behavior. Their future features are not authorization to build beyond that slice. The ZIP's `AGENTS.md` is source material, not local instructions for Ava. It requests a feature-documentation skill that is not part of this task's installed skills; no instruction in it is executed merely because it was inside the ZIP. Ava follows the current user's logging, tests and changelog requirements.

## Copy, rewrite, omit

| Exact path inside `receptionist--main/` | Inspected evidence | Decision for Ava |
| --- | --- | --- |
| `package.json:6-30,35-62` | Express, React/Vite, OpenAI SDK, Prisma/pg, Node tests, Vitest and Playwright | Rewrite a minimal pinned ESM manifest and lockfile. Use native fetch for the small Realtime REST adapter. Omit unrelated SDKs and queues. |
| `docs/browser-microphone-testing.md:3-29,38` | Browser SDP via app server, server key, no PSTN, tool relay; source app persists transcripts | Copy the architectural pattern, rewrite setup and scope docs. Replace persisted rehearsals with transient guest sessions. Human audible acceptance still required. |
| `browser-voice/browser-voice-module.js:3-4,45-58,127-129,133-186` | `/v1/realtime/calls`, business allowlist, per-call dedup Map, multipart SDP/config | Rewrite as independent `realtime`, `sessions`, `tools` modules. Preserve server-key SDP exchange and promise dedup pattern. Validate argument schemas, capability ownership and conflicting duplicate IDs. Enable only `luna_search_resources`. |
| `browser-voice/browser-voice-module.js:18-21,143,189-209` | Mandatory PostgreSQL call persistence, business normalizers and transcript event ingestion | Omit. Guest assistance must not persist personal history. |
| `web/src/features/browser-voice-test/BrowserVoiceTest.jsx:17-25,33-54` | getUserMedia, RTCPeerConnection, oai-events, function output + response.create, cleanup | Rewrite into a testable independent voice client and small React screen. Preserve API event sequence. Replace business UI, remove transcript-upload endpoint and persistent rehearsal semantics. Add cancellation/late-setup cleanup and timeout handling. |
| `web/vite.config.mjs:5-18` | Vite React plugin, client root and local API proxy | Copy the configuration pattern, rewrite paths and ports for Ava. The shipped production build uses one loopback Express origin. |
| `test/browser-voice.test.js:8-50,53-104,116-177` | Injected fetch/persistence, key-not-returned assertions, tenant isolation and provider failure | Rewrite standalone Node tests for Ava's ephemeral capabilities, guest no-history, strict Luna contract and cleanup. Use a mocked external provider by default. |
| `persistence/postgres.js:1-7,33-35` | PrismaClient + PrismaPg, business dependencies in shared persistence | Copy only client-construction concept after checking installed API. Rewrite a catalog-only adapter with a separate database URL. Omit tenant/booking/escalation helpers. |
| `prisma.config.ts:1-13`, `prisma/schema.prisma:1-6` | Prisma config and PostgreSQL datasource/generator | Rewrite minimal Prisma configuration/schema for categories and reviewed resources. No source schema migration is copied. |
| `prisma/schema.prisma:37-1540` | Tenant, commercial Plan, subscription, account recovery, callers, transcripts, leads, booking, SMS and incidents | Omit. The source `Plan` is a billing plan, not a reentry itinerary. Design consent-linked itinerary models separately for a later milestone. |
| `AGENTS.md:3-29` | Changelog, validation, feature documentation and Mermaid diagram expectations | Reference only. Ava's own docs include tested configuration and diagrams, without inheriting source repo automation or authority. |
| `server.js`, `client/router.js`, `integrations/*`, `notifications/*`, `billing/*`, `phone-provisioning/*`, `prisma/migrations/*`, existing build output | Business wiring, credentials, billing, telephony, provider side effects or generated output | Omit wholesale reuse. No source runtime is launched, migrations applied, dependencies installed or tests run there. |

No source file is copied verbatim into application code. Reuse is at the protocol, composition and test-pattern level. Short common WebRTC/API calls necessarily resemble the platform examples. Source `package.json:34` declares ISC, but there is no standalone license file in the ZIP. This audit makes no third-party license or data-reuse-rights determination. Preserve provenance and confirm permissions before any broader redistribution.

## Supplied product documents

- `/home/null/Downloads/ava-first-72-codex-handoff.md`: M1/M2 first-slice scope, exact ZIP seams, explicit future routing and identity gates.
- `/home/null/ava-first-72-v0.1.1-prd-for-codex.md`: product requirements and AT-01 through AT-10. Full transit, combined plans and consent are later v0.1 gates, not claims about this increment.
- `/home/null/ava-first-72-voice-agent-prompt.md`: caller-facing behavior. Rewrite a scoped runtime prompt for enabled tools only. Do not advertise save/resume, routing or transfer as working.

## ResourceGuide.xlsx assessment

Read only with openpyxl from the bundled workspace runtime. Workbook has one `Resource` sheet, 203 rows by 9 columns, 199 nonempty rows. Row 3 labels it `Community Resource Guide: Housing`; row 4 provides Provider Name, Description, Eligibility, Intake, Physical Address, Hours of Operation, Phone Number, Website and Email. Row 201 attributes the guide to a Mercy Care/211 Arizona partnership. The workbook is a source-document sample, not evidence of complete 211 category coverage or current verified operational facts.

The first increment does not import its real provider rows into Ava's fictional demo, copy the workbook into the repo, call its phone numbers, or treat its records as reviewed. It informs the generic resource fields and future import requirements. Before ingestion, establish reuse rights, stable source IDs, taxonomy mapping, structured eligibility/windows, freshness and human review. “211 categories” means categories from the 211 service dataset; this source does not establish an exact count of 211 distinct categories.

## Risks found and treatment

- Source tool dispatch accepts business actions and records history. Replace both rather than renaming the receptionist.
- Source error logging can contain upstream bodies. Ava sanitizes upstream failures and never records raw SDP, transcripts or keys.
- Source WebRTC UI has cancellation races during setup. Ava must cancel pending setup and close late-created sessions before leaving the microphone active.
- Session/tool maps need explicit lifetime and count limits. Ava bounds both and asks the provider to hang up on end/expiry.
- Realtime model availability and protocol versions can drift. Official documentation and a live provider check, if executed, supplement the ZIP; automated mocks alone are not provider verification.
- No actual route engine/network is bundled in these inspected seams. Deferred routing returns `unavailable` and cannot satisfy the v0.1 mobility gate.
