import test from 'node:test';
import assert from 'node:assert/strict';
import gtfs from 'gtfs-realtime-bindings';
import { journeyRequestSchema } from '../src/routing/contracts.mjs';
import { createTransitFeeds, startTransitFeedBridge } from '../src/routing/feeds.mjs';
import { createGeocoder } from '../src/routing/geocode.mjs';
import { assessIntake, createJourneyPlanner, normalizeItinerary } from '../src/routing/journey.mjs';
import { createSessionService } from '../src/voice/sessions.mjs';
import { sessionConfig } from '../src/voice/realtime.mjs';
import { createLuna } from '../src/luna/search.mjs';
import { read211File } from '../src/resources/211-postgres.mjs';
import { gateDefinitions, gateAssignments } from '../src/resources/211-policy.mjs';

const at = Date.parse('2026-11-21T17:00:00-07:00');
const minute = 60_000;
const cutoff = (time) => ({ local_date:'2026-11-21', local_time:time, confirmed_by_caller:true });
const manifest = { feed_start_date:'20261026',feed_end_date:'20270124',feed_version:'test',bounds:[-113,32,-111,34],attribution:['Valley Metro','OpenStreetMap'],schedule_source:'https://www.phoenixopendata.com/dataset/valley-metro-bus-schedule' };
const point = (name, code) => ({ name,lat:33.45,lon:-112.07,...(code ? {stop:{gtfsId:`VM:${code}`,code,name}} : {}) });
function itinerary() {
  return { startTime:at,endTime:at+40*minute,walkTime:600,numberOfTransfers:0,legs:[
    { mode:'WALK',startTime:at,endTime:at+5*minute,from:point('Origin'),to:point('Boarding', '100'),steps:[{distance:300,streetName:'Test Street',relativeDirection:'DEPART'}] },
    { mode:'BUS',transitLeg:true,startTime:at+10*minute,endTime:at+35*minute,from:point('Boarding','100'),to:point('Exit','200'),route:{shortName:'7',longName:'Test route'},trip:{gtfsId:'VM:test-trip'},serviceDate:'20261121',headsign:'Test destination',realTime:false },
    { mode:'WALK',startTime:at+35*minute,endTime:at+40*minute,from:point('Exit','200'),to:point('Resource') },
  ] };
}
const request = {resource_id:'R-test',origin:'A specific Phoenix landmark',confirm_locations:false,max_walk_minutes:20};
const context = () => ({allowedResourceIds:new Set(['R-test'])});
const resource = {id:'R-test',name:'Test public listing',address:'100 Test Street, Phoenix, AZ',contact:{phone:'602-555-0100'},source:{kind:'211_arizona_export'}};
const location = {status:'matched',label:'Specific test location, Phoenix, Arizona',lat:33.45,lon:-112.07};
function setup({raw=itinerary(),deadline,feeds={get:async()=>{throw new Error('offline');}},...overrides}={}) {
  const calls=[];
  const planner = createJourneyPlanner({luna:{resolveJourneyDestination:async()=>resource},manifest,engineUrl:'http://127.0.0.1:3082',feeds,now:()=>at,
    geocoder:{locate:async()=>location},fetchImpl:async(url,options)=>{calls.push(JSON.parse(options.body));return Response.json({data:{plan:{itineraries:[raw],routingErrors:[]}}});},...overrides});
  return {planner,calls,args:{...request,...(deadline ? {intake_cutoff:deadline}: {})}};
}

test('intake comparison keeps unknowns, exact cutoffs, ten-minute margin and Phoenix dates distinct',()=>{
  assert.equal(assessIntake(at+40*minute,undefined,at).status,'unknown');
  assert.equal(assessIntake(at+40*minute,cutoff('17:40'),at).status,'estimated_after_cutoff');
  assert.equal(assessIntake(at+40*minute,cutoff('17:49'),at).status,'too_tight');
  const before=assessIntake(at+40*minute,cutoff('17:50'),at);
  assert.equal(before.status,'estimated_before_cutoff');assert.equal(before.margin_minutes,10);assert(before.recommended_for_cutoff);
  assert.equal(assessIntake(at+40*minute,{...cutoff('17:50'),local_date:'2026-11-22'},at).status,'unknown');
  assert.equal(assessIntake(at+8*3600_000,cutoff('23:00'),at).status,'estimated_after_cutoff');
  assert.equal(journeyRequestSchema.safeParse({...request,intake_cutoff:{...cutoff('17:50'),confirmed_by_caller:false}}).success,false);
  assert.equal(journeyRequestSchema.safeParse({...request,destination:'Model invented address'}).success,false);
  assert.equal(journeyRequestSchema.safeParse({...request,origin:{lat:33,lon:-112}}).success,false);
});

test('directions require a searched resource and confirmation of both geocoded endpoints',async()=>{
  const s=setup();const ctx=context();
  assert.equal((await s.planner.plan({...s.args,resource_id:'not-searched'},ctx)).status,'needs_resource');
  // A caller/model cannot skip the first confirmation lookup.
  assert.equal((await s.planner.plan({...s.args,confirm_locations:true},ctx)).status,'needs_confirmation');assert.equal(s.calls.length,0);
  const planned=await s.planner.plan({...s.args,confirm_locations:true},ctx);
  assert.equal(planned.status,'planned');assert.equal(planned.itineraries[0].legs[1].route,'7');
  assert.equal(planned.itineraries[0].intake.status,'unknown');assert.equal(planned.itineraries[0].basis,'scheduled');
  assert(planned.warnings.some((w)=>w.includes('delays and cancellations')));
  assert.equal((await s.planner.plan({...s.args,origin:'A different starting address',confirm_locations:true},ctx)).status,'needs_confirmation');
});

test('Mesa Averhealth uses the provider map pin and returns the mapped walking turns', async () => {
  const site = { ...resource, id: 'averhealth-mesa-country-club', address: '423 N. Country Club Dr. Suite 19, Mesa, AZ 85201' };
  const geocoded = [];
  const raw = itinerary();
  raw.legs[2].steps = [
    { distance: 194.2, streetName: 'sidewalk', bogusName: true, relativeDirection: 'DEPART', absoluteDirection: 'WEST' },
    { distance: 442.61, streetName: 'path', bogusName: true, relativeDirection: 'LEFT', absoluteDirection: 'WEST' },
    { distance: 83.73, streetName: 'parking aisle', bogusName: true, relativeDirection: 'RIGHT', absoluteDirection: 'NORTH' },
  ];
  const { planner, args } = setup({
    raw,

    luna: { resolveJourneyDestination: async () => site },
    geocoder: { locate: async (query, cache, options) => {
      if (options.purpose === 'destination') geocoded.push(query);
      return location;
    } },
  });
  const ctx = { allowedResourceIds: new Set([site.id]) };
  const preview = await planner.plan({ ...args, resource_id: site.id }, ctx);
  assert.equal(preview.status, 'needs_confirmation');
  assert.deepEqual(geocoded, []);
  assert.equal(preview.locations.destination.lat, 33.4230854);
  assert.equal(preview.locations.destination.lon, -111.8393347);
  assert.equal(preview.locations.destination.label, site.address);
  const planned = await planner.plan({ ...args, resource_id: site.id, confirm_locations: true }, ctx);
  assert.equal(planned.status, 'planned');
  assert.deepEqual(planned.itineraries[0].legs.at(-1).steps, [
    { street: 'sidewalk', direction: 'DEPART', heading: 'WEST', distance_meters: 194 },
    { street: 'path', direction: 'LEFT', heading: 'WEST', distance_meters: 443 },
    { street: 'parking aisle', direction: 'RIGHT', heading: 'NORTH', distance_meters: 84 },
  ]);
});

test('journey assessment changes with cutoff and enforces current walking constraints',async()=>{
  for(const [deadline,status] of [['18:00','estimated_before_cutoff'],['17:45','too_tight'],['17:35','estimated_after_cutoff']]){
    const s=setup({deadline:cutoff(deadline)});const ctx=context();await s.planner.plan(s.args,ctx);
    const r=await s.planner.plan({...s.args,confirm_locations:true,walking_pace:'slow'},ctx);
    assert.equal(r.itineraries[0].intake.status,status);assert.equal(s.calls[0].variables.speed,.8);
    assert.equal(s.calls[0].variables.scheduled,true);
  }
  const s=setup();const ctx=context();await s.planner.plan(s.args,ctx);
  assert.equal((await s.planner.plan({...s.args,confirm_locations:true,max_walk_minutes:5},ctx)).status,'no_route');
});

test('invalid, expired, ambiguous, confidential or newly gated data never produces invented directions',async()=>{
  for(const overrides of [
    {manifest:{...manifest,feed_end_date:'20261120'}},
    {luna:{resolveJourneyDestination:async()=>null}},
    {luna:{resolveJourneyDestination:async()=>({...resource,address:'PO Box 123, Phoenix'})}},
    {luna:{resolveJourneyDestination:async()=>({...resource,address:'Confidential location'})}},
    {geocoder:{locate:async()=>({status:'needs_clarification',reason:'Which place?'})}},
    {fetchImpl:async()=>Response.json({errors:[{message:'private engine detail'}]})},
  ]){
    const s=setup(overrides);const ctx=context();const first=await s.planner.plan(s.args,ctx);
    const r=first.status==='needs_confirmation' ? await s.planner.plan({...s.args,confirm_locations:true},ctx) : first;
    assert(['unavailable','needs_clarification'].includes(r.status));assert.deepEqual(r.itineraries,[]);assert(!JSON.stringify(r).includes('private engine detail'));
  }
});

test('stale realtime legs trigger a fresh scheduled query instead of using old predictions',async()=>{
  const old=itinerary();old.legs[1].realTime=true;
  const calls=[];
  const s=setup({feeds:{get:async()=>({freshTrips:new Set(),canceledTrips:new Set(),tripTimestamps:new Map()})},fetchImpl:async(u,o)=>{const q=JSON.parse(o.body);calls.push(q);return Response.json({data:{plan:{itineraries:[q.variables.scheduled ? itinerary() : old]}}});}});
  const ctx=context();await s.planner.plan(s.args,ctx);
  const r=await s.planner.plan({...s.args,confirm_locations:true},ctx);
  assert.equal(calls.length,2);assert(calls[1].variables.scheduled);assert.equal(r.itineraries[0].basis,'scheduled');
});

test('a listing with a separate entrance requires that entrance and rejects distant office substitution',async()=>{
  const s=setup({luna:{resolveJourneyDestination:async()=>({...resource,intake_text:'Enter through the welcome center at the next cross streets.'})}});
  assert.equal((await s.planner.plan(s.args,context())).status,'needs_clarification');assert.equal(s.calls.length,0);
  const confirmed={...s.args,destination_entrance:'Specific entrance near the selected site'};
  const ctx=context();assert.equal((await s.planner.plan(confirmed,ctx)).status,'needs_confirmation');
  assert.equal((await s.planner.plan({...confirmed,confirm_locations:true},ctx)).status,'planned');
  const far=setup({geocoder:{locate:async(text)=>text.startsWith('Distant') ? {...location,lat:33.55} : location}});
  assert.equal((await far.planner.plan({...far.args,destination_entrance:'Distant different office'},context())).status,'needs_clarification');
});

test('unverified scheduled fallback, canceled trips, moved stops and malformed legs are withheld',async()=>{
  const old=itinerary();old.legs[1].realTime=true;
  const s=setup({raw:old});const ctx=context();await s.planner.plan(s.args,ctx);
  assert.equal((await s.planner.plan({...s.args,confirm_locations:true},ctx)).status,'unavailable');
  const options={departAt:at,maxWalkMinutes:20,bounds:manifest.bounds,alertsFresh:true,cutoff:undefined};
  const canceled={freshTrips:new Set(),tripTimestamps:new Map(),canceledTrips:new Set(['test-trip|20261121|'])};
  assert.equal(normalizeItinerary(itinerary(),{...options,updates:canceled}),null);
  for(const modify of [r=>{r.legs[1].alerts=[{alertEffect:'STOP_MOVED'}];},r=>{r.legs[0].startTime=at-minute;},r=>{r.legs[1].mode='CAR';},r=>{r.legs[1].to.lon=0;},r=>{delete r.legs[1].route.shortName;}]){
    const r=itinerary();modify(r);assert.equal(normalizeItinerary(r,options),null);
  }
});

test('live basis requires a fresh matching trip and service instance, not only a feed header',()=>{
  const raw=itinerary();raw.legs[1].realTime=true;
  const key='test-trip|20261121|';
  const updates={freshTrips:new Set([key]),tripTimestamps:new Map([[key,at-30_000]]),canceledTrips:new Set()};
  const o={departAt:at,maxWalkMinutes:20,bounds:manifest.bounds,updates,alertsFresh:true};
  assert.equal(normalizeItinerary(raw,o).basis,'live');
  updates.tripTimestamps.set(key,at-100_000);assert.equal(normalizeItinerary(raw,o).basis,'scheduled');
  updates.freshTrips=new Set(['test-trip|20261122|']);assert.equal(normalizeItinerary(raw,o).basis,'scheduled');
});

test('geocoder rejects ZIPs and ambiguous places and never uses a city centroid for directions',async()=>{
  let calls=0;
  let rows=[{display_name:'Specific Phoenix Place',lat:'33.45',lon:'-112.07',place_rank:30}];
  const geo=createGeocoder({bounds:manifest.bounds,throttle:false,fetchImpl:async()=>{calls++;return Response.json(rows);}});
  const cache=new Map();assert.equal((await geo.locate('85003',cache)).status,'needs_clarification');assert.equal(calls,0);
  assert.equal((await geo.locate('123 Private Home Street, Phoenix',cache)).status,'needs_clarification');assert.equal(calls,0);
  assert.equal((await geo.locate('Specific Phoenix Place',cache)).status,'matched');await geo.locate('Specific Phoenix Place',cache);assert.equal(calls,1);
  rows=[{display_name:'Phoenix',lat:'33.45',lon:'-112.07',place_rank:16}];assert.equal((await geo.locate('Phoenix',cache)).status,'needs_clarification');
  rows=[{display_name:'A',lat:'33.45',lon:'-112.07',place_rank:30},{display_name:'B',lat:'33.46',lon:'-112.08',place_rank:30}];assert.equal((await geo.locate('Ambiguous Place',cache)).status,'needs_clarification');
});

test('feed bridge drops old and untimestamped predictions and emits real GTFS protobuf without URL credentials',async(t)=>{
  const trip=(id,ts,relationship='SCHEDULED')=>({id,tripUpdate:{timestamp:String(ts),trip:{tripId:id,startDate:'20261121',scheduleRelationship:relationship},stopTimeUpdate:[]}});
  const stamp=Math.floor(at/1000);
  const feed={header:{gtfsRealtimeVersion:'2.0',incrementality:'FULL_DATASET',timestamp:String(stamp)},entity:[trip('fresh',stamp-30),trip('old',stamp-1000),trip('missing','bad'),trip('canceled',stamp,'CANCELED')]};
  const fetchImpl=async(u)=>String(u).includes('package_show') ? Response.json({success:true,result:{resources:[{id:'800ab03c-05a0-4a03-9e79-b52be3120df7',url:'https://mna.mecatran.com/utw/ws/gtfsfeed/realtime/valleymetro?apiKey=private-test-value'},{id:'cdc8d86f-5bf1-4d0e-a92c-690847af64e7',url:'https://mna.mecatran.com/utw/ws/gtfsfeed/alerts/valleymetro?apiKey=private-test-value'}]}}) : Response.json(feed);
  const feeds=createTransitFeeds({fetchImpl,now:()=>at});const value=await feeds.get('trips');
  assert.equal(value.received,4);assert.equal(value.accepted,2);assert(value.canceledTrips.has('canceled|20261121|'));
  const decoded=gtfs.transit_realtime.FeedMessage.decode(value.protobuf);assert.equal(decoded.entity.length,2);
  assert(!JSON.stringify(feeds.summary()).includes('private-test-value'));
  const bridge=await startTransitFeedBridge(feeds,0);t.after(()=>bridge.close());
  assert.equal(bridge.server.address().address,'127.0.0.1');
  const r=await fetch(`http://127.0.0.1:${bridge.server.address().port}/trips.pb`);assert.equal(r.status,200);assert.equal(r.headers.get('content-type'),'application/x-protobuf');
  feed.header.timestamp=String(stamp-1000);
  await assert.rejects(createTransitFeeds({fetchImpl,now:()=>at}).get('trips'));
});

test('journey tool is scoped to real enabled sessions and clears private location context on end',async(t)=>{
  const calls=[];
  const provider={open:async()=>({callId:'rtc_test',answerSdp:'v=0\r\n'}),hangup:async()=>true};
  const service=createSessionService({provider,fictional:false,transitEnabled:true,luna:{searchResources:async()=>({fictional:false,status:'partial',candidates:[resource]})},journeyPlanner:{plan:async(args,ctx)=>{calls.push(ctx);ctx.locations=new Map([['private location',location]]);return {kind:'transit_journey',status:'needs_confirmation',itineraries:[]};}}});
  t.after(()=>service.close());const session=await service.start('v=0\r\nm=audio test\r\n');
  const search={name:'luna_search_resources',call_id:'search',arguments:{needs:['meals'],origin:{description:'Phoenix',confidence:'caller_reported'},constraints:{}}};
  await service.execute(session.id,session.token,search);
  await service.execute(session.id,session.token,{name:'luna_plan_journey',call_id:'journey',arguments:request});
  assert(calls[0].allowedResourceIds.has(resource.id));
  await service.end(session.id,session.token);assert.equal(calls[0].allowedResourceIds.size,0);assert.equal(calls[0].locations.size,0);
  const instructions=sessionConfig({fictional:false,transitEnabled:true});
  assert.deepEqual(instructions.tools.map((x)=>x.name),['luna_search_resources','luna_plan_journey']);
  assert.match(instructions.instructions,/Never turn office closing hours/);
  assert.match(instructions.instructions,/independent of the transportation-resource gate/);
  assert.equal(sessionConfig({fictional:true,transitEnabled:true}).tools.length,1);
});

test('destination resolution reapplies gates instead of routing stale or fictional search results',async()=>{
  const data=await read211File();let enabled=true;
  const catalog={snapshot:async()=>({...data,gates:gateDefinitions.map((g)=>({...g,enabled:enabled&&g.key==='meals'})),resource_gates:gateAssignments(data)})};
  const luna=createLuna({catalog,scenarioTime:null});
  const result=await luna.searchResources({needs:['meals'],origin:{description:'Phoenix',confidence:'caller_reported'},constraints:{}});
  assert(result.candidates.length);const id=result.candidates[0].id;
  assert.equal((await luna.resolveJourneyDestination(id)).id,id);enabled=false;
  assert.equal(await luna.resolveJourneyDestination(id),null);
});

test('private meeting search hands only a selected, fresh occurrence to the bus planner', async () => {
  const { createMeetingSearch } = await import('../src/luna/search-meetings.mjs');
  const { readFile } = await import('node:fs/promises');
  const snapshot = JSON.parse(await readFile(new URL('../catalog/phoenix-meetings.json', import.meta.url)));
  let clock = Date.parse(snapshot.sources[0].fetched_at) + 60 * minute;
  const meetingSearch = createMeetingSearch(snapshot, () => clock);
  const catalog = { snapshot: async () => ({ fictional: false }) };
  const luna = createLuna({ catalog, meetingSearch });
  const lookup = { needs: ['NA'], origin: { description: 'Phoenix, AZ', confidence: 'caller_reported' }, constraints: {}, meeting_window: 'tomorrow' };
  const result = await luna.searchResources(lookup);
  assert.equal(result.kind, 'recovery_meetings');
  assert.equal(result.candidates.length, 2);
  assert(result.candidates.every((row) => row.fellowship === 'NA' && row.address.includes('Phoenix') && row.source.fetched_at));
  assert.equal((await luna.searchResources({ ...lookup, origin: { ...lookup.origin, description: 'Tucson' } })).status, 'needs_location');
  assert.equal((await luna.searchResources({ ...lookup, origin: { ...lookup.origin, description: '85701' } })).status, 'no_match');
  const zipPlusFour = structuredClone(snapshot);
  for (const row of zipPlusFour.sources[1].meetings) if (row.city === 'Phoenix') row.postalCode = '85051-1234';
  const zipSearch = createLuna({ catalog, meetingSearch: createMeetingSearch(zipPlusFour, () => clock) });
  const byZip = await zipSearch.searchResources({ ...lookup, origin: { ...lookup.origin, description: '85051' } });
  assert(byZip.candidates.some((row) => row.address.endsWith('85051-1234')));
  assert.equal(await createLuna({ catalog }).resolveJourneyDestination(result.candidates[0].id), null);

  const meeting = result.candidates[0];
  clock = Date.parse(meeting.starts_at) - 60 * minute;
  const raw = itinerary();
  for (const record of [raw, ...raw.legs]) {
    record.startTime += clock - at;
    record.endTime += clock - at;
  }
  const { planner } = setup({ raw, luna, now: () => clock, manifest: { ...manifest, feed_start_date:'19000101', feed_end_date:'21000101' } });
  const args = { ...request, resource_id: meeting.id };
  const ctx = { allowedResourceIds: new Set() };
  assert.equal((await planner.plan(args, ctx)).status, 'needs_resource');
  ctx.allowedResourceIds.add(meeting.id);
  assert.equal((await planner.plan({ ...args, confirm_locations: true }, ctx)).status, 'needs_confirmation');
  const planned = await planner.plan({ ...args, confirm_locations: true }, ctx);
  assert.equal(planned.status, 'planned');
  assert.equal(planned.meeting.starts_at, meeting.starts_at);
  assert.equal(planned.itineraries[0].legs[1].route, '7');
  assert.deepEqual(planned.itineraries[0].meeting_arrival, { status:'before_start', margin_minutes:20, buffer_minutes:10 });
  assert.equal(planned.itineraries[0].intake, undefined);
  clock += 8 * 86400_000;
  assert.equal((await luna.searchResources(lookup)).status, 'unavailable');
  assert.equal((await planner.plan(args, ctx)).status, 'unavailable');
});

test('a named public Mesa reporting office routes from a specific origin without a second confirmation', async () => {
  for (const kind of ['probation_office', 'community_supervision_office']) {
    const office = {
      ...resource, kind, city: 'Mesa', address: '222 E Javelina Ave., Suite 100, Mesa, AZ 85210',
      source: { kind: 'official_public_contact' },
    };
    const lookups = [];
    const s = setup({
      luna: { resolveJourneyDestination: async () => office },
      geocoder: { locate: async (address) => { lookups.push(address); return location; } },
    });
    const cityOnly = await s.planner.plan({ ...s.args, origin: 'Mesa, AZ' }, context());
    assert.equal(cityOnly.status, 'needs_clarification');
    assert.equal(s.calls.length, 0);
    const directions = await s.planner.plan(s.args, context());
    assert.equal(directions.status, 'planned');
    assert.equal(directions.resource.address, office.address);
    assert.equal(directions.resource.confirmation_required, false);
    assert.deepEqual(lookups, [s.args.origin, '222 E Javelina Ave., Mesa, AZ 85210']);
    assert.equal(s.calls.length, 1);
  }
});

test('local map resolves a landmark or real crossing plus city before asking for an address', async () => {
  for (const [origin,label] of [
    ['Camelback Rd & 19th Ave, Phoenix, AZ', /19th Avenue.*Camelback Road/],
    ['crossroads of 19 and Camelback in Phoenix', /19th Avenue.*Camelback Road/],
    ['Mill Ave / University Dr, Tempe', /University Drive.*Mill Avenue/],
    ['Mesa Arts Center in Mesa', /Mesa Arts Center/],
  ]) {
    const s = setup({ geocoder: { locate: async (text, cache, options) => {
      assert.equal(options.purpose, 'destination');
      return location;
    } } });
    const ctx = context();
    const args = {...s.args, origin, confirm_locations:true};
    const preview = await s.planner.plan(args, ctx);
    assert.equal(preview.status, 'needs_confirmation', origin);
    assert.match(preview.locations.origin.label, label);
    assert.equal(preview.locations.origin.approximate, true);
    assert.equal(s.calls.length, 0);
    await s.planner.plan(args, ctx);
    assert.equal(s.calls[0].variables.from.lat, preview.locations.origin.lat);
    assert.equal(s.calls[0].variables.from.lon, preview.locations.origin.lon);
  }
});

test('ambiguous, missing and wrong-city crossings never route from a single street', async () => {
  const s = setup();
  for (const origin of ['7th and McDowell, Phoenix','19th & Camelback','19th Ave & Camelback, Mesa','Mesa, AZ']) {
    const result = await s.planner.plan({...s.args,origin},context());
    assert.equal(result.status,'needs_clarification',origin);
    if (origin.startsWith('7th')) {
      assert.ok(result.origin.matches.some(p=>p.label.includes('7th Street')));
      assert.ok(result.origin.matches.some(p=>p.label.includes('7th Avenue')));
    }
  }
  assert.equal(s.calls.length,0);
});

test('Greyhound defaults to the published Phoenix pin without replacing other stops', async () => {
  const { publicOrigin } = await import('../src/routing/public-origin.mjs');
  const { phoenixStation, isPhoenixStation } = await import('../src/routing/greyhound.mjs');
  for (const name of ['Greyhound', 'at the Greyhound bus station', 'Phoenix Greyhound', 'Greyhound in Phoenix', 'Phoenix Bus Station', 'Phoenix Bus Station (Greyhound), 2115 E Buckeye Rd, Phoenix, AZ 85034', 'Greyhound Phoenix Bus Station, Phoenix, AZ', phoenixStation.label]) {
    const point = await publicOrigin(name, manifest.bounds);
    assert.equal(point.lat, 33.435899);
    assert.equal(point.lon, -112.035612);
    assert.match(point.label, /2115 E. Buckeye Rd., Phoenix, AZ 85034/);
  }
  for (const name of ['Greyhound Mesa', 'Greyhound in Tucson', 'Greyhound at Sky Harbor', 'prison release']) {
    assert.equal(isPhoenixStation(name),false);
  }
  const s = setup();
  const ctx = context();
  const args = {...s.args,origin:'Greyhound'};
  assert.equal((await s.planner.plan(args,ctx)).status,'needs_confirmation');
  await s.planner.plan({...args,confirm_locations:true},ctx);
  assert.deepEqual(s.calls[0].variables.from,{lat:33.435899,lon:-112.035612});
});

test('Greyhound to André House uses both map pins and accepts the confirmed station label', async () => {
  const site = { ...resource, id:'R0592', name:'Andre House Dinner Service', address:'213 S 11th Ave, Phoenix, Maricopa, AZ, 85007-3132' };
  const s = setup({luna:{resolveJourneyDestination:async()=>site},geocoder:{locate:async()=>{throw new Error('Unexpected geocoder fallback');}}});
  const ctx = {allowedResourceIds:new Set([site.id])};
  const args = {...s.args, resource_id:site.id, origin:'Phoenix Bus Station (Greyhound), 2115 E Buckeye Rd, Phoenix, AZ 85034'};
  const first = await s.planner.plan(args,ctx);
  assert.equal(first.status,'needs_confirmation');
  await s.planner.plan({...args,origin:'Greyhound',confirm_locations:true},ctx);
  assert.deepEqual(s.calls[0].variables.from,{lat:33.435899,lon:-112.035612});
  assert.deepEqual(s.calls[0].variables.to,{lat:33.44533,lon:-112.08664});
});

test('walking limit asks once and retries the confirmed journey with the supplied total', async () => {
  const raw = itinerary();
  raw.legs[0].distance = 650;
  raw.legs[2].distance = 763;
  raw.legs[2].endTime = raw.endTime = at + 51 * minute;
  for (const allowance of [{max_walk_minutes:25},{max_walk_miles:1}]) {
    const s = setup({raw});
    const ctx = context();
    const args = {origin:request.origin,resource_id:request.resource_id,confirm_locations:true};
    await s.planner.plan({...args,confirm_locations:false},ctx);
    const first = await s.planner.plan(args,ctx);
    assert.equal(first.status,'no_route');
    assert.match(first.walking_question,/minutes or miles/);
    assert.match(first.reason,/21 minutes.*0.88 miles/);
    assert.deepEqual(first.itineraries,[]);
    assert.equal(s.calls.length,1);
    const second = await s.planner.plan({...args,...allowance},ctx);
    assert.equal(second.status,'planned');
    assert.equal(second.itineraries[0].walk_meters,1413);
    assert.equal(second.itineraries[0].walk_minutes,21);
    assert.equal(s.calls[1].variables.distance,allowance.max_walk_miles ? 1609.344 : 1800);
    assert.deepEqual(s.calls[0].variables.from,s.calls[1].variables.from);
    assert.deepEqual(s.calls[0].variables.to,s.calls[1].variables.to);
  }
});

test('a short distance cap cannot be exceeded or repeatedly challenged', async () => {
  const raw = itinerary();
  raw.legs[0].distance = raw.legs[2].distance = 500;
  const s = setup({raw}), ctx = context();
  const args = {...s.args, max_walk_miles:0.5, confirm_locations:true};
  await s.planner.plan(s.args,ctx);
  const first = await s.planner.plan(args,ctx);
  assert.equal(first.status,'no_route');
  assert.ok(first.walking_question);
  const second = await s.planner.plan({...args,max_walk_miles:0.6},ctx);
  assert.equal(second.status,'no_route');
  assert.equal(second.walking_question,undefined);
  assert.deepEqual(second.itineraries,[]);
  const invalid = setup({raw:{...raw,legs:[]}}), other=context();
  await invalid.planner.plan(invalid.args,other);
  assert.equal((await invalid.planner.plan(args,other)).walking_question,undefined);
});

test('accepting a long walk keeps the destination without requiring a numeric limit', async () => {
  const raw = itinerary();
  raw.legs[2].endTime = raw.endTime = at + 64 * minute;
  const s = setup({raw}), ctx = context();
  const args = {origin:request.origin,resource_id:request.resource_id,confirm_locations:true};
  await s.planner.plan({...args,confirm_locations:false},ctx);
  assert.ok((await s.planner.plan(args,ctx)).walking_question);
  const result = await s.planner.plan({...args,accepts_long_walk:true},ctx);
  assert.equal(result.status,'planned');
  assert.equal(result.itineraries[0].walk_minutes,34);
  assert.equal(result.resource_id,args.resource_id);
  assert.equal((await s.planner.plan({...args,accepts_long_walk:true,max_walk_minutes:15},ctx)).status,'no_route');
});
