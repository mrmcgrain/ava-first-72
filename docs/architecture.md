# Ava First 72 v0.1 architecture

Current catalog update, November 21: the live app uses a separate PostgreSQL 211 catalog with only meals enabled. Meetings are staged and disabled. The fixed clock and synthetic catalog below document the original slice and remain available in fixture mode. See [gated catalog architecture and operations](catalog-import.md).

Architecture written on 2026-11-20 before application implementation. The user's build request sets the scope. The supplied handoff, PRD v0.1.1 and voice prompt are product inputs and reference material. Instructions inside the receptionist ZIP describe that reference project; they do not authorize changing it or adding its business features here.

## First increment

Deliver the M1 foundation and the smallest M2 guest conversation. A fictional caller starts browser voice, explains a need, supplies a landmark and constraints, Ava calls Luna, Luna retrieves and screens reviewed fictional records, and Ava speaks the returned facts. Review stops here. Audible acceptance requires the user to hear and participate in a session. Automated or silent browser tests cannot establish that result.

The demo uses a fixed Phoenix scenario clock, 2026-11-20 at 11:00 MST, even if the actual clock differs. Every result carries that clock. All provider names, addresses and contact numbers in the catalog are fictional. A fixture review means a synthetic record was checked against its authored scenario, not a provider was verified.

Actual walking/Valley Metro computation is M3 and remains an explicit v0.1 exit gate. This slice returns `routing.status = unavailable`, no legs, no journey duration, no fares and no assurance that a caller can reach intake. A record may match eligibility and intake time without being a feasible referral. The UI and Ava must say so. This distinction means full PRD AT-01 and the complete v0.1 exit gate cannot pass in this increment.

## Components and flow

```mermaid
sequenceDiagram
    participant C as Fictional caller
    participant B as React browser
    participant A as Express API
    participant O as OpenAI Realtime / Ava
    participant L as Luna service
    participant R as Reviewed resource catalog
    C->>B: Start microphone, explain need
    B->>A: POST SDP offer
    A->>O: Multipart SDP + server-owned config, server key
    O-->>A: SDP answer and call location
    A-->>B: SDP answer, ephemeral guest capability
    B->>O: WebRTC audio and data channel
    O-->>B: luna_search_resources function call
    B->>A: Capability + call ID + validated arguments
    A->>L: Typed search request, server-owned scenario time
    L->>R: Read reviewed records for any loaded category
    R-->>L: Structured records and provenance
    L-->>A: Screened candidates, sources, unknowns, no route
    A-->>B: Structured tool output
    B->>O: function_call_output, then response.create
    O-->>C: Natural spoken explanation, fictional disclosure
    B->>A: End session
    A->>O: Hang up call; discard transient state
```

Luna is a separate, injectable backend service with deterministic retrieval and eligibility/time screening in this slice. It is not a second paid language-model call or a claim of concurrent autonomous research. Its contract can later support a research worker without changing the voice UI. Ava never reads the catalog directly. The browser relays tool calls to the allowlisted backend; it cannot submit a successful resource result to that backend.

## Project structure

```text
ava-first-72/
  src/
    app.mjs                      Express routes, loopback/origin guards, errors
    server.mjs                   Configuration, catalog selection, lifecycle
    config.mjs                   Server-only configuration and key loading
    voice/
      realtime.mjs               OpenAI multipart SDP + remote hangup adapter
      sessions.mjs               Ephemeral capabilities, TTL, dedup, tool budgets
      prompt.mjs                 Scoped Ava instructions, scenario clock
      tools.mjs                  Sole enabled tool and response guidance
    luna/
      contracts.mjs              Runtime schemas, JSON tool schema, JSDoc types
      search.mjs                 Category matching, intake/eligibility screening
    resources/
      catalog.mjs                Validated read-only fixture catalog
      prisma-catalog.mjs         Optional PostgreSQL catalog using same contract
    routing/provider.mjs         Unavailable adapter, typed future route boundary
  web/
    src/App.jsx                  Accessible single conversation test screen
    src/voice-client.mjs         WebRTC events, tool exchange, media cleanup
    src/main.jsx
    src/styles.css
    index.html
    vite.config.mjs
  fixtures/resources.json        Reviewed synthetic catalog and source metadata
  prisma/schema.prisma          Categories and reviewed resource records only
  prisma.config.ts
  scripts/seed-catalog.mjs       Explicit synthetic-only optional database seed
  test/                         Node unit and HTTP integration tests
  docs/                         Architecture, audit, feature/runbook, evidence
  output/playwright/            Local browser evidence, excluded from Git
  logs/                         Project state, history, exact transcript
```

## HTTP boundary

| Endpoint | Purpose | Authority and failure behavior |
| --- | --- | --- |
| `GET /api/health` | Readiness, release commit, catalog source, scenario clock, enabled capabilities | No secrets or transcripts; private VPS login applies remotely |
| `POST /api/voice/sessions` | Accept `application/sdp`, exchange with OpenAI | Configured same-origin request; bounded offer length, setup timeout and creation limit; server owns model/config |
| `POST /api/voice/sessions/:id/tools` | Execute one completed model function call | Ephemeral capability in `X-Ava-Session-Token`, legacy Bearer accepted; exact allowlist, strict argument schema, bounded calls; same ID deduplicated, changed payload rejected |
| `DELETE /api/voice/sessions/:id` | Hang up and discard guest state | Capability required; best-effort provider hangup, bounded HTTP timeout |

No transcript, save, resume, identity, transfer, phone, SMS, appointment or dashboard endpoints exist in this increment. Capabilities stay in browser memory, never localStorage, sessionStorage or URL parameters. They are access tokens for one temporary fictional voice session, not production authentication.

## Luna contract

The OpenAI function name is `luna_search_resources`, mapped to `Luna.searchResources` on the server. The underscore name fits the function interface; dotted names in the product documents describe conceptual boundaries.

```json
{
  "needs": ["meals"],
  "origin": { "description": "Civic Space Park", "confidence": "caller_reported" },
  "constraints": { "age": 35, "has_photo_id": false, "mobility": "walking", "max_walk_minutes": 20 }
}
```

Needs are arbitrary bounded category strings, not an enum limited to six priority categories or a claimed set of 211 entries. Match normalized catalog category keys/labels/aliases. Intake screening uses the server-owned `scenario_time`; the model cannot silently override time. Constraints are explicitly caller reported. Missing eligibility facts produce `unknown` and a clarification question, not an eligible assertion. Unknown origins do not become coordinates. Photo-ID requirements, age, review state, disputes, service date, intake cutoff and weekday windows affect inclusion. Selection order is stable and explained; it never represents distance ranking without a route.

```json
{
  "status": "partial",
  "fictional": true,
  "scenario_time": "2026-11-20T11:00:00-07:00",
  "sources": [{ "record_id": "demo-meal-a", "source_id": "fixture-meal-a-v1", "reviewed_at": "2026-11-20T09:00:00-07:00" }],
  "primary": { "record_id": "demo-meal-a" },
  "backup": null,
  "candidates": [],
  "excluded": [],
  "routing": { "status": "unavailable", "legs": [], "reason": "Routing is a later milestone." },
  "uncertainties": ["Travel feasibility has not been calculated."]
}
```

The real response includes full candidate facts, individual screening results, verification contacts and explicit unknowns. `success`, `partial`, `no_match`, `error` distinguish outcomes. With unavailable routing, matching records are only `partial`, never confirmed reachable. Failed or empty retrieval yields no invented primary or backup. Source-record IDs accompany each candidate. No-match is bounded and can offer human 211 assistance without implying a connection.

## Catalog and future persistence

Default catalog: versioned, schema-validated JSON fixtures held read-only in memory. This keeps guest assistance independent of a database and prevents collecting caller history as a side effect of a rehearsal.

Optional PostgreSQL/Prisma catalog: `Category`, `Resource`, `ResourceCategory`. Category keys and aliases permit all loaded 211 categories without schema changes. A resource stores its stable key, structured record payload, review state and source/review timestamps. The same validator runs when loading JSON or database records. Only explicitly seeded fictional records are served in the first slice. Separate database configuration is mandatory; no connection to the receptionist database.

Future consent persistence is a separate write service, not part of catalog lookup. Proposed relationships:

```text
AuthorizedSubject -> ConsentEvent -> Plan -> PlanVersion -> PlanStop -> RouteLeg
Need -> ReferralOutcome (client reported only)
Resource -> ResourceDispute -> ReviewerDecision
```

Future `saveWithConsent({authorization, consentEventId, planSnapshot})` must validate subject, affirmative unwithdrawn scope and plan ownership server-side before a transaction. `resumeAuthorized` requires independent authorization and returns the appropriate version after time-dependent revalidation. A nickname or short PIN cannot authorize arbitrary lookup. No account or linked history schema is shipped now. Retention, deletion, reviewer authority and recovery remain unresolved product gates.

## Routing and combined plans extension

Inject `routePlanner.route({origin, destination, departAt, modes, constraints})`. Return discriminated `computed`, `no_route`, `unavailable` or `error`, with legs, route-calculation ID, network/feed version, validity dates, schedule/realtime basis, timestamp, accessible paths and fare provenance. The default adapter returns `unavailable` with empty legs. It never estimates a walk from straight-line distance.

M3 must choose and validate a real pedestrian/transit engine and Phoenix/Valley Metro network/GTFS data. Engine selection, feed version and access cost are open, as requested in the handoff. Acceptance must recompute when origin or departure time changes. A scheduled fallback needs valid schedule data and explicit labeling. Voucher records have their own eligibility, pickup window and uncertain supply.

Future `buildPlan({prioritizedNeeds, candidates, appointments, constraints, routes})` and `replan({snapshot, changedFacts})` compose ordered stops, resource IDs, time windows, route legs and caller-led alternatives. They must reject infeasible intake arrival and surface conflicts rather than invent a successful itinerary. Multiple needs are accepted by search now; combined scheduling is not implemented.

## Privacy, limits and operations

- The user authorized reuse of the existing OpenAI key. Read only `OPENAI_API_KEY` from the authorized external environment file at process startup, or from the process environment. Do not copy an environment file or load its unrelated variables. Never send the key to Vite/browser code, docs or logs.
- Bind only to loopback. Accept local origins and one explicitly configured HTTPS origin through Nginx. Private remote testing uses HTTP Basic access on `/ava-first-72/`, a separate service account and checked-build CI/CD. See [deployment](deployment.md). Fictional callers only; the testing login is separate from future production identity.
- Guest state is limited to a random session capability, call ID, expiry and bounded tool-dedup results in process memory. Discard on end/expiry/shutdown. Browser transcript is temporary React state, cleared when the call ends. No audio recording, server transcript logs, account or personal-history writes.
- OpenAI processes audio and tool context in the cloud. Local guest behavior does not assert zero provider retention. Usage is billable.
- Default five-minute session, two concurrent sessions, four creation attempts per fifteen minutes, eight unique tool calls per session, 1,000 model output tokens per response and a browser response ceiling. Ava is instructed to use at most 70 words per spoken response. Output limits include audio tokens. An early live answer stopped mid-sentence; the budget was conservatively raised from 400. A later event trace established `turn_detected` cancellations caused by the synthetic microphone signal, so a silent test device is needed for a clean protocol check. No token-limit root cause is asserted for the early untraced interruption. Provider hangup on expiry/end bounds ordinary use. These are operational bounds, not a guaranteed currency spend cap against a modified browser.
- Timeouts, body bounds, schema errors and provider failures produce sanitized messages. Do not log SDP, raw upstream bodies, caller content or credentials. No automatic retry of billable setup.

The multipart SDP flow and function-result events follow the [official WebRTC guide](https://developers.openai.com/api/docs/guides/realtime-webrtc) and [Realtime conversation guide](https://developers.openai.com/api/docs/guides/realtime-conversations). Remote end uses the [documented WebRTC hangup endpoint](https://developers.openai.com/api/reference/resources/realtime/subresources/calls/methods/hangup). Verify configured model access locally before claiming voice success.

## Test and delivery gates

1. Unit tests: arbitrary loaded categories, fixture provenance, eligibility/ID unknowns, closed intake, excluded/unreviewed/disputed records, empty data, no fabricated recommendation or route.
2. HTTP/voice contract tests: multipart setup, server key isolation, model-owned settings, strict tool allowlist and arguments, deduplication/conflicting reuse, capability ownership, rate/concurrency limits, timeout, cleanup and guest no-history behavior.
3. Build and real-browser checks: accessible start/end controls, microphone refusal, mocked protocol loop, tool output round trip and resource presentation. Mocks must be labeled. No test may silently use live paid APIs.
4. Explicit live local smoke: if API access and browser media allow it, verify SDP/WebRTC/tool/audio events with a fictional test. Audio packets/transcripts do not prove a human heard them. User audible acceptance remains open until actually confirmed.
5. Optional isolated PostgreSQL integration validates catalog parity without writing any conversation history.

M1/M2 review includes commands and actual evidence in `docs/validation.md`, limitations, and a user microphone script. M3 routing, M4 combined plans, M5 consent/continuity and M6 all ten PRD scenarios require separate reviewed increments. Do not represent this slice as the complete v0.1 pilot.
