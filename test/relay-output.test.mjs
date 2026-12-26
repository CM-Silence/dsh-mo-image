import test from 'node:test';
import assert from 'node:assert/strict';
import { callImageApi } from '../lib/index.js';
import { resolveAdapter } from '../lib/adapters.js';
import { outputPresetManifest, resolveConfiguredOutput } from '../lib/provider-operations.js';
import { readOutput, taskPlanOf, taskResultImageOf, taskStateOf } from '../lib/output-profiles.js';

const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII=';
const imageUrl = 'https://cdn.test/image?token=t';

test('relay images cover Chat, Responses, Gemini, nested result envelopes and relative links without scanning inputs', () => {
  const relay = resolveConfiguredOutput('relay-images');
  const chat = message => ({ choices: [{ message }] });
  for (const payload of [
    chat({ images: [{ image_url: { url: imageUrl } }] }),
    chat({ content: [{ type: 'image_url', image_url: { url: imageUrl } }] }),
    chat({ content: '![generated image](' + imageUrl + ')' }),
    { output_text: '![generated image](' + imageUrl + ')' },
    { output: [{ type: 'message', content: [{ type: 'output_text', text: '![result](' + imageUrl + ')' }] }] },
    { run: { output: { output: chat({ content: [{ image: imageUrl }] }) } } },
    { candidates: [{ content: { parts: [{ file_data: { file_uri: imageUrl } }, { thought: true, inlineData: { data: png } }] } }] },
    { assets: [{ url: imageUrl }] }, { data: { results: [imageUrl] } },
    { data: { resultJson: JSON.stringify({ resultUrls: [imageUrl] }) } }, { data: [{ url: imageUrl }] }
  ]) assert.deepEqual(readOutput(payload, relay), { url: imageUrl });
  for (const payload of [chat({ content: 'data:image/png;base64,' + png }),
    { data: [{ b64_json: png }] }, { output: [{ type: 'image_generation_call', result: png }] }]) {
    assert.equal(readOutput(payload, relay).bytes.toString('base64'), png);
  }
  assert.equal(readOutput(chat({ content: '![result](/assets/id)' }), relay, {
    baseUrl: 'https://gateway.test', responseUrl: 'https://gateway.test/v1/chat/completions'
  }).url, 'https://gateway.test/assets/id');
  for (const payload of [{ input: { image_url: imageUrl } }, { status: 'failed', image_url: imageUrl },
    { status: 'queued', url: imageUrl }, { output: [{ type: 'image_generation_call', status: 'in_progress', result: png }] },
    { choices: [{ finish_reason: 'content_filter', message: { content: imageUrl } }] },
    { candidates: [{ finishReason: 'SAFETY', content: { parts: [{ inlineData: { data: png } }] } }] },
    { output: [{ type: 'tool_call', result: png }] }]) {
    assert.throws(() => readOutput(payload, relay));
  }
  const custom = resolveConfiguredOutput({ kind: 'json', pick: [{ path: 'rows[1].urls[].image' }] });
  assert.equal(readOutput({ rows: [{}, { urls: [{ image: imageUrl }] }] }, custom).url, imageUrl);
  for (const url of [{ url: imageUrl }, 'file:///tmp/result.png', 'javascript:void(0)', '//fake.test/path']) {
    assert.throws(() => readOutput({ url }, relay, { baseUrl: 'https://gateway.test' }));
  }
  const numeric = { ...resolveConfiguredOutput('task-images'), statusPath: 'stage', success: ['2'], failure: ['-1'] };
  assert.equal(taskStateOf(numeric, { stage: 2, assets: [{ url: imageUrl }] }).state, 'success');
  assert.equal(taskStateOf(numeric, { stage: -1 }).state, 'failure');
  assert.equal(taskResultImageOf(numeric, { assets: [{ url: imageUrl }] }, { done: true }).url, imageUrl);
});

test('image task output presets extract completed results and use the configured service root', () => {
  for (const [name, submission, path, result] of [
    ['task-kie', { data: { taskId: 'a1' } }, '/api/v1/jobs/recordInfo?taskId=a1',
      { data: { state: 'success', resultJson: JSON.stringify({ resultUrls: [imageUrl] }) } }],
    ['task-images', { task_id: 'a1' }, '/v1/images/tasks/a1', { status: 'completed', result_url: imageUrl }]
  ]) {
    assert.ok(outputPresetManifest().includes(name));
    const spec = resolveConfiguredOutput(name);
    const plan = taskPlanOf(spec, submission, { provider: { baseUrl: 'https://gateway.test/proxy/v1' } });
    assert.equal(plan.taskId, 'a1');
    assert.equal(plan.pollTargets[0], 'https://gateway.test/proxy' + path);
    assert.equal(taskStateOf(spec, result, plan.taskId).state, 'success');
    assert.equal(taskResultImageOf(spec, result, { done: true }).url, imageUrl);
    assert.equal(taskResultImageOf(spec, { input: { url: imageUrl } }, { done: true }), null);
  }
});

test('the image request path consumes final Responses and Chat SSE events, never a partial image', async (t) => {
  const provider = { id: 'relay', adapter: 'openai-images', baseUrl: 'https://gateway.test/v1', key: 'test-key',
    models: ['m'], operations: { generate: { output: 'relay-images' } } };
  const run = () => callImageApi('generate', resolveAdapter(provider, 'm'), provider, {
    model: 'm', prompt: 'x', fitted: { width: 512, height: 512, size: '512x512' }
  });
  const delta = content => ({ choices: [{ delta: { content } }] });
  const preview = { type: 'image_generation.partial_image', b64_json: png };
  const examples = [
    [{ type: 'response.output_item.done', item: { type: 'image_generation_call', result: png } }],
    [preview, { type: 'image_generation.completed', b64_json: png }],
    [delta('data:image/png;base64,' + png.slice(0, 20)), delta(png.slice(20)), '[DONE]'],
    [preview], [preview, { error: { message: 'blocked' } }]
  ];
  t.mock.method(globalThis, 'fetch', async () => new Response(examples.shift().map(event =>
    'data: ' + (typeof event === 'string' ? event : JSON.stringify(event)) + '\n\n').join(''),
  { headers: { 'content-type': 'text/event-stream' } }));
  for (let i = 0; i < 3; i++) assert.equal((await run()).bytes.toString('base64'), png);
  await assert.rejects(run(), /before completion/);
  await assert.rejects(run(), /error/);
  assert.equal(examples.length, 0);
});
