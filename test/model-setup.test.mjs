import test from 'node:test';
import assert from 'node:assert/strict';
import { installModelSetupGuard } from '../lib/model-setup.js';

function harness() {
  const listeners = new Map();
  const agent = { session: {} };
  let dispose;
  const setup = installModelSetupGuard({
    on(name, handler) { listeners.set(name, handler); },
    effect(install) { dispose = install(); },
    tools: { get: name => name === 'web_search' }
  }, assert.fail);
  const invoke = (name, args) => setup.guard({ agent, name, arguments: args });
  const event = (type, data) => listeners.get('session/event')(agent.session, { type, data });
  const skill = (name, isError = false) =>
    listeners.get('tools/result')({ agent, name: 'skill', arguments: { name } }, { isError });
  return { agent, invoke, event, skill, dispose };
}

test('a model-loaded setup skill limits the same turn, including cancellation and cleanup', () => {
  const { agent, invoke, event, skill, dispose } = harness();
  let allow;
  agent.ctx = { get: () => ({
    restrict(filter) {
      allow = filter.allow;
      return () => { allow = undefined; };
    }
  }) };
  skill('mo-image-generation');
  skill('mo-model-setup', true);
  assert.equal(invoke('mo_image_settings'), undefined);
  skill('mo-model-setup');
  assert.deepEqual(allow, ['web_search']);
  assert.match(invoke('mo_image_settings'), /配置助手/);
  event('turn/end', { reason: { kind: 'aborted' } });
  assert.equal(allow, undefined);
  assert.equal(invoke('mo_image_settings'), undefined);
  skill('mo-model-setup');
  dispose();
  assert.equal(allow, undefined);
});

test('hosts without scoped tool filtering still deny settings, local files, scripts and UI control', () => {
  const { invoke, event } = harness();
  const content = [{ type: 'text', text: '/mo-model-setup 视频模型' }];
  event('user/message', { source: { kind: 'runtime-context' }, content });
  event('user/message', { source: { kind: 'user' }, content: [{ type: 'text', text: '/mo-model-setup-extra' }] });
  assert.equal(invoke('read'), undefined);
  event('user/message', { source: { kind: 'user' }, content });
  for (const name of ['read', 'grep', 'glob', 'write', 'pwsh', 'bash', 'run_code', 'open_settings', 'subagent',
    'mo_image_settings', 'mo_image_generate', 'mo_image_edit']) {
    assert.match(invoke(name, { path: 'mo-image/config.json' }), /配置助手/, name);
  }
  event('turn/end');
  assert.equal(invoke('read'), undefined);
});

test('public documentation lookups are bounded and skip local addresses, tokens, scripts and reader proxies', () => {
  const { invoke, event } = harness();
  const load = () => event('user/message', { source: { kind: 'skill-invocation', name: 'mo-model-setup' } });
  const fetchDoc = url => invoke('web_fetch', { url });
  const search = key => invoke('web_search', { queries: ['site:example.org ' + key] });
  load();
  for (const url of [
    'http://localhost.:60522/', 'http://127.1:60522/api/mo-image/config', 'http://[::1]/',
    'http://192.168.1.1/', 'http://private.local/', 'file:///tmp/config.json',
    'https://user:pass@example.org/', 'https://example.org/docs?api_key=test',
    'https://example.org/static/mod11893.js', 'https://r.jina.ai/https://example.org/docs'
  ]) assert.match(fetchDoc(url), /停止重试/, url);
  assert.equal(search('视频 API'), undefined);
  assert.equal(search('视频任务查询'), undefined);
  assert.match(search('视频下载'), /停止重试/);
  assert.equal(fetchDoc('https://example.org/docs/video'), undefined);
  assert.equal(fetchDoc('https://example.org/docs/task'), undefined);
  assert.equal(fetchDoc('https://example.org/docs/download'), undefined);
  assert.match(fetchDoc('https://example.org/'), /停止重试/);
  event('turn/end');
  load();
  assert.equal(fetchDoc('https://example.org/docs/video'), undefined);
  assert.equal(search('视频 API'), undefined);
});
