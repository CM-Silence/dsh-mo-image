import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const code = readFileSync(new URL('../lib/client.js', import.meta.url), 'utf8');

function setup({ roster, send, input, failCreate } = {}) {
  const events = [];
  const services = {
    'remote.agentPresets': { list: async () => ({ ok: !!roster, value: roster }) },
    workspaces: { list: { getSnapshot: () => ({ items: [{ workspaceId: 'current', sessionIds: ['old'] }] }) } },
    uiWorkspace: { openSession: id => events.push(['open', id]) },
    sessions: {
      list: { getSnapshot: () => ({ byId: { old: { id: 'old', retainedBy: { mainView: true } } } }) },
      async create(options) {
        events.push(['create', { ...options }]);
        if (failCreate) throw new Error('offline');
        return 'new';
      },
      async using(id, _options, run) {
        events.push(['using', id]);
        const conversation = { send: send || (prompt => events.push(['send', prompt])), input };
        return run({ binding: { sessionId: id, ctx: { get: key => key === 'conversation' && conversation } } });
      }
    }
  };
  let module, settings;
  const state = [];
  let index = 0;
  const react = {
    Fragment: 'Fragment',
    createElement: (tag, props, ...children) => ({ tag, props, children }),
    useState(initial) {
      const slot = index++;
      if (!(slot in state)) state[slot] = initial;
      return [state[slot], value => { state[slot] = value; }];
    },
    useRef: value => state[index++] ??= { current: value }
  };
  vm.runInNewContext(code, {
    window: { __ModuleLoader__: { load: value => { module = value; } } },
    document: { styleSheets: [], adoptedStyleSheets: [], querySelector: () => null, querySelectorAll: () => [] },
    fetch: async () => new Response('{}', { status: 503 }),
    setTimeout: () => 0, clearTimeout() {}, AbortController, AbortSignal
  });
  const client = module.factory(name => name === 'react' ? react : {});
  client.apply({
    effect() {}, get: key => services[key],
    slots: {
      inject: (_name, register) => register(),
      register(entry) { if (entry.name === 'settings.section' && entry.id === 'mo-image-models') settings = entry.inject(); }
    }
  });
  const dialog = () => {
    index = 0;
    const form = client.__test.ModelSetupDialog({
      t: settings.t, onClose: () => events.push(['dismiss']),
      onStart: value => settings.setupChat(value, () => events.push(['close settings']))
    });
    const find = (node, match) => {
      if (!node?.tag) return;
      if (match(node)) return node;
      return node.children.map(child => find(child, match)).find(Boolean);
    };
    const field = find(form, node => node.tag === 'input').props;
    const confirm = find(form, node => node.tag === 'button' && node.children[0] === settings.t('setup.confirm'));
    return { field, confirm: confirm?.props, error: find(form, node => node.props?.role === 'alert') };
  };
  return { events, dialog, fill: value => dialog().field.onChange({ target: { value } }) };
}

for (const [label, roster, standard] of [
  ['selectable', { presets: [{ id: 'ptc' }, { id: 'standard' }] }, true],
  ['legacy', { presets: [], legacyIds: ['standard'], unavailable: { standard: { id: 'standard' } } }, true],
  ['broken', { presets: [{ id: 'standard', broken: 'missing' }] }, false],
  ['older host', null, false]
]) {
  test('setup opens one new image configuration chat in the current workspace · ' + label, async () => {
    const { events, dialog, fill } = setup({ roster });
    fill('  Example Provider  ');
    dialog().field.onKeyDown({ key: 'Enter', nativeEvent: { isComposing: true } });
    assert.deepEqual(events, []);
    const confirm = dialog().confirm.onClick;
    await Promise.all([confirm(), confirm()]);
    assert.deepEqual(events.slice(0, 4), [
      ['create', { workspaceId: 'current', ...(standard && { agentPreset: 'standard' }) }],
      ['using', 'new'], ['open', 'new'], ['close settings']
    ]);
    assert.match(events[4][1], /^\/mo-model-setup .*生图模型.*"Example Provider"/);
    assert.deepEqual(events.slice(5), [['dismiss']]);
  });
}

test('setup rejects credentials and extra skill commands and keeps valid input on creation failure', async () => {
  const { events, dialog, fill } = setup({ failCreate: true });
  for (const value of [' ', 'sk-example', 'https://relay.example/?api_key=private', 'example /mo-image-editing now']) {
    fill(value);
    assert.equal(dialog().confirm.disabled, true);
    await dialog().confirm.onClick();
  }
  assert.deepEqual(events, []);
  fill('Example');
  await dialog().confirm.onClick();
  assert.equal(dialog().field.value, 'Example');
  assert.ok(dialog().error);
  assert.equal(dialog().confirm.disabled, false);
});

test('failure to send only requests a draft in the new conversation and keeps an existing draft', async () => {
  let draft;
  const { dialog, fill } = setup({
    send() { throw new Error('offline'); },
    input: { requestDraftInitialization(binding, options) { draft = { ...options, id: binding.sessionId }; return 'applied'; } }
  });
  fill('https://example.test/docs');
  await dialog().confirm.onClick();
  assert.equal(draft.id, 'new');
  assert.equal(draft.whenDraftExists, 'keep');
  assert.match(draft.prompt, /^\/mo-model-setup .*https:\/\/example.test\/docs/);
});
