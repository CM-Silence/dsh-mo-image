import assert from 'node:assert/strict';
import test from 'node:test';
import { installImageContext } from '../lib/image-context.js';

test('readable image attachments are passed by reference and image evidence expires at turn boundaries', async () => {
  const listeners = new Map();
  const services = {
    attachments: { imageHostPath: ({ id }) => id === 'unmapped' ? undefined : `/images/${id}.png` },
    fs: { processPathFromHostPath: (path) => path },
    sessions: { messageProjections: [{ type: 'image/offload' }] }
  };
  installImageContext({ on: (name, fn) => listeners.set(name, fn), get: (name) => services[name] });
  const image = (id) => ({ type: 'image', attachment: { id } });
  const message = (kind, content) => ({ role: 'user', source: { kind }, content });
  const events = [];
  const decisions = [];
  const session = {
    surface: { nodes: [] }, eventAt: (seq) => events[seq],
    deriveEventMessage: (event) => event.data.message ?? event.data,
    append(type, data) { decisions.push({ type, data }); }
  };
  const agent = { session };
  const append = (type, data) => {
    const seq = events.length;
    const event = { type, seq, data };
    events.push(event);
    session.surface.nodes.push(seq);
    listeners.get('session/event')(session, event);
  };
  const enter = (turn, messages) => listeners.get('agent/pre-step')({ agent, turn }, async () => ({ kind: 'enter', messages }));
  append('user/message', message('user', [image('history'), { type: 'text', text: 'local copy: /images/history.png' }]));
  append('user/message', message('user', [image('legacy')]));

  const source = message('user', [image('new'), image('unmapped'), { type: 'file', attachment: { id: 'other-file' } }]);
  const admitted = (await enter(1, [source])).messages[0];
  assert.equal(admitted.content.length, 4);
  assert.equal(admitted.content[0].offloaded, true);
  assert.equal(admitted.content[1].type, 'text');
  assert.match(admitted.content[1].text, /\/images\/new\.png/);
  assert.equal(admitted.content[2], source.content[1]);
  assert.equal(admitted.content[3], source.content[2]);
  assert.equal(source.content[0].offloaded, undefined);
  assert.deepEqual(decisions, [{ type: 'image/offload', data: { targets: [{ seq: 0, imageIndexes: [0] }] } }]);
  append('user/message', admitted);

  const evidence = message('ptc-mode', [image('result')]);
  assert.equal((await enter(1, [evidence])).messages[0], evidence);
  append('user/message', evidence);
  append('tool/result', { message: { content: [image('tool-image')] } });
  assert.equal(decisions.length, 1);
  listeners.get('agent/turn-stopping')({ agent });
  assert.deepEqual(decisions[1].data.targets, [{ seq: 3, imageIndexes: [0] }, { seq: 4, imageIndexes: [0] }]);

  append('tool/result', { message: { content: [image('cancelled-turn-image')] } });
  await enter(2, []);
  assert.deepEqual(decisions[2].data.targets, [{ seq: 5, imageIndexes: [0] }]);
});

test('uploaded images without an explicit local path are not offloaded into pathless placeholders', async () => {
  const listeners = new Map();
  const services = {
    attachments: { imageHostPath: ({ id }) => `/images/${id}.png` },
    fs: { processPathFromHostPath: (path) => path },
    sessions: { messageProjections: [{ type: 'image/offload' }] }
  };
  installImageContext({ on: (name, fn) => listeners.set(name, fn), get: (name) => services[name] });
  const image = (id) => ({ type: 'image', attachment: { id } });
  const message = (kind, content) => ({ role: 'user', source: { kind }, content });
  const events = [];
  const decisions = [];
  const session = {
    surface: { nodes: [] }, eventAt: (seq) => events[seq],
    deriveEventMessage: (event) => event.data.message ?? event.data,
    append(type, data) { decisions.push({ type, data }); }
  };
  const agent = { session };
  const append = (type, data) => {
    const seq = events.length;
    const event = { type, seq, data };
    events.push(event);
    session.surface.nodes.push(seq);
    listeners.get('session/event')(session, event);
  };
  append('user/message', message('user', [image('legacy')]));
  await listeners.get('agent/pre-step')({ agent, turn: 1 }, async () => ({ kind: 'enter', messages: [] }));
  listeners.get('agent/turn-stopping')({ agent });
  assert.deepEqual(decisions, []);
});

test('hosts without readable attachment paths keep images inline', async () => {
  const listeners = new Map();
  installImageContext({ on: (name, listener) => listeners.set(name, listener) });
  const image = { type: 'image', attachment: { id: 'original' } };
  const decision = { kind: 'enter', messages: [{ source: { kind: 'user' }, content: [image] }] };
  const admitted = await listeners.get('agent/pre-step')({ agent: { session: {} }, turn: 1 }, async () => decision);
  assert.equal(admitted, decision);
  assert.equal(image.offloaded, undefined);
});
