# Browser voice and Luna lookup

November 27 voice update: the default is now `gpt-live-1.1` with `gpt-6-sol` for delegated reasoning and the existing Luna tools. See the [current GPT-Live protocol and operations guide](../live-voice.md). The Realtime event flow described below remains available only through explicit `OPENAI_VOICE_API=realtime` rollback. Resource gates, source policies and guest cleanup still apply to both paths.

November 21 catalog update: the production lookup now uses real, dated 211 Arizona records behind a meals-only gate. It returns call-first leads without asserting eligibility or opening status. Meeting rows are staged and disabled. Synthetic screening and the fixed test clock below remain fixture-mode behavior. See [catalog operations](../catalog-import.md).

## Implemented behavior

The React screen starts a browser microphone and a WebRTC peer. Express exchanges the SDP with OpenAI using a server-only credential. Ava's sole function is `luna_search_resources`; the browser posts that call to the guest session's backend endpoint. Luna searches the validated reviewed catalog, checks intake and caller constraints, and returns factual records with source IDs and unknowns. The browser sends the actual backend result to Ava, then requests the next spoken response.

```mermaid
flowchart LR
    Mic[Browser microphone] --> Peer[WebRTC peer]
    Peer <--> Ava[OpenAI Realtime / Ava]
    Peer -->|SDP| API[Local Express server]
    API -->|Server key + session config| Ava
    Ava -->|Function call over data channel| Relay[Browser tool relay]
    Relay -->|Guest capability + strict arguments| Tools[Session tool dispatcher]
    Tools --> Luna[Luna resource service]
    Luna --> Catalog[Reviewed fictional JSON or PostgreSQL catalog]
    Catalog --> Luna
    Luna -->|Sourced findings + unknown travel| Tools
    Tools --> Relay
    Relay -->|function_call_output| Ava
    Ava -->|Generated speech| Speaker[Browser audio]
```

Only `response.done` triggers completed function execution. Waiting for the parent response avoids a race in which the tool returns before the current model response has ended. Concurrent tool completions wait until no response is active. Backend promises deduplicate repeated call IDs; conflicting reuse is rejected. There is no business-tool fallback.

## Configuration and entry points

- `src/server.mjs` binds to `127.0.0.1:3072`, loads the selected catalog, creates Luna and voice services, and closes active remote calls on shutdown.
- `src/config.mjs` reads `OPENAI_API_KEY` or the authorized `OPENAI_API_KEY_FILE`, `PORT`, `OPENAI_REALTIME_MODEL`, `CATALOG_BACKEND`, optional `DATABASE_URL`, optional `AVA_DEV_ORIGIN`, trusted HTTPS `AVA_PUBLIC_ORIGIN` and full-commit `AVA_RELEASE_SHA`.
- Default voice model: `gpt-live-1.1`; output voice: `marin`; delegated backend: `gpt-6-sol`. Live provides transcript deltas and full-duplex conversation. Explicit Realtime rollback defaults to `gpt-realtime-2.1` with `gpt-4o-mini-transcribe` and server VAD.
- Model output limit: 1,000 tokens including audio. Prompt requests at most 70 spoken words per turn. Default session duration: 300 seconds; maximum two concurrent sessions; four creation attempts per fifteen minutes; eight unique tools and twenty browser-observed model responses per session.
- `fixtures/resources.json` contains one meals category and two authored fictional providers, reviewed for this synthetic scenario only.
- `prisma/schema.prisma` contains only Category, Resource and ResourceCategory. `src/resources/prisma-catalog.mjs` validates a separate Ava database name and catalog metadata. No caller/history schema exists.

## API and schemas

`GET /api/health` returns readiness, release commit, enabled capabilities, scenario time and safe limits. `voice_configured` indicates a credential is present, not a successful billable connection.

`POST /api/voice/sessions` accepts `Content-Type: application/sdp` and a bounded audio SDP offer. Returns `201` with SDP answer, random guest ID/capability, greeting, expiry and response limit. It does not return the OpenAI key, remote call ID or instructions. Model/configuration choices stay server-side. The provider call ID comes from the documented `Location` header so the backend can hang up.

`POST /api/voice/sessions/:id/tools` requires `X-Ava-Session-Token: <ephemeral capability>`, `name`, `call_id` and `arguments`. Legacy `Authorization: Bearer <ephemeral capability>` also works, but the browser uses the separate header so Nginx's private HTTP Basic login retains Authorization. The only tool is `luna_search_resources`. Its strict schema in `src/luna/contracts.mjs` accepts arbitrary bounded category words, caller-reported origin and optional age/ID/mobility constraints. Server scenario time cannot be overridden by tool input. Unknown fields and malformed JSON are rejected.

The tool returns `output` with `partial`, `no_match` or `error`, fictional flag, scenario clock, sources, candidates, excluded IDs/reasons, primary/backup IDs, verification fields and unknowns. `partial` is deliberate: routing and supply are unverified. Browser speech uses the complete session instructions plus tool output; it does not replace them with a narrower per-response instruction. `responseInstructions` is also returned for other trusted clients and unit-tested guidance.

`DELETE /api/voice/sessions/:id` requires the capability, removes local guest state and requests provider hangup. `provider_ended` distinguishes confirmed shutdown from a best-effort attempt. A failed remote hangup never keeps the microphone active locally.

## Sources and screening

Category key, label and aliases are data, not a fixed six-category enum. All loaded categories can be searched. This fixture contains one category; it does not claim full 211 coverage.

Every candidate includes stable record/source IDs, review timestamp/scope, contact, address, eligibility, documents, appointment requirement and intake window. Pending/disputed/expired/closed/ineligible records are excluded. Missing eligibility facts produce clarification, no asserted primary. No eligible backup is stated explicitly. Primary ordering uses eligibility and earliest intake cutoff, never claimed distance or travel time.

The scenario is 2026-11-20 at 11:00 MST. The dates/hours describe fixture behavior only. The workbook's real provider data is not ingested. “Reviewed” means the fixture author checked the synthetic record's internal consistency; it is not an operational human-review system or provider validation.

## Storage, privacy and failures

Server memory holds the capability hash, remote call ID, expiry and bounded in-flight/completed tool results. End/expiry discards those maps. No server transcript endpoint, audio recording, linked plan, account, identity or consent-save implementation exists. The browser's React transcript and findings clear on end; no localStorage or sessionStorage use. Project logs and test evidence contain only fictional scenario material and development actions, not real caller history.

Cancel during a pending microphone prompt stops a late stream. Cancel during SDP setup closes local media immediately and ends a late-created provider session when its response arrives. Unexpected peer failure, page hide, expiry and component cleanup stop tracks and close the data channel/peer. Browser audio blocking offers a Play Ava audio action.

Loopback binding, configured host/origin guards, private VPS HTTP login, no-store responses, capability ownership, request bounds and conservative limits protect the test. Browser API requests use the Vite base path, so the same code works at localhost and `/ava-first-72/`. See [deployment](../deployment.md). A modified browser can bypass client response limits; no currency spend cap is claimed. OpenAI cloud processing and provider retention are separate from local guest storage.

Opening the app from chat or email can carry cross-site Fetch Metadata. The landing page accepts GET requests whose mode is `navigate` and destination is `document`, including this normal external-link flow. Host validation still applies. API routes, embedded frames, cross-site fetches and writes retain the origin checks. This distinction follows the browser request contexts described in the [W3C Fetch Metadata draft](https://www.w3.org/TR/fetch-metadata/). No wildcard CORS access is enabled.

Provider/network failures expose sanitized error messages. Raw SDP, upstream errors, caller text and secrets are not written to application logs. A failed lookup returns an empty error result to Ava; it never creates a resource or route. Routing's adapter explicitly returns `unavailable` with no legs. No live transfer, callback, booking or plan save is claimed.

## Verification

Node tests cover the backend schema, fictional sources, screenings, session setup, allowlist, malformed arguments, capability checks, deduplication, budgets, provider failures, expiry, guest cleanup and browser-client lifecycle. Separate optional tests compare the PostgreSQL catalog with JSON and check that no history tables exist. Real browser checks and the exact live-provider test limits are recorded in [validation](../validation.md).
