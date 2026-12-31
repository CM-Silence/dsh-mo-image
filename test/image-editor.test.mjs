import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { apply, normalizeConfig, capabilityManifest } from '../lib/index.js';
import { encodePng } from '../lib/png-scale.js';
import { imageMaskInput } from '../lib/status.js';

const model = 'gpt-image-2';
const custom = (mask, outpaint) => ({ canvasCapabilities: { mode: 'manual', mask, outpaint, images: 1 } });
const provider = {
  id: 'test', name: 'Test', baseUrl: 'https://example.test/v1', adapter: 'openai-images',
  key: 'test-key', models: ['other', model], modelOptions: {
    other: { mask: { enabled: false }, canvasCapabilities: { mode: 'manual', images: 1 } },
    [model]: { canvasCapabilities: { mode: 'auto' } }
  }
};

test('editor commands follow independent feature switches and local mask support', () => {
  const modes = (entry, extra = {}) => capabilityManifest(normalizeConfig({
    providers: [{ ...provider, ...extra, models: [model], modelOptions: { [model]: entry } }]
  }))[0].models[0].editor?.modes;
  assert.deepEqual(modes({}), ['inpaint', 'outpaint', 'camera', 'layout']);
  assert.deepEqual(modes(custom(true, false)), ['inpaint', 'camera', 'layout']);
  assert.deepEqual(modes(custom(false, true)), ['outpaint', 'camera', 'layout']);
  const expandOnly = { ...custom(false, true), mask: { enabled: true } };
  assert.deepEqual(modes(expandOnly), ['outpaint', 'camera', 'layout']);
  assert.equal(imageMaskInput({ ...provider, modelOptions: { [model]: expandOnly } }, model), undefined);
  assert.deepEqual(modes(custom(false, false)), ['camera', 'layout']);
  assert.deepEqual(modes({ ...custom(true, true), mask: { enabled: false } }), ['camera', 'layout']);
  assert.equal(modes({ canvasCapabilities: { mode: 'manual', images: 0 } }), undefined);
  assert.equal(modes(custom(true, true), { protocolOptions: { edit: 'none' } }), undefined);
  assert.equal(modes({ ...custom(true, true), fields: { image: null } }), undefined);
  assert.deepEqual(modes({ mask: { enabled: true } }), ['inpaint', 'outpaint', 'camera', 'layout']);
  assert.deepEqual(modes({ canvasCapabilities: { mode: 'manual', images: 2 } }), ['camera', 'layout']);
  assert.deepEqual(modes({ ...custom(true, true), mask: { enabled: true, as: 'url' } },
    { protocolOptions: { edit: 'same' } }), ['camera', 'layout']);
  assert.equal(modes({ fields: { image: { path: 'image_url', as: 'url' } } },
    { protocolOptions: { edit: 'same' } }), undefined);
  const workflow = JSON.stringify({
    1: { class_type: 'LoadImage', inputs: { image: '{{image_1}}' }, _meta: { title: 'Source' } },
    2: { class_type: 'LoadImage', inputs: { image: '{{image_2}}' }, _meta: { title: 'Mask' } }
  });
  assert.ok(!modes({ workflow }, { adapter: 'comfyui', protocol: 'comfyui' })?.includes('camera'));
});

test('chat editor defers generation, respects the picker and replays only the finished result', async t => {
  const home = mkdtempSync(path.join(os.tmpdir(), 'mo-image-editor-'));
  const old = process.env.DSH_HOME;
  const originalFetch = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = originalFetch;
    if (old === undefined) delete process.env.DSH_HOME;
    else process.env.DSH_HOME = old;
    rmSync(home, { recursive: true, force: true });
  });
  process.env.DSH_HOME = home;
  mkdirSync(path.join(home, 'mo-image'));
  const save = (current, defaults) => writeFileSync(path.join(home, 'mo-image', 'config.json'), JSON.stringify({
    providers: [provider], active: { providerId: provider.id, model: current }, defaults
  }));
  save('auto');
  const png = encodePng(Buffer.alloc(64 * 64 * 4, 255), 64, 64);
  const source = path.join(home, 'sample.png');
  writeFileSync(source, png);
  const tools = new Map(), routes = new Map(), sections = new Map();
  const context = {
    effect: fn => fn(), inject: (_, fn) => fn(context),
    tools: { register: def => tools.set(def.name, def) },
    webServer: { register: def => routes.set(def.path, def) },
    systemPrompt: { section: def => sections.set(def.name, def) }
  };
  apply(context, { update: { skipCheck: true } });
  const api = '/api/mo-image/editor';
  const call = async (url, { method = 'GET', body, owner = true, operation } = {}) => {
    const wire = new Request('https://local.test/' + url, { method, body });
    const req = Object.assign(Readable.from([Buffer.from(await wire.arrayBuffer())]),
      { url: api + '/' + url, method, headers: { ...Object.fromEntries(wire.headers), 'x-mo-editor': operation } });
    const response = {};
    await routes.get(api).handler(req, {
      writeHead(status) { response.status = status; },
      end(data) { response.data = Buffer.isBuffer(data) ? data : JSON.parse(data); }
    }, { principal: { kind: owner ? 'owner' : 'guest' } });
    return response;
  };
  const exec = { agent: { session: { header: { cwd: home } } } };
  const submitted = [];
  globalThis.fetch = async (url, options) => {
    submitted.push({ url, body: options.body });
    return Response.json({ data: [{ b64_json: png.toString('base64') }] });
  };
  const settings = await tools.get('mo_image_settings').execute({}, exec);
  assert.deepEqual(settings.editors, ['camera', 'layout', 'inpaint', 'outpaint']);
  assert.match(sections.get('mo-image:prompt-recipe').text(exec), /camera/);
  assert.match(sections.get('mo-image:prompt-recipe').text(exec), /inpaint.*outpaint/);
  const edit = tools.get('mo_image_edit');
  await assert.rejects(edit.execute({ editor: 'inpaint', mask: source }, exec));
  await assert.rejects(edit.execute({ editor: 'outpaint', model: 'other' }, exec));
  const result = await edit.execute({ editor: 'inpaint', images: [source], prompt: 'paint' }, exec);
  assert.equal(result.model, model);
  const { id } = result.editor;
  assert.deepEqual(edit.output.presentationMeta({}, result), { moImageEditor: { id, mode: 'inpaint' } });
  assert.match(edit.output.render({}, result)[0].text, /蒙版重绘/);
  assert.equal((await call(id, { owner: false })).status, 403);
  assert.deepEqual((await call(id + '/source')).data, png);
  const offer = await call('open', { method: 'POST', operation: 'open',
    body: JSON.stringify({ editor: 'outpaint', provider: 'test', model, source }) });
  assert.equal(offer.status, 200);
  assert.equal((await call(offer.data.id)).data.source, false);
  assert.equal((await call(id)).data.prompt, 'paint');
  const body = new FormData();
  body.append('prompt', 'sky');
  body.append('image', new Blob([png], { type: 'image/png' }), 'source.png');
  const post = { method: 'POST', body, operation: 'submit' };
  assert.equal((await call(id, post)).status, 400);
  body.append('mask', new Blob([png], { type: 'image/png' }), 'mask.png');
  assert.equal((await call(id, { ...post, operation: '' })).status, 405);
  assert.equal(submitted.length, 0);
  const done = await call(id, post);
  assert.equal(done.status, 200, JSON.stringify(done.data));
  assert.match(done.data.token, /^[\w-]+\.[\w-]+$/);
  assert.deepEqual((await call(id, post)).data, done.data);
  assert.equal(submitted.length, 1);
  assert.match(String(submitted[0].url), /images\/edits$/);
  assert.equal(submitted[0].body.get('mask').type, 'image/png');
  assert.equal(submitted[0].body.get('model'), model);
  save('other');
  assert.equal((await call(offer.data.id, post)).status, 409);
  assert.equal(submitted.length, 1);

  // 'other' has no mask support. An ordinary single-reference edit still works.
  const view = await edit.execute({ editor: 'camera', images: [source] }, exec);
  assert.equal(view.model, 'other');
  assert.equal(view.editor.mode, 'camera');
  assert.match(edit.output.render({}, view)[0].text, /多角度/);
  assert.equal((await call(view.editor.id, post)).status, 400);
  body.delete('mask');
  body.set('prompt', '');
  assert.equal((await call(view.editor.id, post)).status, 400);
  body.set('yaw', '315');
  body.set('pitch', 'Infinity');
  body.set('distance', '0.7');
  assert.equal((await call(view.editor.id, post)).status, 400);
  body.set('pitch', '30');
  body.set('distance', '0.01');
  assert.equal((await call(view.editor.id, post)).status, 400);
  body.set('distance', '0.7');
  assert.equal(submitted.length, 1);
  const cameraDone = await call(view.editor.id, post);
  assert.equal(cameraDone.status, 200, JSON.stringify(cameraDone.data));
  const request = submitted[1];
  assert.match(String(request.url), /images\/edits$/);
  assert.equal(request.body.get('model'), 'other');
  for (const key of ['mask', 'yaw', 'pitch', 'distance', 'camera']) assert.equal(request.body.has(key), false);
  assert.match(request.body.get('prompt'), /45 degrees to the left.*front left.*down from above at 30 degrees/);
  assert.match(request.body.get('prompt'), /0.7 times.*tighter framing/);
  const refs = [...request.body.values()].filter(item => typeof item !== 'string');
  assert.equal(refs.length, 1);
  assert.deepEqual(Buffer.from(await refs[0].arrayBuffer()), png);
  assert.deepEqual((await call(view.editor.id, post)).data, cameraDone.data);
  assert.equal(submitted.length, 2);

  const preset = { id: 'p-camera', name: 'Camera test', content: 'Fixed prompt' };
  const defaults = { promptPresetId: preset.id, promptPresets: [preset] };
  const openCamera = () => call('open', { method: 'POST', operation: 'open',
    body: JSON.stringify({ editor: 'camera', provider: 'test', model: 'other' }) });
  save('other', defaults);
  assert.equal((await openCamera()).data.error, 'cameraFixed');
  assert.equal(submitted.length, 2);
  preset.content = 'Film grain. {prompt}';
  save('other', defaults);
  const fromViewer = await openCamera();
  assert.equal(fromViewer.status, 200);
  body.set('yaw', '90');
  body.set('pitch', '-30');
  body.set('distance', '1.5');
  body.set('prompt', '保留白色的窗帘');
  assert.equal((await call(fromViewer.data.id, post)).status, 200);
  assert.equal(submitted.length, 3);
  const prompt = submitted[2].body.get('prompt');
  assert.match(prompt, /^Film grain\..*90 degrees to the right.*up from below.*wider framing.*保留白色的窗帘/s);

  const below = await openCamera();
  body.set('pitch', '-91');
  assert.equal((await call(below.data.id, post)).status, 400);
  body.set('pitch', '-90');
  assert.equal((await call(below.data.id, post)).status, 200);
  assert.match(submitted[3].body.get('prompt'), /straight up from directly below/);

  const inverted = await openCamera();
  body.set('yaw', '180');
  body.set('pitch', '45');
  body.set('roll', 'unexpected');
  assert.equal((await call(inverted.data.id, post)).status, 400);
  body.set('roll', '180');
  assert.equal((await call(inverted.data.id, post)).status, 200);
  assert.match(submitted[4].body.get('prompt'), /back view.*down from above at 45 degrees.*Roll the camera 180 degrees/s);
  assert.equal(submitted[4].body.has('roll'), false);

  save(model);
  const layout = await edit.execute({ editor: 'layout', images: [source], prompt: 'garden' }, exec);
  const url = layout.editor.id;
  const info = await call(url);
  assert.equal(info.data.maxRefs, 16);
  assert.equal(info.data.source, true);
  assert.match(edit.output.render({}, layout)[0].text, /区域构图/);
  assert.equal(submitted.length, 5);
  const composition = new FormData();
  const submit = { method: 'POST', operation: 'submit', body: composition };
  const rect = { text: 'flowers', box: [100, 200, 500, 800] };
  const setLayout = regions => composition.set('layout', JSON.stringify({ background: true, regions }));
  composition.set('image', new Blob([png], { type: 'image/png' }), 'image.png');
  composition.set('prompt', 'garden');
  for (const rows of [[], [{ ...rect, box: [500, 0, 20, 40] }], [{ ...rect, text: '' }]]) {
    setLayout(rows);
    assert.equal((await call(url, submit)).status, 400);
  }
  setLayout([rect, { text: '', box: [510, 100, 980, 900] }, { text: 'pond', box: [0, 800, 900, 1000] }]);
  const patch = encodePng(Buffer.alloc(32 * 48 * 4, 180), 32, 48);
  composition.set('ref-1', new Blob([patch], { type: 'image/png' }), 'flower.png');
  composition.set('mask', new Blob([png], { type: 'image/png' }), 'mask.png');
  assert.equal((await call(url, submit)).status, 400);
  composition.delete('mask');
  composition.set('ref-3', new Blob([png], { type: 'image/png' }), 'extra.png');
  assert.equal((await call(url, submit)).status, 400);
  composition.delete('ref-3');
  const composed = await call(url, submit);
  assert.equal(composed.status, 200, JSON.stringify(composed.data));
  assert.equal(submitted.length, 6);
  const form = submitted[5].body;
  assert.equal(form.has('mask'), false);
  const files = [...form.values()].filter(v => typeof v !== 'string');
  assert.equal(files.length, 2);
  assert.deepEqual(Buffer.from(await files[0].arrayBuffer()), png);
  assert.deepEqual(Buffer.from(await files[1].arrayBuffer()), patch);
  assert.match(form.get('prompt'), /Image 1 is the background.*garden.*Region 1 \[100, 200, 500, 800\]\. flowers.*Region 2 .*Image 2.*Region 3 .*pond/s);
  const blank = await edit.execute({ editor: 'layout' }, exec);
  assert.equal((await call(blank.editor.id)).data.source, false);
  composition.set('layout', JSON.stringify({ background: false, regions: Array(50).fill(rect) }));
  assert.equal((await call(blank.editor.id, submit)).status, 200);
  assert.match(submitted[6].body.get('prompt'), /Image 1 is only a placement guide.*Region 50 /s);
  assert.equal(submitted.length, 7);

  // A blank canvas leaves all slots available. Text-only regions are free.
  save('other');
  const one = await edit.execute({ editor: 'layout' }, exec);
  assert.equal((await call(one.editor.id)).data.maxRefs, 1);
  setLayout([rect, rect, rect]);
  assert.equal((await call(one.editor.id, submit)).status, 400);
  composition.delete('image');
  assert.equal((await call(one.editor.id, submit)).status, 400);
  composition.set('layout', JSON.stringify({ background: false, regions: [rect, rect, rect], size: '1536x864' }));
  assert.equal((await call(one.editor.id, submit)).status, 200);
  const only = submitted[7].body;
  assert.match(only.get('prompt'), /1536x864.*Region 2 .*Image 1.*Region 3 /s);
  assert.equal([...only.values()].filter(v => typeof v !== 'string').length, 1);
  assert.equal(submitted.length, 8);

  // The Qwen 2.1 adapter must preserve all references identified in the prompt.
  const qwen = 'qwen-image-2.1';
  writeFileSync(path.join(home, 'mo-image', 'config.json'), JSON.stringify({
    providers: [{ ...provider, adapter: 'dashscope-qwen-image', models: [qwen], modelOptions: {} }],
    active: { providerId: provider.id, model: qwen }
  }));
  const multi = await edit.execute({ editor: 'layout' }, exec);
  assert.equal((await call(multi.editor.id)).data.maxRefs, 10);
  const inputs = Array.from({ length: 5 }, (_, i) => encodePng(Buffer.alloc(32 * 32 * 4, 125 + i), 32, 32));
  composition.set('layout', JSON.stringify({ background: false, regions: inputs.map(() => rect), size: '1024x1024' }));
  inputs.forEach((image, i) => composition.set('ref-' + i, new Blob([image], { type: 'image/png' }), i + '.png'));
  let content;
  const resultUrl = 'https://example.test/finished.png';
  globalThis.fetch = async (url, { body }) => {
    if (String(url) === resultUrl) return new Response(png, { headers: { 'Content-Type': 'image/png' } });
    content = JSON.parse(body).input.messages[0].content;
    return Response.json({ output: { choices: [{ message: { content: [{ image: resultUrl }] } }] } });
  };
  const rendered = await call(multi.editor.id, submit);
  assert.deepEqual(content.filter(item => item.image).map(item => item.image),
    inputs.map(buffer => 'data:image/png;base64,' + buffer.toString('base64')));
  assert.match(content.find(item => item.text).text, /Region 5 .*Image 5/);
  assert.equal(rendered.status, 200, JSON.stringify(rendered.data));
});
