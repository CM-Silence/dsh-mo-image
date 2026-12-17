import { singleOutputTool, sessionEvents } from './fixtures/single-output.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PNG_1PX = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII=';
const PNG_BYTES = Buffer.from(PNG_1PX, 'base64');

function makeHome(proactiveRead) {
  const home = mkdtempSync(path.join(os.tmpdir(), 'mo-image-delivery-'));
  const state = path.join(home, 'mo-image');
  mkdirSync(state, { recursive: true });
  writeFileSync(path.join(state, 'config.json'), JSON.stringify({
    version: 1,
    providers: [{
      id: 'p1', name: 'Test', baseUrl: 'https://api.test/v1',
      apiKeyEnv: 'MO_IMAGE_DELIVERY_KEY', optionalKey: true, protocol: 'openai-images',
      adapter: 'openai-images', models: ['some-image-model'], names: {}
    }],
    active: { providerId: 'p1', model: 'some-image-model' },
    defaults: { quality: 'high', auto: true, width: 1024, height: 1024, promptOptimization: true, proactiveRead }
  }), 'utf8');
  return home;
}

function fakeContext(tools, attachments) {
  const credentials = {
    async resolve() { return { value: 'sk-test', source: 'file' }; },
    async describe() { return { configured: true, source: 'file', writable: true }; },
    async set() {}, async unset() {}
  };
  const fake = {
    ...sessionEvents(),
    effect(fn) { const disposer = fn(); return typeof disposer === 'function' ? disposer : () => {}; },
    inject(_deps, callback) { callback(fake); },
    tools: { register(def) { tools.push(singleOutputTool(def)); return () => {}; }, guard() { return () => {}; } },
    webServer: { register(route) { return () => route; }, getOrigin() { return 'http://127.0.0.1:1'; } },
    get(name) {
      if (name === 'credentials') return credentials;
      if (name === 'attachments') return attachments;
      return undefined;
    }
  };
  return fake;
}

async function harness(t, options = {}) {
  const home = makeHome(options.proactiveRead === true);
  const work = mkdtempSync(path.join(os.tmpdir(), 'mo-image-delivery-cwd-'));
  const previousHome = process.env.DSH_HOME;
  process.env.DSH_HOME = home;
  t.after(() => {
    rmSync(home, { recursive: true, force: true });
    rmSync(work, { recursive: true, force: true });
    if (previousHome === undefined) delete process.env.DSH_HOME; else process.env.DSH_HOME = previousHome;
  });

  const saved = [];
  const attachments = {
    imageLimits: { maxImageBytes: 10 * 1024 * 1024 },
    async saveImage(input) {
      saved.push(input);
      if (options.saveImageError) throw new Error(options.saveImageError);
      return {
        attachmentId: 'att-1', mediaType: input.mediaType,
        bytes: input.data.byteLength, width: 1, height: 1,
        ...(input.name ? { name: input.name } : {})
      };
    }
  };
  const tools = [];
  const mod = await import('../lib/index.js?image-delivery-' + Math.random().toString(36).slice(2));
  mod.apply(fakeContext(tools, attachments), { update: { skipCheck: true } });

  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ data: [{ b64_json: PNG_1PX }] }), {
    status: 200, headers: { 'content-type': 'application/json' }
  });
  t.after(() => { globalThis.fetch = originalFetch; });

  const settings = tools.find((tool) => tool.name === 'mo_image_settings');
  const generate = tools.find((tool) => tool.name === 'mo_image_generate');
  const session = { header: { id: 'session-1', cwd: work } };
  const exec = { callId: 'call-1', signal: new AbortController().signal, agent: { session } };
  await settings.execute({}, exec);

  return { home, work, generate, exec, saved };
}

const textOf = (blocks) => blocks.filter((block) => block.type === 'text').map((block) => block.text).join('\n');

test('with proactive reading off the generated image stays out of context but its local path is explicit', async (t) => {
  const { generate, exec, saved } = await harness(t, { proactiveRead: false });
  const result = await generate.execute({ prompt: 'a cat' }, exec);

  assert.equal(saved.length, 0, 'no image attachment is created when proactive reading is off');
  assert.equal(result.image, undefined);
  const blocks = generate.output.render({}, result);
  assert.equal(blocks.some((block) => block.type === 'image'), false);
  assert.ok(textOf(blocks).includes(result.path), 'the model receives a usable local path');
});

test('with proactive reading on the generated image enters context as an image block and keeps the path', async (t) => {
  const { generate, exec, saved } = await harness(t, { proactiveRead: true });
  const result = await generate.execute({ prompt: 'a cat' }, exec);

  assert.equal(saved.length, 1);
  assert.equal(saved[0].mediaType, 'image/png');
  assert.equal(Buffer.compare(Buffer.from(saved[0].data), PNG_BYTES), 0);
  assert.deepEqual(result.image, {
    attachmentId: 'att-1', mediaType: 'image/png', bytes: PNG_BYTES.length,
    width: 1, height: 1, name: result.image.name
  });
  const blocks = generate.output.render({}, result);
  assert.deepEqual(blocks.find((block) => block.type === 'image'), { type: 'image', attachment: result.image });
  assert.ok(textOf(blocks).includes(result.path));
});

test('a failed attachment still returns the image path instead of failing generation', async (t) => {
  const { home, generate, exec } = await harness(t, { proactiveRead: true, saveImageError: 'too large' });
  const result = await generate.execute({ prompt: 'a cat' }, exec);

  assert.equal(result.image, undefined);
  const blocks = generate.output.render({}, result);
  assert.equal(blocks.some((block) => block.type === 'image'), false);
  assert.ok(textOf(blocks).includes(result.path));
  assert.match(readFileSync(path.join(home, 'mo-image', 'host.log'), 'utf8'), /image attach/i);
});

test('the rendered result always includes the raw local path, even when the Markdown uses a preview URL', async (t) => {
  const { generate } = await harness(t, { proactiveRead: false });
  const value = { path: '/outside/workspace/out.png', model: 'some-image-model' };
  const blocks = generate.output.render({}, value);
  assert.match(blocks[0].text, /\/api\/mo-image\/preview\//);
  assert.ok(textOf(blocks).includes('/outside/workspace/out.png'));
});
