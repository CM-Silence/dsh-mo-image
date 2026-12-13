import { randomBytes } from 'node:crypto';
import { createImageQueue } from './image-queue.js';
import { isAbortError, isTimeoutError } from './retry.js';

const MAX_RETRIES = 3;
const exhausted = `该序号的 ${MAX_RETRIES} 次重试已用完，请报告失败原因并停止。`;
const batchWarning = '你正在尝试一次生成多份素材，这会消耗大量额度，请确保你理解了用户的需求，不要浪费用户的额度。如果你确定这就是用户想要的结果，请重试';

export const outputLimitDescription = `Read the latest settings.outputLimit before submitting. When true (the default), pass output_count and output_index for each new output. After a definite failure, adjust the inputs and retry up to ${MAX_RETRIES} times with the same provider, model, count, index and batch_confirmation. Never resubmit pending, successful, cancelled, resumable or uncertain requests. When the limit is off, omit the count, index and batch_confirmation.`;

function canRetry(error) {
  if (error?.resumable || isAbortError(error) || isTimeoutError(error)
    || ['cancelled', 'timeout', 'submission_unknown', 'save_failed'].includes(error?.code)) return false;
  // A terminal task failure is distinct from failing to poll, download or save an accepted job.
  return !error?.submissionState || error.submissionState === 'rejected'
    || (error.submissionState === 'accepted' && error.code === 'task_failed');
}

export const outputParameters = {
  output_count: { type: 'integer', minimum: 1, description: 'Required for new requests when settings.outputLimit is true. Count separate deliverables of this media kind authorized by the user, not subjects, references, or scenes within one output. For one output pass 1. Ask the user before calling if the total is unclear. Keep the count fixed for the batch. Omit when the limit is off or when resuming a job.' },
  output_index: { type: 'integer', minimum: 1, description: 'Required when settings.outputLimit is true. Use a distinct integer from 1 to output_count for each output. For one output pass 1. Omit when the limit is off or when resuming a job.' },
  batch_confirmation: { type: 'string', description: 'When settings.outputLimit is true and output_count exceeds 1, first call without this field. After checking the requested count, relay the code returned with the quota warning in the calls for that batch.' }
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

  return function prepare(kind, args, exec, limit = true) {
    const session = exec?.agent?.session;
    const job = kind === 'image' && queueJobs.get(session);
    if (job && job.attempts > 1) throw new Error('工作台重新领取了失败或超时的任务。请用户明确授权重试。');
    if (!limit) return { submit: (work) => work() };

    const { output_count: count, output_index: index, batch_confirmation: confirmation } = args || {};
    if (!Number.isSafeInteger(count) || count < 1 || !Number.isSafeInteger(index) || index < 1 || index > count) {
      throw new Error('请填写用户授权的 output_count 和 1 至 output_count 之间的 output_index。数量不确定时必须先询问用户。');
    }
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
    if (batch && batch.count !== count && batch.slots.size) {
      throw new Error('本次请求的成品总数已锁定。需要改变数量时请询问用户。');
    }
    if (!batch || batch.count !== count) {
      batch = {
        count, slots: new Map(), confirmation: count > 1 ? randomBytes(6).toString('hex') : undefined,
        queue: count > 1 && !job ? createImageQueue({ concurrency: 1, maxWaiting: count, taskLabel: '素材生成' }) : null
      };
      outputs.set(kind, batch);
    }
    if (count > 1 && confirmation !== batch.confirmation) {
      return { warning: { path: '', note: batchWarning, batch_confirmation: batch.confirmation } };
    }
    function isCurrent() {
      return (!session || sessions.get(session) === outputs) && outputs.get(kind) === batch
        && (!job || queueJobs.get(session) === job);
    }
    const requestChanged = '素材请求已改变，请按当前用户需求重新核对数量。';
    return {
      async submit(work, { provider, model } = {}) {
        if (!isCurrent()) throw new Error(requestChanged);
        const previous = batch.slots.get(index);
        if (previous?.state === 'pending') throw new Error('该序号的任务正在排队或进行中，请等待结果。');
        if (previous?.state === 'done') throw new Error('该序号已经尝试过并成功完成，不能重复生成或编辑。');
        if (previous?.state === 'blocked') throw new Error('该序号的任务已中断或可能已受理，不能重复提交。请先核实原任务。');
        if (previous?.remaining === 0) throw new Error(exhausted);
        if (previous?.model && (previous.providerId !== provider?.id || previous.model !== model)) {
          throw new Error('该序号已经尝试过其他模型。重试须沿用原提供商和模型，切换前请先询问用户。');
        }
        // Reserve before waiting for the batch queue, including on a retry.
        const remaining = previous ? previous.remaining - 1 : MAX_RETRIES;
        const slot = { state: 'pending', providerId: provider?.id, model, remaining };
        batch.slots.set(index, slot);
        let release;
        try {
          if (batch.queue) {
            release = await batch.queue.acquire(exec?.signal);
            if (!isCurrent()) throw new Error(requestChanged);
          }
          const result = await work();
          slot.state = 'done';
          return result;
        } catch (error) {
          const retryable = isCurrent() && !exec?.signal?.aborted && canRetry(error);
          slot.state = retryable ? 'failed' : 'blocked';
          if (retryable && session && error instanceof Error) {
            const hint = remaining ? `请根据错误调整输入，沿用原模型和序号，还可重试 ${remaining} 次。` : exhausted;
            // The same upstream error may be shared by multiple calls. Keep the hint local.
            throw Object.assign(new Error(error.message + '\n' + hint, { cause: error }), error, { name: error.name });
          }
          throw error;
        } finally {
          release?.();
        }
      }
    };
  };
}
