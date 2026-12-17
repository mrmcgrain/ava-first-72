import assert from 'node:assert/strict';
import test from 'node:test';
import { importedCatalogSchema } from '../src/resources/211-contracts.mjs';
import { read211File, create211Pool, import211Catalog, load211PostgresCatalog } from '../src/resources/211-postgres.mjs';
import { gateDefinitions, gateAssignments, resourceAccess } from '../src/resources/211-policy.mjs';
import { createLuna } from '../src/luna/search.mjs';
import { sessionConfig } from '../src/voice/realtime.mjs';
import { readConfig } from '../src/config.mjs';
import { createSessionService } from '../src/voice/sessions.mjs';

const data = await read211File();
const input = (needs) => ({needs,origin:{description:'Phoenix',confidence:'caller_reported'},constraints:{age:35,has_photo_id:false}});
function service(enabled=[]) {
  const snapshot={...data,gates:gateDefinitions.map((g)=>({...g,enabled:enabled.includes(g.key)})),resource_gates:gateAssignments(data)};
  return createLuna({catalog:{snapshot:async()=>structuredClone(snapshot)},scenarioTime:null,now:()=> '2026-11-21T19:00:00.000Z'});
}

test('the complete downloaded workbook has 712 real records and all source-row and taxonomy links',()=>{
  assert.equal(data.resources.length,712);assert.equal(data.memberships.length,896);assert.equal(data.exports.length,8);assert.equal(data.topics.length,11);assert.equal(data.subtopics.length,54);
  assert(data.resources.every((r)=>r.fictional===false && r.review_status==='imported_unverified'));
  assert.equal(data.workbook_sha256,'44d2c5c05b96d0a0b4909ea97d88f1bc0c6b9a24bd773a5cfd33367012dd4f57');
});

test('bad references, missing rows and duplicate source memberships fail validation',()=>{
  for(const change of [(d)=>d.resources.pop(),(d)=>d.memberships.pop(),(d)=>d.memberships.push(d.memberships[0]),(d)=>d.subtopics[0].topic_id='unknown']){
    const copy=structuredClone(data);change(copy);assert.equal(importedCatalogSchema.safeParse(copy).success,false);
  }
});

test('imported data stays invisible until its server-owned gate is enabled',async()=>{
  const luna=service();
  for(const needs of [['meals'],['rent'],['R0405'],['Next Phase Family Dining Room']]){
    const r=await luna.searchResources(input(needs));assert.equal(r.status,'no_match');assert.deepEqual(r.candidates,[]);assert.deepEqual(r.sources,[]);
  }
});

test('meals first searches real local leads without asserting eligibility, opening, a route or other services',async()=>{
  const luna=service(['meals']);
  for(const needs of [['meals'],['food'],['meals','rent']]){
    const r=await luna.searchResources(input(needs));
    assert.equal(r.fictional,false);assert.equal(r.status,'partial');assert.equal(r.primary,null);assert.equal(r.backup,null);assert(r.call_first);
    assert.equal(r.current_time,'2026-11-21T19:00:00.000Z');assert.equal(r.scenario_time,undefined);
    assert.equal(r.search_summary.catalog_resources,712);assert.equal(r.search_summary.enabled_resources,127);assert(r.candidates.length<=5);
    assert(r.candidates[0].address.includes('Phoenix'));assert.equal(r.routing.status,'unavailable');
    for(const c of r.candidates){assert.deepEqual(c.enabled_service_scope,['meals']);assert.equal(c.screening.eligibility_status,'unverified');assert.equal(c.screening.intake_status,'unknown');assert(c.source.references.length>0);assert.equal(c.review_status,'imported_unverified');assert(r.sources.some((s)=>s.record_id===c.id && s.source_id===c.source.id));}
  }
  for(const need of ['rent','housing','transportation','food bank','food delivery','groceries','recovery','mental health','R0001']){
    const r=await luna.searchResources(input([need]));assert.equal(r.status,'no_match',need);assert.deepEqual(r.candidates,[]);assert.deepEqual(r.sources,[]);
  }
});

test('each downloaded export can be searched when explicitly enabled',async()=>{
  const luna=service(gateDefinitions.map((g)=>g.key));
  for(const need of ['housing','rent','utilities','food bank','mental health','substance use','transportation','heat relief']){
    const r=await luna.searchResources(input([need]));assert(r.candidates.length>0,need);
  }
});

test('Phoenix meal lookup does not treat Arizona Avenue in Yuma as a local address', async () => {
  const luna = service(['meals']);
  const search = (needs, description) => luna.searchResources({
    ...input(needs), origin: { description, confidence: 'caller_reported' },
  });
  const phoenix = await search(['André House', 'meals'], 'Phoenix, Arizona');
  assert.deepEqual(phoenix.candidates.map(({ id }) => id), ['R0592']);
  assert(phoenix.candidates.every((candidate) => candidate.address.includes(', Phoenix,')));
  assert(!phoenix.sources.some((source) => source.record_id === 'R0023'));
  assert.notEqual(phoenix.alternate_call_first?.record_id, 'R0023');

  const yumaZip = await search(['meals'], '85364');
  // Crossroads combines meal info with separate men's and women's shelter details.
  assert.deepEqual(yumaZip.candidates, []);
  const phoenixZip = await search(['meals'], '85007');
  assert(phoenixZip.candidates.some(candidate => candidate.id === 'R0592'));
  assert(phoenixZip.candidates.every((candidate) => candidate.screening.location_match === 'address_zip_text'));

  const namedOutsideCity = await search(['Crossroads Mission'], 'Phoenix, Arizona');
  assert.deepEqual(namedOutsideCity.candidates, []);
  assert.deepEqual((await search(['R0023'], 'Phoenix')).candidates, []);
  assert.deepEqual((await search(['André House'], 'unknown')).candidates, []);
  assert.equal((await luna.resolveJourneyDestination('R0592'))?.id, 'R0592');
});

test('named meal lookup and requested alternatives screen senior listings by reported age', async () => {
  const luna = service(['meals']);
  const search = (needs, age, alternative_to) => luna.searchResources({
    ...input(needs), constraints: age === undefined ? {} : { age }, alternative_to,
  });
  assert.deepEqual((await search(['André House', 'meals'])).candidates.map(({ id }) => id), ['R0592']);
  const alternatives = await search(['meals'], undefined, 'R0592');
  assert(alternatives.candidates.length > 0);
  assert(alternatives.candidates.every(({ id, name, eligibility_text }) =>
    id !== 'R0592' && !/senior|older adult|age (55|60|65) and older/i.test(name + ' ' + eligibility_text)));
  assert.deepEqual((await search(['Adam Diaz Senior Center', 'meals'])).candidates, []);
  assert.deepEqual((await search(['Adam Diaz Senior Center'], 59)).candidates, []);
  assert.deepEqual((await search(['Adam Diaz Senior Center'], 60)).candidates.map(({ id }) => id), ['R0222']);
});

test('real-catalog voice configuration uses source attribution, live time and gate rules',()=>{
  const config=readConfig({CATALOG_BACKEND:'211-postgres'});
  assert.equal(config.fictional,false);assert.equal(config.scenarioTime,null);
  const p=sessionConfig({...config,model:'test'}).instructions;
  assert(p.includes('real 211 Arizona'));assert(p.includes('enabled_gates'));assert(p.includes('call-first'));assert(!p.includes('Every loaded provider, address and contact number is fictional'));
});

test('actual guest tool relay carries real gated search results with no fictional guidance',async(t)=>{
  const sessions=createSessionService({provider:{open:async()=>({callId:'rtc_test',answerSdp:'v=0'}),hangup:async()=>true},luna:service(['meals']),fictional:false});
  t.after(()=>sessions.close());
  const s=await sessions.start('v=0\r\nm=audio 9 RTP/AVP 0\r\n');
  const reply=await sessions.execute(s.id,s.token,{name:'luna_search_resources',call_id:'meal-one',arguments:input(['meals'])});
  assert.equal(reply.output.fictional,false);assert(reply.responseInstructions.includes('real 211'));assert(reply.output.call_first);
  const gated=await sessions.execute(s.id,s.token,{name:'luna_search_resources',call_id:'rent-one',arguments:input(['rent'])});
  assert.equal(gated.output.status,'no_match');assert.deepEqual(gated.output.candidates,[]);
});

test('PostgreSQL import round-trips every field, is idempotent, and preserves gate choices', {skip:!process.env.AVA_211_TEST_DATABASE_URL},async(t)=>{
  const pool=create211Pool(process.env.AVA_211_TEST_DATABASE_URL);t.after(()=>pool.end());
  await import211Catalog(pool,data);
  await pool.query('UPDATE luna211.gates SET enabled=false');
  let catalog=await load211PostgresCatalog(process.env.AVA_211_TEST_DATABASE_URL);
  assert.equal(catalog.summary.resource_count,712);assert.equal(catalog.summary.enabled_resource_count,0);await catalog.close();
  await pool.query("UPDATE luna211.gates SET enabled=true WHERE key='meals'");
  await import211Catalog(pool,data);
  catalog=await load211PostgresCatalog(process.env.AVA_211_TEST_DATABASE_URL);t.after(()=>catalog.close());
  assert.deepEqual(catalog.summary.enabled_gates,['meals']);assert.equal(catalog.summary.enabled_resource_count,127);
  const pilot = await load211PostgresCatalog(process.env.AVA_211_TEST_DATABASE_URL, { shelterPilot: true });
  t.after(() => pilot.close());
  assert.equal((await pilot.snapshot()).gates.find(({ key }) => key === 'shelter').enabled, false);

  await pool.query("DELETE FROM luna211.resource_gates WHERE gate_key='shelter' AND resource_id NOT IN ('R0115','R0136')");
  await pool.query("UPDATE luna211.gates SET enabled=true WHERE key='shelter'");
  const refreshed = await pilot.snapshot();
  assert(resourceAccess(refreshed).allowed.get('R0085').has('shelter'));
  assert.equal(refreshed.resource_gates.filter(r => r.gate_key === 'shelter' && r.resource_id === 'R0115').length, 1);
  await pool.query("UPDATE luna211.gates SET enabled=false WHERE key='shelter'");
  await import211Catalog(pool,data);
  const stored=await catalog.snapshot();
  assert.deepEqual(stored.resources,data.resources);assert.equal(stored.memberships.length,896);
  const r=await createLuna({catalog,scenarioTime:null}).searchResources(input(['meals']));assert(r.call_first);assert.equal(r.fictional,false);
  const invalid=structuredClone(data);invalid.memberships.pop();await assert.rejects(()=>import211Catalog(pool,invalid));
  assert.equal((await catalog.snapshot()).resources.length,712);
});

test('substance-use gate exposes only reviewed facts and matches specialty and verified service area', async () => {
  const renamed = structuredClone(data);
  renamed.resources.find((record) => record.id === 'R0630').name = 'Different provider';
  assert(!resourceAccess({ ...renamed, gates: [{ key: 'substance-use', enabled: true }], resource_gates: gateAssignments(renamed) }).allowed.has('R0630'));
  const luna = service(['substance-use']);
  const search = (need, description = 'Phoenix') => luna.searchResources({
    ...input([need]), origin: { description, confidence: 'caller_reported' },
  });
  const general = await search('substance use');
  assert.deepEqual(general.candidates.map((r) => r.id).sort(), ['R0626', 'R0630']);
  const cplc = general.candidates.find((r) => r.id === 'R0630');
  assert.match(cplc.description, /Outpatient/);
  assert.equal(cplc.hours_text, null);
  assert(cplc.source.provider.url.startsWith('https://'));
  assert.equal((await search('R0628')).status, 'no_match');
  assert.equal(await luna.resolveJourneyDestination('R0628'), null);
  assert.equal((await luna.resolveJourneyDestination('R0634')).address, null);
  const opioid = await search('opioid treatment', '85364');
  assert(opioid.candidates.some((r) => r.id === 'R0634' && r.contact.phone === '888-688-4222'));
  assert(!opioid.candidates.some((r) => r.id === 'R0635'));
  assert.deepEqual((await search('opioid treatment', '90210')).candidates, []);
  assert((await search('pregnant and substance use', 'Mesa')).candidates.some((r) => r.id === 'R0633'));
  assert(!(await search('pregnant and substance use', 'Tucson')).candidates.some((r) => r.id === 'R0633'));
  assert((await search('tobacco', 'Winslow')).candidates.some((r) => r.id === 'R0632'));
  assert.equal((await service().searchResources(input(['substance use']))).candidates.length, 0);
});

test('reviewed treatment directory distinguishes detox, outpatient and residential care', async () => {
  const { includeTreatmentDirectory } = await import('../src/resources/treatment-directory.mjs');
  const gates = gateDefinitions.map((gate) => ({ ...gate, enabled: gate.key === 'substance-use' }));
  const membership = gateAssignments(data);
  const snapshot = includeTreatmentDirectory({ ...data, gates, resource_gates: membership });
  const luna = createLuna({ catalog: { snapshot: async () => snapshot } });
  const lookup = async (need, description = 'metro Phoenix') => (await luna.searchResources({
    ...input([need]), origin: { description, confidence: 'caller_reported' },
  })).candidates;
  const detox = await lookup('detox');
  assert.equal(detox.length, 5);
  assert(detox.every((row) => row.source.kind === 'official_treatment_directory' && row.provider_review.levels.includes('detox')));
  assert((await lookup('Community Medical Services Phoenix Cactus', 'Phoenix')).some((row) => row.id === 'treatment-metro-cms-cactus'));
  const residential = await lookup('residential treatment');
  assert(residential.every((row) => row.provider_review.levels.includes('residential')));
  assert((await lookup('residential treatment', 'Glendale')).some((row) => row.id === 'treatment-metro-terros-maverick'));
  const inpatient = await lookup('inpatient detox');
  assert(inpatient.some((row) => row.id === 'treatment-metro-cbi-east-valley'));
  assert(inpatient.every((row) => row.provider_review.detox_setting === 'inpatient'));
  const ambulatory = await lookup('outpatient detox in Phoenix', 'Phoenix');
  assert.deepEqual(ambulatory.map((row) => row.id), ['treatment-metro-cbi-central-city']);
  assert.equal(ambulatory[0].contact.phone, '877-931-9142');
  assert.match((await luna.resolveJourneyDestination('treatment-metro-nac-patina')).address, /Building B/);
  assert.deepEqual(await lookup('detox', 'Tucson'), []);
  const university = (await lookup('University Health Center', 'Mesa'))[0];
  assert.equal(university.id, 'treatment-metro-terros-university');
  assert.deepEqual(university.provider_review.levels, ['outpatient']);
  assert.equal(university.contact.phone, '602-685-6000');
  assert.match((await luna.resolveJourneyDestination('treatment-metro-crossroads-extension')).address, /^2002 E Osborn Rd/);
  assert(!(await lookup('residential treatment', 'Phoenix')).some((row) => row.id === 'treatment-metro-crossroads-arcadia'));

  const monte = (await lookup('Monte Vista Gardens', 'Phoenix'))[0];
  assert.equal(monte.id, 'treatment-metro-terros-monte-vista');
  assert.match(monte.address, /^3222 N 37th St/);
  assert.match(monte.source.provider.intake_confirmation, /Terros phone confirmation/);
  assert.equal((await luna.resolveJourneyDestination(monte.id)).address, monte.address);
  for (const [city, id] of [['Avondale', 'treatment-metro-copper-avondale'], ['Gilbert', 'treatment-metro-copper-gilbert']]) {
    assert((await lookup('inpatient detox', city)).some((row) => row.id === id));
  }
  const closed = includeTreatmentDirectory({ ...data, gates: [], resource_gates: membership });
  assert.equal(closed.resources.length, data.resources.length);
  for (const [name, city, id] of [
    ['Awakening Recovery Center', 'Tempe', 'awakening-tempe'],
    ['Recovia Tempe', 'Tempe', 'recovia-tempe'],
    ['Recovia Mesa Baywood', 'Mesa', 'recovia-mesa-baywood'],
    ['Recovia Deer Valley', 'Phoenix', 'recovia-deer-valley'],
    ['Recovia I-17 & Northern', 'Phoenix', 'recovia-i17-northern'],
    ['Recovia Midtown', 'Phoenix', 'recovia-midtown'],
    ['Community Medical Services Glendale', 'Glendale', 'cms-glendale'],
    ['Community Medical Services Peoria', 'Peoria', 'cms-peoria'],
    ['Community Medical Services Tempe on Rural', 'Tempe', 'cms-tempe-rural'],
    ['Community Medical Services Phoenix 7th Avenue', 'Phoenix', 'cms-phoenix-7th'],
    ['Sunlight Medical Services', 'Glendale', 'sunlight-glendale'],
    ['Valle del Sol South Phoenix', 'Phoenix', 'valle-del-sol-south-phoenix'],
    ['Valle del Sol East Valley', 'Mesa', 'valle-del-sol-east-valley'],
    ['Southwest Behavioral Health Services 7th Avenue', 'Phoenix', 'sbh-7th-avenue'],
    ['AriseVida Care', 'Phoenix', 'arisevida-phoenix'],
    ['Intensive Treatment Systems Central Clinic', 'Phoenix', 'its-central'],
    ['Intensive Treatment Systems North Clinic', 'Phoenix', 'its-north'],
  ]) {
    const match = (await lookup(name, city)).find((row) => row.id === `treatment-metro-${id}`);
    assert.deepEqual(match?.provider_review.levels, ['outpatient'], name);
  }
  assert.equal(resourceAccess(snapshot).allowed.size, 67);
  assert.equal(snapshot.imported_summary.resource_count, 712);
});

test('the shelter gate screens individual restrictions and keeps availability unknown', async () => {
  const search = (luna, need, city, constraints = {}) => luna.searchResources({
    ...input([need]), constraints, origin: { description: city, confidence: 'caller_reported' },
  });
  const disabled = await search(service(['housing']), 'emergency shelter', 'Phoenix');
  assert.deepEqual(disabled.candidates, []);

  const luna = service(['shelter']);
  for (const constraints of [{}, { age: 30 }, { gender: 'female' }]) {
    const result = await search(luna, 'shelter', 'Phoenix', constraints);
    assert.match(result.screening_question, /age|gender/);
    assert.deepEqual(result.candidates, []);
    assert.deepEqual(result.sources, []);
    assert.equal(result.call_first, null);
  }
  for (const [city, id, gender] of [['Phoenix','R0115','male'], ['85201','R0136','female']]) {
    for (const need of ['shelter', id]) {
      for (const constraints of [{age:30,gender}, {age:17,gender:gender === 'male' ? 'female' : 'male'}, {age:25,gender:'nonbinary'}]) {
        const ids = (await search(luna, need, city, constraints)).candidates.map(r => r.id);
        assert.deepEqual(ids, city === 'Phoenix' && need === 'shelter' && constraints.age >= 18 ? ['R0085'] : []);
      }
    }
    assert.equal(await luna.resolveJourneyDestination(id), null);
  }
  const phoenix = await search(luna, 'emergency shelter tonight', 'Phoenix', { age: 18, gender: 'female' });
  assert.deepEqual(phoenix.candidates.map(r => r.id).sort(), ['R0085','R0115']);
  const halle = phoenix.candidates.find(r => r.id === 'R0115');
  const client = {age:37,gender:'male'};
  for (const [city,id] of [['Phoenix','R0085'],['Tempe','R0091'],['Chandler','R0135'],['Mesa','R0136']]) {
    const result = await search(luna, 'emergency shelter tonight', city, client);
    assert.deepEqual(result.candidates.map(r => r.id), [id]);
    assert.equal(result.call_first.record_id, id);
    assert.equal(result.primary, null);
    assert.equal(result.candidates[0].screening.intake_status, 'unknown');
  }
  assert.deepEqual(halle.enabled_service_scope, ['shelter']);
  assert.equal(halle.contact.phone, '602-362-5833');
  assert.equal(halle.address, null);
  assert.equal(halle.source.provider.url, 'https://www.umom.org/find-help');
  assert.equal(halle.screening.intake_status, 'unknown');
  assert.equal(phoenix.primary, null);

  const mesa = await search(luna, 'place to sleep', '85201', { age: 18, gender: 'male' });
  assert.deepEqual(mesa.candidates.map(({ id }) => id), ['R0136']);
  assert.match(mesa.candidates[0].intake_text, /online prescreen/);
  for (const need of ['housing', 'rent assistance']) {
    assert.deepEqual((await search(luna, need, 'Phoenix')).candidates, []);
  }
  assert.deepEqual((await search(luna, 'shelter', 'Tucson')).candidates, []);
});

test('Greyhound provides Phoenix city context for referrals without restricting to 85034', async () => {
  const result = await service(['meals']).searchResources({
    ...input(['André House']), origin:{ description:'Greyhound', confidence:'caller_reported' },
  });
  assert.equal(result.origin.description,'Phoenix');
  assert.equal(result.candidates[0].id,'R0592');
});

test('browser voice relay returns a call-first Phoenix intake for a 37-year-old man', async t => {
  const sessions = createSessionService({
    provider: { open: async () => ({callId:'rtc_shelter',answerSdp:'v=0'}), hangup: async () => true },
    luna: service(['shelter','housing','meals']), fictional: false,
  });
  t.after(() => sessions.close());
  const session = await sessions.start('v=0\r\nm=audio 9 RTP/AVP 0\r\n');
  const {output} = await sessions.execute(session.id, session.token, {
    name:'luna_search_resources', call_id:'shelter-one',
    arguments: {...input(['shelter']), constraints:{age:37,gender:'male'}},
  });
  assert.deepEqual(output.candidates.map(r => r.id), ['R0085']);
  assert.equal(output.call_first.record_id, 'R0085');
  assert.match(output.candidates[0].intake_text, /in person/);
  assert.equal(output.primary, null);
});

test('an unrestricted public shelter passes both catalog gates without an age or gender tag', async () => {
  const snapshot = structuredClone(data);
  const row = snapshot.resources.find(r => r.id === 'R0091');
  Object.assign(row, {id:'sample', name:'Community Shelter', description:'Emergency shelter', eligibility_text:null, intake_text:'Call to confirm'});
  for (const m of snapshot.memberships) if (m.resource_id === 'R0091') m.resource_id = row.id;
  snapshot.gates = [{key:'shelter',enabled:true}];
  snapshot.resource_gates = gateAssignments(snapshot,'shelter');
  const luna = createLuna({catalog:{snapshot:async()=>snapshot},scenarioTime:null});
  const result = await luna.searchResources({...input(['shelter']),constraints:{age:37,gender:'male'},
    origin:{description:'Tempe',confidence:'caller_reported'}});
  assert.equal(result.call_first.record_id, row.id);
  assert.equal(result.primary, null);
});
