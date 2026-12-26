import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeConfig, validateProviderDraft } from '../lib/config-store.js';
import { imageMaskInput } from '../lib/status.js';
import { prepareEdit, resolveAdapter } from '../lib/adapters.js';

const picture = { buffer: Buffer.from('pixel'), contentType: 'image/png' };

test('mask mapping respects JSON and multipart, independent output and explicit opt-out', () => {
  for (const as of ['base64', 'dataUrl', 'url', 'multipart']) {
    const multipart = as === 'multipart';
    const mask = { enabled: true, format: 'white', name: multipart ? 'mask_file' : 'input.mask', ...(!multipart && { as }) };
    const raw = { id: 'p', adapter: 'custom', models: ['m'], baseUrl: 'https://relay.test/v1',
      operations: { edit: { path: '/edit', transport: multipart ? as : 'json', output: 'relay-images' } },
      modelOptions: { m: { mask, fields: { image: multipart ? { multipart: 'image' } : { path: 'input.image', as: 'dataUrl' } } } } };
    validateProviderDraft(raw);
    const p = normalizeConfig({ providers: [raw] }).providers[0];
    const adapter = resolveAdapter(p, 'm');
    const maskInput = imageMaskInput(p, 'm', adapter);
    assert.equal(maskInput.format, 'white');
    const input = { model: 'm', prompt: 'a', images: [picture], maskInput,
      maskImage: { ...picture, url: 'https://assets.test/mask.png' } };
    const result = prepareEdit(adapter, p, input, [], 'image');
    if (multipart) assert.equal(result.body.get('mask_file').type, 'image/png');
    else {
      assert.equal(JSON.parse(result.body).input.mask, as === 'url' ? input.maskImage.url :
        (as === 'dataUrl' ? 'data:image/png;base64,' : '') + 'cGl4ZWw=');
      assert.throws(() => prepareEdit(adapter, p, { ...input, maskInput: { ...maskInput, name: 'prompt' } }, [], 'image'),
        { code: 'badMask' });
    }
    assert.equal(result.output.kind, 'json');
    assert.deepEqual(p.modelOptions.m.mask, mask);
    assert.throws(() => validateProviderDraft({ ...raw, modelOptions: { m: { mask: { enabled: true, name: '__proto__.mask' } } } }));
    p.modelOptions.m.mask = { enabled: false };
    assert.equal(imageMaskInput(p, 'm', adapter), undefined);
  }
});

test('custom image names survive switching transports without rewriting stored fields', () => {
  for (const field of [{ path: 'input.source', as: 'base64' }, { multipart: 'original' }]) {
    const original = structuredClone(field);
    const provider = { id: 'g', adapter: 'custom', models: ['m'], baseUrl: 'https://relay.test',
      operations: { edit: { path: '/edit', output: 'relay-images' } },
      modelOptions: { m: { fields: { image: field }, mask: { enabled: true, name: 'region' } } } };
    for (const transport of ['multipart', 'json', 'multipart']) {
      provider.operations = { edit: { ...provider.operations.edit, transport } };
      const adapter = resolveAdapter(provider, 'm');
      const input = { model: 'm', prompt: 'x', images: [picture], maskImage: picture,
        maskInput: imageMaskInput(provider, 'm', adapter) };
      const { body } = prepareEdit(adapter, provider, input, [], 'image');
      if (transport === 'multipart') {
        assert.equal(body.get(field.path || field.multipart).type, 'image/png');
        assert.equal(body.get('region').type, 'image/png');
      } else {
        const data = JSON.parse(body);
        if (field.path) assert.equal(data.input.source, 'cGl4ZWw=');
        else assert.equal(data.original, 'data:image/png;base64,cGl4ZWw=');
        assert.equal(data.region, 'data:image/png;base64,cGl4ZWw=');
      }
      assert.deepEqual(provider.modelOptions.m.fields.image, original);
    }
  }
});
