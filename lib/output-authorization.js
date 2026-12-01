import { randomBytes } from 'node:crypto';
import { createImageQueue } from './image-queue.js';

const batchWarning = '你正在尝试一次生成多份素材，这会消耗大量额度，请确保你理解了用户的需求，不要浪费用户的额度。如果你确定这就是用户想要的结果，请重试';

export const outputParameters = {
  output_count: { type: 'integer', minimum: 1, description: 'Number of separate outputs of this media kind the user requested. Ask the user first if uncertain.' },
  output_index: { type: 'integer', minimum: 1, description: 'One-based index of this output within output_count.' },
  batch_confirmation: { type: 'string', description: 'For multiple outputs, echo the code returned with the quota warning after checking the requested count.' }
};

export function createOutputAuthorization(ctx) {
  const sessions = new WeakMap();
  const queueJobs = new WeakMap();
  // Plugin-injected context and compaction are not new user requests.
  ctx.on?.('session/event', (session, event) => {
    if (event.type === 'user/message' && event.data?.source?.kind === 'user') {
      sessions.delete(session);
      queueJobs.delete(session);
    }
  });
  ctx.on?.('tools/result', (exec, result) => {
    const session = exec.agent?.session;
    if (exec.name !== 'mo_workbench_queue_next' || !session || result.isError) return;
    const { job, summary } = result.value || {};
    if (job && Number.isSafeInteger(job.order) && Number.isSafeInteger(summary?.total)) {
      queueJobs.set(session, { index: job.order + 1, count: summary.total, attempts: job.attempts });
    }
  });

  return function prepare(kind, args, exec) {
    const { output_count: count, output_index: index, batch_confirmation: confirmation } = args || {};
    if (!Number.isSafeInteger(count) || count < 1 || !Number.isSafeInteger(index) || index < 1 || index > count) {
      throw new Error('请填写用户授权的 output_count 和 1 至 output_count 之间的 output_index。数量不确定时必须先询问用户。');
    }
    const session = exec?.agent?.session;
    const job = kind === 'image' && queueJobs.get(session);
    if (job && job.attempts > 1) throw new Error('工作台重新领取了失败或超时的任务。请用户明确授权重试。');
    if (job && (job.count !== count || job.index !== index)) {
      throw new Error(`按已领取的工作台任务填写 output_count=${job.count}、output_index=${job.index}。`);
    }
    if (!session && count > 1) throw new Error('多份素材需要在同一个会话中确认数量。');
    let outputs = sessions.get(session);
    if (!outputs) {
      outputs = new Map();
      if (session) sessions.set(session, outputs);
    }
    let batch = outputs.get(kind);
    if (batch && batch.count !== count && batch.used.size) {
      throw new Error('本次请求的成品总数已锁定。需要改变数量时请询问用户。');
    }
    if (!batch || batch.count !== count) {
      batch = {
        count, used: new Set(), confirmation: count > 1 ? randomBytes(6).toString('hex') : undefined,
        queue: count > 1 && !job ? createImageQueue({ concurrency: 1, maxWaiting: count, taskLabel: '素材生成' }) : null
      };
      outputs.set(kind, batch);
    }
    if (count > 1 && confirmation !== batch.confirmation) {
      return { warning: { path: '', note: batchWarning, batch_confirmation: batch.confirmation } };
    }
    function checkRequest() {
      if ((session && sessions.get(session) !== outputs) || outputs.get(kind) !== batch
        || (job && queueJobs.get(session) !== job)) {
        throw new Error('素材请求已改变，请按当前用户需求重新核对数量。');
      }
    }
    return {
      async submit(work) {
        checkRequest();
        if (batch.used.has(index)) throw new Error('该序号已经尝试过。只有用户明确授权才能再次生成或编辑。');
        batch.used.add(index);
        if (!batch.queue) return work();
        const release = await batch.queue.acquire(exec?.signal);
        try {
          checkRequest();
          return await work();
        } finally {
          release();
        }
      }
    };
  };
}
