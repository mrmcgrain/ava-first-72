import assert from 'node:assert/strict';
import test from 'node:test';
import { canRefer, screeningQuestion } from '../src/luna/shelter.mjs';
import { buildInstructions } from '../src/voice/prompt.mjs';
import { buildLiveInstructions } from '../src/voice/live-prompt.mjs';
import { searchTool } from '../src/luna/contracts.mjs';

test('shelter screening asks for missing details only across text and live voice', () => {
  const ask = constraints => screeningQuestion({ needs: ['domestic abuse shelter'], constraints });
  assert.match(ask({}), /age in years and gender/);
  assert.doesNotMatch(ask({age: 21}), /age/);
  assert.doesNotMatch(ask({gender: 'male'}), /gender/);
  assert.equal(ask({age:21,gender:'female'}), undefined);
  assert.equal(screeningQuestion({needs:['substance abuse'], constraints:{}}), undefined);
  assert.ok(searchTool.parameters.properties.constraints.properties.gender);
  for (const prompt of [buildInstructions(null,{fictional:false}),buildLiveInstructions({fictional:false})]) {
    assert.match(prompt, /age in years and gender/);
    assert.match(prompt, /never infer/);
  }
});

test('unreviewed abuse locations cannot leak through another service gate', () => {
  for (const gender of ['female','male','nonbinary','other']) {
    for (const name of ["Women's domestic violence program", "Men's abuse center", 'Emergency shelter']) {
      assert.equal(canRefer({name},new Set(['food']),{age:36,gender}), false);
    }
  }
  assert.equal(canRefer({name:'Substance abuse support'},new Set(['substance-use'])), true);
});

test('public shelters without demographic requirements qualify as call-first leads', () => {
  const scope = new Set(['shelter']);
  const client = {age:37,gender:'male'};
  for (const eligibility_text of [null, '', 'No restrictions', 'Adults 18+', 'Adults age 18 and older']) {
    assert.equal(canRefer({name:'General shelter',eligibility_text},scope,client),true);
  }
  for (const name of ['Women’s emergency shelter','Youth emergency shelter','Confidential emergency shelter',
    'Domestic violence emergency shelter','Emergency shelter referrals','Emergency shelter for ages 18-24']) {
    assert.equal(canRefer({name},scope,client),false);
  }
  assert.match(buildInstructions(null,{fictional:false}), /call to confirm intake and bed availability/);
});
