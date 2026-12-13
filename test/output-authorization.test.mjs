import assert from 'node:assert/strict';
import test from 'node:test';
import { createOutputAuthorization } from '../lib/output-authorization.js';

test('the confirmation is scoped to the request, quantity and media kind; only a failed index can retry', async () => {
  const listeners = new Map();
  const prepare = createOutputAuthorization({ on: (name, fn) => listeners.set(name, fn) });
  const session = {};
  const exec = { agent: { session } };
  const args = { output_count: 2, output_index: 1 };
  const code = prepare('image', args, exec).warning.batch_confirmation;
  const confirmed = { ...args, batch_confirmation: code };
  assert.ok(prepare('audio', confirmed, exec).warning);
  assert.ok(prepare('image', confirmed, { agent: { session: {} } }).warning);
  for (const index of [0, 1.5, '1', 3]) {
    assert.throws(() => prepare('image', { ...confirmed, output_index: index }, exec), /output_index/);
  }
  const first = prepare('image', confirmed, exec);
  const duplicate = prepare('image', confirmed, exec);
  await first.submit(() => {});
  const event = listeners.get('session/event');
  event(session, { type: 'user/message', data: { source: { kind: 'plugin' } } });
  await assert.rejects(duplicate.submit(() => assert.fail()), /已经尝试/);
  assert.throws(() => prepare('image', { ...args, output_count: 3 }, exec), /总数已锁定/);
  const second = prepare('image', { ...confirmed, output_index: 2 }, exec);
  await assert.rejects(second.submit(() => { throw new Error('provider failed'); }), /provider failed/);
  assert.equal(prepare('image', args, exec).warning.batch_confirmation, code);
  await assert.rejects(duplicate.submit(() => assert.fail()), /已经尝试/);
  await prepare('image', { ...confirmed, output_index: 2, prompt: 'adjusted' }, exec).submit(() => {});
  await assert.rejects(second.submit(() => assert.fail()), /已经尝试/);
  event(session, { type: 'user/message', data: { source: { kind: 'user' } } });
  assert.ok(prepare('image', confirmed, exec).warning);
  await assert.rejects(second.submit(() => assert.fail()), /请求已改变/);
  await prepare('image', { output_count: 1, output_index: 1 }, exec).submit(() => {});
});

test('each output allows one attempt and three retries across calls, reset only on a new user message', async () => {
  const listeners = new Map();
  const prepare = createOutputAuthorization({ on: (name, fn) => listeners.set(name, fn) });
  const session = {};
  const event = (kind) => listeners.get('session/event')(session, { type: 'user/message', data: { source: { kind } } });
  const request = (kind, callId) => prepare(kind, { output_count: 1, output_index: 1, prompt: callId }, { agent: { session }, callId });
  let calls = 0;
  for (let i = 0; i < 4; i++) {
    await assert.rejects(request('image', 'try-' + i).submit(async () => {
      calls++;
      throw Object.assign(new Error('bad input'), { submissionState: 'rejected', status: 400 });
    }), { status: 400, message: i === 3 ? /bad input.*3 次重试.*用完/s : new RegExp('bad input.*' + (3 - i) + ' 次', 's') });
    event('plugin');
  }
  await assert.rejects(request('image', 'extra').submit(() => calls++), /3 次重试.*用完/);
  assert.equal(calls, 4);
  await request('audio', 'audio').submit(() => {});
  event('user');
  await request('image', 'next').submit(() => {});
});

test('concurrent duplicates cannot queue behind a failure or spend its retry allowance', async () => {
  const prepare = createOutputAuthorization({});
  const exec = { agent: { session: {} } };
  const args = { output_count: 2, output_index: 1 };
  args.batch_confirmation = prepare('video', args, exec).warning.batch_confirmation;
  const call = (work) => prepare('video', args, exec).submit(work);
  const pending = Promise.withResolvers();
  const first = call(() => pending.promise);
  await assert.rejects(call(() => assert.fail()), /进行中/);
  pending.reject(new Error('task failed'));
  await assert.rejects(first, /task failed/);
  assert.equal(await call(() => 'done'), 'done');
  await assert.rejects(call(() => assert.fail()), /已经尝试/);
});

test('only definitive failure reopens a slot after submission', async () => {
  const prepare = createOutputAuthorization({});
  for (const fields of [
    { submissionState: 'unknown' }, { submissionState: 'accepted', code: 'save_failed' },
    { resumable: true, jobId: 'job' }, { name: 'AbortError' }, { code: 'timeout' }
  ]) {
    const exec = { agent: { session: {} } };
    const call = (work) => prepare('audio', { output_count: 1, output_index: 1 }, exec).submit(work);
    await assert.rejects(call(() => { throw Object.assign(new Error('interrupted'), fields); }), /interrupted/);
    await assert.rejects(call(() => assert.fail()), /不能重复提交/);
  }
  const exec = { agent: { session: {} } };
  const call = (work) => prepare('video', { output_count: 1, output_index: 1 }, exec).submit(work);
  await assert.rejects(call(() => { throw Object.assign(new Error('failed'), { submissionState: 'accepted', code: 'task_failed' }); }), /failed/);
  await call(() => {});
});

test('a stale queued output is discarded without offering a retry on the next user request', async () => {
  const listeners = new Map();
  const prepare = createOutputAuthorization({ on: (name, fn) => listeners.set(name, fn) });
  const session = {};
  const exec = { agent: { session } };
  const args = { output_count: 2, output_index: 1 };
  args.batch_confirmation = prepare('image', args, exec).warning.batch_confirmation;
  const pending = Promise.withResolvers();
  const first = prepare('image', args, exec).submit(() => pending.promise);
  await Promise.resolve();
  const queued = prepare('image', { ...args, output_index: 2 }, exec).submit(() => assert.fail());
  listeners.get('session/event')(session, { type: 'user/message', data: { source: { kind: 'user' } } });
  pending.resolve();
  await first;
  await assert.rejects(queued, (error) => {
    assert.match(error.message, /请求已改变/);
    assert.doesNotMatch(error.message, /重试/);
    return true;
  });
});

test('workbench workers can claim distinct rows and an automatic queue retry cannot purchase another attempt', async () => {
  const listeners = new Map();
  const prepare = createOutputAuthorization({ on: (name, fn) => listeners.set(name, fn) });
  const workers = [{ agent: { session: {} } }, { agent: { session: {} } }];
  function claim(exec, index, attempts) {
    listeners.get('tools/result')({ ...exec, name: 'mo_workbench_queue_next' }, {
      value: { job: { order: index - 1, attempts }, summary: { total: 2 } }
    });
  }
  for (const [order, exec] of workers.entries()) {
    const args = { output_count: 2, output_index: order + 1 };
    claim(exec, args.output_index, 1);
    assert.throws(() => prepare('image', { output_count: 1, output_index: 1 }, exec), /工作台任务/);
    const code = prepare('image', args, exec).warning.batch_confirmation;
    await prepare('image', { ...args, batch_confirmation: code }, exec).submit(() => {});
  }
  claim(workers[1], 1, 2);
  assert.throws(() => prepare('image', { output_count: 2, output_index: 1 }, workers[1]), /授权重试/);
});
