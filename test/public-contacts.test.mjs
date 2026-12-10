import assert from 'node:assert/strict';
import test from 'node:test';
import { createServer } from 'node:http';
import { readContactFile, contactCatalogSchema, importPublicContacts, readContactInventory, contactGroups } from '../src/resources/public-contacts.mjs';
import { read211File, create211Pool, load211PostgresCatalog, import211Catalog } from '../src/resources/211-postgres.mjs';
import { gateDefinitions, gateAssignments } from '../src/resources/211-policy.mjs';
import { createKnowledgeService } from '../src/knowledge.mjs';
import { createLuna } from '../src/luna/search.mjs';
import { createApp } from '../src/app.mjs';
import { readConfig } from '../src/config.mjs';
import { createSessionService } from '../src/voice/sessions.mjs';
import { sessionConfig } from '../src/voice/realtime.mjs';

const contacts = await readContactFile();
const data = await read211File();
const config = readConfig({ CATALOG_BACKEND: '211-postgres' });
const snapshot = { ...data, gates: gateDefinitions.map((g) => ({ ...g, enabled: g.key === 'meals' })), resource_gates: gateAssignments(data) };
function setup(enabled = false) {
  const inventory = {status:'available',records:structuredClone(contacts.records).map((r) => ({...r,luna_enabled:enabled && r.review_status !== 'review_required'})),gates:contactGroups.map((g) => ({...g,enabled}))};
  const catalog = { snapshot: async () => structuredClone(snapshot), contactInventory: async () => structuredClone(inventory) };
  return { catalog, knowledge: createKnowledgeService({ catalog, config }) };
}

test('public contact directory separates public phones, mail, jurisdiction and unresolved source facts', () => {
  assert.equal(contacts.records.length,17);
  assert.equal(contacts.records.filter((r) => r.address).length,15);
  assert.equal(contacts.records.filter((r) => r.group === 'ua-testing').length,3);
  assert(contacts.records.every((r) => !r.luna_enabled && r.sources.length && r.phones.every((p) => p.source_url)));
  const department = contacts.records.find((r) => r.id === 'maricopa-adult-probation-contact');
  assert.equal(department.address,null);assert(department.mailing_address.startsWith('PO Box'));
  const mesa = contacts.records.find((r) => r.id === 'adcrr-mesa-regional');
  assert.equal(mesa.review_status,'source_checked_call_first');
  assert.deepEqual(mesa.phones.map((phone) => phone.kind), ['department_main']);
  const bcb = contacts.records.find((r) => r.id === 'maricopa-probation-black-canyon-building-bcb');
  assert(bcb.phones.every((p) => p.kind === 'department_main'));
  assert(contacts.records.filter((r) => r.group === 'ua-testing').every((r) => r.cautions.some((v) => v.includes('No universal monthly schedule'))));
});

test('contact validation rejects activation, duplicate IDs, misleading reporting addresses and unsupported phone sources', () => {
  for (const change of [
    (d) => { d.records[0].luna_enabled = true; },
    (d) => { d.records.push(d.records[0]); },
    (d) => { d.records.find((r) => r.kind === 'department_contact').address = 'Unverified reporting location'; },
    (d) => { d.records[0].phones[0].source_url = 'https://example.com/unsupported'; },
    (d) => { d.records[0].sources[0].url = 'https://user:secret@averhealth.com/locations/'; },
    (d) => { d.records[0].review_status = 'review_required'; d.records[0].review_note = null; },
  ]) { const copy = structuredClone(contacts);change(copy);assert.equal(contactCatalogSchema.safeParse(copy).success,false); }
});

test('operator preview shows staged contacts while Luna and its enabled listing browser cannot return them', async () => {
  const { catalog, knowledge } = setup();
  const overview = await knowledge.overview();
  assert.equal(overview.public_contacts.stored,17);assert.equal(overview.public_contacts.available,0);assert.equal(overview.public_contacts.search_enabled,false);
  assert.equal(overview.catalog_summary.resource_count,712);assert.equal(overview.catalog_summary.enabled_resource_count,127);
  assert.deepEqual(overview.scope.service_labels,['Meals']);assert(overview.public_contacts.groups.every((g) => !g.enabled));
  assert.equal((await knowledge.contacts({group:'ua-testing'})).items.length,3);
  const preview = await knowledge.contacts({q:'Mesa',group:'state-parole'});
  assert.equal(preview.total,1);assert.equal(preview.available,0);assert.equal(preview.items[0].review_status,'source_checked_call_first');
  const luna = createLuna({ catalog, scenarioTime:null });
  for (const need of ['Averhealth','UA testing','probation','parole','adcrr-phoenix-main']) {
    const result = await luna.searchResources({ needs:[need],origin:{description:'Phoenix',confidence:'caller_reported'},constraints:{} });
    assert.equal(result.candidates.length,0,need);assert.equal((await knowledge.resources({q:need})).total,0,need);
  }
});

test('unavailable contact inventory remains unknown and preview fails without exposing stale file data', async () => {
  const { catalog } = setup();catalog.contactInventory = async () => { throw new Error('private-db-error'); };
  const knowledge = createKnowledgeService({catalog,config});
  assert.equal((await knowledge.overview()).public_contacts.stored,null);
  assert.equal((await knowledge.overview()).public_contacts.available,null);
  assert.equal((await knowledge.overview()).enabled_listing_count,null);
  await assert.rejects(() => knowledge.contacts(),(error) => error.status === 503 && !error.message.includes('private-db-error'));
});

const input = (needs,origin='Phoenix') => ({needs,origin:{description:origin,confidence:'caller_reported'},constraints:{}});
test('enabled official contact lookup and knowledge browser share gates for both Mesa office address lookups', async () => {
  const {catalog,knowledge}=setup(true);const luna=createLuna({catalog,scenarioTime:null});
  const overview=await knowledge.overview();
  assert.equal(overview.enabled_listing_count,144);assert.equal(overview.public_contacts.available,17);
  assert.equal(overview.public_contacts.review_required,0);assert.equal(overview.public_contacts.search_enabled,true);
  assert.equal((await knowledge.resources({gate:'ua-testing'})).total,3);
  assert.equal((await knowledge.resources({gate:'adult-probation'})).total,11);
  assert.equal((await knowledge.resources({gate:'state-parole'})).total,3);
  assert.equal((await knowledge.resources({q:'adcrr-mesa-regional'})).total,1);
  const averaged=await luna.searchResources(input(['Averhealth Phoenix']));assert.equal(averaged.candidates.length,2);
  assert(averaged.candidates.every((r) => r.city==='Phoenix' && r.source.kind==='official_public_contact'));
  const office=await luna.searchResources(input(['Southport probation office']));
  assert.equal(office.candidates[0].name,'Southport Building / Adult Probation');
  assert.equal(office.candidates[0].phones[0].kind,'department_main');assert.equal(office.candidates[0].screening.assignment_status,'unconfirmed');
  const mesaProbation = await luna.searchResources({
    needs: ['Mesa adult probation office'],
    origin: { description: 'Unknown', confidence: 'unknown' },
    constraints: {},
  });
  assert.equal(mesaProbation.candidates[0].id, 'maricopa-probation-southeast-justice-center');
  assert.equal(mesaProbation.candidates[0].address, '222 E Javelina Ave., Suite 100, Mesa, AZ 85210');
  const mesaParole = await luna.searchResources({
    needs: ['Mesa parole office'],
    origin: { description: 'Unknown', confidence: 'unknown' },
    constraints: {},
  });
  assert.equal(mesaParole.candidates[0].id, 'adcrr-mesa-regional');
  assert.equal(mesaParole.candidates[0].address, '460 N Mesa Dr, Suite 110, Mesa, AZ 85201');
  assert.equal(mesaParole.candidates[0].phones[0].kind, 'department_main');
  assert.deepEqual(mesaParole.clarifications, []);
});

test('supervision ambiguity, unknown assignments and unsupported jurisdictions never pick a physical office',async()=>{
  const {catalog}=setup(true);const luna=createLuna({catalog,scenarioTime:null});
  for(const need of ['my PO','probation or parole','where should I report for parole']){
    const result=await luna.searchResources(input([need]));assert(result.clarifications.length>0);
    assert(result.candidates.every((r)=>r.kind==='department_contact' && r.address===null));
  }
  for(const need of ['federal probation office','juvenile parole office']){
    const result=await luna.searchResources(input([need]));assert.equal(result.candidates.length,0);assert(result.clarifications.length>0);
  }
  const mesaUa = await luna.searchResources(input(['Where do I go for my UA in Mesa?']));
  assert.deepEqual(mesaUa.candidates.map((row) => row.id), ['averhealth-mesa-country-club']);
  assert.equal(mesaUa.candidates[0].address, '423 N. Country Club Dr. Suite 19, Mesa, AZ 85201');
  assert.match(mesaUa.candidates[0].published_hours, /Monday through Friday noon to 8 PM/);
  assert.deepEqual(mesaUa.clarifications, []);
  assert.equal((await luna.resolveJourneyDestination(mesaUa.candidates[0].id)).address, mesaUa.candidates[0].address);
  const ua=await luna.searchResources(input(['my UA testing']));assert(ua.clarifications.some((v)=>v.includes('testing notice')));
  assert(ua.uncertainties.some((v)=>v.includes('No universal monthly UA schedule')));
});

test('mixed meals and public contacts retain source identities and a shared bounded result without unlocking rent',async()=>{
  const {catalog}=setup(true);const luna=createLuna({catalog,scenarioTime:null});
  const result=await luna.searchResources(input(['meals','Averhealth','rent']));
  assert(result.candidates.length<=5);assert(result.candidates.some((r)=>r.source.kind==='211_arizona_export'));
  assert(result.candidates.some((r)=>r.source.kind==='official_public_contact'));assert(result.unmatched_needs.includes('rent'));
  assert.equal(result.primary,null);assert.equal(result.backup,null);assert.equal(result.routing.status,'unavailable');
  assert(result.candidates.every((r)=>result.sources.some((s)=>s.record_id===r.id && s.source_id===r.source.id)));
  catalog.contactInventory=setup(false).catalog.contactInventory;
  assert.equal((await luna.searchResources(input(['Averhealth']))).candidates.length,0);
});

test('actual guest tool relay uses public-contact guidance and never labels government contacts as 211',async(t)=>{
  const {catalog}=setup(true);const luna=createLuna({catalog,scenarioTime:null});
  const sessions=createSessionService({provider:{open:async()=>({callId:'rtc_test',answerSdp:'v=0'}),hangup:async()=>true},luna,fictional:false});
  t.after(()=>sessions.close());const session=await sessions.start('v=0\r\nm=audio 9 RTP/AVP 0\r\n');
  const reply=await sessions.execute(session.id,session.token,{name:'luna_search_resources',call_id:'official-one',arguments:input(['probation'])});
  assert(reply.output.candidates.every((r)=>r.source.kind==='official_public_contact'));
  assert(reply.responseInstructions.includes('actual source'));assert(reply.responseInstructions.includes('assigned testing or reporting location'));
  const instructions=sessionConfig({...config,model:'test'}).instructions;
  assert(instructions.includes('official_public_contact'));assert(instructions.includes('mailing PO Box'));assert(instructions.includes('no universal monthly UA schedule'));
});

test('contact preview HTTP API retains origin checks, validates filters and exposes no activation operation', async (t) => {
  const { knowledge } = setup();
  const server = createServer(createApp({sessions:{},config,catalogKind:'postgres_211_arizona',knowledge})).listen(0,'127.0.0.1');
  await new Promise((resolve) => server.once('listening',resolve));t.after(() => new Promise((resolve) => server.close(resolve)));
  const url = `http://127.0.0.1:${server.address().port}/api/knowledge/contacts`;
  assert.equal((await fetch(url)).status,200);
  assert.equal((await fetch(url,{headers:{Origin:'https://untrusted.example'}})).status,403);
  for (const query of ['group=unknown','enabled=true','q='+encodeURIComponent('x'.repeat(161))]) assert.equal((await fetch(`${url}?${query}`)).status,400);
  assert.equal((await fetch(url,{method:'POST'})).status,404);
});

test('database import preserves gate choices, excludes review holds and keeps raw tables private', {skip:!process.env.AVA_211_TEST_DATABASE_URL}, async (t) => {
  const url = process.env.AVA_211_TEST_DATABASE_URL;
  const pool = create211Pool(url);t.after(() => pool.end());
  await importPublicContacts(pool,contacts);
  await pool.query('UPDATE luna_contacts.gates SET enabled=false');
  await importPublicContacts(pool,contacts);
  const inventory = await readContactInventory(pool);assert.equal(inventory.status,'available');
  assert.deepEqual(inventory.records.map(({luna_enabled,...r}) => r).sort((a,b) => a.id.localeCompare(b.id)),[...contacts.records].sort((a,b) => a.id.localeCompare(b.id)));
  const smaller = structuredClone(contacts);smaller.records.pop();await assert.rejects(() => importPublicContacts(pool,smaller));
  assert.equal((await readContactInventory(pool)).records.length,17);
  assert(inventory.records.every((r) => !r.luna_enabled));
  await pool.query('UPDATE luna_contacts.gates SET enabled=true');
  const withHold = structuredClone(contacts);
  const heldOffice = withHold.records.find((r) => r.id === 'adcrr-mesa-regional');
  heldOffice.review_status = 'review_required';
  heldOffice.review_note = 'Test fixture for a held contact.';
  await importPublicContacts(pool,withHold);
  const enabled = await readContactInventory(pool);assert.equal(enabled.records.filter((r) => r.luna_enabled).length,16);
  assert(!enabled.records.find((r) => r.id==='adcrr-mesa-regional').luna_enabled);
  const client = await pool.connect();const role = `ava_contact_test_${process.pid}`;
  try {
    await client.query('BEGIN');await client.query(`CREATE ROLE ${role} NOLOGIN`);
    await client.query(`GRANT USAGE ON SCHEMA luna211 TO ${role}`);await client.query(`GRANT SELECT ON luna211.public_contacts_preview TO ${role}`);
    await client.query(`SET LOCAL ROLE ${role}`);
    assert.equal((await client.query('SELECT * FROM luna211.public_contacts_preview')).rowCount,17);
    await assert.rejects(() => client.query('SELECT * FROM luna_contacts.records'),(error) => error.code === '42501');
  } finally { await client.query('ROLLBACK');client.release(); }
  // Same runtime adapter gives the dashboard an explicit preview without adding
  // contacts to the model's 211 snapshot or changing its 211 gates.
  await import211Catalog(pool,data);
  const catalog = await load211PostgresCatalog(url);t.after(() => catalog.close());
  assert.equal((await catalog.contactInventory()).records.length,17);
  assert.equal((await catalog.snapshot()).resources.length,712);
  assert.deepEqual((await catalog.snapshot()).gates.map(({ key }) => key), gateDefinitions.map(({ key }) => key).sort());
});
