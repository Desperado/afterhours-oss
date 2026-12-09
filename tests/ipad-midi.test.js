'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

test('iPad MIDI preserves endpoint identity, frames USB input and sends DAW feedback', async () => {
  const calls = [];
  const endpoints = [
    {id: '41', name: 'MPK mini IV MIDI', type: 'input', manufacturer: 'Akai Professional'},
    {id: '42', name: 'MPK mini IV DAW', type: 'output', manufacturer: 'Akai Professional'},
  ];
  const context = {
    navigator: {},
    location: {origin: 'http://127.0.0.1:38765'},
    EventTarget,
    Event,
    performance: {now: () => 1000},
    webkit: {
      messageHandlers: {
        studioMIDI: {
          async postMessage(body) {
            calls.push(body);
            if (body.op === 'connect') return endpoints;
          },
        },
      },
    },
  };
  context.window = context;
  vm.runInNewContext(fs.readFileSync(require.resolve('../ipad/MIDI.js'), 'utf8'), context);
  const access = await context.navigator.requestMIDIAccess({sysex: true});
  const input = access.inputs.get('41'),
    output = access.outputs.get('42');
  const played = [],
    readbacks = [];
  input.onmidimessage = e => played.push(Array.from(e.data));
  input.addEventListener('midimessage', e => readbacks.push(Array.from(e.data)));
  const receive = bytes => context.afterhoursCoreMIDI.receive('41', bytes);
  receive([0x90, 60]);
  receive([98, 61, 110, 0x80, 60, 0, 61, 0, 0xb0, 70, 96]);
  const dump = [...fs.readFileSync(require.resolve('./fixtures/mpk-mini-plus-slot-8.syx'))];
  receive(dump.slice(0, 220));
  receive([0xf8, ...dump.slice(220)]);
  assert.deepEqual(played, [
    [0x90, 60, 98],
    [0x90, 61, 110],
    [0x80, 60, 0],
    [0x80, 61, 0],
    [0xb0, 70, 96],
    [0xf8],
    dump,
  ]);
  assert.deepEqual(readbacks, played);
  assert.equal(await output.open(), output);
  output.send([0xf0, 0x7e, 0x7f, 6, 1, 0xf7]);
  output.send([0xf8], 1020);
  output.clear();
  assert.deepEqual(JSON.parse(JSON.stringify(calls.slice(1))), [
    {op: 'send', id: '42', bytes: [0xf0, 0x7e, 0x7f, 6, 1, 0xf7], delay: 0},
    {op: 'send', id: '42', bytes: [0xf8], delay: 20},
    {op: 'clear', id: '42'},
  ]);
  let changes = 0;
  access.onstatechange = () => changes++;
  context.afterhoursCoreMIDI.ports(endpoints);
  assert.equal(access.inputs.get('41'), input);
  context.afterhoursCoreMIDI.ports([]);
  assert.equal(input.state, 'disconnected');
  receive([0x90, 72, 127]);
  assert.equal(played.length, 7);
  context.afterhoursCoreMIDI.ports(endpoints);
  assert.equal(access.inputs.get('41').state, 'connected');
  assert.equal(changes, 3);
});
