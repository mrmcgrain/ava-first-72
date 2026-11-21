# Public UA, probation and parole contacts

The user confirmed Averhealth and Phoenix/Maricopa County, then explicitly enabled public contact lookup on November 21, 2026. These contacts are a separate source from the lossless 211 workbook. Meals remains the only enabled 211 service category. Other 211 categories and recovery meetings remain gated.

`catalog/public-contacts.json` contains 17 public contacts: three Averhealth testing sites, ten Maricopa County adult probation locations and department assistance, two ADCRR community-reentry offices and division assistance. Fifteen records have physical addresses; the two general department contacts deliberately have no reporting address. Mailing addresses are separate fields.

The current enabled total is 16 contacts, plus 127 meal listings, for 143 available listings. The Mesa ADCRR office remains on review hold because official sources disagree on its direct phone number. Its record is visible in the dashboard review section but absent from Luna results and the enabled-listing browser, including name and ID searches. Community Reentry assistance remains available to help confirm the correct contact.

## Source checks and limits

- [Averhealth locations](https://averhealth.com/locations/) lists Mesa/Country Club, Phoenix Central and Phoenix West. Its testing-hours qualifier is retained. Directory hours do not establish a caller's assigned test day, frequency, location or requirements.
- [County court locations](https://superiorcourt.maricopa.gov/court-locations/) identifies the ten adult probation buildings. Each record cites its individual location page for address and published building hours. West Court publishes a fifth-floor reception number; Western Regional publishes a standard-probation number. Other site records explicitly label the [department main line](https://superiorcourt.maricopa.gov/about/contact/) as a main line, not a direct office number.
- The department contact page and [probation reporting FAQ](https://superiorcourt.maricopa.gov/departments/probation-offices/adult-probation/resources-for-individuals-on-probation/) list different general numbers in different contexts. Both retain their source and purpose; neither is labeled an assigned officer's phone. The PO Box is mail only.
- [ADCRR Community Reentry](https://corrections.az.gov/office-deputy-directors/deputy-director-oddo/assessment-reentry-and-community-supervision) publishes general assistance. Its [2025 EOP directory](https://corrections.az.gov/sites/default/files/documents/policies/2025%20EOP%20Final.pdf) supplies Phoenix and Mesa office addresses and direct numbers. The document year is explicit. Mesa's number differs in the [Arizona agency directory](https://az.gov/government/agency-directory/corrections-rehabilitation-reentry-department), so this office is held for confirmation. These state sources were retrieved through the public search index because direct fetching returned HTTP 403. The records say so.

Sources were checked November 21. No office was called, and no assignment, opening, appointment, walk-in policy, UA requirement, fee, test frequency or legal compliance was verified. Federal and juvenile supervision are outside this directory. No private officer contacts, caller case records, DOC numbers or birth dates are stored. A caller's own supervising agency and testing notices determine their instructions.

## Storage and gates

`luna_contacts.records`, `manifest` and `gates` live in Ava's existing isolated PostgreSQL catalog. The importer validates the entire batch before writing, upserts stable IDs and compares all stored records before commit. Unexpected extra records cause rollback rather than silent removal. Imports never activate gates and preserve existing gate choices. Review status is source data; an unresolved review excludes a record even when its category is enabled.

Three administrator-controlled gates exist: `ua-testing`, `adult-probation`, `state-parole`. The runtime receives SELECT on owner-executed `luna211.public_contacts_preview` and `public_contact_gates` views, not raw contact tables or gate writes. No HTTP or model write operation exists.

Use the catalog administrator's `DATABASE_URL` for an isolated `ava_first_72_<suffix>` database. Keep credentials outside commands recorded in Git and outside logs.

```bash
cd /mnt/dev/23/ava-first-72
npm run catalog:import-contacts
npm run catalog:contact-gate -- ua-testing on
npm run catalog:contact-gate -- adult-probation on
npm run catalog:contact-gate -- state-parole on
```

Set a gate to `off` to withdraw that category immediately. Luna and the knowledge endpoints read current flags on each request. Restart only to refresh the health endpoint's startup summary. Local and hosted databases remain separate copies; run imports/approved gate commands on each. There is no scheduled refresh or database replication.

## Lookup and dashboard

`contactAccess` is shared by Luna and the enabled-listing browser. `luna_search_resources` can retrieve public contacts by category, named office or record ID. Combined requests retain 211 versus official-source attribution and share a maximum of five returned records. City text is a ranking/filter input, never an office assignment or calculated distance. Unknown assignments use department assistance and a clarification. Ambiguous PO/probation/parole requests ask which jurisdiction before presenting a physical office. Review-held phones are excluded entirely.

The Knowledge & scope tab shows 143 available listings, the original 712 stored 211 records, 2,955 staged meeting schedules, and all twelve category gates. The public-contact review section has source links, phone purpose, physical versus mailing addresses, published hours, per-record access state and the Mesa conflict. `GET /api/knowledge/contacts` supports bounded `q` and a known `group`; it is an operator review endpoint and includes held records. `/api/knowledge/resources` returns only enabled, non-held entries. Both retain the existing origin checks and private hosted login.

Validation covers gate-off access, review holds, direct names/IDs, source attribution, main-line labels, assignment ambiguity, unsupported jurisdictions, mixed requests, mocked guest tool continuation, idempotent database import, preserved gate settings and runtime restrictions. Browser checks exercise search/type filters, details, held-record disclosure, empty results and desktop/mobile layout. No paid OpenAI voice request is needed for these checks; human audible acceptance remains separate.
