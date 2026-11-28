# GPT-Live voice

Ava's default voice model is `gpt-live-1.1`, with `marin` as its speaking voice. Delegated reasoning and function selection use `gpt-6-sol`. The existing Luna resource service and journey planner still execute and validate the functions. There is no automatic fallback to a smaller model.

The previous `gpt-realtime-2.1-mini` setting came from the original application default. On November 27 Michael requested the new Live model. GPT-Live uses a different API and event flow, so changing only the Realtime model string would not make this migration work.

## Configuration

```dotenv
OPENAI_VOICE_API=live
OPENAI_LIVE_MODEL=gpt-live-1.1
OPENAI_BACKEND_MODEL=gpt-6-sol
```

Continue using the existing server-only `OPENAI_API_KEY` or authorized `OPENAI_API_KEY_FILE`. No credentials are sent to the browser. `GET /api/health` exposes safe model identifiers in `voice`, independently of credential readiness.

The browser posts its gathered audio SDP to the existing capability-protected session endpoint. The server exchanges JSON containing `session` and `transport` with `POST /v1/live/sessions`. It preserves the opaque provider ID privately for shutdown. The browser receives only its guest capability, SDP answer, `protocol: live`, fictional-mode flag and existing session limits.

## Conversation and tools

- `src/voice/live-prompt.mjs` separates a short spoken-conversation prompt from the existing domain, source, gate, assignment and intake policies used by the backend. The greeting is supplied in startup history.
- The browser waits for `session.started`. It does not send Realtime's greeting `response.create` or another `session.start`.
- Live handles microphone audio, speaking and interruptions. Its input/output transcript deltas update separate temporary speaker captions, including overlapping speech. React updates an existing caption by ID.
- Backend function items arrive inside `response.event` / `response.output_item.done`. Lifecycle snapshots have empty output arrays. The client collects the actual items, waits for `response.completed`, executes them through the existing session dispatcher, and sends `response.item.create` plus `response.create` to continue.
- Only `luna_search_resources` and the existing conditionally enabled `luna_plan_journey` are configured. Custom functions use the existing JSON schemas and strict server validation. Responses strict-schema normalization is disabled because the existing schemas intentionally have optional caller facts.
- The backend runs sequential function calls with low reasoning effort and a 3,000-token output budget. The existing eight-tool, five-minute and two-session limits remain. The browser's 20-response limit now counts delegated backend responses; Live has no per-spoken-turn completion event. This remains a client limit, not a currency cap.
- Frontend event permissions allow tool results, backend continuation and session close. The browser cannot update the backend model or tools through `session.update`.

No separate `gpt-4o-mini-transcribe` configuration is used on the Live path. Live supplies its own transcript events. The retained Realtime path still has that transcription setting.

## End and failure handling

End immediately stops microphone tracks and playback and clears the UI. The event channel stays available for up to five seconds to collect `session.closed`, then the server hangup endpoint provides a second cleanup attempt. Expiry, disconnect, late SDP setup and server shutdown retain the existing cleanup behavior. `provider_ended` reports the hangup result; it does not prove receipt of a final usage event.

`store: false` explicitly disables Live session storage for recording/forking. Guest state and captions remain temporary. This setting does not establish zero provider retention. Raw audio, provider errors, credentials and guest transcripts are not added to application logs.

Creation, validation and backend failures produce sanitized errors. An unsuccessful setup is never presented as a successful connection. A failed backend response does not execute partial function items or fabricate findings.

## Explicit Realtime rollback

```dotenv
OPENAI_VOICE_API=realtime
OPENAI_REALTIME_MODEL=gpt-realtime-2.1
```

Restart only Ava after changing the server environment. A model change applies to new sessions. Production releases continue through the existing checked-build deployment pipeline; save a root-only environment backup before changing the live settings.

## Verification

Focused provider/client tests cover Live JSON setup, full model defaults, separate prompts, tool scope, source policies, malformed provider cleanup, nested function items, caption updates and shutdown, alongside the retained Realtime lifecycle checks.

The November 27 local Chromium check connected to the real `gpt-live-1.1` / `gpt-6-sol` pair. A fictional typed request ran actual Luna searches, returned both fixture source IDs and produced generated speech naming Practice Table A, its 12:30 cutoff, no-photo-ID rule and unknown supply. The audio transport received 279,680 bytes. End returned confirmed provider hangup, closed the peer, ended the synthetic microphone track, cleared captions/findings and left browser storage empty. The initial no-match search was followed by a backend retry and sourced results. This was a protocol/audio-output test using a silent synthetic microphone, not human speech recognition or audible acceptance.

Hosted verification and final build evidence are recorded in `docs/live-voice-evidence.json` and the conversation log. Human microphone, natural interruptions and listening quality still need the existing [pilot test script](current-pilot-test-script.md).

Official references checked November 27:

- [GPT-Live getting started](https://developers.openai.com/api/docs/guides/live)
- [WebRTC connection](https://developers.openai.com/api/docs/guides/voice-webrtc?api=live)
- [Delegation and tools](https://developers.openai.com/api/docs/guides/live-delegation)
- [Session lifecycle and captions](https://developers.openai.com/api/docs/guides/live-conversations)
- [Realtime migration](https://developers.openai.com/api/docs/guides/live-migration)
