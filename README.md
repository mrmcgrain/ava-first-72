# Ava Connect · Ava 72 v0.1

Independent browser-voice test. Ava speaks with the caller and delegates lookup to Luna. The live catalog now stores the full downloaded 211 Arizona workbook and enables only meal-related call-first listings. Fictional fixtures remain available for isolated tests. The existing receptionist project is a read-only architectural reference.

This increment ends at the first guest lookup slice. Optional walking and Valley Metro bus routing is implemented for the real gated catalog. It requires a private OpenTripPlanner service and explicit transit configuration. It compares estimated arrival with a caller-confirmed intake deadline; unknown intake times stay unknown. Combined itineraries, saved plans, accounts, phone lines, SMS and live 211 transfer remain unavailable. The data model and service boundaries support later increments. This is not the complete PRD v0.1 exit gate or a real-world referral service.

## Use the private VPS test

Open [Ava Connect](https://receptionist.nullcorp.dev/ava-first-72/) and sign in using the testing details in `.local/testing-access.txt`. Allow your browser to use the microphone, then click **Start microphone**. HTTPS supports microphone access from your phone or another computer. Use fictional callers and needs.

The [private GitHub repository](https://github.com/mrmcgrain/ava-first-72) runs checks and deploys successful `main` builds to the separate VPS service. See the [deployment runbook](docs/deployment.md) for the workflow, login recovery, service commands and rollback.

## Run locally

Requires Node 22.12+ and npm. Node 26.13.1 and npm 11.20.0 were used here.

```bash
cd /mnt/dev/23/ava-first-72
npm ci
npm run build
OPENAI_API_KEY_FILE='/mnt/dev/23/AI_Receptionist/ai-receptionist/.env' npm start
```

Open [Ava on localhost](http://localhost:3072). The user authorized reuse of the existing key. `OPENAI_API_KEY_FILE` reads only that variable at startup, without modifying or copying the external file or importing its other settings. An existing `OPENAI_API_KEY` in the process environment takes precedence. Keep the key out of browser/Vite variables, command arguments, source control and logs. No `.env` file containing a credential was created in this project.

Microphone permission requires localhost or HTTPS. Click **Start microphone**, use an invented caller, and end the conversation with the same button. The app clears the temporary transcript and findings on end. Text chats have a five-minute limit. Voice calls have provider and response limits. OpenAI processes audio and context in the cloud; usage is billable. App guest mode does not establish the provider's retention policy.

For a silent walkthrough on a build with text chat, open **Conversation → Text chat**, type a message, and select **Send** or press Enter. Ava replies in writing and Luna's sourced results appear beside the chat. Follow-up questions stay in the same temporary guest session. **End chat** clears the transcript and findings. Text chat uses the existing server credential and backend model, plus the same resource gates and optional transit planner. Messages and tool context go to OpenAI. No browser microphone permission is required.

Suggested test caller:

> I need a meal today. I'm 35, near Civic Space Park. I have no car or photo ID, and I can walk about twenty minutes.

With `CATALOG_BACKEND=211-postgres`, Ava searches only enabled meal listings and attributes facts to the downloaded 211 source. Current hours, eligibility, availability and travel need confirmation. Other categories and the staged meeting data remain gated. Real searches use current time. With the default fictional fixture backend, provider details are invented and the November 20 scenario clock still applies. See [catalog import and gate operations](docs/catalog-import.md).

For development, run `AVA_DEV_ORIGIN=http://localhost:5172 npm run dev` with the same authorized credential configuration, and run `npm run web:dev` in another terminal. Use `http://localhost:5172`. Keep the default built app on port 3072 for the review session.

## Private debug history

Set `AVA_DEBUG_HISTORY_PATH` to enable capture. Open **Admin dashboard** on the Ava page or go directly to `/admin` under the app base path. The dashboard loads with the existing Hub owner sign-in; there is no separate debug token. Pick a conversation to read its transcript. **Refresh transcript** loads new turns from an active call.

On the hosted site, keep the owner-only Hub Access rules for `/ava-first-72/admin` and `/ava-first-72/api/admin` enabled with no guest grants. The parent Ava rule still admits pilot guests, so both narrower rules are required. The app listens only on `127.0.0.1`; do not expose its port to the network. Local shell users who can connect to the loopback port can call the history API directly. The former `AVA_DEBUG_ADMIN_TOKEN` setting is ignored by this release and can be removed from the private VPS environment at the next administrator configuration update.

The dashboard lists incoming OpenAI SIP and Twilio calls, browser voice sessions and text chats captured after activation. It stores transcripts and call metadata in a separate SQLite file. It does not record audio, import past calls or expire saved rows automatically. Phone greetings disclose transcript saving during debug.

Use an ignored private location such as an absolute path under `.local` for local tests. On the VPS, create an owner-only `/var/lib/ava-first-72-debug` directory owned by the Ava service account. Allow writes to that directory in the systemd service drop-in, set the history path there and restart the service. To stop capture and disable the dashboard, remove `AVA_DEBUG_HISTORY_PATH` and restart. The SQLite file persists until explicitly removed.

## Validate

```bash
cd /mnt/dev/23/ava-first-72
npm test
npm run check
npm run build
npm run db:validate
npm run db:generate
npm audit
```

Tests mock OpenAI by default and do not make billable model calls. The optional PostgreSQL integration is explicitly skipped unless `AVA_TEST_DATABASE_URL` is provided. See [validation evidence](docs/validation.md) for what was actually executed, live-test limits and the open human audible check.

## Optional catalog database

The default JSON catalog is read-only and needs no database. PostgreSQL is for resource records only, not guest conversation persistence. To exercise the adapter, explicitly provide a separate database named `ava_first_72` or `ava_first_72_<suffix>`. Never use the receptionist database.

```bash
cd /mnt/dev/23/ava-first-72
npm run db:generate
# Set DATABASE_URL in your process environment for the separate Ava database.
npm run db:push
npm run db:seed
CATALOG_BACKEND=postgres npm start
# Set AVA_TEST_DATABASE_URL to the isolated seeded database before npm test.
```

`db:push` is a local development operation, not a production migration strategy. Seed writes only authored fictional records. The adapter validates metadata and source payloads before serving them.

## Knowledge and scope

Open the **Knowledge & scope** tab, or use [the local knowledge view](http://localhost:3072/#knowledge). It shows the current instance's enabled provider records, service gates, staged meeting summaries, source freshness and feature limits. Search and expand enabled listings to inspect the source facts Ava can retrieve. Status refreshes from the database; it does not enable services or change records. See the [knowledge dashboard guide](docs/features/knowledge-scope.md).

## Read the implementation

- [Architecture and future contracts](docs/architecture.md)
- [Read-only source reuse audit](docs/source-reuse-audit.md)
- [Browser voice and Luna runtime guide](docs/features/browser-voice-luna.md)
- [Validation and milestone status](docs/validation.md)
- [Input hashes](docs/input-manifest.json)
- [Current project state](logs/project-state.md)
- [Exact project transcript](logs/prompt-log.md)

Remote testing uses a separate service and a dedicated Nginx path. The receptionist application source remains unchanged.

## Valley Metro journeys

See [transit setup, behavior and verification](docs/transit-planning.md). Enable only after the private graph and loopback engine are installed. Existing resource search and contact gates are retained. A route does not establish eligibility, an assigned reporting office, admission or service availability. The [sanitized real-route check](docs/transit-validation-evidence.json) used public locations and a mocked voice provider; it was not a human microphone test.
