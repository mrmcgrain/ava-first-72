# Knowledge and scope dashboard

The existing dashboard has a Conversation tab and a read-only Knowledge & scope tab. Open the knowledge view at `/#knowledge`, or `/ava-first-72/#knowledge` on the private VPS. Conversation remains the default and its voice client stays mounted when switching tabs.

## What the view shows

- Distinct stored 211 records, the subset available through current service gates, and staged meeting counts.
- Current enabled services, session limits and the call-first verification boundary.
- Searchable, paginated enabled listings with expandable source descriptions, published hours, eligibility, intake, phone and website. The browser cannot retrieve inactive provider rows, including direct name/ID searches or a disabled gate parameter.
- Every service gate and its stored/available counts. Groups overlap; the meals subset belongs to Food Resources.
- Meeting source summary counts, last successful fetch dates, latest attempt status and rejection counts. No individual meeting schedules, names, addresses or joining links are exposed.
- App-provided conversation context and declared feature scope, including unavailable meeting lookup, routing, combined plans, saved history, SMS, phone/transfer and device location.
- Downloaded source groups, snapshot date, coverage limits and a local/hosted instance label.
- A public-contact review section for Averhealth, county adult probation and Arizona state community supervision, with enabled/held states, phone purpose, source links and dates. Current scope adds 16 enabled official contacts to 127 meal listings. One Mesa office remains on review hold. See [public contacts](../public-contacts.md).

Status is fetched on entry, every 30 seconds while visible, and on Refresh status. The server reads current gates for each request. The search query and open provider details survive status refreshes. Failed reads show an error instead of inventing counts or falling back to staged provider data. Meeting inventory that cannot be read is unknown, not zero.

## Data boundary

`src/knowledge.mjs` builds the overview and resource pages from the configured catalog. `resourceAccess` in `src/resources/211-policy.mjs` is shared with Luna's live search. `src/scope.mjs` supplies the capability declarations used by both health and the dashboard. The health catalog count remains a startup snapshot; the knowledge endpoints read current state.

`GET /api/knowledge` returns gate/source counts, feature scope and meeting summary metadata. `GET /api/knowledge/resources` accepts bounded `q`, `gate`, `offset` and `limit` parameters and returns enabled listings and official contacts only. `GET /api/knowledge/contacts` accepts `q` and `group` for operator review of all public contacts, including review holds. `contactAccess` is shared with Luna and excludes held records from enabled browsing. All endpoints retain the existing host/origin guards and private VPS login, have no model/capability write tools, and send no-store responses. No credentials, connection strings, guest conversations or raw voice instructions are returned.

The PostgreSQL `luna211.meeting_inventory` view aggregates the underlying disabled meeting tables. The catalog owner defines it; the runtime role receives SELECT on that view only. The view contains source keys/names, counts, validation status and timestamps. It contains no meeting identities, venue/contact facts, weekly schedules or join URLs. Runtime access to `luna_meetings` remains denied. Updating or creating this view does not enable a gate or modify imported rows.

After upgrading an existing database, install only the aggregate view using the catalog administrator environment:

```bash
cd /mnt/dev/23/ava-first-72
npm run catalog:knowledge-setup
```

The `DATABASE_URL` must target the isolated Ava catalog. Credentials stay outside source and records. Future meeting imports install/update the view transactionally. The 211 and meeting importers share an advisory lock for schema changes so parallel validation cannot race schema creation. A new install through the existing catalog setup also grants read access to the view.

## Implementation and validation

Frontend: `web/src/KnowledgeScope.jsx`, `App.jsx` and scoped additions in `styles.css`. The view follows the established green/cream palette, native expandable records and keyboard-operable tabs. It adds no dependency and opens no voice session while browsing.

Backend: `src/knowledge.mjs`, `src/scope.mjs`, `src/resources/knowledge-inventory.{mjs,sql}` and `install-knowledge.mjs`, with small app/server/catalog integrations.

Tests cover enabled/stored separation, direct ID/name and disabled-category blocking, pagination/input bounds, dynamic gates, failure handling, fixture labeling, HTTP origin/write protection, omitted secrets, and a real PostgreSQL view-only role that can read summary counts while raw meeting records are denied. Existing voice and catalog tests remain in the suite. Browser checks cover search, details, pagination, refresh, keyboard navigation, mobile wrapping and unchanged conversation access. No paid OpenAI call is needed for these checks.
