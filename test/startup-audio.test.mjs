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
  for(let i=0;i<340;i++) {
    if(i===30) send('connected');
    out.push(frame(i===5 ? .25 : i===50 ? .5 : 0,i>=35 && i<90 ? .75 : 0));
  }
  assert.deepEqual(messages,['ready']);
  assert.deepEqual(out.filter(x=>x>.01),[.25,.5]);
  assert.ok(out.indexOf(.25)>210);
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

test('a delayed greeting cannot trigger the missing-greeting timeout mid-word',()=>{
  const {send,frame,messages}=setup();
  send('connected');
  const out=[];
  for (let i=0;i<1000;i++) {
    out.push(frame(i===680 ? .4 : 0, i>=645 && i<780 ? .6 : 0));
    if(i<904) assert.equal(messages.length,0);
  }
  assert.deepEqual(messages,['ready']);
  assert.equal(out.filter(v=>v>.1).length,1);
  assert.ok(out.findIndex(v=>v>.1)>904);
  assert.ok(out.every(v=>v<.5));
});

test('digital silence before and between queued phrases keeps the stream active',()=>{
  const {send,frame}=setup();
  send('connected');
  const out=[];
  for(let i=0;i<340;i++){
    out.push(frame(i===20 ? .25 : i===63 ? .5 : i===22 ? .0005 : 0,i<90 ? .75 : 0));
  }
  const first=out.indexOf(.25),second=out.indexOf(.5);
  assert.ok(first>210);
  assert.equal(second-first,43);
  assert.equal(out[first+2],Math.fround(.0005));
  assert.ok(out.slice(first-15,second).every(v=>v!==0));
  assert.equal(out.at(-1),0);
});

test('continuous remote sound still has a bounded wait',()=>{
  const {send,frame,messages}=setup();
  send('connected');
  for(let i=0;i<2110;i++)frame(0,.5);
  assert.deepEqual(messages,['ready']);
});

test('a full greeting with the debugging notice finishes before queued speech plays', () => {
  const { send, frame, messages } = setup();
  send('connected');
  const out = [];
  for (let i = 0; i < 1600; i++) out.push(frame(i === 100 ? .25 : 0, .5));
  assert.deepEqual(messages, []);
  for (let i = 0; i < 300; i++) out.push(frame());
  assert.deepEqual(messages, ['ready']);
  assert.ok(out.indexOf(.25) > 1720);
  assert.equal(out.filter(value => value === .25).length, 1);
});
