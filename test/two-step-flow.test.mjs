import { singleOutputTool, userMessage } from './fixtures/single-output.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SETTINGS_REFRESH_TURNS } from '../lib/settings-memory.js';

const PNG_1PX = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII=';

function config(overrides = {}) {
  return Object.assign({
    version: 1,
    providers: [
      {
        id: 'p1', name: 'Local', baseUrl: 'https://api.test/v1',
        apiKeyEnv: 'MO_IMAGE_P1_API_KEY', optionalKey: true, protocol: 'openai-images',
        adapter: 'openai-images',
        models: ['flux-2-klein-4b.safetensors', 'moss_image_sft_int8_convrot.safetensors'],
        names: {}
      }
    ],
    active: { providerId: 'p1', model: 'flux-2-klein-4b.safetensors' },
    defaults: { quality: 'high', auto: true, width: 1024, height: 1024, promptOptimization: true }
  }, overrides);
}

function makeHome(cfg) {
  const home = mkdtempSync(path.join(os.tmpdir(), 'mo-image-two-step-'));
  const state = path.join(home, 'mo-image');
  mkdirSync(state, { recursive: true });
  writeFileSync(path.join(state, 'config.json'), JSON.stringify(cfg), 'utf8');
  return home;
}

function fakeContext(tools, listeners) {
  const credentials = {
    async resolve() { return { value: 'sk-test-key', source: 'file' }; },
    async describe() { return { configured: true, source: 'file', writable: true }; },
    async set() {},
    async unset() {}
  };
  const fake = {
    effect(fn) { const disposer = fn(); return typeof disposer === 'function' ? disposer : () => {}; },
    inject(_deps, callback) { callback(fake); },
    on(name, listener) {
      const previous = listeners.get(name);
      listeners.set(name, previous ? (...args) => { previous(...args); listener(...args); } : listener);
    },
    tools: { register(def) { tools.push(singleOutputTool(def)); return () => {}; }, guard() { return () => {}; } },
    webServer: { register(route) { return () => route; }, getOrigin() { return 'http://127.0.0.1:1'; } },
    get(name) {
      if (name === 'credentials') return credentials;
      if (name === 'agents') return { turnBoundaryOf: (session) => ({ lastTurn: session.turn }) };
    }
  };
  return fake;
}

/** 一个稳定的会话：读取配置的那次调用和随后的生图必须落在同一个 session 上。 */
async function harness(t, cfg = config()) {
  const home = makeHome(cfg);
  const previousHome = process.env.DSH_HOME;
  t.after(() => {
    rmSync(home, { recursive: true, force: true });
    if (previousHome === undefined) delete process.env.DSH_HOME; else process.env.DSH_HOME = previousHome;
  });
  process.env.DSH_HOME = home;

  const tools = [];
  const listeners = new Map();
  const mod = await import('../lib/index.js?two-step-' + Math.random().toString(36).slice(2));
  mod.apply(fakeContext(tools, listeners), { update: { skipCheck: true } });

  const calls = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), init });
    return new Response(JSON.stringify({ data: [{ b64_json: PNG_1PX }] }), {
      status: 200, headers: { 'content-type': 'application/json' }
    });
  };
  t.after(() => { globalThis.fetch = originalFetch; });

  const exec = {
    signal: new AbortController().signal,
    agent: { session: { header: { cwd: os.tmpdir() }, turn: 1, surface: { contentGeneration: 0 } } }
  };
  const tool = (name) => tools.find((item) => item.name === name);
  return {
    home, calls, exec, tool, listeners, userRequest: () => listeners.get('session/event')(exec.agent.session, userMessage),
    settings: tool('mo_image_settings'),
    generate: tool('mo_image_generate'),
    edit: tool('mo_image_edit')
  };
}

test('mask capability is model-specific, Auto chooses a compatible model, and edits forward a separate PNG', async t => {
  const cfg = config();
  const [other, model] = cfg.providers[0].models;
  cfg.providers[0].modelOptions = { [model]: { mask: { enabled: true, name: 'edit_mask' } } };
  cfg.active.model = 'auto';
  const { settings, exec, home, calls, edit, generate, userRequest } = await harness(t, cfg);
  exec.agent.session.header.cwd = home;
  const original = path.join(home, 'source.png');
  const mask = path.join(home, 'mask.png');
  for (const file of [original, mask]) writeFileSync(file, Buffer.from(PNG_1PX, 'base64'));
  const job = { prompt: 'change the marked area', images: [original], mask };
  const catalog = await settings.execute({}, exec);
  assert.deepEqual(catalog.maskModelIndexes, [1]);
  assert.equal((await settings.execute({ model }, exec)).maskFormat, 'alpha');
  assert.equal((await settings.execute({ model: other }, exec)).maskFormat, undefined);
  userRequest();
  await assert.rejects(generate.execute(job, exec), /mo_image_edit/);
  await assert.rejects(edit.execute({ ...job, model: other }, exec), /蒙版/);
  await assert.rejects(edit.execute({ ...job, images: [original, original] }, exec), /一张原图/);
  const wrong = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAAC0lEQVR4nGNggAIAAAkAAftSuKkAAAAASUVORK5CYII=', 'base64');
  writeFileSync(mask, wrong);
  await assert.rejects(edit.execute(job, exec), { code: 'badMask' });
  assert.equal(calls.length, 0);
  userRequest();
  writeFileSync(mask, Buffer.from(PNG_1PX, 'base64'));
  await edit.execute(job, exec);
  assert.equal(calls.length, 1);
  const body = calls[0].init.body;
  assert.equal(body.get('model'), model);
  assert.equal(body.get('edit_mask').type, 'image/png');
  assert.equal(body.has('mask'), false);
  assert.equal(Buffer.from(await body.get('edit_mask').arrayBuffer()).toString('base64'), PNG_1PX);
});

test('the settings tool returns a minimal json with the model and a one-line hint', async (t) => {
  const { settings, exec } = await harness(t);
  assert.ok(settings, 'mo_image_settings must be registered');
  assert.equal(settings.parameters.required, undefined, 'the settings tool takes no arguments');

  const result = await settings.execute({}, exec);
  assert.deepEqual(Object.keys(result).sort(), ['canEdit', 'control', 'editors', 'hint', 'model', 'outputLimit', 'proactiveRead', 'promptOptimization', 'provider', 'qualityMode', 'revision', 'sizeMode']);
  assert.deepEqual(result.editors, ['camera', 'layout']);
  assert.equal(result.provider, 'p1', 'the provider is reported by id only');
  assert.equal(result.model, 'flux-2-klein-4b.safetensors');
  assert.equal(result.promptOptimization, true);
  assert.match(result.hint, /30–80 词/, 'the FLUX word budget must be in the hint');
  assert.doesNotMatch(result.hint, /加载|skill/, 'the settings result carries the dialect, not a second skill instruction');
});

test('prompt optimization off only says to use the user wording', async (t) => {
  const cfg = config();
  cfg.defaults.promptOptimization = false;
  const { settings, exec } = await harness(t, cfg);

  const result = await settings.execute({}, exec);
  assert.equal(result.promptOptimization, false);
  assert.match(result.hint, /用户原话/);
  assert.doesNotMatch(result.hint, /30–80 词/, 'no dialect coaching while optimization is off');
  assert.doesNotMatch(result.hint, /skill/, 'nothing to read while optimization is off');
});

test('auto mode lists the model ids to pick from', async (t) => {
  const cfg = config();
  cfg.active = { providerId: 'p1', model: 'auto' };
  const { settings, exec } = await harness(t, cfg);

  const result = await settings.execute({}, exec);
  assert.equal(result.model, 'auto');
  assert.deepEqual(result.models, ['flux-2-klein-4b.safetensors', 'moss_image_sft_int8_convrot.safetensors']);
  assert.deepEqual(result.editModels, ['flux-2-klein-4b.safetensors', 'moss_image_sft_int8_convrot.safetensors'],
    'Auto mode also reports which models can edit');
  const rendered = JSON.parse(settings.output.render({}, result)[0].text);
  assert.deepEqual(rendered.models, result.models);
  assert.equal(rendered.editModelIndexes, 'all');
  assert.equal(rendered.editModels, undefined, 'IDs appear only in the model-facing catalog');
});

test('Auto candidates refresh when exposed parameters change and reuse settings across fixed size changes', async (t) => {
  const cfg = config();
  cfg.active = { providerId: 'p1', model: 'auto' };
  cfg.defaults = { ...cfg.defaults, auto: false, width: 1024, height: 1024 };
  const model = cfg.providers[0].models[0];
  cfg.providers[0].modelOptions = {
    [model]: {
      params: [{ name: 'steps', type: 'number', expose: true, default: '12', description: 'Sampling steps' }]
    }
  };
  const { settings, exec, home, calls } = await harness(t, cfg);

  assert.equal((await settings.execute({ model: 'missing' }, exec)).model, undefined);
  const detail = await settings.execute({ model }, exec);
  assert.equal(detail.model, model);
  assert.equal(detail.sizeMode, 'fixed');
  assert.equal(detail.size, undefined);
  assert.equal(detail.canEdit, true);
  assert.equal(detail.models, undefined);
  assert.deepEqual(detail.params, [{ name: 'steps', type: 'number', description: 'Sampling steps', default: '12' }]);
  assert.equal((await settings.execute({ model }, exec)).unchanged, true);
  assert.deepEqual(await settings.execute({ model, refresh: true }, exec), detail);
  assert.equal((await settings.execute({}, exec)).model, 'auto', 'the candidate read does not consume the catalog');
  assert.equal((await settings.execute({}, exec)).unchanged, true);

  const file = path.join(home, 'mo-image', 'config.json');
  cfg.providers[0].models.push('another-candidate');
  writeFileSync(file, JSON.stringify(cfg), 'utf8');
  const expanded = await settings.execute({}, exec);
  assert.ok(expanded.changes.models.includes('another-candidate'));
  assert.equal((await settings.execute({ model }, exec)).unchanged, true, 'an unrelated catalog change does not repeat these details');

  cfg.defaults.height = 1536;
  writeFileSync(file, JSON.stringify(cfg, null, 2), 'utf8');
  assert.equal((await settings.execute({}, exec)).unchanged, true);
  assert.equal((await settings.execute({ model }, exec)).unchanged, true);
  cfg.providers[0].modelOptions[model].params[0].default = '24';
  writeFileSync(file, JSON.stringify(cfg, null, 4), 'utf8');
  const updated = await settings.execute({}, exec);
  assert.notEqual(updated.changes.candidateRevision, expanded.changes.candidateRevision);
  const changed = await settings.execute({ model }, exec);
  assert.equal(changed.changes.params[0].default, '24');
  assert.equal(calls.length, 0);
});

test('ComfyUI reference purposes are returned per candidate and update without repeating the catalog', async (t) => {
  const cfg = config();
  const provider = cfg.providers[0];
  const [builtin, model] = provider.models;
  provider.baseUrl = 'http://127.0.0.1:8188';
  provider.adapter = provider.protocol = 'comfyui';
  const graph = {
    '1': { class_type: 'LoadImage', inputs: { image: '{{image_2}}' } },
    '2': { class_type: 'LoadImage', inputs: { image: '{{image_1}}' }, _meta: { title: 'Subject image' } },
    '3': { class_type: 'ImageEditor', inputs: { style_image: ['1', 0], subject_image: ['2', 0], prompt: '' } },
    '4': { class_type: 'PreviewImage', inputs: { images: ['3', 0] } }
  };
  provider.modelOptions = { [model]: { workflow: JSON.stringify(graph) } };
  cfg.active.model = 'auto';
  const { settings, exec, home, calls } = await harness(t, cfg);
  const catalog = await settings.execute({}, exec);
  assert.deepEqual(catalog.models, [builtin, model]);
  assert.deepEqual(catalog.referenceModelIndexes, [1]);
  assert.equal(catalog.referenceImages, undefined);
  const detail = await settings.execute({ model }, exec);
  assert.deepEqual(detail.referenceImages, [
    { index: 1, purpose: 'Subject image' }, { index: 2, purpose: 'style_image' }
  ]);
  assert.equal((await settings.execute({ model }, exec)).unchanged, true);
  graph['1']._meta = { title: 'Style guide' };
  provider.modelOptions[model].workflow = JSON.stringify(graph);
  writeFileSync(path.join(home, 'mo-image', 'config.json'), JSON.stringify(cfg), 'utf8');
  const changed = await settings.execute({}, exec);
  assert.notEqual(changed.changes.referenceRevision, catalog.referenceRevision);
  assert.deepEqual(Object.keys(changed.changes), ['referenceRevision']);
  assert.deepEqual((await settings.execute({ model }, exec)).changes.referenceImages, [
    { index: 1, purpose: 'Subject image' }, { index: 2, purpose: 'Style guide' }
  ]);
  assert.deepEqual(calls, []);
});

test('selector guards fixed model, size and quality while automatic settings permit validated choices', async (t) => {
  const cfg = config();
  cfg.providers[0].models = ['gpt-image-2.5-flare', 'gpt-image-2.5-sunburst'];
  cfg.providers[0].baseUrl = 'https://api.openai.com/v1';
  cfg.providers[0].presetId = 'openai';
  cfg.active.model = cfg.providers[0].models[0];
  cfg.defaults = { ...cfg.defaults, quality: 'auto' };
  const { userRequest, settings, generate, edit, exec, calls, home } = await harness(t, cfg);
  const first = await settings.execute({}, exec);
  assert.equal(first.qualityMode, 'auto');
  assert.equal(first.sizeMode, 'auto');
  assert.ok(first.qualityOptions.includes('low'));
  assert.ok(generate.parameters.properties.quality);
  assert.ok(edit.parameters.properties.quality);
  await assert.rejects(() => generate.execute({ prompt: 'test', model: cfg.providers[0].models[1] }, exec), /只能由用户/);
  userRequest();
  await assert.rejects(() => generate.execute({ prompt: 'test', quality: 'unsupported-tier' }, exec), {
    code: 'image_settings_mismatch', message: /不支持质量档位.*refresh/
  });
  assert.equal(calls.length, 0);

  const reference = path.join(home, 'reference.png');
  writeFileSync(reference, Buffer.from(PNG_1PX, 'base64'));
  userRequest();
  await generate.execute({ prompt: 'test', quality: 'low', size: '1024x1536' }, exec);
  userRequest();
  await edit.execute({ prompt: 'edit', images: [reference], quality: 'medium', size: '1536x1024' }, exec);
  userRequest();
  await generate.execute({ prompt: 'use API default' }, exec);
  const automatic = JSON.parse(calls[0].init.body);
  assert.equal(automatic.model, cfg.active.model);
  assert.equal(automatic.quality, 'low');
  assert.equal(automatic.size, '1024x1536');
  assert.equal(calls[1].init.body.get('quality'), 'medium');
  assert.equal(calls[1].init.body.get('size'), '1536x1024');
  assert.equal(JSON.parse(calls[2].init.body).quality, undefined);

  cfg.defaults = { ...cfg.defaults, auto: false, quality: 'high', width: 1024, height: 1024 };
  writeFileSync(path.join(home, 'mo-image', 'config.json'), JSON.stringify(cfg, null, 2));
  const fixed = await settings.execute({}, exec);
  assert.equal(fixed.changes.qualityMode, 'fixed');
  assert.equal(fixed.changes.quality, undefined);
  assert.equal(fixed.changes.sizeMode, 'fixed');
  assert.ok(fixed.removed.includes('qualityOptions'));
  userRequest();
  await generate.execute({ prompt: 'keep picker settings', quality: 'low', size: '1024x1536' }, exec);
  const pinned = JSON.parse(calls[3].init.body);
  assert.equal(pinned.quality, 'high');
  assert.equal(pinned.size, '1024x1024');

  cfg.defaults = { ...cfg.defaults, quality: 'medium', height: 1536 };
  writeFileSync(path.join(home, 'mo-image', 'config.json'), JSON.stringify(cfg));
  userRequest();
  const updated = await generate.execute({ prompt: 'use the updated picker settings' }, exec);
  assert.equal(updated.needsSettings, undefined);
  const next = JSON.parse(calls[4].init.body);
  assert.equal(next.quality, 'medium');
  assert.equal(next.size, '1024x1536');

  cfg.defaults = { ...cfg.defaults, auto: true, quality: 'auto' };
  writeFileSync(path.join(home, 'mo-image', 'config.json'), JSON.stringify(cfg, null, 2));
  userRequest();
  const handoff = await generate.execute({ prompt: 'use the automatic settings' }, exec);
  assert.equal(handoff.needsSettings, true);
  assert.equal(handoff.settings.changes.sizeMode, 'auto');
  assert.equal(handoff.settings.changes.qualityMode, 'auto');
  assert.equal(calls.length, 5);
});

test('generating without reading the settings hands over the config instead of failing', async (t) => {
  const { generate, calls, exec } = await harness(t);

  const handoff = await generate.execute({ prompt: 'a city at dusk' }, exec);
  assert.equal(calls.length, 0, 'nothing is sent while the settings are unknown');
  assert.equal(handoff.path, '', 'no image is produced by the handoff');
  assert.equal(handoff.needsSettings, true, 'the model is told what is missing');
  assert.equal(handoff.settings.model, 'flux-2-klein-4b.safetensors', 'the handoff carries the config');
  assert.match(handoff.note, /没有生成/, 'the note says nothing was generated');

  // 模型看到的是 render 出来的内容块：整份 handoff 必须作为 JSON 交出去，settings 才到得了模型手里。
  const seen = JSON.parse(generate.output.render({ prompt: 'x' }, handoff)[0].text);
  assert.equal(seen.settings.model, 'flux-2-klein-4b.safetensors');
  assert.match(seen.settings.hint, /30–80 词/);
  assert.match(seen.note, /没有生成/);

  // 宿主会拿 output.schema 校验 value：交接形状必须始终在 schema 里。
  const schema = generate.output.schema;
  for (const key of schema.required) assert.ok(key in handoff, 'required field present: ' + key);
  for (const key of Object.keys(handoff)) assert.ok(schema.properties[key], 'declared field: ' + key);

  // 配置已经随结果交回来了，同一个会话可以直接重试。
  await generate.execute({ prompt: 'a city at dusk, warm dusk light' }, exec);
  assert.equal(calls.length, 1);
});

test('generating after reading the settings uses the picked model', async (t) => {
  const { settings, generate, calls, exec } = await harness(t);

  await settings.execute({}, exec);
  await generate.execute({ prompt: 'a city at dusk' }, exec);
  assert.equal(calls.length, 1);
  assert.equal(JSON.parse(calls[0].init.body).model, 'flux-2-klein-4b.safetensors');
});

test('rewriting the system prompt after a handoff allows the next image call to submit', async (t) => {
  const { generate, calls, exec, listeners } = await harness(t);
  const { session } = exec.agent;
  const events = new Map([[46, { type: 'system/message', surfaceOp: 'append' }]]);
  session.eventAt = (seq) => events.get(seq);
  const args = { prompt: 'a city at dusk', size: '1024x1536' };
  const handoff = await generate.execute(args, { ...exec, toolSet: {}, callId: 'first' });
  assert.equal(handoff.settings.revision, 1);
  assert.equal(calls.length, 0);

  const resultEvent = listeners.get('session/event');
  const promptUpdate = { type: 'system/message', surfaceOp: { op: 'replace', startSeq: 46, endSeq: 46 } };
  session.surface.contentGeneration++;
  resultEvent(session, promptUpdate);
  session.surface.contentGeneration++;
  resultEvent(session, { type: 'image/offload', data: { targets: [{ seq: 12, imageIndexes: [0] }] } });
  const image = await generate.execute(args, { ...exec, toolSet: {}, callId: 'submit' });
  assert.ok(image.path);
  assert.equal(calls.length, 1);
  assert.equal(JSON.parse(calls[0].init.body).prompt, args.prompt);

  // A single-node replacement can also remove the settings result. Preserve the real recovery path.
  events.set(56, { type: 'tool/result', surfaceOp: 'append' });
  session.surface.contentGeneration++;
  resultEvent(session, { ...promptUpdate, surfaceOp: { op: 'replace', startSeq: 56, endSeq: 56 } });
  const refresh = await generate.execute(args, { ...exec, toolSet: {}, callId: 'compacted' });
  assert.deepEqual(refresh.settings, handoff.settings);
  assert.equal(calls.length, 1);
});

test('an exposed parameter row is sent and never reported as "unsupported workflow parameters"', async (t) => {
  const cfg = config();
  cfg.providers[0].modelOptions = {
    'flux-2-klein-4b.safetensors': {
      params: [
        { name: 'steps', type: 'number', default: '20' },
        { name: 'cfg_scale', type: 'number', default: '7' }
      ]
    }
  };
  const { userRequest, settings, generate, calls, exec, home } = await harness(t, cfg);
  await settings.execute({}, exec);

  const rows = cfg.providers[0].modelOptions[cfg.active.model].params;
  rows[0].expose = true;
  writeFileSync(path.join(home, 'mo-image', 'config.json'), JSON.stringify(cfg, null, 2));
  const handoff = await generate.execute({ prompt: 'a city at dusk' }, exec);
  assert.equal(handoff.needsSettings, true);
  assert.deepEqual(handoff.settings.changes.params, [{ name: 'steps', type: 'number' }]);
  assert.equal(calls.length, 0);

  rows[1].default = '8';
  writeFileSync(path.join(home, 'mo-image', 'config.json'), JSON.stringify(cfg));
  const first = await generate.execute({ prompt: 'a city at dusk', params: { steps: 30 } }, exec);
  const body = JSON.parse(calls[calls.length - 1].init.body);
  assert.equal(body.steps, 30, 'an exposed row takes the model value');
  assert.equal(body.cfg_scale, 8, 'an unexposed row sends the latest fixed value');
  assert.equal(first.note, undefined, 'nothing to report when the parameter really landed');

  // 认不出的键才提，而且不再说「不支持工作流参数」（A1111 / 通用路径都认这张表）。
  userRequest();
  const second = await generate.execute({ prompt: 'a city at dusk', params: { steps: 30, mystery: 1 } }, exec);
  assert.match(String(second.note), /mystery/);
  assert.doesNotMatch(String(second.note), /不支持工作流参数/);
});

test('editing hands the config over the same way as generating', async (t) => {
  const { edit, calls, exec, home } = await harness(t);
  const reference = path.join(home, 'reference.png');
  writeFileSync(reference, Buffer.from(PNG_1PX, 'base64'));

  const handoff = await edit.execute({ prompt: '改成夜景', images: [reference] }, exec);
  assert.equal(calls.length, 0);
  assert.equal(handoff.needsSettings, true);
  assert.equal(handoff.settings.model, 'flux-2-klein-4b.safetensors');

  await edit.execute({ prompt: '改成夜景', images: [reference] }, exec);
  assert.equal(calls.length, 1);
});

test('switching the model after reading hands over the new config', async (t) => {
  const { settings, generate, exec, home } = await harness(t);
  await settings.execute({}, exec);

  // 用户在选择器里换了模型：上一次读到的配置已经不作数。
  await new Promise((resolve) => setTimeout(resolve, 20));
  const next = config();
  next.active = { providerId: 'p1', model: 'moss_image_sft_int8_convrot.safetensors' };
  writeFileSync(path.join(home, 'mo-image', 'config.json'), JSON.stringify(next, null, 2), 'utf8');

  const handoff = await generate.execute({ prompt: 'a classroom' }, exec);
  assert.equal(handoff.needsSettings, true);
  assert.equal(handoff.settings.changes.model, 'moss_image_sft_int8_convrot.safetensors', 'the handoff carries the new model');

  await generate.execute({ prompt: 'a classroom' }, exec);
});

test('reading again while nothing changed answers with the unchanged marker only', async (t) => {
  const { settings, exec } = await harness(t);
  const first = await settings.execute({}, exec);
  assert.equal(first.model, 'flux-2-klein-4b.safetensors');

  const again = await settings.execute({}, exec);
  assert.deepEqual(Object.keys(again).sort(), ['hint', 'unchanged'], 'the unchanged read carries no payload again');
  assert.equal(again.unchanged, true);
  assert.match(again.hint, /一致|没变/, 'and says why it is empty');
});

test('a later generation reuses the read instead of asking for another', async (t) => {
  const { userRequest, settings, generate, exec, calls } = await harness(t);
  await settings.execute({}, exec);
  await generate.execute({ prompt: 'a city at dusk' }, exec);
  // 下一轮对话：配置没变，就不要再拦一次。
  userRequest();
  await generate.execute({ prompt: 'a forest at dawn' }, exec);
  assert.equal(calls.length, 2);
});

test('a config change reverted before the next step still counts as unchanged', async (t) => {
  const { settings, generate, exec, home, calls } = await harness(t);
  await settings.execute({}, exec);

  const changed = config();
  changed.active = { providerId: 'p1', model: 'moss_image_sft_int8_convrot.safetensors' };
  writeFileSync(path.join(home, 'mo-image', 'config.json'), JSON.stringify(changed, null, 2), 'utf8');
  await new Promise((resolve) => setTimeout(resolve, 20));
  writeFileSync(path.join(home, 'mo-image', 'config.json'), JSON.stringify(config(), null, 2), 'utf8');

  // 中间没有对话：改回原值等于没变，这次生图不该被拦。
  await generate.execute({ prompt: 'a harbor' }, exec);
  assert.equal(calls.length, 1);
});

test('a read made after a config change returns only differences', async (t) => {
  const { settings, exec, home } = await harness(t);
  await settings.execute({}, exec);

  await new Promise((resolve) => setTimeout(resolve, 20));
  const next = config();
  next.active = { providerId: 'p1', model: 'moss_image_sft_int8_convrot.safetensors' };
  writeFileSync(path.join(home, 'mo-image', 'config.json'), JSON.stringify(next, null, 2), 'utf8');

  const result = await settings.execute({}, exec);
  assert.equal(result.changes.model, 'moss_image_sft_int8_convrot.safetensors');
  assert.equal(result.changes.provider, undefined);
  assert.equal(result.baseRevision, 1);
  assert.equal(result.revision, 2);
});

test('refresh brings the full payload back when the conversation lost it', async (t) => {
  const { settings, exec } = await harness(t);
  await settings.execute({}, exec);

  const again = await settings.execute({ refresh: true }, exec);
  assert.equal(again.unchanged, undefined, 'an explicit refresh skips the unchanged marker');
  assert.equal(again.model, 'flux-2-klein-4b.safetensors');
  assert.match(again.hint, /30–80 词/, 'the full writing hint comes back');
});

test('switching away from Auto removes obsolete catalog fields', async (t) => {
  const next = config();
  next.active.model = 'auto';
  next.defaults = { ...next.defaults, auto: false, width: 1024, height: 1024 };
  const { settings, exec, home } = await harness(t, next);
  const initial = await settings.execute({}, exec);
  const before = JSON.parse(settings.output.render({}, initial)[0].text);
  assert.equal(before.editModelIndexes, 'all');

  next.active.model = next.providers[0].models[0];
  next.defaults.auto = true;
  writeFileSync(path.join(home, 'mo-image', 'config.json'), JSON.stringify(next, null, 2), 'utf8');
  const delta = await settings.execute({}, exec);
  assert.deepEqual(delta.removed.sort(), ['candidateRevision', 'editModelIndexes', 'models']);
  assert.equal(delta.baseRevision, before.revision);
  const reconstructed = { ...before, ...delta.changes, revision: delta.revision };
  for (const key of delta.removed) delete reconstructed[key];
  const full = await settings.execute({ refresh: true }, exec);
  assert.deepEqual(reconstructed, JSON.parse(settings.output.render({}, full)[0].text));
});

test('the first image call after the turn interval returns a full checkpoint before submitting', async (t) => {
  const { settings, generate, exec, calls } = await harness(t);
  const before = await settings.execute({}, exec);
  exec.agent.session.turn += SETTINGS_REFRESH_TURNS;
  const handoff = await generate.execute({ prompt: 'a harbor' }, { ...exec, callId: 'checkpoint' });
  assert.equal(handoff.needsSettings, true);
  assert.deepEqual(handoff.settings, before);
  assert.equal(calls.length, 0);
  assert.equal((await settings.execute({}, exec)).unchanged, true);
  await generate.execute({ prompt: 'a harbor' }, { ...exec, callId: 'after-checkpoint' });
  assert.equal(calls.length, 1);
});

test('context replacement forces a full snapshot and blocks sibling image calls', async (t) => {
  const { settings, generate, exec, calls } = await harness(t);
  const before = await settings.execute({}, exec);
  exec.agent.session.surface.contentGeneration++;
  const step = { ...exec, toolStep: {} };
  assert.deepEqual(await settings.execute({}, step), before);
  const sibling = await generate.execute({ prompt: 'a harbor' }, step);
  assert.equal(sibling.needsSettings, true);
  assert.equal(sibling.settings, undefined);
  assert.equal(calls.length, 0);
  await generate.execute({ prompt: 'a harbor' }, { ...exec, toolStep: {} });
  assert.equal(calls.length, 1);
});

test('a handoff in one session does not unlock another session', async (t) => {
  const { generate, exec, calls } = await harness(t);

  const handoff = await generate.execute({ prompt: 'a harbor' }, exec);
  assert.equal(handoff.needsSettings, true);

  const other = { signal: new AbortController().signal, agent: { session: {} } };
  const otherHandoff = await generate.execute({ prompt: 'a harbor' }, other);
  assert.equal(otherHandoff.needsSettings, true, 'the config handed to one session is not visible to another');
  assert.equal(calls.length, 0);

  await generate.execute({ prompt: 'a harbor' }, exec);
  assert.equal(calls.length, 1, 'the session that got the handoff can generate');
});

test('a failed request keeps the settings read valid', async (t) => {
  const { userRequest, settings, generate, calls, exec } = await harness(t);
  await settings.execute({}, exec);

  // 网络挂一次：请求失败，但已经读到过的配置不该被作废。
  const healthy = globalThis.fetch;
  let down = true;
  globalThis.fetch = async (...args) => {
    if (down) { down = false; throw new Error('network down'); }
    return healthy(...args);
  };
  t.after(() => { globalThis.fetch = healthy; });

  await assert.rejects(generate.execute({ prompt: 'a harbor' }, exec), (error) => {
    assert.doesNotMatch(error.message, /配置不匹配|refresh/);
    return true;
  });
  userRequest();
  const retry = await generate.execute({ prompt: 'a harbor' }, exec);
  assert.equal(retry.needsSettings, undefined, 'a failed request must not consume the read');
  assert.equal(calls.length, 1);
});

test('a config change between the handoff and the retry hands over again', async (t) => {
  const { generate, exec, home, calls } = await harness(t);

  const first = await generate.execute({ prompt: 'a harbor' }, exec);
  assert.equal(first.settings.model, 'flux-2-klein-4b.safetensors');

  await new Promise((resolve) => setTimeout(resolve, 20));
  const next = config();
  next.active = { providerId: 'p1', model: 'moss_image_sft_int8_convrot.safetensors' };
  writeFileSync(path.join(home, 'mo-image', 'config.json'), JSON.stringify(next, null, 2), 'utf8');

  const second = await generate.execute({ prompt: 'a harbor' }, exec);
  assert.equal(second.needsSettings, true, 'the config moved again before the retry');
  assert.equal(second.settings.changes.model, 'moss_image_sft_int8_convrot.safetensors');

  await generate.execute({ prompt: 'a harbor' }, exec);
  assert.equal(calls.length, 1);
});

test('the handoff explains a missing model instead of failing', async (t) => {
  const cfg = config();
  cfg.active = { providerId: '', model: '' };
  const { generate, exec, calls } = await harness(t, cfg);

  const handoff = await generate.execute({ prompt: 'a harbor' }, exec);
  assert.equal(handoff.needsSettings, true);
  assert.match(handoff.settings.hint, /还没有选择生图模型/);
  assert.match(handoff.note, /让用户先在设置/, 'the model is told to ask the user, not to retry the tool');
  assert.equal(calls.length, 0);
});

test('a missing model hands over even after the settings were read', async (t) => {
  const cfg = config();
  cfg.active = { providerId: '', model: '' };
  const { settings, generate, exec, calls } = await harness(t, cfg);

  // 读过一次配置（里面就写着没有选模型），再调用生图也必须是交接，而不是撞进 generate() 的报错。
  await settings.execute({}, exec);
  const handoff = await generate.execute({ prompt: 'a harbor' }, exec);
  assert.equal(handoff.needsSettings, true);
  assert.match(handoff.note, /还没有选择生图模型/);
  assert.equal(calls.length, 0);
});

test('editing a model that cannot edit reports the capability error, not a handoff', async (t) => {
  const cfg = config();
  // 协议写明：不能图生图是这条协议 + 这个模型的事，跟「猜哪条协议」无关。
  cfg.providers[0].adapter = 'dashscope-wanx';
  cfg.providers[0].models = ['wanx2.1-t2i-turbo'];
  cfg.active = { providerId: 'p1', model: 'wanx2.1-t2i-turbo' };
  const { edit, exec, calls, home } = await harness(t, cfg);
  const reference = path.join(home, 'reference.png');
  writeFileSync(reference, Buffer.from(PNG_1PX, 'base64'));

  // 交接会把“重写提示词再调用”塞给模型，但重试还是同一个能力错误：直接报错更诚实。
  await assert.rejects(
    edit.execute({ prompt: '改成夜景', images: [reference] }, exec),
    /该模型不支持图生图/
  );
  assert.equal(calls.length, 0, 'no request is attempted for a model that cannot edit');
});

test('the handoff carries the Auto model lists', async (t) => {
  const cfg = config();
  cfg.active = { providerId: 'p1', model: 'auto' };
  const { generate, exec } = await harness(t, cfg);

  const handoff = await generate.execute({ prompt: 'a harbor' }, exec);
  assert.deepEqual(handoff.settings.models, ['flux-2-klein-4b.safetensors', 'moss_image_sft_int8_convrot.safetensors']);
  assert.deepEqual(handoff.settings.editModels, ['flux-2-klein-4b.safetensors', 'moss_image_sft_int8_convrot.safetensors']);
});

test('a config change while a request is in flight invalidates the next call', async (t) => {
  const { settings, generate, exec, home, calls } = await harness(t);
  await settings.execute({}, exec);

  const healthy = globalThis.fetch;
  globalThis.fetch = async (...args) => {
    const response = await healthy(...args);
    // 图片已经在路上时，用户改了模型：这次请求用旧配置完成，下一次必须重读。
    const next = config();
    next.active = { providerId: 'p1', model: 'moss_image_sft_int8_convrot.safetensors' };
    writeFileSync(path.join(home, 'mo-image', 'config.json'), JSON.stringify(next, null, 2), 'utf8');
    return response;
  };
  t.after(() => { globalThis.fetch = healthy; });

  await generate.execute({ prompt: 'a harbor' }, exec);
  assert.equal(calls.length, 1);

  const handoff = await generate.execute({ prompt: 'a harbor' }, exec);
  assert.equal(handoff.needsSettings, true, 'the in-flight change is noticed on the next call');
  assert.equal(handoff.settings.changes.model, 'moss_image_sft_int8_convrot.safetensors');
});

test('configuration handed off once per step blocks sibling generation and editing', async (t) => {
  const { settings, generate, edit, exec, home, calls } = await harness(t);
  await settings.execute({}, exec);
  const next = config();
  next.defaults.promptOptimization = false;
  writeFileSync(path.join(home, 'mo-image', 'config.json'), JSON.stringify(next, null, 2), 'utf8');

  const reference = path.join(home, 'reference.png');
  writeFileSync(reference, Buffer.from(PNG_1PX, 'base64'));
  const toolStep = {};
  const results = await Promise.all([
    generate.execute({ prompt: '一座港口' }, { ...exec, toolStep, callId: 'stale-generate' }),
    edit.execute({ prompt: '改成夜景', images: [reference] }, { ...exec, toolStep, callId: 'stale-edit' })
  ]);
  assert.ok(results.every((result) => result.needsSettings && result.path === ''));
  const handedOff = results.filter((result) => result.settings);
  assert.equal(handedOff.length, 1);
  assert.equal(handedOff[0].settings.changes.promptOptimization, false);
  assert.match(handedOff[0].note, /沿用用户原话/);
  assert.equal(calls.length, 0);
  assert.equal((await settings.execute({}, exec)).unchanged, true);

  await generate.execute({ prompt: '一座港口' }, { ...exec, toolStep: {}, callId: 'fresh-generate' });
  assert.equal(calls.length, 1);
  assert.equal(JSON.parse(calls[0].init.body).prompt, '一座港口');
});

for (const field of ['toolSet', 'toolStep']) {
  test(`image generation waits for the step after reading settings (${field})`, async (t) => {
    const { settings, generate, exec, calls } = await harness(t);
    const step = { ...exec, [field]: {} };
    const snapshot = await settings.execute({}, step);
    assert.equal(snapshot.model, 'flux-2-klein-4b.safetensors');
    const wait = await generate.execute({ prompt: 'a harbor' }, { ...step, callId: 'sibling' });
    assert.equal(wait.needsSettings, true);
    assert.equal(wait.settings, undefined);
    assert.equal(calls.length, 0);
    await generate.execute({ prompt: 'a harbor' }, { ...exec, [field]: {}, callId: 'submit' });
    assert.equal(calls.length, 1);
  });
}

test('toolStep takes precedence when the host also supplies a legacy toolSet', async (t) => {
  const { settings, generate, exec, calls } = await harness(t);
  const toolStep = {};
  const toolSet = {};
  await settings.execute({}, { ...exec, toolStep, toolSet });
  const args = { prompt: 'a harbor' };
  const sibling = await generate.execute(args, { ...exec, toolStep, toolSet: {}, callId: 'sibling' });
  assert.equal(sibling.needsSettings, true);
  assert.equal(calls.length, 0);
  await generate.execute(args, { ...exec, toolStep: {}, toolSet, callId: 'next' });
  assert.equal(calls.length, 1);
});

for (const kind of ['generate', 'edit']) {
  test(`${kind} replays safely and recovers from stale arguments after a delta`, async (t) => {
    const harnessResult = await harness(t);
    const { userRequest, settings, exec, home, calls } = harnessResult;
    const tool = harnessResult[kind];
    const prompt = 'A lighthouse at dusk with a sign reading "Måke".';
    const args = { prompt };
    if (kind === 'edit') {
      const reference = path.join(home, 'reference.png');
      writeFileSync(reference, Buffer.from(PNG_1PX, 'base64'));
      args.images = [reference];
    }
    const first = { ...exec, callId: 'read' };
    const handoff = await tool.execute(args, first);
    assert.equal(handoff.settings.promptOptimization, true);
    assert.match(handoff.note, /沿用上下文里仍适用的写法和成稿/);
    assert.deepEqual(await tool.execute(args, first), handoff);
    await assert.rejects(tool.execute({ ...args, prompt: 'different' }, first), { code: 'call_conflict' });
    assert.equal((await settings.execute({}, exec)).unchanged, true);
    assert.equal(calls.length, 0);

    const actual = { ...exec, callId: 'submit' };
    const image = await tool.execute(args, actual);
    assert.ok(image.path);
    assert.deepEqual(await tool.execute(args, actual), image);
    assert.equal(calls.length, 1);
    const body = calls[0].init.body;
    assert.equal(typeof body === 'string' ? JSON.parse(body).prompt : body.get('prompt'), prompt);

    const next = config();
    next.active.model = next.providers[0].models[1];
    writeFileSync(path.join(home, 'mo-image', 'config.json'), JSON.stringify(next, null, 2), 'utf8');
    await assert.rejects(tool.execute(args, actual), { code: 'call_conflict' });
    assert.equal(calls.length, 1);
    const changed = await tool.execute(args, { ...exec, callId: 'changed' });
    assert.equal(changed.settings.changes.model, next.active.model);
    assert.equal(calls.length, 1);

    userRequest();
    await assert.rejects(tool.execute({ ...args, model: next.providers[0].models[0] }, { ...exec, callId: 'stale-model' }), {
      code: 'image_settings_mismatch', message: /生图配置不匹配（未提交）.*refresh.*纠正参数/
    });
    assert.equal(calls.length, 1, 'old tool arguments are rejected before submitting');

    const full = await settings.execute({ refresh: true }, exec);
    assert.equal(full.model, next.active.model);
    assert.equal(full.revision, changed.settings.revision);
    assert.equal(full.changes, undefined);
    const recovered = await tool.execute(args, { ...exec, callId: 'repaired' });
    assert.equal(recovered.model, full.model);
    assert.equal(calls.length, 2, 'the corrected call submits once');
  });
}

test('a fixed preset supplies the image prompt and edits to its content trigger a settings delta', async (t) => {
  const cfg = config();
  const preset = { id: 'p-night', name: '夜景', content: '第一行。\n第二行。' };
  Object.assign(cfg.defaults, { promptPresets: [preset], promptPresetId: preset.id, promptOptimization: true });
  const { settings, generate, edit, exec, calls, home, userRequest } = await harness(t, cfg);
  const initial = await settings.execute({}, exec);
  assert.equal(initial.promptPreset.name, preset.name);
  assert.equal(initial.promptOptimization, false);
  assert.match(initial.hint, /省略 prompt/);
  await generate.execute({}, exec);
  assert.equal(JSON.parse(calls[0].init.body).prompt, preset.content);
  preset.content += '\n第三行。';
  writeFileSync(path.join(home, 'mo-image', 'config.json'), JSON.stringify(cfg));
  userRequest();
  const delta = await generate.execute({ prompt: 'ignored' }, exec);
  assert.equal(delta.needsSettings, true);
  assert.notEqual(delta.settings.changes.promptPreset.revision, initial.promptPreset.revision);
  const reference = path.join(home, 'reference.png');
  writeFileSync(reference, Buffer.from(PNG_1PX, 'base64'));
  await edit.execute({ prompt: 'ignored', images: [reference] }, exec);
  const body = calls.at(-1).init.body;
  assert.equal(typeof body === 'string' ? JSON.parse(body).prompt : body.get('prompt'), preset.content);

  preset.content = '主体：{prompt}\n倒影：{prompt}';
  writeFileSync(path.join(home, 'mo-image', 'config.json'), JSON.stringify(cfg));
  userRequest();
  const changed = await generate.execute({}, { ...exec, callId: 'template-change' });
  assert.equal(changed.settings.changes.promptPreset.template, preset.content);
  assert.equal(changed.settings.changes.promptOptimization, true);
  assert.match(changed.settings.changes.hint, /只优化填入内容/);
  assert.match(changed.note, /只优化填入内容/);
  await assert.rejects(generate.execute({ prompt: '  ' }, exec), /\{prompt\}/);
  userRequest();
  const fill = '白猫 $& {prompt}';
  await generate.execute({ prompt: fill }, exec);
  assert.equal(JSON.parse(calls.at(-1).init.body).prompt, '主体：' + fill + '\n倒影：' + fill);
  cfg.defaults.promptOptimization = false;
  writeFileSync(path.join(home, 'mo-image', 'config.json'), JSON.stringify(cfg));
  userRequest();
  const off = await generate.execute({ prompt: '白猫' }, { ...exec, callId: 'opt-out' });
  assert.equal(off.settings.changes.promptOptimization, false);
  assert.equal(off.settings.changes.promptPreset, undefined);
  assert.match(off.note, /用户原话/);
});
