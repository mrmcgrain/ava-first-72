import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

function setup() {
  let Processor;
  const messages = [];
  runInNewContext(readFileSync(new URL('../web/public/ava-startup.js',import.meta.url),'utf8'), {
    sampleRate: 1000,
    AudioWorkletProcessor: class {port = {postMessage:m=>messages.push(m)}},
    registerProcessor: (_,p)=>{Processor=p},
  });
  const node = new Processor();
  const send = data => node.port.onmessage({data});
  const frame = (mic=0,remote=0) => {
    const samples = value => new Float32Array(10).fill(value);
    const out = samples(0);
    node.process([[samples(mic)],[samples(remote)]],[[out]]);
    return out[0];
  };
  return {node,send,frame,messages};
}

test('early words captured before connection and through the greeting play exactly once, in order',()=>{
  const {send,frame,messages,node}=setup();
  const out=[];
  for(let i=0;i<250;i++) {
    if(i===30) send('connected');
    out.push(frame(i===5 ? .25 : i===50 ? .5 : 0,i>=35 && i<90 ? .75 : 0));
  }
  assert.deepEqual(messages,['ready']);
  assert.deepEqual(out.filter(x=>x>.01),[.25,.5]);
  assert.ok(out.indexOf(.25)>125);
  assert.equal(node.queue,null);
  assert.equal(frame(.125),.125);
});

test('silent remote cannot hold input indefinitely, and cancellation discards queued sound',()=>{
  const {send,frame,messages,node}=setup();
  send('connected');
  for(let i=0;i<740;i++)frame();
  assert.deepEqual(messages,['ready']);
  send('stop');
  assert.equal(node.queue,null);
  assert.equal(node.process([],[]),false);
});
