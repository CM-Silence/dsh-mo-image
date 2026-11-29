import test from 'node:test';
import assert from 'node:assert/strict';

import {
  detectProtocolStart, filterImageModels, fitSize, prepareGenerate,
  providerPresetManifest, resolveAdapter
} from '../lib/adapters.js';
import { headersFor } from '../lib/adapter-kit.js';

const BASE_URL = 'https://api.mosi.cn/v1';
const MODELS = ['moss-image-sft-1.0', 'moss-image-base-1.0'];

test('MOSS preset lists the official text-to-image models and recognizes the host without a key', () => {
  const preset = providerPresetManifest().find(({ id }) => id === 'moss');
  assert.equal(preset.baseUrl, BASE_URL);
  assert.deepEqual(preset.models, MODELS);
  assert.equal(preset.supportsModels, true);
  assert.deepEqual(detectProtocolStart({ baseUrl: BASE_URL }, ''), {
    done: true,
    answer: { protocol: 'openai-images', matched: true, probed: false, protocolOptions: { edit: 'none' } }
  });

  const snapshot = 'moss-image-sft-1.0-2026-10-09';
  assert.deepEqual(filterImageModels([
    'moss-tts-1.5-flash', 'moss-image-prompt-enhancer-1.0', ...MODELS, snapshot
  ]), [...MODELS, snapshot]);
});

test('MOSS generation uses Bearer auth, one image and a supported size', () => {
  const preset = providerPresetManifest().find(({ id }) => id === 'moss');
  const provider = { ...preset, key: 'test-key' };
  const model = MODELS[0];
  const adapter = resolveAdapter(provider, model);
  assert.deepEqual(adapter.routes, { generate: '/images/generations', edit: '', models: '/models' });
  assert.equal(headersFor(provider, false, null, adapter).Authorization, 'Bearer test-key');

  const fitted = fitSize(provider, '2048x2048', model);
  assert.ok(fitted.width >= 256 && fitted.width <= 2048);
  assert.ok(fitted.height >= 256 && fitted.height <= 2048);
  assert.equal(fitted.width % 16, 0);
  assert.equal(fitted.height % 16, 0);
  assert.ok(fitted.width * fitted.height <= 2097152);

  const request = prepareGenerate(adapter, provider, {
    model, prompt: 'A red kite', negativePrompt: 'blur', n: 4, quality: 'high', fitted
  });
  assert.equal(request.path, '/images/generations');
  assert.deepEqual(JSON.parse(request.body), {
    model, prompt: 'A red kite', negative_prompt: 'blur',
    size: fitted.width + 'x' + fitted.height, response_format: 'url'
  });
});
