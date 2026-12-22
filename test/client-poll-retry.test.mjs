import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const code = readFileSync(new URL('../lib/client.js', import.meta.url), 'utf8');

function loadSeat(request) {
  let definition, seat;
  const attributes = new Map();
  const title = { setAttribute: (key, value) => attributes.set(key, value), removeAttribute: key => attributes.delete(key) };
  const effects = [];
  vm.runInNewContext(code, {
    window: { __ModuleLoader__: { load(module) { definition = module; } } },
    CSS: { escape: value => value },
    document: { styleSheets: [], adoptedStyleSheets: [], querySelector(selector) {
      if (selector === '[data-chat-call-id="v"]') return { querySelector: () => title };
      return null;
    }, querySelectorAll() { return []; } },
    fetch: request, setTimeout: () => 0, clearTimeout() {}, AbortController
  });
  const react = {
    createElement: (tag, props) => ({ tag, props }),
    useEffect: effect => effects.push(effect)
  };
  const client = definition.factory(name => name === 'react' ? react : {});
  const t = key => key;
  client.apply({
    effect() {},
    locale: { bind: () => t },
    slots: {
      inject: (_name, register) => register(),
      register(entry, render) {
        if (entry.name === 'conversation.input.right') seat = render;
      }
    }
  });
  return { effects, seat, attributes, t };
}

for (const [name, label] of [
  ['mo_image_generate', 'media.retryImage'], ['mo_image_edit', 'media.retryImage'],
]) test(name + ' shows retries in the running tool title and clears when the call settles', async () => {
  let url;
  const { seat, effects, t, attributes } = loadSeat(async path => {
    url = path;
    return Response.json({ attempt: 1, limit: 5 });
  });
  const root = { phase: 'start', name, callId: 'v' };
  let notify;
  const source = { getSnapshot: () => [{ root }], subscribe(fn) { notify = fn; return () => {}; } };
  const useChat = select => select({ timeline: { turnOrder: [1] }, nodes: { turnDataSource: () => source } });
  const outer = seat({ sessionId: 's', useChat, useSessions: select => select({}), t });
  outer.tag(outer.props);
  const cleanup = effects[0]();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(url, '/api/mo-image/poll-retry/' + encodeURIComponent('["s","v"]'));
  assert.equal(attributes.get('data-mo-retry'), label + ' (1/5)');
  delete root.phase;
  notify();
  assert.equal(attributes.size, 0);
  cleanup();
});
