import assert from 'node:assert/strict';
import test from 'node:test';
import { readMeetingFile, meetingCatalogSchema, importMeetings } from '../src/resources/meeting-catalog.mjs';
import { create211Pool } from '../src/resources/211-postgres.mjs';

const data=await readMeetingFile();
const usable=data.sources.filter((s)=>s.status!=='failed');
const count=usable.reduce((sum,s)=>sum+s.meetings.length,0);

test('meeting snapshot reuses source IDs, schedule validation and timezone provenance while remaining disabled',()=>{
  assert(count>0);assert(data.adapter_provenance.length>0);assert(data.sources.every((s)=>s.luna_enabled===false));
  for(const source of usable)for(const m of source.meetings){
    assert(m.sourceMeetingId);assert(m.timezone);assert.equal(m.state,'AZ');assert.equal(m.onlineNotes,null);
  }
});

test('meeting import rejects duplicate IDs, invalid schedules and credential-bearing join links',()=>{
  for(const change of [
    (d)=>{const s=d.sources.find((s)=>s.meetings.length);s.meetings.push(s.meetings[0]);s.normalized_count++;},
    (d)=>{d.sources.find((s)=>s.meetings.length).meetings[0].startTime='25:00';},
    (d)=>{d.sources.find((s)=>s.meetings.length).meetings[0].onlineUrl='https://example.com/join?pwd=test';},
    (d)=>{d.sources.find((s)=>s.meetings.length).meetings[0].onlineUrl='https://example.com/join/Password/test';},
  ]){const copy=structuredClone(data);change(copy);assert.equal(meetingCatalogSchema.safeParse(copy).success,false);}
});

test('meeting database staging is idempotent, disabled and preserves records when a source fails', {skip:!process.env.AVA_211_TEST_DATABASE_URL},async(t)=>{
  const pool=create211Pool(process.env.AVA_211_TEST_DATABASE_URL);t.after(()=>pool.end());
  await importMeetings(pool,data);await importMeetings(pool,data);
  const rows=await pool.query('SELECT count(*)::integer AS total,count(*) FILTER(WHERE enabled)::integer AS enabled FROM luna_meetings.meetings');
  assert.equal(rows.rows[0].total,count);assert.equal(rows.rows[0].enabled,0);
  const sources=await pool.query('SELECT count(*) FILTER(WHERE enabled)::integer AS enabled FROM luna_meetings.sources');assert.equal(sources.rows[0].enabled,0);
  const failed=structuredClone(data);const source=failed.sources.find((s)=>s.meetings.length);source.meetings=[];source.status='failed';source.normalized_count=0;source.rejected_count=0;
  await importMeetings(pool,failed);
  assert.equal((await pool.query('SELECT count(*)::integer AS total FROM luna_meetings.meetings')).rows[0].total,count);
});
