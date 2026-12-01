import assert from 'node:assert/strict';
import test from 'node:test';
import { createOutputAuthorization } from '../lib/output-authorization.js';

test('the confirmation is scoped to the request, quantity and media kind; each index is attempted once', async () => {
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
  await assert.rejects(second.submit(() => assert.fail()), /已经尝试/);
  event(session, { type: 'user/message', data: { source: { kind: 'user' } } });
  assert.ok(prepare('image', confirmed, exec).warning);
  await assert.rejects(second.submit(() => assert.fail()), /请求已改变/);
  await prepare('image', { output_count: 1, output_index: 1 }, exec).submit(() => {});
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
