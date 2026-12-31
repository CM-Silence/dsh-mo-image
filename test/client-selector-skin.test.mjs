import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

// Hook positions are centralized here; tests seed state by name so a hook
// insertion only changes this table.
const HOOK = { open: 2, pane: 3, view: 4, subProvider: 5, message: 9, menuPos: 13, pressed: 16 };
function seed(values) {
  return new Map(Object.entries(values).map(([key, value]) => [HOOK[key], value]));
}

function loadClient(markers = {}) {
  const source = readFileSync(new URL('../lib/client.js', import.meta.url), 'utf8');
  let loaded = null;
  let hooks = [];
  let hookIndex = 0;
  let overrides = new Map();
  let statusListener;
  const dispatched = [];

  const React = {
    createElement(type, props, ...children) { return { type, props: props || {}, children }; },
    Fragment: 'Fragment',
    useState(initial) {
      const index = hookIndex++;
      if (!(index in hooks)) {
        hooks[index] = overrides.has(index)
          ? overrides.get(index)
          : (typeof initial === 'function' ? initial() : initial);
      }
      return [hooks[index], (next) => markers.onStateChange?.(index, next)];
    },
    useEffect(fn) { hooks[hookIndex++] = fn; },
    useLayoutEffect(fn) { hooks[hookIndex++] = fn; },
    useMemo(fn) { hookIndex++; return fn(); },
    useCallback(fn) { hookIndex++; return fn; },
    useRef(value) {
      const index = hookIndex++;
      if (!(index in hooks)) hooks[index] = { current: value };
      return hooks[index];
    }
  };

  const document = {
    addEventListener(type, fn) { markers.events?.set(type, fn); },
    removeEventListener(type) { markers.events?.delete(type); },
    querySelectorAll(selector) {
      if (selector === 'style' && markers.codexDom) return [{ textContent: '.cmes-popover{position:fixed}', getAttribute() { return ''; } }];
      if (selector === '.cmes-trigger' && markers.codexDom) return [{ closest() { return null; } }];
      return [];
    },
    querySelector(selector) {
      if (selector === '[data-model-id]' && markers.official) return { nodeName: 'SPAN', closest() { return null; } };
      return null;
    },
    getElementById() { return null; },
    createElement() { return { id: '', textContent: '', parentNode: null }; },
    head: { appendChild() {} },
    body: {},
    styleSheets: [],
    adoptedStyleSheets: []
  };
  const window = {
    __ModuleLoader__: { load(definition) { loaded = definition; } },
    __DSH_BOOT__: markers.bootPlugins ? { entries: markers.bootPlugins.map((id) => ({ id })) } : undefined,
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent(event) { dispatched.push(event.type); },
    innerWidth: 1200,
    innerHeight: 800,
    getComputedStyle() { return { position: 'fixed' }; }
  };
  const context = {
    window,
    document,
    React,
    console,
    Event: class Event { constructor(type) { this.type = type; } },
    CustomEvent: class CustomEvent { constructor(type, init) { this.type = type; this.detail = init && init.detail; } },
    MutationObserver: class MutationObserver { observe() {} disconnect() {} },
    AbortSignal: globalThis.AbortSignal,
    Response: globalThis.Response,
    fetch: async () => new Response(JSON.stringify({ ok: true }), { status: 200 }),
    setTimeout: () => 0,
    clearTimeout() {},
    URL
  };
  vm.runInNewContext(source, context, { filename: 'client.js' });
  assert.ok(loaded && typeof loaded.factory === 'function');
  const api = loaded.factory((name) => {
    if (name === 'react') return React;
    if (name === 'react-dom') return { createPortal(node) { return node; } };
    return {};
  });

  function renderElement(node) {
    if (node === null || node === undefined) return null;
    if (Array.isArray(node)) return node.map(renderElement);
    if (typeof node !== 'object') return node;
    if (typeof node.type === 'function') {
      hooks = [];
      hookIndex = 0;
      return renderElement(node.type(node.props || {}));
    }
    return {
      type: node.type,
      props: node.props || {},
      children: (node.children || []).map(renderElement)
    };
  }

  return {
    __test: api.__test,
    dispatched,
    pluginStatus(entry) { statusListener({ entry }); },
    render(node, overrideMap) {
      overrides = overrideMap || new Map();
      return renderElement(node);
    },
    renderSeat(overrideMap) {
      let seat = null;
      const slots = {
        inject(_key, callback) { callback(); },
        register(definition, component) {
          if (definition && definition.id === 'mo-image-model-seat') seat = component;
          return () => {};
        }
      };
      const host = {
        locale: undefined,
        effect(fn) { const off = fn(); return typeof off === 'function' ? off : () => {}; },
        inject(_deps, callback) { if (markers.loader) callback(host); },
        loader: { entries: () => markers.loader },
        on(name, listener) { if (name === 'internal/status') statusListener = listener; },
        slots
      };
      api.apply(host);
      assert.equal(typeof seat, 'function');
      overrides = overrideMap || new Map();
      hooks = [];
      hookIndex = 0;
      return renderElement(seat({ t: ct }));
    },
    h: React.createElement
  };
}

function collectText(node, out = []) {
  if (node === null || node === undefined) return out;
  if (typeof node === 'string' || typeof node === 'number') { out.push(String(node)); return out; }
  if (Array.isArray(node)) { for (const item of node) collectText(item, out); return out; }
  for (const child of node.children || []) collectText(child, out);
  return out;
}

function collectClass(node, className, out = []) {
  if (node === null || node === undefined) return out;
  if (Array.isArray(node)) { for (const item of node) collectClass(item, className, out); return out; }
  if (typeof node !== 'object') return out;
  if (node.props && typeof node.props.className === 'string'
    && node.props.className.split(/\s+/).includes(className)) out.push(node);
  for (const child of node.children || []) collectClass(child, className, out);
  return out;
}

function collectType(node, type, out = []) {
  if (node === null || node === undefined) return out;
  if (Array.isArray(node)) { for (const item of node) collectType(item, type, out); return out; }
  if (typeof node !== 'object') return out;
  if (node.type === type) out.push(node);
  for (const child of node.children || []) collectType(child, type, out);
  return out;
}

const messages = {
  'seat.auto': '自动',
  'seat.fallback': '生图模型',
  'seat.menuModel': '模型',
  'seat.chooseModel': '切换模型',
  'seat.menuQuality': '质量',
  'seat.menuSize': '尺寸',
  'seat.sizeAspect': '比例',
  'seat.sizeTier': '档位',
  'seat.sizePreset': '预设',
  'seat.sizeCustom': '自定义',
  'seat.width': '宽',
  'seat.height': '高',
  'seat.sizeAutoValue': '自动尺寸',
  'seat.sizeStrict': '严格',
  'seat.back': '返回',
  'seat.settingsAria': '生图设置',
  'seat.settings': '设置',
  'seat.moreSettings': '其他设置',
  'seat.outputLimit': '限制生成数量',
  'seat.proactiveRead': '主动读取',
  'seat.aiOptimize': 'AI 提示词优化', 'seat.editPromptPresets': '编辑提示词预设',
  'seat.promptSettings': '提示词设置', 'seat.menuPromptPresets': '提示词预设',
  'seat.promptOptimizationHelp': '使用预设时只优化 {slot} 的填入内容。',
  'seat.promptOptimizationUsage': '用量更多',
  'seat.notSelected': '未选择',
  'seat.on': '开',
  'seat.off': '关',
  'seat.sizeAutoValue': '自动',
  'seat.sizeAutoHint': '自动尺寸，交给模型决定',
  'seat.width': '宽',
  'seat.height': '高',
  'seat.searchPlaceholder': '搜索模型',
  'seat.noMatches': '没有匹配的模型',
  'seat.empty': '还没有模型，去“设置 → 生图模型”添加',
  'seat.qualityUnsupported': '此模型未提供质量档位',
  'seat.qualityWarning': '更快消耗使用额度',
  'seat.levelsCount': '{count} 档',
  'seat.sizeTitle': '尺寸设置',
  'seat.back': '返回',
  'seat.modelAutoHint': '让模型自己挑一个',
  'quality.off': '关闭',
  'quality.low': '低',
  'quality.medium': '中',
  'quality.high': '高',
  'quality.max': '最高',
  'quality.standard': '标准',
  'quality.hd': '高清',
  'quality.default': '默认',
  'quality.quality': '高质量',
  'quality.turbo': '极速',
  'quality.auto': '自动'
};

function ct(key, params) {
  const template = messages[key] || key;
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (_m, name) => String(params[name]));
}

function storeFixture(overrides = {}) {
  return {
    providers: [{
      id: 'p1', name: 'OpenAI', baseUrl: 'https://api.test/v1', key: '',
      protocol: 'openai-images', adapter: '', models: ['gpt-image-2.5-flare'],
      names: {}
    }],
    active: { providerId: 'p1', model: 'gpt-image-2.5-flare' },
    defaults: { quality: 'high', auto: true, width: 1024, height: 1024, promptOptimization: true },
    ...overrides
  };
}

const railSpec = {
  label: '质量',
  default: 'high',
  options: [
    { value: 'off', label: 'Off' },
    { value: 'low', label: 'Low' },
    { value: 'medium', label: 'Medium' },
    { value: 'high', label: 'High' },
    { value: 'max', label: 'Max' }
  ]
};

test('quality rail levels preserve the adapter order and never invent stops', () => {
  const { __test } = loadClient();
  assert.deepEqual(
    Array.from(__test.qualityRailLevels(railSpec), (level) => level.value),
    ['off', 'low', 'medium', 'high', 'max']
  );
  assert.equal(__test.qualityRailLevels(null).length, 0);
  assert.equal(__test.qualityRailLevels({ options: [] }).length, 0);
});

test('quality rail levels keep Auto next to Off instead of at the top end', () => {
  const { __test } = loadClient();
  const ordered = Array.from(__test.qualityRailLevels({
    options: [
      { value: 'off' }, { value: 'low' }, { value: 'medium' }, { value: 'high' }, { value: 'auto' }
    ]
  }), (level) => level.value);
  assert.deepEqual(ordered, ['off', 'auto', 'low', 'medium', 'high']);
});

test('quality values map onto the codex effort palette', () => {
  const { __test } = loadClient();
  assert.equal(__test.qualityBucketOf('off'), 'off');
  assert.equal(__test.qualityBucketOf('turbo'), 'minimal');
  assert.equal(__test.qualityBucketOf('hd'), 'xhigh');
  assert.equal(__test.qualityBucketOf('quality'), 'xhigh');
  assert.equal(__test.qualityBucketOf('max'), 'max');
  assert.equal(__test.qualityBucketOf('auto'), null);
});

test('both skins agree on the no-model trigger label', () => {
  const { __test } = loadClient();
  const view = __test.deriveSeatView({
    providers: [],
    active: { providerId: '', model: 'auto' },
    defaults: {}
  }, ct);
  assert.equal(view.hasAnyModel, false);
  assert.equal(view.activeModelName, '');
  assert.equal(view.triggerLabel, '生图模型');
});

test('the empty provider page reserves the upstream 48px empty row', () => {
  const client = loadClient();
  const tree = client.render(
    client.h(client.__test.CodexImageSeat, {
      t: ct,
      store: { providers: [], active: { providerId: '', model: '' }, defaults: {} },
      setStore() {},
      qualitySpec: railSpec
    }),
    seed({ open: true, pane: 'models', menuPos: { left: 100, bottom: 50 } })
  );
  const popover = collectClass(tree, 'cmes-popover')[0];
  assert.equal(popover.props.style['--cmes-height'], '98px');
});

test('long Codex provider and model lists have independent 252px scroll areas', () => {
  const client = loadClient();
  const models = Array.from({ length: 24 }, (_, index) => 'model-' + index);
  const providers = Array.from({ length: 18 }, (_, index) => ({
    id: 'provider-' + index, name: 'Provider ' + index, models
  }));
  const render = (view) => client.render(
    client.h(client.__test.CodexImageSeat, {
      t: ct, store: { providers, active: { providerId: providers[0].id, model: models[0] }, defaults: {} },
      setStore() {}, qualitySpec: railSpec
    }),
    seed({ open: true, pane: 'models', view, subProvider: view === 2 ? providers.at(-1).id : null,
      menuPos: { left: 100, bottom: 50 } })
  );
  for (const [view, className, height] of [[1, 'cmes-rows', '302px'], [2, 'cmes-list', '348px']]) {
    const tree = render(view);
    const scroller = collectClass(tree, className)[0];
    assert.equal(scroller.props.style.maxHeight, 252);
    assert.equal(scroller.props.style.overflowY, 'auto');
    assert.equal(scroller.props.style.overscrollBehavior, 'contain');
    assert.equal(collectClass(tree, 'cmes-popover')[0].props.style['--cmes-height'], height);
  }
});

test('entering a provider page does not steal focus mid-slide', () => {
  const source = readFileSync(new URL('../lib/client.js', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /view !== 2 \|\| isSettingsPage/,
    'no delayed search focus tied to the page transition');
  assert.doesNotMatch(source, /searchRef\.current\.focus\(\)/,
    'focus calls opt out of scrolling');
});

test('the provider page header says 切换模型', () => {
  const client = loadClient();
  const tree = client.render(
    client.h(client.__test.CodexImageSeat, {
      t: ct,
      store: storeFixture(),
      setStore() {},
      qualitySpec: railSpec
    }),
    seed({ open: true, pane: 'models', menuPos: { left: 100, bottom: 50 } })
  );
  const section = collectClass(tree, 'cmes-sec')[0];
  assert.equal(section.children[0], '切换模型');
});

test('skin detection uses the exact enabled plugin ID even before the Codex DOM appears', () => {
  assert.equal(loadClient({ bootPlugins: ['dsh-codex-selector'], official: true }).__test.detectSeatSkin(), 'codex');
  assert.equal(loadClient({ bootPlugins: ['example-dsh-codex-selector'], codexDom: true }).__test.detectSeatSkin(), 'official');
  assert.equal(loadClient({ official: true }).__test.detectSeatSkin(), 'official');
  assert.equal(loadClient({}).__test.detectSeatSkin(), 'official');
});

test('live loader status takes priority over bootstrap and updates the skin on enable or disable', () => {
  const entry = { options: { name: 'dsh-codex-selector' }, fiber: { state: 0 }, disabled: false };
  const client = loadClient({ bootPlugins: ['dsh-codex-selector'], loader: [entry], codexDom: true });
  assert.equal(collectClass(client.renderSeat(), 'cmes-root').length, 0, 'pending is not active even with stale Codex DOM');
  const observed = client.dispatched.filter((event) => event === 'mo-image-theme').length;
  entry.fiber.state = 2;
  client.pluginStatus(entry);
  assert.equal(client.__test.detectSeatSkin(), 'codex');
  entry.disabled = true;
  client.pluginStatus(entry);
  assert.equal(client.__test.detectSeatSkin(), 'official');
  assert.equal(client.dispatched.filter((event) => event === 'mo-image-theme').length, observed + 2);
});

test('the seat picks the Codex renderer when dsh-codex-selector is active', () => {
  const codexTree = loadClient({ loader: [{ options: { name: 'dsh-codex-selector' }, fiber: { state: 2 } }] }).renderSeat();
  assert.equal(collectClass(codexTree, 'cmes-trigger').length, 1);
  assert.equal(collectClass(codexTree, 'cmes-root').length >= 1, true);
  const officialTree = loadClient({ official: true }).renderSeat();
  assert.equal(collectClass(officialTree, 'cmes-root').length, 0);
});

test('generic skin only copies paint and layout keys from the host trigger', () => {
  const { __test } = loadClient();
  const style = __test.pickTriggerStyle({
    height: '26px', paddingLeft: '6px', color: 'rgb(1, 2, 3)',
    fontSize: '12px', outline: 'none', border: '1px solid red'
  });
  assert.equal(style.height, '26px');
  assert.equal(style.paddingLeft, '6px');
  assert.equal(style.color, 'rgb(1, 2, 3)');
  assert.equal(style.fontSize, '12px');
  assert.equal(style.outline, undefined);
  assert.equal(style.border, undefined);
  assert.equal(__test.pickTriggerStyle(null), null);
});

test('codex placement aligns to the trigger right edge and stacks above it', () => {
  const { __test } = loadClient();
  const right = __test.codexPlacement(
    { left: 1000, top: 700, width: 30, height: 28 },
    { width: 1200, height: 800 },
    272,
    12
  );
  assert.equal(right.left, 758);
  assert.equal(right.bottom, 108);

  const left = __test.codexPlacement(
    { left: 100, top: 700, width: 30, height: 28 },
    { width: 1200, height: 800 },
    272,
    12
  );
  assert.equal(left.left, 12);
});

test('codex sparkle dust is deterministic and stays inside the rail', () => {
  const { __test } = loadClient();
  const first = __test.buildCodexSparkles(6);
  const second = __test.buildCodexSparkles(6);
  assert.deepEqual(first, second);
  assert.equal(first.length, 6);
  for (const mote of first) {
    const top = Number.parseFloat(mote.top);
    assert.ok(top >= 8 && top <= 92, `top ${mote.top}`);
    assert.ok(Number.parseFloat(mote.b) >= 0.5 && Number.parseFloat(mote.b) <= 1, `b ${mote.b}`);
  }
});

test('the codex trigger shows the image model and the quality label', () => {
  const client = loadClient();
  const tree = client.render(
    client.h(client.__test.CodexImageSeat, {
      t: ct,
      store: storeFixture(),
      setStore() {},
      qualitySpec: railSpec
    }),
    seed({ open: false, pane: 'quality' })
  );
  assert.equal(collectClass(tree, 'cmes-trigger').length, 1);
  const text = collectText(tree).join(' ');
  assert.match(text, /gpt-image-2\.5-flare/);
  assert.match(text, /高/);
});

test('the open codex quality pane renders one tick per quality level', () => {
  const client = loadClient();
  const tree = client.render(
    client.h(client.__test.CodexImageSeat, {
      t: ct,
      store: storeFixture(),
      setStore() {},
      qualitySpec: railSpec
    }),
    seed({ open: true, pane: 'quality' })
  );
  assert.equal(collectClass(tree, 'cmes-rail').length, 1);
  assert.equal(collectClass(tree, 'cmes-dot').length, 12, 'Auto adds a selectable stop even without an upstream auto grade');
  assert.equal(collectClass(tree, 'cmes-tickOverlay').length, 1);
  assert.equal(collectClass(tree, 'cmes-tickMotion').length, 1);
  const text = collectText(tree).join(' ');
  assert.match(text, /更快消耗/);
});

test('the quality knob responds to press before dragging and resets on cancellation', () => {
  const state = seed({ open: true, pane: 'quality' });
  const events = new Map();
  const client = loadClient({ events, onStateChange: (index, next) => state.set(index, next) });
  const card = () => client.render(client.h(client.__test.CodexImageSeat, {
    t: ct, store: storeFixture(), setStore() {}, qualitySpec: railSpec
  }), state);
  const rail = () => collectClass(card(), 'cmes-rail')[0];
  assert.equal(collectClass(card(), 'cmes-infinity').length, 0);
  assert.equal(collectClass(collectClass(card(), 'cmes-modelName')[0], 'cmes-iconSmall').length, 1);
  const slider = rail().props;
  const styles = new Map(), classes = new Set();
  slider.ref.current = {
    getBoundingClientRect: () => ({ left: 0, width: 210 }),
    style: { setProperty: (key, val) => styles.set(key, val), removeProperty: key => styles.delete(key) },
    classList: { add: key => classes.add(key), remove: key => classes.delete(key) }
  };
  slider.onPointerDown({ button: 0, pointerId: 4, clientX: 43, preventDefault() {} });
  assert.equal(state.get(HOOK.pressed), true);
  assert.equal(rail().props['data-pressed'], '');
  assert.equal(rail().props.className, 'cmes-rail');
  events.get('pointermove')({ pointerId: 4, clientX: 60 });
  assert.equal(styles.get('--cmes-live'), '0.25');
  assert.ok(classes.has('dragging'));
  events.get('pointercancel')({ pointerId: 7 });
  assert.equal(rail().props['data-pressed'], '');
  events.get('pointercancel')({ pointerId: 4 });
  assert.equal(styles.size, 0);
  assert.equal(classes.size, 0);
  assert.equal(rail().props['data-pressed'], undefined);
  assert.equal(events.size, 0);
});

test('the codex model pane starts on the provider list and offers Auto', () => {
  const client = loadClient();
  const tree = client.render(
    client.h(client.__test.CodexImageSeat, {
      t: ct,
      store: storeFixture(),
      setStore() {},
      qualitySpec: railSpec
    }),
    seed({ open: true, pane: 'models' })
  );
  const text = collectText(tree).join(' ');
  assert.match(text, /OpenAI/);
  assert.match(text, /自动/);
  assert.equal(collectClass(tree, 'cmes-row').length >= 2, true);
});

test('a Codex model without quality displays a full, non-interactive Ultra rail', () => {
  const client = loadClient();
  const tree = client.render(
    client.h(client.__test.CodexImageSeat, {
      t: ct,
      store: storeFixture(),
      setStore() {},
      qualitySpec: null
    }),
    seed({ open: true, pane: 'quality', message: true, pressed: true })
  );
  const popover = collectClass(tree, 'cmes-popover')[0];
  assert.equal(popover.props['aria-label'], ct('seat.menuModel'));
  assert.equal(popover.props.style['--cmes-height'], '104px');
  assert.match(popover.props.className, /\bpeak\b/);
  assert.doesNotMatch(popover.props.className, /\bmessage\b/);
  assert.deepEqual(collectText(collectClass(tree, 'cmes-modelLink')[0]), ['Ultra', 'gpt-image-2.5-flare']);
  assert.deepEqual(collectText(collectClass(tree, 'cmes-triggerEffort')[0]), ['Ultra']);
  assert.equal(collectClass(tree, 'cmes-fast').length, 1);
  assert.equal(collectClass(tree, 'cmes-reset').length, 1);
  const rail = collectClass(tree, 'cmes-rail')[0];
  assert.equal(rail.props.style['--cmes-pos'], '1');
  assert.equal(rail.props.style['--cmes-slide'], '0s');
  assert.notEqual(collectClass(tree, 'cmes-fill')[0].props.style?.transition, 'none');
  assert.equal(rail.props['aria-disabled'], true);
  assert.equal(rail.props['aria-valuetext'], 'Ultra');
  assert.equal(rail.props['aria-valuenow'], rail.props['aria-valuemax']);
  assert.equal(rail.props['aria-description'], ct('seat.qualityUnsupported'));
  for (const prop of ['tabIndex', 'onPointerDown', 'onPointerMove', 'onKeyDown']) {
    assert.equal(rail.props[prop], undefined, prop);
  }
  assert.equal(collectClass(tree, 'cmes-dot').length, 0);
  assert.equal(collectClass(tree, 'cmes-warning').length, 0);
  assert.doesNotMatch(collectText(popover).join(' '), /质量档位/);
});

test('both selectors use the active model and Auto provider to decide whether quality is editable', () => {
  const client = loadClient({ official: true });
  const supported = 'gpt-image-2.5-flare';
  const unsupported = 'doubao-seedream-5-5';
  const providers = [
    { id: 'mixed', name: 'Mixed', models: [supported, unsupported], names: {} },
    { id: 'seedream', name: 'Seedream', models: [unsupported], names: {} }
  ];
  client.__test.applyCatalog({ capabilities: [
    { providerId: 'mixed', models: [{ model: supported, quality: railSpec }, { model: unsupported, quality: null }] },
    { providerId: 'seedream', models: [{ model: unsupported, quality: null }] }
  ] });
  for (const [providerId, model, quality] of [
    ['mixed', supported, true],
    ['mixed', unsupported, false],
    ['mixed', 'auto', true],
    ['seedream', 'auto', false]
  ]) {
    const props = { t: ct, store: storeFixture({ providers, active: { providerId, model } }), setStore() {} };
    const codex = client.render(client.h(client.__test.CodexImageSeat, props), seed({ open: true, pane: 'quality' }));
    const official = client.render(client.h(client.__test.OfficialImageSeat, props), new Map([[0, true], [1, 'home']]));
    const qualityRow = collectType(official, 'button').find((button) => collectText(button).includes(ct('seat.menuQuality')));
    const rail = collectClass(codex, 'cmes-rail')[0];
    assert.equal(typeof rail.props.onPointerDown === 'function', quality, providerId + '/' + model);
    assert.equal(rail.props['aria-disabled'], quality ? undefined : true, providerId + '/' + model);
    assert.equal(Boolean(qualityRow), quality, providerId + '/' + model);
  }

  // An external capability change can happen while the native quality submenu is open.
  const props = { t: ct, store: storeFixture({ providers, active: { providerId: 'mixed', model: unsupported } }), setStore() {} };
  const official = client.render(client.h(client.__test.OfficialImageSeat, props), new Map([[0, true], [1, 'quality']]));
  assert.ok(collectType(official, 'button').some((button) => collectText(button).includes(ct('seat.menuSize'))));
  assert.ok(!collectType(official, 'div').some((node) => node.props['aria-label'] === ct('seat.menuQuality')));

  const picker = client.render(client.h(client.__test.CodexImageSeat, props),
    seed({ open: true, pane: 'models', view: 2, subProvider: 'mixed' }));
  const unsupportedRow = collectClass(picker, 'cmes-model').find((row) => collectText(row).includes(unsupported));
  assert.ok(unsupportedRow);
  assert.equal(collectClass(unsupportedRow, 'cmes-cnt').length, 0);
});

test('the codex provider list hides Auto when nothing is configured', () => {
  const client = loadClient();
  const tree = client.render(
    client.h(client.__test.CodexImageSeat, {
      t: ct,
      store: {
        providers: [],
        active: { providerId: '', model: '' },
        defaults: { quality: 'high', auto: true, width: 1024, height: 1024, promptOptimization: true }
      },
      setStore() {},
      qualitySpec: null
    }),
    seed({ open: true, pane: 'models' })
  );
  const text = collectText(tree).join(' ');
  assert.doesNotMatch(text, /(^|\s)自动(\s|$)/);
  assert.match(text, /还没有模型/);
  assert.equal(collectClass(tree, 'cmes-rail').length, 0);
  assert.doesNotMatch(text, /Ultra/);
});

test('the peak quality lights the codex violet treatment and its dust', () => {
  const client = loadClient();
  const tree = client.render(
    client.h(client.__test.CodexImageSeat, {
      t: ct,
      store: storeFixture({
        defaults: { quality: 'max', auto: true, width: 1024, height: 1024, promptOptimization: true }
      }),
      setStore() {},
      qualitySpec: railSpec
    }),
    seed({ open: true, pane: 'quality' })
  );
  const popovers = collectClass(tree, 'cmes-popover');
  assert.equal(popovers.length, 1);
  assert.match(popovers[0].props.className, /peak/);
  assert.equal(collectClass(tree, 'cmes-sp').length, 22, 'one dust field carries 22 sparkles');
  assert.equal(collectClass(tree, 'cmes-sp-path').length, 22, 'each sparkle travels on its own path');
  const phases = collectClass(tree, 'cmes-sp-path').map((node) => Number(node.props.style['--phase']));
  assert.ok(phases.every((phase) => phase > 0 && phase < 1), 'paths start at deterministic phases');
  const dust = collectClass(tree, 'cmes-sp')[0];
  assert.match(dust.props.style['--sp-top'], /%$/, 'the dust carries its rail inset');
  assert.match(dust.props.style['--dur'], /s$/, 'the dust carries its float duration');
  assert.equal(dust.props.style.left, undefined, 'horizontal travel comes from the path, not the mote');
});

test('the highest stop animates even when its id is not a quota peak', () => {
  const client = loadClient();
  const four = {
    options: [
      { value: 'off' }, { value: 'low' }, { value: 'medium' }, { value: 'high' }
    ]
  };
  const tree = client.render(
    client.h(client.__test.CodexImageSeat, {
      t: ct,
      store: storeFixture({
        defaults: { quality: 'high', auto: true, width: 1024, height: 1024, promptOptimization: true }
      }),
      setStore() {},
      qualitySpec: four
    }),
    seed({ open: true, pane: 'quality' })
  );
  const popovers = collectClass(tree, 'cmes-popover');
  assert.match(popovers[0].props.className, /peak/);
  assert.doesNotMatch(popovers[0].props.className, /message/);
});

test('the highest quality stop reads Ultra even when its backend id is high', () => {
  const client = loadClient();
  const four = {
    options: [
      { value: 'off' }, { value: 'low' }, { value: 'medium' }, { value: 'high' }
    ]
  };
  const tree = client.render(
    client.h(client.__test.CodexImageSeat, {
      t: ct,
      store: storeFixture({
        defaults: { quality: 'high', auto: true, width: 1024, height: 1024, promptOptimization: true }
      }),
      setStore() {},
      qualitySpec: four
    }),
    seed({ open: true, pane: 'quality' })
  );
  const text = collectText(tree).join(' ');
  assert.match(text, /Ultra/);
  assert.doesNotMatch(text, /最高/);
});

test('the codex rail hue climbs toward violet with the quality stop', () => {
  const client = loadClient();
  const expected = {
    off: '#8a8a8f',
    low: '#3a83f7',
    medium: '#4a72f2',
    high: '#5f5ce8',
    max: '#914ef6'
  };
  for (const [quality, fill] of Object.entries(expected)) {
    const tree = client.render(
      client.h(client.__test.CodexImageSeat, {
        t: ct,
        store: storeFixture({
          defaults: { quality, auto: true, width: 1024, height: 1024, promptOptimization: true }
        }),
        setStore() {},
        qualitySpec: railSpec
      }),
      seed({ open: true, pane: 'quality' })
    );
    const rail = collectClass(tree, 'cmes-rail')[0];
    assert.equal(rail.props.style['--cmes-fill'], fill, `${quality} uses the codex fill`);
  }
});

test('a lower ultra keeps the highest stop name', () => {
  const client = loadClient();
  const withLowerUltra = {
    options: [
      { value: 'high', label: 'High' },
      { value: 'ultra', label: 'Ultra' },
      { value: 'max', label: 'Max Ultra' }
    ]
  };
  const tree = client.render(
    client.h(client.__test.CodexImageSeat, {
      t: ct,
      store: storeFixture({
        defaults: { quality: 'max', auto: true, width: 1024, height: 1024, promptOptimization: true }
      }),
      setStore() {},
      qualitySpec: withLowerUltra
    }),
    seed({ open: true, pane: 'quality' })
  );
  const text = collectText(tree).join(' ');
  assert.match(text, /Max Ultra/);
});

test('the highest quality stop reads Ultra in the codex peak ink', () => {
  const client = loadClient();
  const four = {
    options: [
      { value: 'off' }, { value: 'low' }, { value: 'medium' }, { value: 'high' }
    ]
  };
  const tree = client.render(
    client.h(client.__test.CodexImageSeat, {
      t: ct,
      store: storeFixture({
        defaults: { quality: 'high', auto: true, width: 1024, height: 1024, promptOptimization: true }
      }),
      setStore() {},
      qualitySpec: four
    }),
    seed({ open: true, pane: 'quality' })
  );
  const text = collectText(tree).join(' ');
  assert.match(text, /Ultra/);
  assert.doesNotMatch(text, /最高/);
  const popover = collectClass(tree, 'cmes-popover')[0];
  assert.equal(popover.props.style['--cmes-ink'], '#8b46ee', 'the heading inherits the violet Ultra ink');
  const trigger = collectClass(tree, 'cmes-trigger')[0];
  assert.equal(trigger.props.style['--cmes-ink'], '#8b46ee', 'the collapsed trigger uses the same violet ink');
});

test('opening a provider flips the viewport into the slide state', () => {
  const client = loadClient();
  const tree = client.render(
    client.h(client.__test.CodexImageSeat, {
      t: ct,
      store: storeFixture(),
      setStore() {},
      qualitySpec: railSpec
    }),
    seed({ open: true, pane: 'models', view: 2, subProvider: 'p1' })
  );
  const viewport = collectClass(tree, 'cmes-viewport')[0];
  assert.match(viewport.props.className, /view2/);
  assert.equal(viewport.props.style.transition, 'height .3s cubic-bezier(.32,.72,.28,1)');
  const pages = collectClass(tree, 'cmes-page');
  assert.equal(pages.length, 2);
  assert.equal(pages[0].props.style.transition, 'transform .3s cubic-bezier(.32,.72,.28,1)');
  assert.equal(pages[0].props.style.transform, 'translateX(-100%)');
  assert.equal(pages[1].props.style.transition, 'transform .3s cubic-bezier(.32,.72,.28,1)');
  assert.equal(pages[1].props.style.transform, 'translateX(0)');
  const text = collectText(tree).join(' ');
  assert.match(text, /OpenAI/);
  assert.match(text, /gpt-image-2\.5-flare/);
});

test('the size settings page has auto and both sides', () => {
  const client = loadClient();
  const tree = client.render(
    client.h(client.__test.CodexImageSeat, {
      t: ct,
      store: storeFixture(),
      setStore() {},
      qualitySpec: railSpec
    }),
    seed({ open: true, pane: 'models', view: 2, subProvider: '__size' })
  );
  const text = collectText(tree).join(' ');
  assert.match(text, /尺寸设置/);
  assert.doesNotMatch(text, /其他设置|限制生成数量|主动读取/);
  assert.equal(collectClass(tree, 'cmes-back')[0].props.style, undefined);
  assert.doesNotMatch(text, /自动尺寸，交给模型决定/);
  assert.match(text, /宽/);
  assert.match(text, /高/);
  assert.equal(
    collectType(tree, 'input').filter((input) => input.props['aria-label'] === ct('seat.aiOptimize')).length,
    0,
    'the settings page has no prompt optimization checkbox'
  );
});

test('the settings page follows the active model shape even without a provider submenu', () => {
  const client = loadClient();
  // 设置页没有 provider 上下文（subProvider === '__size'），能力必须回到当前生效的提供商；
  // 模型是 auto 时取该提供商的第一张模型，否则面板会退化成只剩宽高。
  client.__test.applyCatalog({
    capabilities: [{
      providerId: 'p1',
      models: [{
        model: 'gemini-nano-banana-2.1',
        size: { control: 'aspect', aspects: ['1:1', '16:9'], tiers: [{ value: '1K' }, { value: '2K' }], custom: false, wire: ['aspect'], stitch: false, hint: '' }
      }]
    }]
  });
  const store = storeFixture({
    providers: [{
      id: 'p1', name: 'APIYI', baseUrl: 'https://api.apiyi.com/v1', key: '',
      protocol: 'openai-images', adapter: '', models: ['gemini-nano-banana-2.1'], names: {}
    }],
    active: { providerId: 'p1', model: 'gemini-nano-banana-2.1' }
  });
  const tree = client.render(
    client.h(client.__test.CodexImageSeat, {
      t: ct,
      store: store,
      setStore() {},
      qualitySpec: railSpec
    }),
    seed({ open: true, pane: 'models', view: 2, subProvider: '__size' })
  );
  const text = collectText(tree).join(' ');
  assert.match(text, /比例/, 'the ratio row must appear for a ratio model');
  assert.match(text, /档位/, 'the tier row must appear when the model has tiers');
  assert.equal(
    collectType(tree, 'input').filter((input) => input.props['aria-label'] === ct('seat.width')).length,
    0,
    'a ratio model has no width input'
  );
});

test('the size rows carry an instant help marker', () => {
  const client = loadClient();
  const tree = client.render(
    client.h(client.__test.CodexImageSeat, {
      t: ct, store: storeFixture(), setStore() {}, qualitySpec: railSpec
    }),
    seed({ open: true, pane: 'models', view: 2, subProvider: '__size' })
  );
  const marks = collectClass(tree, 'cmes-rowName')
    .flatMap((node) => node.children || [])
    .filter((child) => child && child.props && child.props.role === 'img');
  assert.ok(marks.length >= 2, 'auto and strict each get a help marker');
  const hover = { getBoundingClientRect: () => ({ left: 10, top: 10, bottom: 24 }), };
  // 悬停立刻出现，没有任何定时器
  marks[0].props.onPointerEnter({ currentTarget: hover });
  const after = client.render(
    client.h(client.__test.CodexImageSeat, {
      t: ct, store: storeFixture(), setStore() {}, qualitySpec: railSpec
    }),
    seed({ open: true, pane: 'models', view: 2, subProvider: '__size' })
  );
  assert.ok(after, 'render survives the hover handler');
});

// 尺寸设置里这些行只是「看一眼 / 填一下」，点了没有任何动作——别让它们显示手型光标。
// 六处用的是同一个样式常量（STATIC_ROW_STYLE），这里按渲染结果锁住它的值。
test('the size rows never look clickable', () => {
  const client = loadClient();
  const tree = client.render(
    client.h(client.__test.CodexImageSeat, {
      t: ct, store: storeFixture(), setStore() {}, qualitySpec: railSpec
    }),
    seed({ open: true, pane: 'models', view: 2, subProvider: '__size' })
  );
  const rows = collectClass(tree, 'cmes-row');
  const nonClickable = rows.filter((row) => row.props.style && Object.keys(row.props.style).length);
  assert.ok(nonClickable.length >= 4, 'the size rows (auto / strict / width / height) carry a style');
  for (const row of nonClickable) {
    assert.deepEqual({ ...row.props.style }, { cursor: 'default' }, 'row style stays exactly cursor: default');
  }
  const heightRow = rows.find((row) => collectText(row).join('').includes(ct('seat.height')));
  assert.ok(heightRow && heightRow.props.style, 'the height row is one of them');
  // 能点的行（模型页的「自动」、提供商页的那一行）没有这条样式，别把它们也弄成不可点。
  const autoRow = rows.find((row) => collectText(row).join('') === ct('seat.auto'));
  assert.ok(autoRow, 'the model page auto row renders');
  assert.equal(autoRow.props.style, undefined, 'clickable rows keep no cursor override');
});

test('the codex size rows open a menu page instead of a select', () => {
  const client = loadClient();
  client.__test.applyCatalog({
    capabilities: [{
      providerId: 'p1',
      models: [{
        model: 'gemini-nano-banana-2.1',
        size: { control: 'aspect', aspects: ['1:1', '16:9'], tiers: [{ value: '1K' }, { value: '2K' }], custom: false, wire: ['aspect'], stitch: false, hint: '' }
      }]
    }]
  });
  const store = storeFixture({
    providers: [{
      id: 'p1', name: 'APIYI', baseUrl: 'https://api.apiyi.com/v1', key: '',
      protocol: 'openai-images', adapter: '', models: ['gemini-nano-banana-2.1'], names: {}
    }],
    active: { providerId: 'p1', model: 'gemini-nano-banana-2.1' },
    defaults: { quality: 'high', auto: false, width: 1024, height: 1024, aspect: '16:9', tier: '1K', promptOptimization: true }
  });
  const renderSettings = (subProvider) => client.render(
    client.h(client.__test.CodexImageSeat, { t: ct, store: store, setStore() {}, qualitySpec: railSpec }),
    seed({ open: true, pane: 'models', view: 2, subProvider: subProvider })
  );
  const settings = renderSettings('__size');
  assert.equal(collectType(settings, 'select').length, 0, 'no native select anywhere in the size page');
  const ratioRow = collectType(settings, 'button').find((node) => collectText(node).join(' ').includes(ct('seat.sizeAspect')));
  assert.ok(ratioRow, 'the ratio row is a menu button');
  ratioRow.props.onClick({ currentTarget: { focus() {} }, preventDefault() {}, stopPropagation() {} });

  const list = renderSettings('__size-aspect');
  assert.match(collectText(list).join(' '), /16:9/, 'the second level lists the ratios');
  assert.equal(collectType(list, 'select').length, 0);
});
test('the preset page labels the custom entry in both skins', () => {
  const client = loadClient();
  // 预设类模型的档位列表后面会追加一条「自定义」，它和档位值的类型不同；
  // 这里锁住渲染结果：行上必须显示本地化文案，不能把对象拼成字符串。
  client.__test.applyCatalog({
    capabilities: [{
      providerId: 'p1',
      models: [{
        model: 'doubao-seedream-4.5',
        size: { control: 'preset', tiers: [{ value: '2K' }, { value: '4K' }], custom: true, wire: ['size'], stitch: false, hint: '' }
      }]
    }]
  });
  let saved = null;
  const store = storeFixture({
    providers: [{
      id: 'p1', name: 'Ark', baseUrl: 'https://ark.test/v1', key: '',
      protocol: 'openai-images', adapter: '', models: ['doubao-seedream-4.5'], names: {}
    }],
    active: { providerId: 'p1', model: 'doubao-seedream-4.5' },
    defaults: { quality: 'high', auto: false, width: 1024, height: 1024, preset: '2K', promptOptimization: true }
  });
  const renderPage = (subProvider) => client.render(
    client.h(client.__test.CodexImageSeat, {
      t: ct, store: store, setStore(next) { saved = next; }, qualitySpec: railSpec
    }),
    seed({ open: true, pane: 'models', view: 2, subProvider: subProvider })
  );
  const list = renderPage('__size-preset');
  const text = collectText(list).join(' ');
  assert.match(text, /2K/);
  assert.match(text, /4K/);
  assert.match(text, new RegExp(ct('seat.sizeCustom')), 'the custom entry keeps its localized label');
  assert.doesNotMatch(text, /\[object Object\]/);
  const customRow = collectType(list, 'button')
    .find((node) => collectText(node).join(' ').includes(ct('seat.sizeCustom')));
  assert.ok(customRow, 'the custom entry is a selectable row');
  // 原生皮肤走的是另一套面板（OfficialImageSeat），同一条「自定义」也要有标签。
  const native = client.render(
    client.h(client.__test.OfficialImageSeat, { t: ct, store: store, setStore(next) { saved = next; } }),
    new Map([[0, true], [1, 'size-preset']])
  );
  const nativeText = collectText(native).join(' ');
  assert.match(nativeText, /4K/, 'the native panel lists the model tiers');
  assert.match(nativeText, new RegExp(ct('seat.sizeCustom')), 'the native panel keeps the same label');
  assert.doesNotMatch(nativeText, /\[object Object\]/);
  customRow.props.onClick();
  assert.equal(saved.defaults.preset, '__custom', 'picking the custom entry stores its sentinel');
});

test('the preset rows hide the width and height unless custom is selected', () => {
  const client = loadClient();
  client.__test.applyCatalog({
    capabilities: [{
      providerId: 'p1',
      models: [{
        model: 'doubao-seedream-4.5',
        size: { control: 'preset', tiers: [{ value: '2K' }, { value: '4K' }], custom: true, wire: ['size'], stitch: false, hint: '' }
      }]
    }]
  });
  const storeFor = (preset, auto) => storeFixture({
    providers: [{
      id: 'p1', name: 'Ark', baseUrl: 'https://ark.test/v1', key: '',
      protocol: 'openai-images', adapter: '', models: ['doubao-seedream-4.5'], names: {}
    }],
    active: { providerId: 'p1', model: 'doubao-seedream-4.5' },
    defaults: { quality: 'high', auto, width: 1024, height: 1024, preset: preset, promptOptimization: true }
  });
  const sides = (tree) => collectType(tree, 'input')
    .filter((input) => input.props['aria-label'] === ct('seat.width') || input.props['aria-label'] === ct('seat.height'));
  const codexPage = (preset, auto = false) => client.render(
    client.h(client.__test.CodexImageSeat, { t: ct, store: storeFor(preset, auto), setStore() {}, qualitySpec: railSpec }),
    seed({ open: true, pane: 'models', view: 2, subProvider: '__size' })
  );
  const nativePage = (preset, auto = false) => client.render(
    client.h(client.__test.OfficialImageSeat, { t: ct, store: storeFor(preset, auto), setStore() {} }),
    new Map([[0, true], [1, 'size']])
  );
  // 档位就是最终尺寸，宽高在这时没有输入的意义，不该占两行。
  assert.equal(sides(codexPage('2K')).length, 0, 'a tier preset hides both sides in the codex panel');
  assert.equal(sides(nativePage('2K')).length, 0, 'a tier preset hides both sides in the native panel');
  assert.equal(sides(codexPage('__custom')).length, 2, 'the custom preset brings both sides back in the codex panel');
  assert.equal(sides(nativePage('__custom')).length, 2, 'the custom preset brings both sides back in the native panel');
  const presetRow = (page, auto) => collectType(page('2K', auto), 'button')
    .find((node) => collectText(node).join('').startsWith(ct('seat.sizePreset')));
  for (const page of [codexPage, nativePage]) {
    const automatic = presetRow(page, true);
    assert.equal(automatic.props.disabled, true);
    assert.equal(automatic.props.style.opacity, 0.5);
    const manual = presetRow(page, false);
    assert.equal(manual.props.disabled, false);
    assert.equal(manual.props.style?.opacity, undefined);
  }
});

test('the settings menu separates size controls from output and proactive reading', () => {
  const client = loadClient();
  let saved;
  const render = (subProvider) => client.render(
    client.h(client.__test.CodexImageSeat, {
      t: ct,
      store: storeFixture(),
      setStore(next) { saved = next; },
      qualitySpec: railSpec
    }),
    seed({ open: true, pane: 'models', view: 2, subProvider })
  );
  const settings = render('__settings');
  assert.deepEqual(collectClass(settings, 'cmes-title').flatMap(node => collectText(node)), ['设置']);
  const links = collectType(settings, 'button').filter(node => node.props.role === 'menuitem');
  assert.deepEqual(links.map(node => collectClass(node, 'cmes-rowName').flatMap(label => collectText(label)).join('')), ['尺寸设置', '其他设置']);
  assert.equal(collectType(settings, 'input').filter(node => node.props.type === 'checkbox').length, 0);
  const tree = render('__more');
  const text = collectText(tree).join(' ');
  assert.match(text, /其他设置/);
  assert.doesNotMatch(text, /尺寸设置/);
  assert.equal(
    collectType(tree, 'input').filter((input) => input.props['aria-label'] === ct('seat.aiOptimize')).length,
    0,
    'the settings page has no prompt optimization checkbox'
  );
  assert.equal(collectClass(tree, 'cmes-rows').length >= 1, true);
  const outputLimit = collectType(tree, 'input').find((input) => input.props['aria-label'] === ct('seat.outputLimit'));
  assert.equal(outputLimit.props.type, 'checkbox');
  assert.equal(outputLimit.props.checked, true);
  outputLimit.props.onChange({ target: { checked: false } });
  assert.equal(saved.defaults.outputLimit, false);
  const proactive = collectType(tree, 'input').find((input) => input.props['aria-label'] === ct('seat.proactiveRead'));
  assert.equal(proactive.props.type, 'checkbox');
  assert.equal(proactive.props.checked, false);
  proactive.props.onChange({ target: { checked: true } });
  assert.equal(saved.defaults.proactiveRead, true);
  const reset = collectClass(tree, 'cmes-reset')[0];
  assert.equal(reset.props['aria-label'], '设置');
  assert.equal(reset.props.title, undefined, 'the native title is replaced by the instant tip');
  assert.equal(typeof reset.props.onPointerEnter, 'function', 'hover shows the instant tip');
});

test('the star opens prompt settings with a checkbox and a link to the preset list', () => {
  const state = seed({ open: true, pane: 'quality' });
  const client = loadClient({ onStateChange: (index, next) => state.set(index, next) });
  let saved = null;
  const tree = client.render(
    client.h(client.__test.CodexImageSeat, {
      t: ct,
      store: storeFixture(),
      setStore(next) { saved = next; },
      qualitySpec: railSpec,
      sessionId: 's1'
    }),
    state
  );
  const star = collectClass(tree, 'cmes-star');
  assert.ok(star.length >= 1, 'the prompt optimization star is rendered');
  const starButton = collectClass(tree, 'cmes-fast')[0];
  assert.ok(starButton, 'the star is the fast-slot button');
  assert.equal(starButton.props.title, undefined, 'the native title is replaced by the instant tip');
  assert.equal(starButton.props['aria-label'], '提示词设置');
  assert.equal(starButton.props['aria-haspopup'], 'menu');
  assert.equal(typeof starButton.props.onPointerEnter, 'function');
  const starPath = star[0].children[0].props.d;
  assert.match(starPath, /^M12 3\.5/, 'the icon uses the three-sparkle AI cluster');
  assert.equal(star[0].children.length, 3, 'large sparkle plus two small ones');
  assert.equal(star[0].props.style.display, 'block');
  starButton.props.onClick();
  assert.equal(saved, null);
  const page = () => client.render(client.h(client.__test.CodexImageSeat, {
    t: ct, store: storeFixture(), setStore(next) { saved = next; }, qualitySpec: railSpec
  }), state);
  const menu = page();
  const rows = collectClass(collectClass(menu, 'slot2')[0], 'cmes-row');
  assert.deepEqual(rows.map((row) => collectText(collectClass(row, 'cmes-rowName')[0])[0]), ['AI 提示词优化', '提示词预设']);
  const automatic = collectType(rows[0], 'input')[0];
  assert.equal(automatic.props.type, 'checkbox');
  assert.match(automatic.props['aria-description'], /\{prompt\}/);
  assert.equal(collectType(rows[0].children[0].children[0], 'svg').length, 0);
  assert.equal(collectText(rows[1].children[1])[0], '未选择');
  assert.equal(collectClass(rows[1], 'cmes-rowChev').length, 1);
  assert.ok(!collectText(menu).includes('编辑提示词预设'));
  rows[1].props.onClick();
  const presets = page();
  const edit = collectType(presets, 'button').find((node) => collectText(node).includes('编辑提示词预设'));
  assert.equal(collectType(edit.children[0], 'circle').length, 1);
  assert.ok(!collectText(presets).includes('AI 提示词优化'));
  const back = collectClass(presets, 'cmes-back')[0];
  assert.equal(back.props.style, undefined);
  back.props.onClick();
  assert.ok(collectText(page()).includes('AI 提示词优化'));
  assert.equal(automatic.props.checked, true);
  automatic.props.onChange({ target: { checked: false } });
  assert.equal(saved.defaults.promptOptimization, false);
});

test('disabling prompt optimization removes the star from the trigger', () => {
  const client = loadClient();
  const tree = client.render(
    client.h(client.__test.CodexImageSeat, {
      t: ct,
      store: storeFixture({ defaults: { quality: 'high', auto: true, width: 1024, height: 1024, promptOptimization: false } }),
      setStore() {},
      qualitySpec: railSpec,
      sessionId: 's1'
    }),
    seed({ open: true, pane: 'quality' })
  );
  assert.equal(collectClass(tree, 'cmes-trigger')[0].props.className.includes('fast'), false);
  assert.equal(collectClass(tree, 'cmes-fast')[0].props.className.includes(' active'), false);
  assert.equal(collectClass(tree, 'cmes-star').length, 1, 'only the popover button keeps the outline star');
});

test('the codex portal is above the composer and keeps its last position when closed', () => {
  const client = loadClient();
  const tree = client.render(
    client.h(client.__test.CodexImageSeat, {
      t: ct,
      store: storeFixture(),
      setStore() {},
      qualitySpec: railSpec
    }),
    seed({ open: false, pane: 'quality', menuPos: { left: 900, bottom: 50 } })
  );
  const roots = collectClass(tree, 'cmes-root');
  const portal = roots.find((node) => node.props && node.props.style && node.props.style.display === 'contents');
  assert.ok(portal);
  const popover = collectClass(tree, 'cmes-popover')[0];
  assert.equal(popover.props.style.zIndex, 1100);
  assert.equal(popover.props.style.left, '900px');
  assert.equal(popover.props.style.bottom, '50px');
});

test('prompt optimization adds the star to the trigger and fast-mode to the popover', () => {
  const client = loadClient();
  const tree = client.render(
    client.h(client.__test.CodexImageSeat, {
      t: ct,
      store: storeFixture(),
      setStore() {},
      qualitySpec: railSpec,
      sessionId: 's1'
    }),
    seed({ open: true, pane: 'quality' })
  );
  const popovers = collectClass(tree, 'cmes-popover');
  assert.equal(popovers.length, 1);
  assert.match(popovers[0].props.className, /fast-mode/);
  const trigger = collectClass(tree, 'cmes-trigger')[0];
  assert.match(trigger.props.className, /\bfast\b/);
  assert.equal(collectClass(tree, 'cmes-star').length, 2, 'popover toggle and trigger both use the star');
});

test('the codex rail slides to the released stop instead of teleporting', () => {
  const source = readFileSync(new URL('../lib/client.js', import.meta.url), 'utf8');
  assert.match(source, /classList\.remove\('dragging'\)[\s\S]{0,100}removeProperty\('--cmes-live'\)/,
    'release restores the snapped position and travel together');
  assert.doesNotMatch(source, /setProperty\('--cmes-pos'/, 'no deferred writes to the selected stop');
  assert.match(source, /dragRef\.current = \{ pointerId: pointerId, startX: event \? event\.clientX : 0, moved: false \}/,
    'a press starts in click mode');
  const down = source.match(/const pointerDown = \(event\) => \{([\s\S]*?)\n      \};/);
  assert.ok(down, 'pointerDown found');
  assert.doesNotMatch(down[1], /move\(event\)/, 'pointerdown does not paint the knob immediately');
  assert.match(source, /node\.animate\(\[[\s\S]{0,240}translateX\(-108%\)/,
    'the shared dust engine moves each path across the rail');
  assert.match(source, /animation\.currentTime = phase \* travel;/,
    'the path starts at its deterministic phase');
  assert.match(source, /animation\.updatePlaybackRate\(speed\)/,
    'the speed is driven by playback rate');
  assert.match(source, /data-fast-ticks-hidden/,
    'Fast started from Ultra keeps the ticks hidden for the whole activation');
  assert.match(source, /present \? ' present'/, 'the popover keeps its presented state during close');
  assert.doesNotMatch(source, /playbackRate = 0\.15/, 'the dust does not ramp from a low rate');
  assert.match(source, /const motion = createCodexDustMotion[\s\S]{0,240}\[showRail, sparkles, props\.sessionId\]/,
    'the dust controller survives popover close and reopen');
});

test('the seat size value follows the control the model accepts', () => {
  const { __test } = loadClient();
  assert.equal(__test.sizeValueLabel({ control: 'aspect' }, { auto: false, aspect: '3:4', tier: '2K' }), '3:4 · 2K');
  assert.equal(__test.sizeValueLabel({ control: 'preset' }, { auto: false, preset: '2K' }), '2K');
  assert.equal(__test.sizeValueLabel({ control: 'preset' }, { auto: false, preset: '1024x1024' }), '1024 × 1024');
  assert.equal(__test.sizeValueLabel({ control: 'wh' }, { auto: false, width: 1024, height: 768 }), '1024 × 768');
  assert.equal(__test.sizeValueLabel({ control: 'aspect' }, { auto: true }), ct('seat.sizeAutoValue'));
});

test('an unknown control falls back to width/height and a missing spec is null', () => {
  const { __test } = loadClient();
  assert.equal(__test.sizeControlOf({ control: 'nonsense' }), 'wh');
  assert.equal(__test.sizeControlOf(null), 'wh');
  assert.equal(__test.sizeSpecFor('missing-provider', 'missing-model'), null);
});

test('the size settings survive the client store round-trip', () => {
  const { __test } = loadClient();
  const next = __test.normalizeImageStore({ defaults: { width: 1024, height: 1536, strict: true, aspect: '2:3', tier: '2K', preset: '2K' } });
  assert.equal(next.defaults.strict, true, 'strict must not be dropped by the client normaliser');
  assert.equal(next.defaults.aspect, '2:3');
  assert.equal(next.defaults.tier, '2K');
  assert.equal(next.defaults.preset, '2K');
  assert.equal(next.defaults.width, 1024);
});

test('both selectors keep the preset and optimization independent and preserve other media libraries', () => {
  for (const codex of [false, true]) {
    const state = codex ? seed({ open: true, pane: 'quality' }) : new Map([[0, true], [1, 'home']]);
    const client = loadClient({ onStateChange: (index, next) => state.set(index, next) });
    const preset = { id: 'auto', name: '我的图片', content: '描绘 {prompt}' };
    const fixed = { id: 'fixed', name: '固定全文', content: '描绘一只猫' };
    let store = storeFixture();
    store.defaults = { ...store.defaults, promptPresets: { image: [preset, fixed],
      audio: [{ ...preset, name: '我的音频' }], video: [] } };
    const page = () => client.render(client.h(codex ? client.__test.CodexImageSeat : client.__test.OfficialImageSeat, {
      t: ct, store, setStore(next) { store = next; }, qualitySpec: railSpec
    }), state);
    const row = (label) => collectType(page(), 'button').find((node) =>
      node.props['aria-label'] === label || collectText(node).includes(label));
    const checkbox = () => collectType(page(), 'input').find((node) => node.props['aria-label'] === ct('seat.aiOptimize'));
    const click = (label) => row(label).props.onClick();
    click('提示词设置');
    assert.equal(checkbox().props.checked, true);
    assert.ok(!collectText(page()).includes(preset.name));
    click('提示词预设');
    assert.ok(!collectText(page()).includes('我的音频'));
    const labels = collectText(page());
    assert.ok(labels.indexOf('编辑提示词预设') > labels.indexOf(fixed.name));
    click(preset.name);
    assert.equal(store.defaults.promptPresetId, preset.id);
    assert.equal(row(preset.name).props['aria-checked'], true);
    click('返回');
    assert.ok(collectText(row('提示词预设')).includes(preset.name));
    assert.equal(checkbox().props.checked, true);
    checkbox().props.onChange({ target: { checked: false } });
    assert.equal(store.defaults.promptPresetId, preset.id);
    assert.equal(store.defaults.promptOptimization, false);
    checkbox().props.onChange({ target: { checked: true } });
    click('提示词预设');
    click(fixed.name);
    click('返回');
    assert.equal(checkbox().props.checked, false);
    assert.equal(checkbox().props.disabled, true);
    assert.equal(store.defaults.promptOptimization, true);
    click('提示词预设');
    click(fixed.name);
    assert.equal(store.defaults.promptPresetId, undefined);
    click('返回');
    assert.equal(checkbox().props.checked, true);
    assert.equal(checkbox().props.disabled, false);
    assert.equal(store.defaults.promptPresets.audio[0].name, '我的音频');
  }
});
