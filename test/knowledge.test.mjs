import assert from 'node:assert/strict';
import test from 'node:test';
import { createServer } from 'node:http';
import { createKnowledgeService } from '../src/knowledge.mjs';
import { read211File } from '../src/resources/211-postgres.mjs';
import { gateDefinitions, gateAssignments } from '../src/resources/211-policy.mjs';
import { loadFixtureCatalog } from '../src/resources/catalog.mjs';
import { createApp } from '../src/app.mjs';
import { readConfig } from '../src/config.mjs';

const data = await read211File();
const config = readConfig({ CATALOG_BACKEND: '211-postgres', OPENAI_API_KEY: 'private-test-key-not-for-dashboard', DATABASE_URL: 'postgresql://test:private-test-password@localhost/ava_first_72_test' });
function setup() {
  const snapshot = { ...structuredClone(data), gates: gateDefinitions.map((g) => ({ key:g.key,label:g.label,enabled:g.key==='meals' })), resource_gates:gateAssignments(data) };
  const catalog = { snapshot: async()=>structuredClone(snapshot), meetingInventory:async()=>({status:'available',sources:[
    {source_key:'phoenix-aa',record_count:1891,status:'partial',rejected_count:2,fetched_at:'2026-11-21T19:31:27Z',record:{name:'DISABLED_MEETING_RECORD_MUST_NOT_LEAK'}},
    {source_key:'tucson-aa',record_count:519,status:'success',rejected_count:0},
    {source_key:'arizona-na',record_count:472,status:'success',rejected_count:0},
    {source_key:'arizona-cma',record_count:73,status:'success',rejected_count:0},
    {source_key:'arizona-ma',record_count:0,status:'failed_preserved',rejected_count:0},
  ]}) };
  return {snapshot,catalog,knowledge:createKnowledgeService({catalog,config,now:()=> '2026-11-21T20:00:00.000Z'})};
}

test('knowledge overview separates enabled data, stored categories, meeting summaries and feature scope',async()=>{
  const {knowledge}=setup();const result=await knowledge.overview();
  assert.deepEqual(result.channels, { web_configured: true, sip_configured: false, sip_sms: false });
  assert.equal(result.catalog_summary.resource_count,712);assert.equal(result.catalog_summary.enabled_resource_count,127);
  assert.deepEqual(result.scope.service_labels,['Meals']);assert.equal(result.meetings.stored,2955);assert.equal(result.meetings.available,0);
  assert.equal(result.meetings.search_enabled,false);assert.equal(result.gates.find((g)=>g.key==='food').available,0);
  assert.equal(result.gates.find((g)=>g.key==='food').stored,437);assert.equal(result.gates.find((g)=>g.key==='meals').stored,127);
  assert.equal(result.meetings.sources.find((s)=>s.key==='arizona-ma').status,'failed_preserved');
  assert(result.scope.features.find((f)=>f.key==='resource_search').enabled);assert(!result.scope.features.find((f)=>f.key==='routing').enabled);
  assert(!JSON.stringify(result).includes('DISABLED_MEETING_RECORD'));assert(!JSON.stringify(result).includes(config.apiKey));assert(!JSON.stringify(result).includes('private-test-password'));
});

test('knowledge reports the active SIP handler independently of catalog gates', async () => {
  const { catalog } = setup();
  const result = await createKnowledgeService({ catalog, config, sipConfigured: true }).overview();
  assert.deepEqual(result.channels, { web_configured: true, sip_configured: true, sip_sms: false });
  assert.equal(result.gates.find((gate) => gate.key === 'rent').enabled, false);
  assert.equal(result.gates.find((gate) => gate.key === 'state-parole').kind, 'contact');
});

test('knowledge listing browser cannot reveal disabled categories or records, including direct ID/name searches',async()=>{
  const {knowledge}=setup();
  const all=await knowledge.resources({limit:'50'});assert.equal(all.total,119); // Eight mixed-service records include shelter or confidential intake details.
  for (const q of ['R0023','R0012','R0272']) assert.deepEqual((await knowledge.resources({q})).items, []);
  assert.equal(all.items.length,50);
  const second=await knowledge.resources({offset:'50',limit:'50'});assert(!second.items.some((r)=>all.items.some((a)=>a.id===r.id)));
  for(const row of all.items)assert.deepEqual(row.services,['meals']);
  for(const query of [{gate:'rent'},{q:'R0001'},{q:data.resources[0].name},{gate:'food'}]){
    const result=await knowledge.resources(query);assert.equal(result.total,0);assert.deepEqual(result.items,[]);
  }
  const named=await knowledge.resources({q:'Next Phase Family Dining Room'});assert.equal(named.items[0].id,'R0405');assert.equal(named.items[0].review_status,'imported_unverified');
});

test('knowledge view follows current gates without a server restart and fails closed when catalog reads fail',async()=>{
  const {knowledge,snapshot,catalog}=setup();
  snapshot.gates.find((g)=>g.key==='meals').enabled=false;
  assert.equal((await knowledge.overview()).catalog_summary.enabled_resource_count,0);assert.equal((await knowledge.resources()).items.length,0);
  catalog.snapshot=async()=>{throw new Error('private-db-detail');};await assert.rejects(()=>knowledge.resources());
});

test('unknown meeting inventory stays unknown and fixture mode is explicitly fictional',async()=>{
  const {catalog}=setup();catalog.meetingInventory=async()=>({status:'unavailable',sources:[]});
  assert.equal((await createKnowledgeService({catalog,config}).overview()).meetings.stored,null);
  const fixture=await loadFixtureCatalog();const service=createKnowledgeService({catalog:fixture,config:readConfig({})});
  const overview=await service.overview();assert.equal(overview.fictional,true);assert.equal(overview.catalog_summary.enabled_resource_count,2);
  assert((await service.resources()).items.every((r)=>r.fictional));
});

test('knowledge HTTP endpoints validate pagination, retain origin checks and expose no write operations',async(t)=>{
  const {knowledge}=setup();
  const app=createApp({sessions:{},config,catalogKind:'postgres_211_arizona',knowledge});
  const server=createServer(app).listen(0,'127.0.0.1');await new Promise((r)=>server.once('listening',r));
  t.after(()=>new Promise((r)=>server.close(r)));
  const base=`http://127.0.0.1:${server.address().port}`;
  const response=await fetch(`${base}/api/knowledge`);assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'no-store');
  for(const path of ['/api/knowledge','/api/knowledge/resources'])assert.equal((await fetch(base+path,{headers:{Origin:'https://untrusted.example'}})).status,403);
  for(const query of ['limit=51','offset=-1','q='+encodeURIComponent('x'.repeat(161)),'gate=meals&enabled=true'])assert.equal((await fetch(`${base}/api/knowledge/resources?${query}`)).status,400);
  assert.equal((await fetch(`${base}/api/knowledge/resources?gate=rent`)).status,200);
  assert.equal((await fetch(`${base}/api/knowledge`,{method:'POST'})).status,404);
  assert.equal((await fetch(`${base}/api/knowledge/resources`,{method:'PATCH'})).status,404);
});
