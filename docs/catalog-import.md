# Gated resource catalogs

The November 21 user request authorizes importing the entire downloaded 211 workbook and a meals-first rollout. Storing a listing does not enable it. Luna enforces the gates on the server before returning any provider records, including name or record-ID lookups.

The later November 21 request separately enables official Averhealth, county adult probation and Arizona state community-supervision public contacts. This adds 16 enabled contacts and one held record in a separate schema, without activating other 211 categories or meetings. See [the public-contact runbook](public-contacts.md).

## 211 Arizona

The source is `/mnt/dev/23/nextChapter/output/ava-211-arizona-resources.xlsx`, downloaded November 18. SHA-256 `44d2c5c05b96d0a0b4909ea97d88f1bc0c6b9a24bd773a5cfd33367012dd4f57` identifies the unchanged workbook.

The import preserves all 712 unique records, 896 originating source rows, eight exports, 11 topic cards, 54 subtopic links and nine topic/export crosswalks. Every resource cell, including nulls, descriptions, eligibility, intake, address, hours, phone, website, email and original review label is retained. Exact resource-to-subtopic membership was not supplied and is not invented.

`catalog/211-arizona.json` is the reproducible interchange snapshot. `scripts/extract-211-workbook.py` reads cells and hyperlink targets with openpyxl. Conversion needs Python/openpyxl; production lookup does not. The importer validates all references and source counts before a transaction, upserts stable IDs and then compares the complete stored snapshot with the input before commit. Unexpected extra or missing rows cause rollback. This initial importer deliberately does not delete stale rows on a future smaller export; reconciliation requires a separate decision.

Tables live in the isolated catalog database's `luna211` schema. The existing optional fictional Prisma tables remain independent in `public`. No receptionist database is used.

There are nine explicit service gates. Only `meals` is enabled. Its 127 candidate listings belong to the Food Resources export and explicitly mention a meal, breakfast, lunch, dinner or soup kitchen in the provider name/description. This classification defines search scope, not provider verification. General food-bank, groceries and delivery requests remain gated. A generic food request searches the meal subset. Other export groups remain stored and disabled. Mixed-service providers may only be discussed for their enabled service scope.

Luna returns at most five listings per search, with full source-row provenance. Ranking uses category/keywords and matching address text. It does not calculate distance, infer service areas, parse text into an open-now assertion or certify eligibility. Imported listings have `fictional=false`, `review_status=imported_unverified`, `primary=null`, `backup=null` and a separate `call_first` option when a phone is supplied. Ava and the browser clearly describe real, dated call-first listings. The fixed November 20 clock is retained only for fictional fixtures; real search returns a current timestamp.

These eight downloaded guides are not a copy of the entire live 211 directory. Freshness, provider capacity, feed access and reuse terms remain unverified. No recurring download is scheduled.

## Recovery meeting ingestion

The existing implementation is `/mnt/dev/23/nextChapter/NextChapterAssignments/ReEntryApp/meetAggergator`. Its `apps/api/src/sources/registry.ts`, feed adapters, shared meeting schema and timezone resolver are reused read-only. The new fetch command imports these modules rather than inventing another scraper. Their file hashes are recorded in `catalog/meetings.json`.

The current fresh Arizona batch contains 2,955 valid weekly schedule records:

| Existing feed | Staged rows | Result |
| --- | ---: | --- |
| Phoenix/Salt River AA | 1,891 | Partial; two invalid schedules rejected |
| Tucson AA | 519 | Success |
| Arizona NA | 472 | Success |
| Arizona CMA | 73 | Success |
| Arizona MA | 0 | Official directory/feed returned HTTP 403; no bypass attempted |

All broad meeting staging gates in the `luna_meetings` schema remain disabled and the runtime role has no access to that schema. The metro Phoenix private browser pilot below uses a separate read-only release snapshot. Recovery Dharma is an additional program in the source registry and is outside this initial 12-step batch. CA, Al-Anon and other unconnected fellowships are coverage gaps. These rows are source schedule records, not a count of unique groups or complete Arizona/national coverage.

Each meeting retains source key plus source meeting ID, fellowship, weekly day/time, explicit IANA timezone, venue/address, format, source tags, provider update date, fetch time and timezone assumption/resolution notes. Missing timezones use the existing resolver and retain its footnote. Online notes/raw contact fields are omitted; credential-bearing join parameters and ambiguous passcode-bearing URLs are stripped or omitted. No meeting passwords are stored in this catalog.

The importer upserts `(source_key, source_meeting_id)` transactionally, preserves operator-controlled enable flags, and never removes prior meetings on a failed/empty/partial refresh. Failed-source attempts are recorded separately from successful source snapshots. A missing row is not automatically proof of closure. Cross-source possible duplicates remain distinct with provenance until reviewed.

Recommended ongoing flow: official feeds -> existing adapters/validation -> normalized batch -> staging tables -> review/freshness checks -> explicit fellowship/region gate -> Luna. A future scheduled refresh should run outside calls, track per-source status and stale data, and preserve the last successful batch. It should never make a caller wait for a fresh scrape. Scheduling, stale-record policy, CA/Al-Anon adapters and meeting search are not implemented by this import. Source redistribution approvals still need review before public use.

## Commands

Set `DATABASE_URL` in the process environment for a dedicated database named `ava_first_72` or `ava_first_72_<suffix>`. Keep credentials outside Git and documentation.

```bash
cd /mnt/dev/23/ava-first-72
# Offline workbook conversion, Python with openpyxl:
python scripts/extract-211-workbook.py /mnt/dev/23/nextChapter/output/ava-211-arizona-resources.xlsx
npm run catalog:import-211
npm run catalog:gate -- meals on
# Node 24+ and the existing meeting project's dependencies are required to fetch:
npm run catalog:fetch-meetings
# Fetch exit 2 records per-source failures; inspect the batch before importing.
npm run catalog:import-meetings
CATALOG_BACKEND=211-postgres npm start
```

Importing never enables another service. Gates are operator commands and are not exposed as HTTP or model tools. The default fixture mode remains available for repeatable synthetic tests. The production runtime uses the read-only `ava_luna` database role; imports and gate changes use a separate administrator credential.

## Emergency shelter pilot

The private Projects release opens the reviewed shelter pilot on existing 211
databases that have no explicit shelter switch yet. Per-channel overrides still
apply. Set `AVA_SHELTER_PILOT=0` to disable this release default. A catalog
import registers a persistent switch. Once registered, the database setting
takes precedence over the release default and the operator can set it with
`npm run catalog:gate -- shelter on` or `off`. The shelter switch covers the two provider-reviewed Phoenix
and Mesa entries in `catalog/211-shelter-reviewed.json`. Current bed availability
is unknown. Confirm the program’s intake process before traveling.

## VPS operation

The dedicated `ava-first-72-catalog` PostgreSQL 17 container uses its own persistent Docker volume and binds only `127.0.0.1:55472`. It restarts with Docker. Credentials are root-only under `/etc/ava-first-72/`; they never enter releases, GitHub or records. `deploy/catalog-db.py <installed-full-SHA> --activate-meals` provisions only this container/database, takes a pre-import dump under `/var/backups/ava-first-72`, imports as the unprivileged Ava user, grants read-only access to `luna211`, activates meals, and verifies health. A failed catalog activation restores the former runtime environment.

Current gate counts appear in authenticated `/api/health`. The backend re-reads gates for each lookup; the health/UI count is a startup snapshot, so restart Ava after an operator gate change to refresh that display. For rollback to a release predating 211 support, first restore the saved pre-211 runtime environment or select `CATALOG_BACKEND=fixture`, then activate that older release. Database data and backups are independent of application releases.


## Private metro Phoenix AA and NA search

The **Refresh private Phoenix meetings** GitHub workflow runs daily at 3:23 a.m. Arizona time. It uses the existing adapters from a pinned aggregator revision, validates both official feeds, and publishes only the snapshot before dispatching the normal checked private deployment. A manual run of the same workflow follows the same path. For local work, run `npm run catalog:fetch-meetings -- --phoenix-pilot` with Node 24+ and access to the meeting aggregator.

A failed, empty or malformed source, a source with more than 5% rejected rows, or a drop of more than 20% in either in-scope feed leaves the prior snapshot intact. A small number of invalid rows can still be excluded from an otherwise healthy refresh. If the GitHub push loses a race with another commit, the workflow fails without replacing that commit. Failed deployments leave the previous release active through the existing rollback path.

The release reads `catalog/phoenix-meetings.json` only with the real 211 backend and the configured private Projects origin. Browser voice, text and inbound GPT-Live SIP calls share the gate. The legacy Twilio Voice path and broader meeting staging tables stay outside the pilot. Set `AVA_PHOENIX_MEETINGS=0` and restart to close the pilot without changing the release. The scope dashboard and health endpoint report whether fresh listings are available.

Search returns up to two upcoming listings with physical addresses. AA uses the supported metro Phoenix cities. NA also includes the Phoenix, East Valley and West Valley service areas named by the official metro directory, including East Valley venues in Apache Junction and Payson. The NA importer retains only the public service-area ID from the raw metadata. Valley Metro route coverage is checked separately. It matches the supplied city or ZIP and does not estimate proximity. Today, tonight from 5 p.m., and tomorrow use Phoenix time. If a source snapshot is older than seven days, its listings are suppressed and the official directory remains available as a fallback.

For bus directions, the selected meeting has to come from the same guest session. Ava asks for a public origin and confirms both map matches first. The route leaves now and compares estimated arrival with the published meeting start using the ten-minute planning buffer. The directory remains the place to confirm the current meeting schedule and entrance.

## Dashboard category switches

The private dashboard uses separate overrides for browser Voice/Text and inbound
GPT-Live SIP. The initial setting for each category comes from the existing
catalog configuration. Overrides apply to new lookups and destination validation
in existing sessions. They cannot add meeting feeds or bypass stale data and
record-level eligibility rules.

The VPS administrator provisions the feature. Generate a random administrator
key with `openssl rand -hex 32` and save it in a password manager. Compute its
SHA-256 hash without a trailing newline and set
`AVA_GATE_ADMIN_KEY_SHA256` to the 64-character lowercase hash in
`/etc/ava-first-72/runtime.env`. Only the hash belongs in the environment file.

Add the following systemd drop-in with `sudo systemctl edit ava-first-72`:

```ini
[Service]
StateDirectory=ava-first-72
StateDirectoryMode=0700
```

Run `sudo systemctl daemon-reload` and `sudo systemctl restart ava-first-72`.
Sign in to the private dashboard, open **Knowledge & scope**, and enter the
administrator key in **Access by channel**. Switch changes are saved immediately
in `/var/lib/ava-first-72/channel-gates.json`. Back up this state with the app's
operator records. Keep the private HTTPS authentication and the signed SIP
webhook in place.
