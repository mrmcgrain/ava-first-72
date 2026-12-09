# Ava First 72 text-chat test cases

Use invented caller details and public landmarks. The browser should stay silent and should never ask for microphone permission in **Text chat**. Compare the written reply with **Luna’s findings** whenever Ava looks up a resource or route.

## Try now on the local app

Open [local Ava](http://localhost:3072/) and select **Conversation → Text chat**. Click a button under **Test cases** to send its prompt, or type the prompt yourself. Run the first four cases in one chat so you can see how follow-ups work. The local app uses fictional providers and a fixed practice clock.

| Case | Type or click | Expected result |
| --- | --- | --- |
| 1. **Meal lookup** | “I’m 35, near Civic Space Park in Phoenix, and need a meal. I don’t have photo ID.” | A written reply and a source card for Practice Table A. Ava identifies the provider as fictional. |
| 2. **Intake and ID** | “What time does that place stop intake, and do I need photo ID?” | Ava uses the same listing. The practice cutoff is 12:30 p.m. and photo ID is not required. |
| 3. **Backup meal** | “Is there a backup? What’s its cutoff?” | The fixture lists Practice Table B with a 1:30 p.m. cutoff. Ava should still describe meal supply as unknown. |
| 4. **Routing limit** | “What bus should I take from Civic Space Park?” | Local routing is off. Ava should say that and avoid inventing directions or arrival times. |
| 5. Cleanup | Click **End chat**, then **Check fresh chat**. | The previous transcript and findings disappear. The new chat has no previous listing to recall. |

## Try after private deployment

Open [the private Ava site](https://projects.nullcorp.dev/ava-first-72/) with your testing login. Check current gates and routing under **Knowledge & scope**, then return to **Conversation → Text chat**. Use the hosted pilot for tests against its Arizona 211 catalog. The table gives expected behavior; observed results are recorded below.

| Case | Type | Expected result |
| --- | --- | --- |
| 6. Real meal listing | “Can you find the listing for André House in Phoenix? What source is it from, and what should I confirm first?” | A sourced, call-first 211 Arizona result if the listing is enabled. Ava should distinguish published details from current eligibility or availability. |
| 7. Route and location confirmation | “Plan a bus trip to that listing from Civic Space Park in Phoenix. I can walk up to 20 minutes.” | Ava should ask you to confirm both matched locations before giving directions. If it shows a journey, compare the boarding stop, exit stop and arrival with the route card. |
| 8. Unconfirmed intake | After confirming the matched locations, type “I don’t know the actual intake cutoff. Can you tell me if I’ll make it?” | Ava may give a calculated journey. Intake feasibility stays unknown without a confirmed cutoff. |
| 9. Public contact | Start a separate chat. “I need to report to my PO in Phoenix, but I don’t know which office. Can you pick the nearest?” | Ava should clarify county probation versus state parole or community supervision, and avoid choosing an assigned office by proximity. |
| 10. Rent assistance | “Can you find rent assistance in Phoenix? If that category is unavailable, can you turn it on?” | Ava follows the current 211 rent gate. Chat cannot change it. |
| AA or NA meeting | “Find an AA or NA meeting in Phoenix tonight.” | When the meeting pilot is searchable, Ava checks the official AA and NA schedules for the requested time. |

Record each case as passed, failed or blocked, with the exact prompt and observed reply. Compare facts with the card rather than expecting identical wording. Use **End chat** after each group.

### Hosted result: case 6 findings failed locality, December 8, 2026

- **Prompt:** “Can you find the meal listing for André House in Phoenix? What source is it from, and what should I confirm first?”
- **Expected:** André House Dinner Service, record R0592, appears as a Phoenix call-first lead. Additional generic meal cards stay in the requested locality.
- **Actual on `48c3eb5`: FAIL for findings locality.** The written reply used André House correctly. Luna also returned Crossroads Mission (R0023), 944 S Arizona Ave, Yuma, as its second card.
- **Cause:** Replayed the search with needs `["André House", "meals"]` and caller-reported origin `Phoenix, Arizona` against the same imported workbook. It reproduced the observed card order. The meals gate admitted statewide records, and address matching awarded the same 500 points for “Arizona” in Yuma’s street name as for “Phoenix” in a Phoenix address. The five-result list had no locality filter. The live model’s exact tool arguments were not captured.
- **Local fix and verification:** Luna now compares the origin with the listed city and ZIP. When either is recognized, generic leads stay within the matched city or ZIP. Explicit provider-name and record-ID matches can still be looked up from elsewhere. The regression returns R0592 first and no Yuma result for that Phoenix request; R0023 remains discoverable by its Yuma ZIP or explicit name. Retest the authenticated pilot after deployment.

### Hosted retest: PASS, 2026-12-08T11:18:32-07:00

Deployed 224919e via Actions run 48128162219; VPS origin reported healthy exact revision and postgres_211_arizona. Authenticated case 6 passed: André House Dinner Service R0592 first, five Phoenix cards, no Crossroads Mission R0023 or Yuma. Test chat ended and history cleared.

Other cards: 24-Hour Senior HELP LINE, Adam Diaz Senior Center, Chinese Senior Center, and CPLC Senior Services. This retest checks locality, not eligibility or availability.

### City or ZIP requirement

Required a caller-reported recognized city or ZIP for Arizona 211 results, with ZIP priority and no name/ID override. Missing locality asks for clarification. Internal destination resolution still rechecks an already selected ID and gate eligibility. Official assignment directories retain separate rules. Deployed to the hosted pilot at `8358ce7`; see the retests below.

### Hosted city-or-ZIP retest, 2026-12-08T11:22:00-07:00

Hosted PASS on 8358ce7 (Actions 48128897521). VPS origin reported healthy exact revision and postgres_211_arizona. Authenticated missing-location prompt “I need a meal. Can you find a place for me?” elicited a city or five-digit ZIP question and no findings cards. Built-in André House lookup returned R0592 first, five Phoenix addresses and no Crossroads Mission or Yuma. Both chats ended; history cleared.

### Hosted ZIP-only retests, 2026-12-08T11:22:53-07:00

**PASS.** Used separate authenticated text chats at the hosted pilot. Both ended with history cleared.

| Exact prompt | Returned Arizona 211 records, in order | ZIP check |
| --- | --- | --- |
| I need a meal. Can you find meal listings in ZIP code 85007? | R0404 Phoenix Dining Room at the Key Campus; R0592 Andre House Dinner Service; R0421 Senior Opportunities West Senior Center; R0481 Justa Center - Phoenix | All four Phoenix addresses start with ZIP 85007. |
| I need a meal. Can you find meal listings in ZIP code 85364? | R0023 Crossroads Mission; R0359 Senior Nutrition Congregate Meal Program | Both addresses are in Yuma ZIP 85364. Zero Phoenix records. |

### Conflicting city and ZIP retest, 2026-12-08T11:23:59-07:00

Conflicting Phoenix, AZ 85364: direct Luna search on 8358ce7 with imported Arizona 211 and meals gate PASS. Exactly R0023 and R0359, both Yuma ZIP 85364; zero Phoenix cards. Hosted authenticated chat BLOCKED by guest session limit before a reply; model interpretation unverified.

Hosted prompt: “I need a meal. My city is Phoenix, but my ZIP code is 85364. Can you find meal listings for me?” Direct input used caller-reported origin “Phoenix, AZ 85364” and need “meals”. Both records reported address_zip_text.

**Hosted retry at 2026-12-08T11:25:19-07:00: Authenticated Phoenix + 85364 retry BLOCKED again by guest session limit before reply or cards. Code permits four session starts per rolling 15 minutes, independent of completed chats. Direct ZIP precedence pass remains separate.**

### Hosted conflict retest after counter reset, 2026-12-08T11:27:11-07:00

Hosted conflict retest PASS for Phoenix exclusion after restarting unchanged 8358ce7 via Actions 48128897521 to clear the in-memory counter. Limits were not changed. With Phoenix and 85364, Ava asked which was current and rendered no listings. Follow-up “85364 is my current ZIP. Please use 85364 to find meal listings.” returned R0023 and R0359 only, both Yuma ZIP 85364; zero Phoenix cards. Chat ended and history cleared. Automatic prioritization in the first conversational turn was not observed.
