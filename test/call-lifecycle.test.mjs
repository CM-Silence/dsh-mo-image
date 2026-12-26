import { singleOutputTool, sessionEvents } from './fixtures/single-output.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, rmdirSync, readdirSync, readFileSync, existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PNG_1PX = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII=';

/* 一次工具调用的生命周期：同 callId 去重、不同 callId 各自执行、上游并发有上限。 */

function makeHome(provider = {}) {
  const home = mkdtempSync(path.join(os.tmpdir(), 'mo-image-call-'));
  const state = path.join(home, 'mo-image');
  mkdirSync(state, { recursive: true });
  writeFileSync(path.join(state, 'config.json'), JSON.stringify({
    version: 1,
    providers: [Object.assign({
      id: 'p1', name: 'Test', baseUrl: 'https://api.test/v1',
      apiKeyEnv: 'MO_IMAGE_CALL_KEY', optionalKey: true, protocol: 'openai-images',
      adapter: 'openai-images', models: ['some-image-model'], names: {}
    }, provider)],
    active: { providerId: 'p1', model: 'some-image-model' },
    defaults: { quality: 'high', auto: true, width: 1024, height: 1024, promptOptimization: true }
  }), 'utf8');
  return home;
}

function fakeContext(tools) {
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
    get(name) { return name === 'credentials' ? credentials : undefined; }
  };
  return fake;
}

async function harness(t, options = {}) {
  const home = makeHome(options.provider);
  const work = mkdtempSync(path.join(os.tmpdir(), 'mo-image-call-cwd-'));
  const previousHome = process.env.DSH_HOME;
  process.env.DSH_HOME = home;
  t.after(() => {
    rmSync(home, { recursive: true, force: true });
    rmSync(work, { recursive: true, force: true });
    if (previousHome === undefined) delete process.env.DSH_HOME; else process.env.DSH_HOME = previousHome;
  });

  const tools = [];
  const mod = await import('../lib/index.js?call-lifecycle-' + Math.random().toString(36).slice(2));
  const host = fakeContext(tools);
  mod.apply(host, { update: { skipCheck: true }, ...options.applyOptions });

  const originalFetch = globalThis.fetch;
  const calls = [];
  let active = 0;
  let peak = 0;
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), init: init || {} });
    active += 1;
    peak = Math.max(peak, active);
    try {
      await new Promise((resolve) => setTimeout(resolve, Number(options.delayMs) || 10));
      return new Response(JSON.stringify({ data: [{ b64_json: options.encodedImage || PNG_1PX }] }), {
        status: 200, headers: { 'content-type': 'application/json' }
      });
    } finally {
      active -= 1;
    }
  };
  t.after(() => { globalThis.fetch = originalFetch; });

  const settings = tools.find((tool) => tool.name === 'mo_image_settings');
  const generate = tools.find((tool) => tool.name === 'mo_image_generate');
  const session = { header: { id: 'session-1', cwd: work } };
  const exec = { callId: 'call-1', signal: new AbortController().signal, agent: { session } };
  await settings.execute({}, exec);

  return {
    home, settings, generate, session, exec, calls, userRequest: () => host.userRequest(exec),
    peak: () => peak,
    posts: () => calls.filter((call) => String(call.init.method || '').toUpperCase() === 'POST')
  };
}

test('没有选择 API 协议就不发请求：不再拿 OpenAI 兼容当默认值猜一把', async (t) => {
  const { generate, exec, calls } = await harness(t, { provider: { adapter: '', protocol: '' } });
  await assert.rejects(
    () => generate.execute({ prompt: 'a cat' }, exec),
    (error) => {
      // 报错要说清楚下一步做什么，而不是发出去再解释。
      assert.match(String(error.message), /API 协议/, '报错点名「API 协议」');
      return true;
    }
  );
  assert.equal(calls.length, 0, '一个请求都没发');
});

test('the same callId and request run once and both callers get the same result', async (t) => {
  const { generate, exec, posts } = await harness(t, { delayMs: 40 });

  const [first, second] = await Promise.all([
    generate.execute({ prompt: 'a cat' }, exec),
    generate.execute({ prompt: 'a cat' }, exec)
  ]);

  assert.equal(posts().length, 1, 'only one paid POST for one call identity');
  assert.equal(first.path, second.path);
  assert.equal(first.model, 'some-image-model');
});

test('changing the output limit updates the current session and controls submission', async (t) => {
  const { home, settings, generate, exec, posts } = await harness(t);
  const configFile = path.join(home, 'mo-image', 'config.json');
  const config = JSON.parse(readFileSync(configFile, 'utf8'));
  const setLimit = (value) => {
    config.defaults.outputLimit = value;
    writeFileSync(configFile, JSON.stringify(config));
  };
  const call = (callId, args) => generate.execute({ prompt: 'a cat', ...args }, { ...exec, callId });
  // Override the existing fixture's default count to exercise calls that omit it.
  const noCount = { output_count: undefined, output_index: undefined };

  assert.equal((await settings.execute({ refresh: true }, exec)).outputLimit, true);
  await assert.rejects(call('missing-count', noCount), /output_count/);
  await assert.rejects(call('excess-index', { output_count: 1, output_index: 2 }), /output_index/);
  assert.equal(posts().length, 0);

  setLimit(false);
  const disabled = await call('disabled-settings', noCount);
  assert.equal(disabled.needsSettings, true);
  assert.equal(disabled.settings.changes.outputLimit, false);
  assert.ok((await call('unlimited-first', noCount)).path);
  assert.ok((await call('unlimited-second', noCount)).path);
  assert.equal(posts().length, 2);

  // Keep the prior revision in context before the legacy fixture's periodic refresh.
  await settings.execute({ refresh: true }, exec);
  setLimit(true);
  const enabled = await call('enabled-settings', noCount);
  assert.equal(enabled.needsSettings, true);
  assert.equal(enabled.settings.changes.outputLimit, true);
  await assert.rejects(call('missing-count-again', noCount), /output_count/);
  assert.ok((await call('limited-first', { output_count: 1, output_index: 1 })).path);
  await assert.rejects(call('limited-extra', { output_count: 1, output_index: 1 }), /已经尝试过/);
  assert.equal(posts().length, 3);
});

test('a blocked output directory rejects before submission and the same call can be retried after repair', async (t) => {
  const { generate, exec, posts } = await harness(t);
  const out = path.join(exec.agent.session.header.cwd, 'generated-images');
  writeFileSync(out, 'an existing file blocks the output directory');
  const args = { prompt: 'a cat' };

  await assert.rejects(() => generate.execute(args, exec), (error) => {
    assert.equal(error.code, 'output_unavailable');
    assert.equal(error.submissionState, 'rejected');
    return true;
  });
  assert.equal(posts().length, 0);

  rmSync(out);
  const result = await generate.execute(args, exec);
  assert.equal(posts().length, 1);
  assert.deepEqual(readdirSync(out), [path.basename(result.path)]);
});

test('only three adjusted image calls can follow a rejected submission, even with fresh call IDs', async (t) => {
  const { generate, exec } = await harness(t);
  const prompts = [];
  globalThis.fetch = async (_url, init) => {
    prompts.push(JSON.parse(init.body).prompt);
    return new Response('invalid input', { status: 400 });
  };
  const call = (prompt) => generate.execute({ prompt }, { ...exec, callId: prompt });
  for (const prompt of ['original', 'one', 'two', 'three']) {
    await assert.rejects(call(prompt), { submissionState: 'rejected', status: 400 });
  }
  await assert.rejects(call('extra'), /3 次重试已用完/);
  assert.deepEqual(prompts, ['original', 'one', 'two', 'three']);
});

test('an ambiguous submission stays locked for new call IDs', async (t) => {
  const { generate, exec } = await harness(t);
  let posts = 0;
  globalThis.fetch = async () => {
    posts++;
    return new Response('upstream unavailable', { status: 503 });
  };
  await assert.rejects(generate.execute({ prompt: 'a cat' }, exec), { submissionState: 'unknown' });
  await assert.rejects(generate.execute({ prompt: 'a fox' }, { ...exec, callId: 'extra' }), /不能重复提交/);
  assert.equal(posts, 1);
});

test('saved output uses the image bytes when an upstream data URL mislabels the format', async (t) => {
  const { generate, exec } = await harness(t, { encodedImage: 'data:image/jpeg;base64,' + PNG_1PX });
  const result = await generate.execute({ prompt: 'a cat' }, exec);
  assert.equal(path.extname(result.path), '.png');
  assert.deepEqual(readFileSync(result.path), Buffer.from(PNG_1PX, 'base64'));
});

test('the same callId with a different request is a conflict, not a silent reuse', async (t) => {
  const { generate, exec, posts } = await harness(t);

  await generate.execute({ prompt: 'a cat' }, exec);
  await assert.rejects(
    () => generate.execute({ prompt: 'a dog' }, exec),
    (error) => {
      assert.equal(error.code, 'call_conflict');
      return true;
    }
  );
  assert.equal(posts().length, 1, 'the conflicting call must not submit again');
});

test('a fresh user request can generate the same prompt again', async (t) => {
  const { generate, exec, posts, userRequest } = await harness(t);

  await generate.execute({ prompt: 'a cat' }, exec);
  userRequest();
  exec.callId = 'call-2';
  const second = await generate.execute({ prompt: 'a cat' }, exec);

  assert.equal(posts().length, 2);
  assert.ok(second.path);
});

test('a confirmed chat batch submits each paid request once and runs serially', async (t) => {
  const { generate, session, posts, peak } = await harness(t, { delayMs: 30 });
  const args = { prompt: 'cat', output_count: 3, output_index: 1 };
  const exec = { agent: { session } };
  const warning = await generate.execute(args, exec);
  assert.equal(posts().length, 0);
  const confirmed = { ...args, batch_confirmation: warning.batch_confirmation };
  await Promise.all([1, 2, 3].map((index) => generate.execute({ ...confirmed, output_index: index }, exec)));
  assert.equal(posts().length, 3);
  assert.equal(peak(), 1);
  await assert.rejects(generate.execute(confirmed, { ...exec, callId: 'new-id' }), /已经尝试/);
  assert.equal(posts().length, 3);
});

test('upstream calls from independent workers respect the queue concurrency limit', async (t) => {
  const { settings, generate, session, calls, peak } = await harness(t, {
    delayMs: 60,
    applyOptions: { queue: { concurrency: 2, maxWaiting: 8 } }
  });
  const callsToMake = [1, 2, 3].map(async (index) => {
    const exec = { callId: 'queue-' + index, signal: new AbortController().signal, agent: { session: { header: session.header } } };
    await settings.execute({}, exec);
    return generate.execute({ prompt: 'cat ' + index }, exec);
  });
  const results = await Promise.all(callsToMake);

  assert.equal(calls.length, 3);
  assert.equal(results.length, 3);
  assert.ok(peak() <= 2, 'never more than two upstream calls in flight: ' + peak());
});

/* ------------------------------------------------------- 异步任务日志 */

function makeBflHome(auto) {
  const home = mkdtempSync(path.join(os.tmpdir(), 'mo-image-bfl-'));
  const state = path.join(home, 'mo-image');
  mkdirSync(state, { recursive: true });
  writeFileSync(path.join(state, 'config.json'), JSON.stringify({
    version: 1,
    providers: [{
      id: 'p1', name: 'BFL', baseUrl: 'https://api.bfl.ai/v1',
      apiKeyEnv: 'MO_IMAGE_BFL_KEY', optionalKey: true, adapter: 'bfl',
      models: ['flux-2-pro', 'flux-2-max'], names: {}
    }],
    active: { providerId: 'p1', model: auto ? 'auto' : 'flux-2-pro' },
    defaults: { quality: 'high', auto: true, width: 1024, height: 1024, promptOptimization: true }
  }), 'utf8');
  return home;
}

async function bflHarness(t, { auto = false, beforeDownload } = {}) {
  const home = makeBflHome(auto);
  const work = mkdtempSync(path.join(os.tmpdir(), 'mo-image-bfl-cwd-'));
  const previousHome = process.env.DSH_HOME;
  process.env.DSH_HOME = home;
  t.after(() => {
    rmSync(home, { recursive: true, force: true });
    rmSync(work, { recursive: true, force: true });
    if (previousHome === undefined) delete process.env.DSH_HOME; else process.env.DSH_HOME = previousHome;
  });

  const tools = [];
  const mod = await import('../lib/index.js?bfl-journal-' + Math.random().toString(36).slice(2));
  mod.apply(fakeContext(tools), { queue: { concurrency: 2, maxWaiting: 8 }, update: { skipCheck: true } });

  const calls = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    const target = String(url);
    calls.push({ url: target, method: String((init && init.method) || 'GET').toUpperCase() });
    if (target === 'https://api.bfl.ai/v1/flux-2-pro') {
      return new Response(JSON.stringify({ id: 'job-1', polling_url: 'https://api.bfl.ai/v1/get_result?id=job-1' }), {
        status: 200, headers: { 'content-type': 'application/json' }
      });
    }
    if (target.startsWith('https://api.bfl.ai/v1/get_result')) {
      return new Response(JSON.stringify({ status: 'Ready', result: { sample: 'https://cdn.test/bfl.png' } }), {
        status: 200, headers: { 'content-type': 'application/json' }
      });
    }
    if (target === 'https://cdn.test/bfl.png') {
      beforeDownload?.(work);
      return new Response(Buffer.from(PNG_1PX, 'base64'), { status: 200, headers: { 'content-type': 'image/png' } });
    }
    throw new Error('unexpected url ' + target);
  };
  t.after(() => { globalThis.fetch = originalFetch; });

  const settings = tools.find((tool) => tool.name === 'mo_image_settings');
  const generate = tools.find((tool) => tool.name === 'mo_image_generate');
  const session = { header: { id: 'bfl-session', cwd: work } };
  const exec = { callId: 'bfl-call-1', signal: new AbortController().signal, agent: { session } };
  await settings.execute({}, exec);

  return { home, work, generate, exec, calls };
}

test('an async generate writes a resumable job record', async (t) => {
  const { home, generate, exec, calls } = await bflHarness(t);

  const result = await generate.execute({ prompt: 'a fox' }, exec);

  assert.ok(result.jobId, 'the tool reports the task journal id');
  assert.match(result.jobId, /^[a-zA-Z0-9_-]+$/);
  assert.equal(calls.filter((call) => call.method === 'POST').length, 1);
  assert.ok(calls.some((call) => call.url.includes('/get_result')));

  const jobsDir = path.join(home, 'mo-image', 'jobs');
  const files = readdirSync(jobsDir).filter((name) => name.endsWith('.json'));
  assert.equal(files.length, 1);
  const record = JSON.parse(readFileSync(path.join(jobsDir, files[0]), 'utf8'));
  assert.equal(record.id, result.jobId);
  assert.equal(record.status, 'saved');
  assert.equal(record.taskId, 'job-1');
  assert.equal(record.strict, false);
  assert.equal(record.file, result.path);
  assert.equal(record.model, 'flux-2-pro');
  assert.ok(record.pollTarget.includes('/get_result'));
  const rendered = generate.output.render({}, result).map((block) => block.text || '').join('\n');
  assert.match(rendered, new RegExp(result.jobId), 'the model must be able to see the resume id');
});

test('Auto resumes an accepted job after a local save failure with only one submission', async (t) => {
  let blockSave = true;
  const { work, generate, exec, calls } = await bflHarness(t, {
    auto: true,
    beforeDownload(workspace) {
      if (!blockSave) return;
      const out = path.join(workspace, 'generated-images');
      // Block the save after the writable-directory check and upstream acceptance.
      rmdirSync(out);
      writeFileSync(out, 'block the output directory');
    }
  });
  let jobId;
  await assert.rejects(generate.execute({ prompt: 'a fox', model: 'flux-2-pro' }, exec), (error) => {
    assert.equal(error.code, 'save_failed');
    assert.equal(error.submissionState, 'accepted');
    assert.equal(error.resumable, true);
    assert.ok(error.jobId);
    jobId = error.jobId;
    assert.ok(error.message.includes('resume_job_id=' + jobId));
    assert.doesNotMatch(error.message, /Auto 模型|后续兼容模型/);
    return true;
  });

  rmSync(path.join(work, 'generated-images'));
  blockSave = false;
  await assert.rejects(generate.execute({ prompt: 'a fox', model: 'flux-2-pro' }, { ...exec, callId: 'another' }), /不能重复提交/);
  const result = await generate.execute({ resume_job_id: jobId }, { ...exec, callId: 'bfl-resume' });
  assert.equal(result.jobId, jobId);
  assert.deepEqual(readFileSync(result.path), Buffer.from(PNG_1PX, 'base64'));
  assert.equal(calls.filter((call) => call.method === 'POST').length, 1);
  assert.equal(calls.filter((call) => call.url.endsWith('/get_result?id=job-1')).length, 2);
});

async function restartPlugin(tools) {
  const mod = await import('../lib/index.js?restart-' + Math.random().toString(36).slice(2));
  mod.apply(fakeContext(tools), { queue: { concurrency: 2, maxWaiting: 8 }, update: { skipCheck: true } });
  return tools;
}

function pollOnlyFetch(t) {
  const originalFetch = globalThis.fetch;
  let posts = 0;
  globalThis.fetch = async (url, init) => {
    const target = String(url);
    const method = String((init && init.method) || 'GET').toUpperCase();
    if (method === 'POST') {
      posts += 1;
      throw new Error('resume must never submit again');
    }
    if (target.includes('/get_result')) {
      return new Response(JSON.stringify({ status: 'Ready', result: { sample: 'https://cdn.test/bfl.png' } }), {
        status: 200, headers: { 'content-type': 'application/json' }
      });
    }
    if (target === 'https://cdn.test/bfl.png') {
      return new Response(Buffer.from(PNG_1PX, 'base64'), { status: 200, headers: { 'content-type': 'image/png' } });
    }
    throw new Error('unexpected url ' + target);
  };
  t.after(() => { globalThis.fetch = originalFetch; });
  return () => posts;
}

test('a submitted async job survives a restart and resumes by jobId', async (t) => {
  const { home, work, generate, exec } = await bflHarness(t);
  const first = await generate.execute({ prompt: 'a fox' }, exec);

  // 模拟「提交成功后、保存前」崩溃：日志仍是 submitted，成品文件不存在。
  const jobsDir = path.join(home, 'mo-image', 'jobs');
  const journalFile = path.join(jobsDir, readdirSync(jobsDir).find((name) => name.endsWith('.json')));
  const record = JSON.parse(readFileSync(journalFile, 'utf8'));
  record.status = 'submitted';
  delete record.file;
  writeFileSync(journalFile, JSON.stringify(record, null, 2), 'utf8');
  rmSync(first.path, { force: true });
  const configFile = path.join(home, 'mo-image', 'config.json');
  const config = JSON.parse(readFileSync(configFile, 'utf8'));
  config.defaults.strict = true;
  writeFileSync(configFile, JSON.stringify(config), 'utf8');

  const posts = pollOnlyFetch(t);
  const tools = await restartPlugin([]);
  const generateAfterRestart = tools.find((tool) => tool.name === 'mo_image_generate');
  const execAfterRestart = {
    callId: 'resume-call', signal: new AbortController().signal,
    agent: { session: { header: { id: 'resume-session', cwd: work } } }
  };

  const resumed = await generateAfterRestart.execute({ resume_job_id: first.jobId }, execAfterRestart);
  assert.equal(posts(), 0, 'resume polls the existing task instead of submitting');
  assert.equal(resumed.jobId, first.jobId);
  assert.ok(existsSync(resumed.path));
  assert.doesNotMatch(resumed.note || '', /严格/, 'resume uses the original resize mode');

  const after = JSON.parse(readFileSync(journalFile, 'utf8'));
  assert.equal(after.status, 'saved');
  assert.equal(after.file, resumed.path);
});

test('resuming a saved job returns the existing file without touching the network', async (t) => {
  const { work, generate, exec } = await bflHarness(t);
  const first = await generate.execute({ prompt: 'a fox' }, exec);

  const originalFetch = globalThis.fetch;
  let fetched = 0;
  globalThis.fetch = async () => { fetched += 1; throw new Error('saved resume must not fetch'); };
  t.after(() => { globalThis.fetch = originalFetch; });

  const tools = await restartPlugin([]);
  const generateAfterRestart = tools.find((tool) => tool.name === 'mo_image_generate');
  const execAfterRestart = {
    callId: 'resume-saved', signal: new AbortController().signal,
    agent: { session: { header: { id: 'resume-saved-session', cwd: work } } }
  };

  const resumed = await generateAfterRestart.execute({ resume_job_id: first.jobId }, execAfterRestart);
  assert.equal(fetched, 0);
  assert.equal(resumed.path, first.path);
  assert.equal(resumed.jobId, first.jobId);
  assert.equal(resumed.workspaceFile, true);
  assert.equal(generateAfterRestart.output.render({}, resumed)[0].text, generate.output.render({}, first)[0].text);

  const otherWorkspace = path.join(work, 'another-project');
  mkdirSync(otherWorkspace);
  const elsewhere = await generateAfterRestart.execute({ resume_job_id: first.jobId }, {
    ...execAfterRestart, callId: 'resume-from-other-project', agent: { session: { header: { cwd: otherWorkspace } } }
  });
  assert.equal(elsewhere.path, first.path);
  assert.match(generateAfterRestart.output.render({}, elsewhere)[0].text, /\/api\/mo-image\/preview\//);
  assert.equal(fetched, 0);
});

test('an unknown resume id is a clear error, not a new submission', async (t) => {
  const { generate, exec } = await bflHarness(t);
  await assert.rejects(
    () => generate.execute({ resume_job_id: 'missing-job' }, exec),
    (error) => {
      assert.equal(error.code, 'job_not_found');
      return true;
    }
  );
});

/* ------------------------------------------- 通用 autoAsync 网关的恢复路径 */

function makeGatewayHome() {
  const home = mkdtempSync(path.join(os.tmpdir(), 'mo-image-gw-'));
  const state = path.join(home, 'mo-image');
  mkdirSync(state, { recursive: true });
  writeFileSync(path.join(state, 'config.json'), JSON.stringify({
    version: 1,
    providers: [{
      id: 'gw', name: 'Gateway', baseUrl: 'https://gateway.test/v1',
      apiKeyEnv: 'MO_IMAGE_GW_KEY', optionalKey: true, protocol: 'openai-images',
      adapter: 'openai-images', models: ['gateway-model'], names: {}
    }],
    active: { providerId: 'gw', model: 'gateway-model' },
    defaults: { quality: 'high', auto: true, width: 1024, height: 1024, promptOptimization: true }
  }), 'utf8');
  return home;
}

async function gatewayHarness(t) {
  const home = makeGatewayHome();
  const work = mkdtempSync(path.join(os.tmpdir(), 'mo-image-gw-cwd-'));
  const previousHome = process.env.DSH_HOME;
  process.env.DSH_HOME = home;
  t.after(() => {
    rmSync(home, { recursive: true, force: true });
    rmSync(work, { recursive: true, force: true });
    if (previousHome === undefined) delete process.env.DSH_HOME; else process.env.DSH_HOME = previousHome;
  });

  const tools = [];
  const mod = await import('../lib/index.js?gw-journal-' + Math.random().toString(36).slice(2));
  // The delayed update check would otherwise consume a later test's mocked response.
  mod.apply(fakeContext(tools), { queue: { concurrency: 2, maxWaiting: 8 }, update: { skipCheck: true } });

  const calls = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    const target = String(url);
    calls.push({ url: target, method: String((init && init.method) || 'GET').toUpperCase() });
    if (target === 'https://gateway.test/v1/images/generations') {
      return new Response(JSON.stringify({ task_id: 'gw-1' }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    if (target === 'https://gateway.test/v1/tasks/gw-1') {
      return new Response(JSON.stringify({ task_status: 'SUCCEEDED', images: [{ url: 'https://cdn.test/gw.png' }] }), {
        status: 200, headers: { 'content-type': 'application/json' }
      });
    }
    if (target === 'https://cdn.test/gw.png') {
      return new Response(Buffer.from(PNG_1PX, 'base64'), { status: 200, headers: { 'content-type': 'image/png' } });
    }
    throw new Error('unexpected url ' + target);
  };
  t.after(() => { globalThis.fetch = originalFetch; });

  const settings = tools.find((tool) => tool.name === 'mo_image_settings');
  const generate = tools.find((tool) => tool.name === 'mo_image_generate');
  const session = { header: { id: 'gw-session', cwd: work } };
  const exec = { callId: 'gw-call-1', signal: new AbortController().signal, agent: { session } };
  await settings.execute({}, exec);

  return { home, work, generate, exec, calls };
}

test('a generic autoAsync gateway job can resume after a restart', async (t) => {
  const { home, work, generate, exec } = await gatewayHarness(t);
  const first = await generate.execute({ prompt: 'a cat' }, exec);
  assert.ok(first.jobId);
  const firstPost = exec.callId;

  const jobsDir = path.join(home, 'mo-image', 'jobs');
  const journalFile = path.join(jobsDir, readdirSync(jobsDir).find((name) => name.endsWith('.json')));
  const record = JSON.parse(readFileSync(journalFile, 'utf8'));
  record.status = 'submitted';
  delete record.file;
  writeFileSync(journalFile, JSON.stringify(record, null, 2), 'utf8');
  rmSync(first.path, { force: true });

  const originalFetch = globalThis.fetch;
  let posts = 0;
  globalThis.fetch = async (url, init) => {
    const target = String(url);
    if (String((init && init.method) || 'GET').toUpperCase() === 'POST') {
      posts += 1;
      throw new Error('resume must not submit again');
    }
    if (target === 'https://gateway.test/v1/tasks/gw-1') {
      return new Response(JSON.stringify({ task_status: 'SUCCEEDED', images: [{ url: 'https://cdn.test/gw.png' }] }), {
        status: 200, headers: { 'content-type': 'application/json' }
      });
    }
    if (target === 'https://cdn.test/gw.png') {
      return new Response(Buffer.from(PNG_1PX, 'base64'), { status: 200, headers: { 'content-type': 'image/png' } });
    }
    throw new Error('unexpected url ' + target);
  };
  t.after(() => { globalThis.fetch = originalFetch; });

  const tools = await restartPlugin([]);
  const generateAfterRestart = tools.find((tool) => tool.name === 'mo_image_generate');
  const execAfterRestart = {
    callId: 'gw-resume', signal: new AbortController().signal,
    agent: { session: { header: { id: 'gw-resume-session', cwd: work } } }
  };
  const resumed = await generateAfterRestart.execute({ resume_job_id: first.jobId }, execAfterRestart);

  assert.equal(posts, 0);
  assert.equal(resumed.jobId, first.jobId);
  assert.ok(existsSync(resumed.path));
  assert.ok(firstPost);
});




test('生成中断时默认保护已收到的图片，主动读取关闭时只给提示与路径', async (t) => {
  const { generate, exec } = await harness(t);
  let sent = false;
  globalThis.fetch = async () => new Response(new ReadableStream({
    pull(controller) {
      if (sent) return controller.error(new Error('connection lost'));
      sent = true;
      controller.enqueue(Buffer.from('{"data":[{"b64_json":"' + PNG_1PX));
    }
  }), { headers: { 'content-length': '2048' } });
  const result = await generate.execute({ prompt: 'a cat' }, exec);
  assert.equal(readFileSync(result.path).toString('base64'), PNG_1PX);
  assert.deepEqual(generate.output.render({}, result).map(block => block.text), ['生成中断，以下是还原效果', result.path]);
});

test('关闭生成结果保护时截断响应继续报错', async (t) => {
  const { home, generate, exec } = await harness(t);
  const file = path.join(home, 'mo-image', 'config.json');
  const config = JSON.parse(readFileSync(file));
  config.defaults.generationProtection = false;
  writeFileSync(file, JSON.stringify(config));
  globalThis.fetch = async () => new Response('{"data":[{"b64_json":"' + PNG_1PX);
  await assert.rejects(generate.execute({ prompt: 'a cat' }, exec));
});

test('主动读取开启时在还原图片前显示提示', async (t) => {
  const { home, generate, exec, settings } = await harness(t);
  const file = path.join(home, 'mo-image', 'config.json');
  const config = JSON.parse(readFileSync(file));
  config.defaults.proactiveRead = true;
  writeFileSync(file, JSON.stringify(config));
  await settings.execute({ refresh: true }, exec);
  globalThis.fetch = async () => new Response('data: ' + JSON.stringify({
    type: 'image_generation.partial_image', b64_json: PNG_1PX
  }) + '\n', { headers: { 'content-type': 'text/event-stream' } });
  const result = await generate.execute({ prompt: 'a cat' }, exec);
  assert.match(generate.output.render({}, result)[0].text, /^生成中断，以下是还原效果\n!\[/);
});
