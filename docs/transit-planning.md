# Valley Metro journey planning

The real gated catalog has an optional `luna_plan_journey` voice tool. Luna searches the enabled resources first. The journey tool then resolves a selected physical destination and the caller's starting point, asks for confirmation, and calculates walking and bus legs with private OpenTripPlanner 2.10.0.

This feature does not turn an imported listing into a verified referral. Resource eligibility, the correct intake entrance, the caller's assigned office where relevant, provider availability and the actual intake deadline remain separate facts.

## Caller flow

1. Ask for the resource need and use the existing gated Luna search.
2. Select one returned physical resource. For the public-geocoder pilot, obtain a nearby public landmark or intersection and city. Private street-address origins require a private geocoder endpoint. A ZIP or city alone cannot support boarding directions.
3. Call the journey tool with `confirm_locations=false`. Read back both geocoded matches. Where a listing gives separate entrance instructions, obtain the confirmed entrance address or cross streets. The backend checks any alternate entrance is within 750 metres of the selected site's address.
4. After the caller confirms the matched locations, call again with `confirm_locations=true`. The first confirmation lookup cannot be skipped, and a different origin or destination requires confirmation again.
5. Explain one returned leg at a time. Bus legs include number, headsign, boarding/exit stop names and public stop codes where supplied, times and their live or scheduled basis. Walking steps come from the street network. The voice model does not invent legs.
6. If the caller explicitly confirms today's actual intake deadline, pass its Phoenix date and time. The backend compares estimated arrival with that deadline using a ten-minute buffer. Otherwise it returns `unknown` for intake feasibility.

`estimated_before_cutoff` is conditional on the cutoff the caller gave, provider access and current service. `too_tight` leaves under ten minutes. `estimated_after_cutoff` includes arrival exactly at the deadline. Both require another option rather than encouragement to travel. Office closing hours, meal service hours and raw listing text are never automatically treated as intake cutoffs.

The initial real-route check correctly returned an unknown intake assessment. Its separate before/tight/late validation scenarios use explicitly hypothetical test deadlines, not verified provider hours.

## Architecture and safeguards

Browser voice -> capability-scoped tool endpoint -> session resource allowlist -> fresh catalog/gate check -> public Nominatim geocoding -> private OTP GraphQL -> validated itinerary -> deterministic intake comparison.

- Fictional fixtures cannot use real transit directions. The tool is offered only for a real catalog with transit explicitly enabled.
- Destinations must have been returned in the current conversation and must still pass the current gates/review holds. The caller/model supplies no arbitrary destination coordinates or engine URL.
- Unknown, ambiguous, confidential, mailing-only and nonphysical department destinations do not produce directions. Routing never infers an assigned testing, probation or parole office.
- Searches leave now, use America/Phoenix and cover at most two transfers and a two-hour departure search window. Returned journeys over four hours or beyond the total walking tolerance are withheld. No match is a bounded-search result, not proof that no transit service exists.
- The default walking limit is twenty minutes total. The caller can supply a different limit or slower pace. The routing graph does not establish present-day accessibility, construction, shade, safe heat exposure or physical entry.
- The backend checks schedule service dates on every call. An expired schedule disables journey results until refreshed.
- OTP binds only to loopback. Its runtime logging is disabled so caller locations and route queries are not written to an engine history.
- Caller geocoding matches and confirmation state live only in the guest session and clear on end. The UI discloses OpenStreetMap geocoding. Public Nominatim requests are throttled across the app process to no more than one per second. Its [usage policy](https://operations.osmfoundation.org/policies/nominatim/) requires attribution, moderate user-triggered usage, a valid identifying agent, caching and no personal/confidential data. This pilot blocks house-number origin queries before transmission and asks for a public landmark or intersection. Public catalog destination matches can be cached in process memory; caller context still clears on end. Use only one active public-geocoder application instance. The provider can be changed through `AVA_GEOCODER_URL` without a software update; configure a private Nominatim-compatible service for private-address origins or wider use.

## Live updates

The adapter reads the city's public CKAN catalog to resolve current trip-update and alert resource URLs. Credential query values stay in memory and do not enter source, records, browser responses or OTP configuration.

A separate `127.0.0.1:3083` bridge emits GTFS protobuf to OTP. It requires fresh feed headers, drops trip updates without a fresh individual timestamp, and preserves cancellations. OTP uses exact feed/trip IDs, not fuzzy matching. The final itinerary independently checks trip identity, service date and update age. If OTP retained an old snapshot, the adapter requests a scheduled result and labels it accordingly. Canceled trips and fresh no-service or moved-stop alerts are withheld.

An unavailable live feed produces an explicit timetable estimate and warning about missing delays/cancellations. A fresh feed does not establish a live prediction for every leg. Estimates remain conditional.

## Local setup and data

Runtime inputs are ignored under `.local/transit/`; they are not duplicated into the source-research workspace or committed as binary files.

- `otp.jar`: pinned OTP 2.10.0 from Maven Central. Its SHA-512 was verified against the publisher's checksum.
- `valley-metro.gtfs.zip`: city-produced schedule retrieved from MobilityData archive `mdb-147-202611110057`, after the city download returned `SignatureDoesNotMatch`/HTTP 403. The ZIP reports October 26, 2026 through January 24, 2027, 112 routes, 8,101 stop/station rows and feed version `GTFS_v4.5_20260914`.
- `arizona.osm.pbf`: Geofabrik Arizona extract. The published download path is nested under `north-america/us/arizona/arizona-latest.osm.pbf`.
- `graph/`: cropped street data, the GTFS input, private runtime configs, provenance/hashes in `manifest.json`, and the generated 207 MB graph. OTP imported 8,018 stops and generated 88,871 walking transfer edges. Input rows are not a claim of active-service coverage.

Build with Java 25+ and pyosmium 4.3.2. The source script uses complete referenced OSM objects, crops to the GTFS stop bounds with padding, and saves input and graph hashes:

```bash
python scripts/build-transit-graph.py \
  --directory /mnt/dev/23/ava-first-72/.local/transit \
  --java /usr/lib/jvm/java-27-openjdk/bin/java \
  --osmium-python /mnt/dev/23/ava-first-72/.local/transit/python
```

Run OTP on loopback port 3082 with the checked-in router and logging configurations. Enable the application with `AVA_TRANSIT_ENABLED=1`, `AVA_TRANSIT_URL=http://127.0.0.1:3082` and `AVA_TRANSIT_DATA_DIR` pointing to the graph directory. Keep the existing authorized OpenAI and database settings. Fixture mode refuses this flag. The local graph was built with Java 27; the service definition uses a separately installed Java 25+ runtime.

The regular source deployment does not carry graph binaries or install a JVM. `deploy/transit/ava-first-72-transit.service` is a prepared isolated VPS unit, limited to 3 GB and 150% CPU. Installing it and its assets is a separate administrator deployment step. No new public port or receptionist service/database integration is needed.

Refresh inputs and rebuild before the schedule expires or when the schedule changes. Preserve the actual archive URL and checksums in the manifest when replacing inputs. When replacing the schedule, pass the corresponding public `--schedule-archive-url` so provenance stays accurate. No automatic refresh or local boot service has been scheduled.

## Verification and remaining acceptance

- Automated suite, including the isolated PostgreSQL integrations, passes. Transit tests cover margins, Phoenix dates, walking limits, ambiguous origins, confirmation, gate changes, special entrances, stale/missing updates, cancellations, moved stops and safe engine failures.
- An actual database-backed session tool relay produced a real Civic Space Park to André House journey with Route 8, walking legs and live matching GTFS updates. The voice provider was mocked; no billable OpenAI request was made.
- Desktop and 390-pixel browser checks use that real public-location result with mocked voice transport. See [sanitized route and hypothetical cutoff evidence](transit-validation-evidence.json).
- Human microphone/audible acceptance remains pending. A real provider-verified intake deadline was not established by this integration. The hosted/private app must be separately deployed and checked before claiming it has this feature.

Primary references: [OTP setup](https://docs.opentripplanner.org/en/v2.10.0/Basic-Tutorial/), [GTFS-RT updaters](https://docs.opentripplanner.org/en/v2.10.0/GTFS-RT-Config/), [GTFS Schedule](https://gtfs.org/documentation/schedule/reference/), [GTFS Realtime](https://gtfs.org/documentation/realtime/reference/), [Nominatim usage policy](https://operations.osmfoundation.org/policies/nominatim/).
