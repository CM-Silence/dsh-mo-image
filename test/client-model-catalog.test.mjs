import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../lib/client.js', import.meta.url), 'utf8');

const FETCHED = {
  ok: true,
  models: ['alpha-model', 'beta-model', 'gamma-model', 'delta-model'],
  allModels: ['alpha-model', 'beta-model', 'gamma-model', 'delta-model', 'chat-model'],
  filteredCount: 1,
  names: {
    'alpha-model': 'Alpha',
    'gamma-model': 'Gamma Model'
  }
};

/** 协议清单：拉取模型列表要有「这条协议支持列模型」的声明（真机也一样）。 */
const DEFAULT_ADAPTERS = [
  { id: 'openai-images', label: 'protocol.openai-images', local: false, supportsModels: true }
];

/** 宿主下发的内置提供商预设（测试里可以换成真清单）。 */
const DEFAULT_PRESETS = [
  { id: 'openai', name: 'OpenAI', baseUrl: 'https://api.openai.com/v1', adapter: 'openai-images', models: [], website: 'https://platform.openai.com/api-keys' }
];

/** A stateful React stand-in, so clicks and drags re-render the settings section. */
function createHarness({
  config, modelsResponse = FETCHED, adapters = DEFAULT_ADAPTERS, primitives = null,
  presets = DEFAULT_PRESETS, legacyWebView = false, islandForm, configReadFailures = 0, onConfigWrite
} = {}) {
  let loaded = null;
  let dirty = false;
  const hookStores = new Map();
  const effects = [];
  const listeners = new Map();
  const portals = [];
  let hostConfig = config;
  let currentHooks = null;
  let hookIndex = 0;

  const React = {
    createElement(type, props, ...children) { return { type, props: props || {}, children }; },
    Fragment: 'Fragment',
    useState(initial) {
      const index = hookIndex++;
      const hooks = currentHooks;
      if (!(index in hooks)) hooks[index] = typeof initial === 'function' ? initial() : initial;
      return [hooks[index], (next) => {
        hooks[index] = typeof next === 'function' ? next(hooks[index]) : next;
        dirty = true;
      }];
    },
    useEffect(effect, deps) {
      const index = hookIndex++;
      if (!islandForm) return;
      const hooks = currentHooks;
      const previous = hooks[index];
      if (!previous || !deps || deps.some((dep, i) => dep !== previous.deps?.[i])) {
        effects.push(() => {
          previous?.cleanup?.();
          hooks[index] = { deps, cleanup: effect() };
        });
      }
    },
    useLayoutEffect() { hookIndex += 1; },
    useMemo(fn) { hookIndex += 1; return fn(); },
    useCallback(fn) { hookIndex += 1; return fn; },
    useRef(value) {
      const index = hookIndex++;
      if (!(index in currentHooks)) currentHooks[index] = { current: value };
      return currentHooks[index];
    }
  };
  const window = {
    __ModuleLoader__: { load(definition) { loaded = definition; } },
    ...(islandForm === 'panel' && { __DSH_BOOT__: { entries: [{ id: 'dsh-codex-selector' }] } }),
    addEventListener(type, listener) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(listener);
    },
    removeEventListener(type, listener) { listeners.get(type)?.delete(listener); },
    dispatchEvent(event) { for (const listener of listeners.get(event.type) || []) listener(event); }
  };
  const document = {
    documentElement: { getAttribute(name) { return name === 'data-dsh-go-island-form' ? islandForm : null; } },
    addEventListener() {}, removeEventListener() {},
    querySelectorAll() { return []; }, querySelector() { return null; }, getElementById() { return null; },
    createElement() { return { id: '', textContent: '', parentNode: null }; },
    head: { appendChild() {} }, body: {}, styleSheets: [], adoptedStyleSheets: []
  };
  const fetchCalls = [];
  const context = {
    window, document, React, console,
    Event: class Event { constructor(type) { this.type = type; } },
    CustomEvent: class CustomEvent { constructor(type, init) { this.type = type; this.detail = init && init.detail; } },
    MutationObserver: class { observe() {} disconnect() {} },
    AbortSignal: legacyWebView ? {} : globalThis.AbortSignal,
    AbortController: globalThis.AbortController, Response: globalThis.Response,
    fetch: async (url, init) => {
      const method = (init && init.method) || 'GET';
      fetchCalls.push({ url: String(url), method: method, body: init && init.body, signal: init && init.signal });
      if (String(url).endsWith('/api/mo-image/models')) {
        return new Response(JSON.stringify(modelsResponse), { status: 200, headers: { 'content-type': 'application/json' } });
      }
      if (url === '/api/mo-image/config' && method === 'GET' && configReadFailures > 0) {
        configReadFailures--;
        return Response.json({ error: 'Configuration unavailable' }, { status: 503 });
      }
      if (url === '/api/mo-image/config' && method === 'POST' && onConfigWrite) {
        const response = await onConfigWrite();
        if (response) return response;
      }
      // 保存走的是「服务端回写一份权威配置」那条路：回的是**刚发上去的**那份，
      // 不是打开页面时的旧配置——否则保存后的列表看起来什么都没发生。
      const saved = method === 'POST' && init && init.body ? JSON.parse(init.body).config : null;
      return new Response(JSON.stringify({
        ok: true, config: saved || hostConfig, adapters,
        providerPresets: presets,
        localPresets: []
      }), { status: 200, headers: { 'content-type': 'application/json' } });
    },
    setTimeout: () => 0, clearTimeout() {}, URL
  };
  vm.createContext(context);
  if (legacyWebView) vm.runInContext('delete Object.hasOwn', context);
  vm.runInContext(source, context, { filename: 'client.js' });
  const api = loaded.factory((name) => {
    if (name === 'react') return React;
    if (name === 'react-dom') return { createPortal(node) { portals.push(node); return node; } };
    if (name === '@deepseek-ai/dsh-client-ui-primitives' && primitives) return primitives;
    return {};
  });

  const dictionaries = new Map();
  const locale = {
    active: 'en',
    register(ns, dicts) { dictionaries.set(ns, dicts); return () => {}; },
    bind(ns) { return (key, params) => {
      const dicts = dictionaries.get(ns) || {};
      let template = key;
      for (const lang of [locale.active, 'en']) { const hit = dicts[lang] && dicts[lang][key]; if (typeof hit === 'string') { template = hit; break; } }
      if (!params) return template;
      return template.replace(/\{(\w+)\}/g, (match, name) => name in params ? String(params[name]) : match);
    }; },
    getSnapshot() { return { active: locale.active, revision: 0, locales: [] }; },
    subscribe() { return () => {}; }
  };
  const registrations = [];
  api.apply({
    effect(fn) { const d = fn(); return typeof d === 'function' ? d : () => {}; },
    slots: { inject(_key, callback) { callback(); }, register(definition, component) { registrations.push({ definition, component }); return () => {}; } },
    locale: legacyWebView ? undefined : locale
  });

  function render(node) {
    if (node === null || node === undefined) return null;
    if (Array.isArray(node)) return node.map(render);
    if (typeof node !== 'object') return node;
    if (typeof node.type === 'function') {
      if (!hookStores.has(node.type)) hookStores.set(node.type, []);
      const previous = currentHooks;
      currentHooks = hookStores.get(node.type);
      hookIndex = 0;
      // React hands children to a component through props; mirror that.
      const props = Object.assign({}, node.props || {});
      if (node.children && node.children.length) props.children = node.children.length === 1 ? node.children[0] : node.children;
      const output = node.type(props);
      currentHooks = previous;
      return render(output);
    }
    return { type: node.type, props: node.props || {}, children: (node.children || []).map(render) };
  }

  function renderRoot(slot = 'settings.section') {
    const entry = registrations.find(({ definition }) => definition.name === slot);
    for (let i = 0; i < 12; i += 1) {
      dirty = false;
      const tree = render({ type: entry.component, props: entry.definition.inject(), children: [] });
      for (const effect of effects.splice(0)) effect();
      if (!dirty) return tree;
    }
    throw new Error('render did not settle');
  }

  return {
    fetchCalls, renderRoot, portals, registrations,
    setHostConfig(next) { hostConfig = next; },
    failNextConfigRead() { configReadFailures++; }
  };
}

function walk(node, visit) {
  if (node === null || node === undefined) return;
  if (Array.isArray(node)) { for (const item of node) walk(item, visit); return; }
  if (typeof node !== 'object') return;
  visit(node);
  for (const child of node.children || []) walk(child, visit);
}

function findAll(node, predicate) {
  const out = [];
  walk(node, (item) => { if (predicate(item)) out.push(item); });
  return out;
}

function classTokens(node) {
  const value = node && node.props && node.props.className;
  return typeof value === 'string' ? value.split(/\s+/).filter(Boolean) : [];
}

function hasClass(node, local) {
  return classTokens(node).some((token) => token === local || token.endsWith('_' + local));
}

function textOf(node, out = []) {
  if (node === null || node === undefined) return out;
  if (typeof node === 'string' || typeof node === 'number') { out.push(String(node)); return out; }
  if (Array.isArray(node)) { for (const item of node) textOf(item, out); return out; }
  for (const child of node.children || []) textOf(child, out);
  return out;
}

function findButton(node, label) {
  return findAll(node, (item) => item.type === 'button' && textOf(item).join('').includes(label))[0] || null;
}

function modelRows(tree) {
  return findAll(tree, (node) => hasClass(node, 'modelEntry')).map((row) => {
    const inputs = findAll(row, (node) => node.type === 'input' && node.props.type === 'text');
    return {
      row,
      id: inputs[0] && inputs[0].props.value,
      name: inputs[1] && inputs[1].props.value,
      idInput: inputs[0],
      nameInput: inputs[1],
      handle: findAll(row, (node) => hasClass(node, 'modelDragHandle'))[0] || null
    };
  });
}

function candidateRows(tree) {
  return findAll(tree, (node) => node.type === 'li' && hasClass(node, 'candidate')).map((row) => {
    const checkbox = findAll(row, (node) => node.type === 'input' && node.props.type === 'checkbox')[0];
    const idNode = findAll(row, (node) => hasClass(node, 'candidateId'))[0];
    return { id: idNode ? textOf(idNode).join('') : '', checked: !!(checkbox && checkbox.props.checked), toggle: checkbox && checkbox.props.onChange };
  });
}

function flattenChildren(children, out = []) {
  for (const child of children || []) {
    if (Array.isArray(child)) { flattenChildren(child, out); continue; }
    if (child && child.type === 'Fragment') { flattenChildren(child.children, out); continue; }
    if (child) out.push(child);
  }
  return out;
}

/** 按 summary 文案定位折叠区（「自定义设置」= Advanced settings）。 */
function detailsBySummary(tree, label) {
  return findAll(tree, (node) => node.type === 'details'
    && findAll(node, (child) => child.type === 'summary' && textOf(child).join('') === label).length > 0)[0] || null;
}

function fakeEvent(overrides = {}) {
  return Object.assign({
    preventDefault() {},
    stopPropagation() {},
    dataTransfer: { effectAllowed: '', dropEffect: '', setData() {} },
    currentTarget: {
      getBoundingClientRect: () => ({ top: 0, height: 40, left: 0, width: 300 }),
      contains: () => false,
      closest: () => null
    }
  }, overrides);
}

async function settle() {
  await new Promise((resolve) => setImmediate(resolve));
  await new Promise((resolve) => setImmediate(resolve));
}

function baseConfig(overrides = {}) {
  return {
    providers: [{
      id: 'p1', name: 'OpenAI production', baseUrl: 'https://api.openai.com/v1',
      key: '', hasKey: true, adapter: 'openai-images', protocol: 'openai-images',
      models: ['alpha-model', 'beta-model'], names: { 'alpha-model': 'Alpha' }
    }],
    active: { providerId: 'p1', model: 'alpha-model' },
    defaults: {},
    ...overrides
  };
}

async function openProviderEditor(config, options = {}) {
  const harness = createHarness({ config, ...options });
  await settle();
  let tree = harness.renderRoot();
  const edit = findButton(tree, 'Edit');
  assert.ok(edit, 'expected the provider Edit button');
  edit.props.onClick();
  tree = harness.renderRoot();
  return { harness, tree };
}

test('DSH Go opens the Image models settings row and can retry an unavailable config', async () => {
  const harness = createHarness({ config: baseConfig(), islandForm: 'page', configReadFailures: 1 });
  const settings = harness.registrations.find(({ definition }) => definition.name === 'settings.section').definition;
  assert.equal(settings.id, 'mo-image-models');
  assert.equal(settings.label(), 'Image models');
  assert.match(textOf(harness.renderRoot()).join(' '), /Loading models/);
  await settle();
  const errorPage = harness.renderRoot();
  assert.match(textOf(errorPage).join(' '), /Configuration unavailable/);
  assert.equal(findButton(errorPage, 'Add provider').props.disabled, true);
  findButton(errorPage, 'Retry').props.onClick();
  await settle();
  assert.match(textOf(harness.renderRoot()).join(' '), /OpenAI production/);
  assert.equal(findButton(harness.renderRoot(), 'Add provider').props.disabled, false);
});

test('DSH Go opens the image picker inline and refreshes the configuration before saving a selection', async () => {
  const config = baseConfig();
  const harness = createHarness({ config, islandForm: 'panel' });
  const pickerSlot = 'conversation.input.right';
  const picker = harness.registrations.find(({ definition }) => definition.name === pickerSlot).definition;
  assert.equal(picker.label(), 'Image models');
  const seat = () => harness.renderRoot(pickerSlot);
  const menu = () => findAll(seat(), (node) => node.props['data-mo-image-inline-menu'] === '')[0];
  const trigger = () => findAll(seat(), (node) => node.props['aria-haspopup'] === 'menu')[0];
  seat();
  await settle();
  harness.setHostConfig({ ...config, providers: [{ ...config.providers[0], models: ['alpha-model', 'gamma-model'] }] });
  harness.failNextConfigRead();
  trigger().props.onClick();
  assert.match(textOf(menu()).join(' '), /Loading models/);
  await settle();
  assert.match(textOf(menu()).join(' '), /Configuration unavailable/);
  assert.equal(findButton(menu(), 'Model'), null);
  findButton(menu(), 'Retry').props.onClick();
  await settle();
  findButton(menu(), 'Model').props.onClick();
  findButton(menu(), 'gamma-model').props.onClick();
  await settle();
  const saved = harness.fetchCalls.find((request) => request.url === '/api/mo-image/config' && request.method === 'POST');
  assert.deepEqual(JSON.parse(saved.body).config.active, { providerId: 'p1', model: 'gamma-model' });
  assert.equal(menu(), undefined);
  assert.equal(harness.portals.length, 0);
});

test('settings renders and loads providers in an older WebView without the host locale service', async () => {
  const harness = createHarness({ config: baseConfig(), legacyWebView: true });
  await settle();
  const tree = harness.renderRoot();

  const labels = textOf(tree).join(' ');
  assert.match(labels, /添加模型提供商/);
  assert.match(labels, /OpenAI production/);
  const reads = harness.fetchCalls.filter((call) => call.url === '/api/mo-image/config' && call.method === 'GET');
  assert.equal(reads.length, 1);
  assert.ok(reads[0].signal instanceof AbortSignal);

  findButton(tree, '编辑').props.onClick();
  await findButton(harness.renderRoot(), '保存').props.onClick();
  const writes = harness.fetchCalls.filter((call) => call.url === '/api/mo-image/config' && call.method === 'POST');
  assert.equal(writes.length, 1);
  assert.ok(writes[0].signal instanceof AbortSignal);
});

test('the provider Edit button toggles the detail form and reports aria-expanded', async () => {
  const harness = createHarness({ config: baseConfig() });
  await settle();
  let tree = harness.renderRoot();

  const edit = findButton(tree, 'Edit');
  assert.ok(edit, 'expected the provider Edit button');
  assert.equal(edit.props['aria-expanded'], false, 'collapsed by default');
  assert.equal(findButton(tree, 'Save'), null, 'the detail form is closed');

  edit.props.onClick();
  tree = harness.renderRoot();
  assert.equal(findButton(tree, 'Edit').props['aria-expanded'], true, 'expanded after the first click');
  assert.ok(findButton(tree, 'Save'), 'the detail form is open');

  // 再点一次是收起，不是重新打开：同一个按钮承担开 / 合。
  findButton(tree, 'Edit').props.onClick();
  tree = harness.renderRoot();
  assert.equal(findButton(tree, 'Edit').props['aria-expanded'], false, 'collapsed after the second click');
  assert.equal(findButton(tree, 'Save'), null, 'the detail form is closed again');
});

test('the fetched model list pre-checks the models already in the catalog', async () => {
  const { harness, tree: edited } = await openProviderEditor(baseConfig());
  const fetchButton = findButton(edited, 'Fetch available models');
  assert.ok(fetchButton, 'expected the fetch-models button');
  await fetchButton.props.onClick();
  const tree = harness.renderRoot();

  assert.deepEqual(
    candidateRows(tree).map((candidate) => [candidate.id, candidate.checked]),
    [
      ['alpha-model', true],
      ['beta-model', true],
      ['gamma-model', false],
      ['delta-model', false]
    ]
  );
  assert.ok(harness.fetchCalls.some((call) => call.url.endsWith('/api/mo-image/models')));
});

test('adopting the selection rewrites the list and fills display names from the fetch', async () => {
  const { harness, tree: edited } = await openProviderEditor(baseConfig());
  await findButton(edited, 'Fetch available models').props.onClick();
  let tree = harness.renderRoot();

  // Uncheck a configured model, check one candidate the provider just listed.
  candidateRows(tree).find((candidate) => candidate.id === 'beta-model').toggle();
  tree = harness.renderRoot();
  candidateRows(tree).find((candidate) => candidate.id === 'gamma-model').toggle();
  tree = harness.renderRoot();

  const adopt = findButton(tree, 'Update list');
  assert.ok(adopt, 'expected the update-list button');
  adopt.props.onClick();
  tree = harness.renderRoot();

  assert.deepEqual(
    modelRows(tree).map((row) => ({ id: row.id, name: row.name })),
    [
      { id: 'alpha-model', name: 'Alpha' },
      { id: 'gamma-model', name: 'Gamma Model' }
    ]
  );
});

test('采纳新模型之后自动配一遍：只对刚加进来的那些发一次规则请求', async () => {
  const { harness, tree: edited } = await openProviderEditor(baseConfig());
  await findButton(edited, 'Fetch available models').props.onClick();
  let tree = harness.renderRoot();
  // 勾上一个还没在列表里的模型，然后再采纳。
  candidateRows(tree).find((candidate) => candidate.id === 'gamma-model').toggle();
  tree = harness.renderRoot();
  const adopt = findButton(tree, 'Update list');
  assert.ok(adopt);
  adopt.props.onClick();
  await new Promise((resolve) => setImmediate(resolve));

  const asked = harness.fetchCalls.filter((call) => call.url.includes('/detect-model-rule'));
  assert.equal(asked.length, 1, '采纳之后自动跑一次「一键配置」，不重复问');
  // 只配新增的：alpha / beta 本来就在列表里（可能被手改过），不再重算。
  assert.deepEqual(JSON.parse(asked[0].body).models, ['gamma-model']);
});

test('a fetch result without names leaves untouched rows and empty names alone', async () => {
  const { harness, tree: edited } = await openProviderEditor({
    providers: [{
      id: 'p1', name: 'Local', baseUrl: 'http://127.0.0.1:7860/v1',
      key: '', hasKey: false, adapter: 'a1111', protocol: 'openai-images',
      models: ['sdxl-base'], names: {}
    }],
    active: { providerId: 'p1', model: 'sdxl-base' },
    defaults: {}
  }, {
    adapters: [{ id: 'a1111', label: 'AUTOMATIC1111', supportsModels: true }],
    modelsResponse: { ok: true, models: ['sdxl-base'], allModels: ['sdxl-base'], filteredCount: 0 }
  });
  await findButton(edited, 'Fetch available models').props.onClick();
  const tree = harness.renderRoot();
  const adopt = findButton(tree, 'Update list');
  assert.ok(adopt);
  adopt.props.onClick();
  const after = harness.renderRoot();
  assert.deepEqual(modelRows(after).map((row) => ({ id: row.id, name: row.name })), [{ id: 'sdxl-base', name: '' }]);
});

test('model rows use the DSH field layout: drag handle, id field, delete, name field', async () => {
  const { tree } = await openProviderEditor(baseConfig());
  const rows = modelRows(tree);
  assert.equal(rows.length, 2);

  const first = rows[0];
  assert.equal(first.row.props['data-row-key'], '0');
  assert.ok(first.handle, 'expected a drag handle');
  assert.equal(first.handle.props.draggable, true);
  assert.match(first.handle.props['aria-label'], /Reorder model 1/);
  assert.equal(first.handle.props['aria-keyshortcuts'], 'ArrowUp ArrowDown');

  const idField = findAll(first.row, (node) => node.type === 'label' && hasClass(node, 'modelField'))[0];
  assert.ok(idField, 'expected the id field wrapper');
  assert.ok(!hasClass(idField, 'modelName'), 'the id field must not take the name column');
  assert.equal(findAll(idField, (node) => node.type === 'input')[0].props.value, 'alpha-model');

  const nameField = findAll(first.row, (node) => node.type === 'label' && hasClass(node, 'modelName'))[0];
  assert.ok(nameField, 'expected the name field in the name column');
  assert.equal(findAll(nameField, (node) => node.type === 'input')[0].props.value, 'Alpha');
  const nameLabel = findAll(nameField, (node) => hasClass(node, 'modelFieldLabel'))[0];
  assert.equal(textOf(nameLabel).join(''), 'Display name');

  const remove = findAll(first.row, (node) => node.type === 'button' && hasClass(node, 'iconButtonDanger'))[0];
  assert.ok(remove, 'expected the remove button');
});

test('the model catalog stays inside the collapsed custom-settings section, and its entry still works', async () => {
  const { harness, tree: edited } = await openProviderEditor(baseConfig());
  const advanced = detailsBySummary(edited, 'Advanced settings');
  assert.ok(advanced, 'expected the custom-settings details');

  // 模型目录是接入细节：留在「自定义设置」折叠区里，默认收起。
  assert.equal(advanced.props.open, false, 'the section is collapsed by default');
  const fetchButton = findButton(edited, 'Fetch available models');
  assert.ok(fetchButton, 'expected the fetch-models button');
  assert.equal(findAll(advanced, (node) => node === fetchButton).length, 1, 'the entry lives in the custom settings');
  for (const row of modelRows(edited)) {
    assert.equal(findAll(advanced, (node) => node === row.row).length, 1, 'model rows live in the custom settings');
  }

  // 收起只是 open 属性：入口照旧可点（这里覆盖「拉取 → 勾选清单」这一整条）。
  await fetchButton.props.onClick();
  const tree = harness.renderRoot();
  assert.equal(candidateRows(tree).length, 4);
  assert.ok(findButton(tree, 'Update list'), 'expected the update-list button');
});

test('dragging a row handle onto a lower row reorders the catalog', async () => {
  const { harness, tree: edited } = await openProviderEditor(baseConfig());
  assert.deepEqual(modelRows(edited).map((row) => row.id), ['alpha-model', 'beta-model']);

  modelRows(edited)[0].handle.props.onDragStart(fakeEvent());
  let tree = harness.renderRoot();
  const rows = modelRows(tree);
  assert.equal(rows[0].row.props['data-dragging'], true);

  // Drop past the middle of the second row: the dragged row lands after it.
  rows[1].row.props.onDrop(fakeEvent({ clientY: 39 }));
  tree = harness.renderRoot();
  assert.deepEqual(modelRows(tree).map((row) => row.id), ['beta-model', 'alpha-model']);
  assert.deepEqual(
    modelRows(tree).map((row) => row.name),
    ['', 'Alpha'],
    'names must travel with their model id'
  );
});

test('arrow keys on the drag handle move a row without a pointer', async () => {
  const { harness, tree: edited } = await openProviderEditor(baseConfig());
  modelRows(edited)[1].handle.props.onKeyDown(fakeEvent({ key: 'ArrowUp' }));
  const tree = harness.renderRoot();
  assert.deepEqual(modelRows(tree).map((row) => row.id), ['beta-model', 'alpha-model']);
});

function configWrites(harness) {
  return harness.fetchCalls.filter(({ url, method }) => url === '/api/mo-image/config' && method === 'POST')
    .map(({ body }) => JSON.parse(body).config);
}

test('save waits for confirmation, ignores repeated clicks and keeps the draft on failure', async () => {
  let finish;
  const { harness, tree } = await openProviderEditor(baseConfig(), {
    onConfigWrite: () => finish ? null : new Promise((resolve) => { finish = resolve; })
  });
  modelRows(tree)[0].nameInput.props.onChange({ target: { value: 'My draft' } });
  const save = findButton(harness.renderRoot(), 'Save').props.onClick;
  const first = save();
  await save();
  await settle();
  assert.equal(configWrites(harness).length, 1);
  assert.equal(findButton(harness.renderRoot(), 'Saving…').props.disabled, true);
  finish(Response.json({ error: 'Write failed' }, { status: 503 }));
  await first;
  const failed = harness.renderRoot();
  assert.equal(findAll(failed, (node) => node.props.role === 'alert').length, 1);
  assert.equal(modelRows(failed)[0].name, 'My draft');
  await findButton(failed, 'Save').props.onClick();
  assert.equal(configWrites(harness)[1].providers[0].names['alpha-model'], 'My draft');
  assert.equal(findButton(harness.renderRoot(), 'Save'), null);
});

test('a failed delete keeps the provider visible and preserves another open editor', async () => {
  const config = baseConfig();
  config.providers.push({ ...config.providers[0], id: 'p2', name: 'Backup' });
  let finish;
  const { harness, tree } = await openProviderEditor(config, {
    onConfigWrite: () => finish ? null : new Promise((resolve) => { finish = resolve; })
  });
  modelRows(tree)[0].nameInput.props.onChange({ target: { value: 'Unsubmitted' } });
  const deleteButton = () => findAll(harness.renderRoot(), (node) => node.props['data-mo-image-delete-provider'] === 'p2')[0];
  const remove = () => {
    deleteButton().props.onClick();
    findButton(harness.renderRoot(), 'Delete Backup').props.onClick();
  };
  remove();
  await settle();
  assert.equal(deleteButton().props.disabled, true);
  finish(Response.json({ error: 'Delete failed' }, { status: 503 }));
  await settle();
  assert.ok(deleteButton());
  assert.equal(findAll(harness.renderRoot(), (node) => node.props.role === 'alert').length, 1);
  remove();
  await settle();
  assert.equal(deleteButton(), undefined);
  assert.equal(modelRows(harness.renderRoot())[0].name, 'Unsubmitted');
});

test('a custom provider with only whitespace for its API address cannot be saved', async () => {
  const config = baseConfig();
  const baseUrl = 'https://example.org/v1';
  Object.assign(config.providers[0], { presetId: '', baseUrl });
  const { harness, tree } = await openProviderEditor(config);
  findAll(tree, (node) => node.type === 'input' && node.props.value === baseUrl)[0].props.onChange({ target: { value: '  ' } });
  await findButton(harness.renderRoot(), 'Save').props.onClick();
  assert.match(textOf(harness.renderRoot()).join(''), /Enter the API address/);
  assert.deepEqual(configWrites(harness), []);
});

test('model names follow their row through duplicate IDs, blank IDs and reordering', async () => {
  const config = baseConfig();
  config.providers[0].names['beta-model'] = 'Beta';
  const { harness } = await openProviderEditor(config);
  const rows = () => modelRows(harness.renderRoot());
  const rename = (index, value) => rows()[index].idInput.props.onChange({ target: { value } });
  rename(0, 'beta-model');
  assert.deepEqual(rows().map((row) => row.name), ['Alpha', 'Beta']);
  rename(0, '');
  rename(1, '');
  rows()[1].handle.props.onKeyDown(fakeEvent({ key: 'ArrowUp' }));
  rename(0, 'second');
  rename(1, 'first');
  await findButton(harness.renderRoot(), 'Save').props.onClick();
  const saved = configWrites(harness)[0].providers[0];
  assert.deepEqual(saved.models, ['second', 'first']);
  assert.deepEqual(saved.names, { first: 'Alpha', second: 'Beta' });
});

test('auto selection falls back to a usable provider after cleaning empty and reserved model IDs', async () => {
  const config = baseConfig({ active: { providerId: 'p1', model: 'auto' } });
  config.providers.push({ ...config.providers[0], id: 'p2', models: ['backup'] });
  const { harness } = await openProviderEditor(config);
  for (const [index, value] of [' auto ', '   '].entries()) {
    modelRows(harness.renderRoot())[index].idInput.props.onChange({ target: { value } });
  }
  await findButton(harness.renderRoot(), 'Save').props.onClick();
  const saved = configWrites(harness)[0];
  assert.deepEqual(saved.providers[0].models, []);
  assert.deepEqual(saved.active, { providerId: 'p2', model: 'backup' });
});

function rowTags(tree) {
  return findAll(tree, (node) => hasClass(node, 'rowTag')).map((node) => textOf(node).join(''));
}

test('converting the volcengine preset (a real catalog entry) also lands on Custom', async () => {
  // 用户实机上的那一份：预设来源是 volcengine-plan，地址与预设一模一样。
  // 转成自定义之后地址不变，只有 presetId 变空串——这就是「来源」唯一的凭据。
  const { providerPresetManifest } = await import('../lib/adapters.js');
  const { harness, tree } = await openProviderEditor(baseConfig({
    providers: [{
      id: 'p1', name: '火山方舟 Agent Plan', baseUrl: 'https://ark.cn-beijing.volces.com/api/plan/v3',
      key: '', hasKey: true, adapter: 'openai-images', protocol: 'openai-images',
      presetId: 'volcengine-plan', protocolOptions: { edit: 'same' },
      models: ['doubao-seedream-5.0-flash'], names: {}
    }]
  }), { presets: providerPresetManifest() });
  assert.ok(tree);
  const step = (value) => findAll(harness.renderRoot(), (node) => node.type === 'button'
    && node.props['data-mo-image-convert-step'] === value)[0];
  step('idle').props.onClick();
  step('confirm').props.onClick();
  await findButton(harness.renderRoot(), 'Save').props.onClick();
  await settle();
  assert.deepEqual(rowTags(harness.renderRoot()), ['Custom'], '换过来的就该打「自定义」标');
});

test('a provider whose presetId is an explicit empty string reads as Custom', async () => {
  // 「切换为自定义API」落盘的凭据就是这个空串：地址还与预设一致，但来源已经撇掉了。
  const config = baseConfig({
    providers: [{ ...baseConfig().providers[0], presetId: '' }]
  });
  const harness = createHarness({ config });
  await settle();
  assert.deepEqual(rowTags(harness.renderRoot()), ['Custom']);
});

test('a preset converted to a custom API shows the Custom tag once saved', async () => {
  const { harness, tree } = await openProviderEditor(baseConfig({
    providers: [{ ...baseConfig().providers[0], presetId: 'openai' }]
  }));
  assert.ok(tree);
  const step = (value) => findAll(harness.renderRoot(), (node) => node.type === 'button'
    && node.props['data-mo-image-convert-step'] === value)[0];
  // 第一下只翻警告，第二下才真的改 draft。
  step('idle').props.onClick();
  step('confirm').props.onClick();
  const save = findButton(harness.renderRoot(), 'Save');
  assert.ok(save, 'expected the Save button');
  await save.props.onClick();
  await settle();
  const posted = harness.fetchCalls.filter((call) => call.method === 'POST' && call.url.includes('/api/mo-image/config'));
  const written = JSON.parse(posted[posted.length - 1].body).config.providers[0];
  assert.equal(written.presetId, '', '落盘时显式写空串：这是「自定义 API」的凭据');
  assert.deepEqual(rowTags(harness.renderRoot()), ['Custom'], '换过来的就该打「自定义」标');
});

test('deleting a provider asks first, then removes it only after confirming', async () => {
  const harness = createHarness({ config: baseConfig() });
  await settle();
  let tree = harness.renderRoot();
  const del = findAll(tree, (node) => node.type === 'button'
    && node.props['data-mo-image-delete-provider'] === 'p1')[0];
  assert.ok(del, '每行都有删除按钮');

  del.props.onClick();
  tree = harness.renderRoot();
  const dialog = findAll(tree, (node) => node.props
    && node.props['data-mo-image-delete-dialog'] !== undefined)[0];
  assert.ok(dialog, '先弹确认，不直接删');
  assert.match(textOf(dialog).join(''), /Delete OpenAI production\?/, '标题里带提供商名字');
  assert.match(textOf(dialog).join(''), /stored API key/, '说明里讲清楚会清掉密钥');
  assert.equal(harness.fetchCalls.filter((call) => call.method === 'POST').length, 0, '还没写配置');

  // 取消 = 什么都没发生。
  const cancel = findAll(dialog, (node) => node.type === 'button' && hasClass(node, 'secondaryButton'))[0];
  assert.ok(cancel, '有取消按钮');
  cancel.props.onClick();
  tree = harness.renderRoot();
  assert.equal(findAll(tree, (node) => node.props && node.props['data-mo-image-delete-dialog'] !== undefined).length, 0,
    '取消后弹窗关掉');
  assert.equal(findAll(tree, (node) => node.props && node.props['data-mo-image-delete-provider'] === 'p1').length, 1,
    '提供商还在');

  // 确认才真的删：配置里没有它了。
  findAll(tree, (node) => node.type === 'button' && node.props['data-mo-image-delete-provider'] === 'p1')[0].props.onClick();
  tree = harness.renderRoot();
  const confirm = findAll(tree, (node) => node.type === 'button'
    && /^Delete OpenAI production$/.test(textOf(node).join('')))[0];
  assert.ok(confirm, '确认按钮的文案是「删除 X」');
  assert.ok(hasClass(confirm, 'dangerButton'), '确认按钮是红色那个');
  confirm.props.onClick();
  await settle();
  const posted = harness.fetchCalls.filter((call) => call.method === 'POST' && call.url.includes('/api/mo-image/config'));
  assert.equal(posted.length, 1, '删除会写配置');
  assert.deepEqual(JSON.parse(posted[0].body).config.providers, [], '写下去的配置里没有它了');
});

test('the delete dialog truncates a long name in the title and the button', async () => {
  const longName = 'very-long-provider-name-that-will-not-fit-anywhere-at-all';
  const harness = createHarness({
    config: baseConfig({ providers: [{ ...baseConfig().providers[0], name: longName }] })
  });
  await settle();
  let tree = harness.renderRoot();
  findAll(tree, (node) => node.type === 'button' && node.props['data-mo-image-delete-provider'] === 'p1')[0].props.onClick();
  tree = harness.renderRoot();
  const dialog = findAll(tree, (node) => node.props && node.props['data-mo-image-delete-dialog'] !== undefined)[0];
  assert.ok(dialog, '弹窗在');
  const heading = findAll(dialog, (node) => node.type === 'strong')[0];
  const line = textOf(heading).join('');
  assert.match(line, /Delete .+…\?$/, '标题截断并以省略号收尾');
  assert.ok(line.length < longName.length, '标题比原名短');
  const confirm = findAll(dialog, (node) => node.type === 'button' && hasClass(node, 'dangerButton'))[0];
  const label = textOf(confirm).join('');
  assert.match(label, /^Delete .+…$/, '按钮也截断');
  assert.ok(label.length < longName.length, '按钮比原名短');
  // 说明那一段仍是全名：用户还能确认自己删的是哪一个。
  assert.match(textOf(dialog).join(' '), new RegExp(longName), '说明里保留完整名字');
});

test('with the DSH primitives available the dialog is the shared Modal', async () => {
  const seen = [];
  const Modal = (props) => {
    seen.push(props);
    return { type: 'div', props: { 'data-fake-modal': '' }, children: [props.title, props.description, props.footer] };
  };
  const harness = createHarness({ config: baseConfig(), primitives: { Modal } });
  await settle();
  let tree = harness.renderRoot();
  findAll(tree, (node) => node.type === 'button' && node.props['data-mo-image-delete-provider'] === 'p1')[0].props.onClick();
  tree = harness.renderRoot();
  assert.ok(findAll(tree, (node) => node.props && node.props['data-fake-modal'] !== undefined).length === 1,
    '用的是 DSH 的 Modal 原语，不是自己画的一层');
  const props = seen[seen.length - 1];
  assert.equal(props.open, true);
  assert.match(String(props.title), /Delete OpenAI production\?/);
  assert.equal(typeof props.closeLabel, 'string', '有关闭按钮的文案');
  assert.match(String(props.description), /stored API key/);
});

test('a provider built from a built-in preset carries no Custom tag', async () => {
  const harness = createHarness({ config: baseConfig() });
  await settle();
  const tree = harness.renderRoot();
  assert.deepEqual(rowTags(tree), [], 'a built-in provider is not a custom endpoint');
});

test('a provider with an endpoint of its own keeps the Custom tag', async () => {
  const config = baseConfig({
    providers: [{
      id: 'p1', name: 'My gateway', baseUrl: 'https://gateway.example.com/v1',
      key: '', hasKey: true, adapter: 'openai-images', protocol: 'openai-images',
      models: ['alpha-model'], names: {}
    }],
    active: { providerId: 'p1', model: 'alpha-model' }
  });
  const harness = createHarness({ config });
  await settle();
  assert.deepEqual(rowTags(harness.renderRoot()), ['Custom']);
});

test('a local deployment still reads Local, not Custom', async () => {
  const config = baseConfig({
    providers: [{
      id: 'p1', name: 'AUTOMATIC1111', baseUrl: 'http://127.0.0.1:7860',
      key: '', hasKey: false, optionalKey: true, adapter: 'a1111', protocol: 'openai-images',
      models: ['sd-xl'], names: {}
    }],
    active: { providerId: 'p1', model: 'sd-xl' }
  });
  const harness = createHarness({ config });
  await settle();
  assert.deepEqual(rowTags(harness.renderRoot()), ['Local']);
});

test('a custom endpoint keeps the Custom tag and its editor does not warn about a missing preset', async () => {
  // 实测的 APIYI：列表里带着「自定义」标签，编辑页却红字说「未识别出提供商预设」。
  // 两处必须是同一份判据：自己填地址的提供商不是「本该有来源」。
  const config = baseConfig({
    providers: [{
      id: 'p1', name: 'APIYI', baseUrl: 'https://api.apiyi.com/v1',
      key: '', hasKey: true, adapter: 'openai-images', protocol: 'openai-images',
      models: ['alpha-model'], names: {}
    }],
    active: { providerId: 'p1', model: 'alpha-model' }
  });
  const harness = createHarness({ config });
  await settle();
  let tree = harness.renderRoot();
  assert.deepEqual(rowTags(tree), ['Custom']);
  findButton(tree, 'Edit').props.onClick();
  tree = harness.renderRoot();
  assert.equal(
    findAll(tree, (node) => node.props && node.props['data-mo-image-provider-notice'] !== undefined).length,
    0,
    'the custom endpoint editor must not show the unrecognized-preset notice'
  );
});

test('the section header keeps DSH spacing: title row then intro as section children', async () => {
  const harness = createHarness({ config: baseConfig() });
  await settle();
  const tree = harness.renderRoot();

  const section = findAll(tree, (node) => hasClass(node, 'section'))[0];
  assert.ok(section, 'expected the settings section');
  const children = flattenChildren(section.children);
  // DSH renders <h2.title> and <p.intro> as siblings in the flex column section,
  // so the section's 12px gap separates them; nesting the intro would collapse it.
  const titleRow = children.findIndex((child) => findAll(child, (node) => node.type === 'h2' && hasClass(node, 'title')).length > 0);
  const introAt = children.findIndex((child) => child.type === 'p' && hasClass(child, 'intro'));
  assert.ok(titleRow >= 0, 'expected the title row');
  assert.equal(introAt, titleRow + 1, 'the intro must be a sibling of the title row');
  assert.equal(textOf(children[introAt]).join(''), 'Add a cloud API key, or connect to an image service on this machine or your local network.');
});

test('with DSH primitives present, the fetch dialog is the DSH Modal with outline buttons', async () => {
  const captured = { modal: null, buttons: [] };
  const primitives = {
    Modal: function Modal(props) {
      captured.modal = props;
      if (!props.open) return null;
      return {
        type: 'div',
        props: { 'data-dsh-modal': props.title, className: props.className },
        children: [props.children, props.footer]
      };
    },
    Button: function Button(props) {
      captured.buttons.push(props);
      return {
        type: 'button',
        props: { type: 'button', disabled: props.disabled, 'data-variant': props.variant, onClick: props.onClick },
        children: Array.isArray(props.children) ? props.children : [props.children]
      };
    },
    Tooltip: function Tooltip(props) { return props.children || null; },
    IconDragHandleOutlineRegular: function DragIcon() { return { type: 'svg', props: {}, children: [] }; }
  };

  const { harness, tree: edited } = await openProviderEditor(baseConfig(), { primitives });
  await findButton(edited, 'Fetch available models').props.onClick();
  const tree = harness.renderRoot();

  assert.ok(captured.modal, 'expected the DSH Modal to be used');
  assert.equal(captured.modal.title, 'Choose models');
  assert.equal(captured.modal.closeLabel, 'Close');
  assert.match(captured.modal.description, /Checked models make up the list/);
  assert.ok(captured.modal.className.endsWith('_fetchDialog'), captured.modal.className);
  assert.ok(!findAll(tree, (node) => node.props && node.props.role === 'dialog').length, 'the fallback portal must not render');

  const variants = captured.buttons.map((button) => button.variant);
  assert.deepEqual(variants.slice(-2), ['outline', 'outline']);
  const labels = captured.buttons.slice(-2).map((button) => button.children);
  assert.deepEqual(labels, ['Cancel', 'Update list']);

  // The row markup is shared with DSH: handle + id field + delete + name field.
  assert.equal(candidateRows(tree).length, 4);
  assert.equal(candidateRows(tree).filter((candidate) => candidate.checked).length, 2);
});

test('the protocol select keeps common adapters up front and expands the long tail', async () => {
  const adapters = [
    { id: 'openai-responses', label: 'protocol.openai-responses', group: 'general', local: false, supportsModels: false },
    { id: 'bfl', label: 'protocol.bfl', group: 'async', local: false, supportsModels: true }
  ];
  // 「未选择」：adapter 空着，下拉顶上就是那个占位项（它不是「自动」，也不是可选项）。
  const config = baseConfig();
  config.providers[0].adapter = '';
  const { harness, tree: edited } = await openProviderEditor(config, { adapters });

  const protocolSelectOf = (tree) => findAll(tree, (node) => node.type === 'select'
    && node.props && node.props['data-mo-image-protocol'] !== undefined)[0];
  const optionValues = (node) => findAll(node, (child) => child.type === 'option').map((option) => option.props.value);
  const optionTexts = (node) => findAll(node, (child) => child.type === 'option').map((option) => textOf(option).join(''));

  let protocolSelect = protocolSelectOf(edited);
  assert.ok(protocolSelect, 'expected a protocol select that lists the adapters');
  assert.equal(protocolSelect.props.disabled, undefined);
  // 常用协议在前；长尾（bfl）收进「更多协议…」，「自定义」永远在末尾（它不在 manifest 里，由客户端补上）。
  assert.deepEqual(optionValues(protocolSelect), ['', 'openai-responses', 'custom', '__more__']);
  assert.deepEqual(optionTexts(protocolSelect), ['Not selected', 'OpenAI Responses', 'Custom · HTTP', 'More protocols…']);
  assert.equal(findAll(edited, (node) => node.type === 'input' && node.props.value === 'gpt-5.2').length, 0);

  // 展开：分组列出全部协议，长尾的 bfl 也在；「更多协议…」不写进选择。
  protocolSelect.props.onChange({ target: { value: '__more__' } });
  protocolSelect = protocolSelectOf(harness.renderRoot());
  assert.deepEqual(optionValues(protocolSelect), ['', 'openai-responses', 'bfl', 'custom']);
  assert.deepEqual(findAll(protocolSelect, (node) => node.type === 'optgroup').map((group) => group.props.label),
    ['General', 'Async']);
  assert.equal(protocolSelect.props.value, '');

  // 选中长尾协议：下拉回到收起态并显示它自己的名字。
  protocolSelect.props.onChange({ target: { value: 'bfl' } });
  protocolSelect = protocolSelectOf(harness.renderRoot());
  assert.equal(protocolSelect.props.value, 'bfl');
  assert.deepEqual(optionValues(protocolSelect), ['openai-responses', 'bfl', 'custom', '__more__']);

  // Responses 协议还要露出「调度模型」。
  protocolSelect.props.onChange({ target: { value: 'openai-responses' } });
  const tree = harness.renderRoot();
  assert.ok(findAll(tree, (node) => node.type === 'input' && node.props.value === 'gpt-5.2').length > 0);
});
