import { RECOVERY_NOTICE } from './generation-protection.js';
import { constants, mkdirSync, existsSync, appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { writeFile, open, stat, rename, unlink, readFile } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { randomUUID, randomBytes, createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { pipeline } from 'node:stream/promises';
import {
  resolveAdapter, adapterSupportsKind, describeAdapter, selectedProtocolOf, fitSize, sizePolicyFor, sizeRuleFor, sizeSpecFor,
  parseSize, nearestAspect, nearestTier, sizeForAspect,
  qualityOptionsFor, isLikelyImageModel,
  readResponseBytes, looksLikeImage, sniffType,
  listProviderModelEntries, adapterManifest, localPresetManifest, providerPresetManifest,
  adapterCanListModels, listsOpenAiCompatibleModels, fieldsFor,
  analyzeComfyWorkflow, listComfyParams, paramDefaultsManifest, detectProtocolStart, probeProtocolPath, operationFieldsFor,
  AUTH_MODES
} from './adapters.js';
import {
  applySizeStitch, checkImageOutput, finalizeImage, finalizeImageAsync, saveImage, saveSidecar, sizeLabel, stitchSizePrompt
} from './image-service.js';
export { finalizeImage, finalizeImageAsync, stitchSizePrompt };
import { selectedPromptPreset, renderPresetPrompt, presetPromptGuide } from './prompt-presets.js';
import { CONFIG_STATE_MARKER, CONFIG_STATE_VARIABLE, configStateText, promptSectionText, resolvePromptProfile, settingsForModel, settingsPayload } from './prompt-profiles.js';
import { createSettingsMemory, settingsSnapshot, toolStepOf } from './settings-memory.js';
import { request, setNetworkLogger } from './net.js';
import { configWriteReason } from './config-guard.js';
import { installModelSetupGuard } from './model-setup.js';
import { localizedError, errorBody } from './localized-error.js';
import { createUpdateService } from './update-service.js';
import { createImageQueue } from './image-queue.js';
import { createCallRegistry, createJobJournal } from './image-jobs.js';
import {
  attachFailure, callImageApi, followTask,
  setImageExecutionLogger, stableStringify, TOTAL_BUDGET_MS
} from './image-execution.js';
import { taskPollTargets, taskSpecOf } from './output-profiles.js';
import { assertReferenceCount, outputPresetManifest } from './provider-operations.js';
import { imageSizeOf, joinEndpoint, resolveHttpUrl } from './adapter-kit.js';
export { callImageApi };
import {
  activeImageState, assertLocalRequest, canUseCredentials, capabilityManifest, createConfigStore, modelImageState,
  describeImageStatus as describeImageStatusBase, normalizeConfig,
  normalizeModelOptions, paramNoticeOf, publicConfig, readConfig, readConfigSync, rememberImageOutput, resolveProviderCredential,
  imageSettingsMismatch, resolveQuality, resolveSizeRequest, resolveToolQuality, saveConfigWithCredentials, validateProviderDraft
} from './config-store.js';
export {
  capabilityManifest, normalizeConfig, normalizeDefaults, normalizeModelOptions,
  paramNoticeOf, resolveSizeRequest, workflowParamsOf
} from './config-store.js';
import { assertComfyReferenceCount, WORKFLOW_REFERENCE_LIMIT } from './comfy-workflow.js';
import { STATUS_CONTRACT, adapterTakesReferenceUrl, canEditModel, comfyReferencePlan, editCapableModels, imageMaskInput, pickAutoEditModel } from './status.js';
import { detectQualityRule, detectFieldRule } from './model-rules.js';
import { createOutputAuthorization, outputLimitDescription, outputParameters } from './output-authorization.js';
import { autoModelFailure } from './auto-model-failure.js';
import { registerPrivateRoute, sendJson } from './web-route.js';
import { editorFor, installImageEditor } from './image-editor.js';
import { installImageContext } from './image-context.js';

const PLUGIN = 'dsh-mo-image';
function dshHome() {
  return process.env.DSH_HOME || path.join(os.homedir(), '.dsh');
}
function stateDir() {
  return path.join(dshHome(), 'mo-image');
}
function configFile() {
  return path.join(stateDir(), 'config.json');
}
function outputDir() {
  return path.join(stateDir(), 'out');
}
function hostLogFile() {
  return path.join(stateDir(), 'host.log');
}
/** 插件自己的版本号，用来和 GitHub 上的 Release 比。 */
function pluginVersion() {
  try {
    return String(JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version || '0.0.0');
  } catch (_error) {
    return '0.0.0';
  }
}
/** 配置快照本身不知道插件版本；状态服务在这一层把版本补上。 */
function describeImageStatus(store) {
  return describeImageStatusBase(store, pluginVersion());
}
const UPDATE_CHECK_TTL_MS = 12 * 60 * 60 * 1000;
const MAX_BODY = 8 * 1024 * 1024;
const MAX_REF_BYTES = 15 * 1024 * 1024;
const MAX_REF_TOTAL = 48 * 1024 * 1024;
const MAX_JSON_EDIT_TOTAL = 10 * 1024 * 1024;
const MAX_REF_COUNT = WORKFLOW_REFERENCE_LIMIT;
const MAX_REF_CONCURRENCY = 3;
const ALLOW_PRIVATE_REFS = String(process.env.MO_IMAGE_ALLOW_PRIVATE_REFS || '').trim() === '1';

function ensureDirs() { mkdirSync(outputDir(), { recursive: true }); }
function logHost(message) {
  try { appendFileSync(hostLogFile(), new Date().toISOString() + ' ' + message + '\n'); } catch (_error) { /* diagnostics */ }
}
function sessionCwd(ctx, exec) {
  const session = exec?.agent?.session;
  if (!session) return '';
  try {
    const current = ctx.get?.('sessionProjections')?.stateOf(session, 'workingDirectory');
    if (typeof current === 'string' && path.isAbsolute(current)) return current;
  } catch (_error) { /* Older hosts can still supply the session's starting directory. */ }
  const start = session.header?.cwd;
  return typeof start === 'string' && path.isAbsolute(start) ? start : '';
}
function generatedImageDir(cwd) {
  return cwd ? path.join(cwd, 'generated-images') : outputDir();
}

async function verifyImageOutput(cwd) {
  const dir = generatedImageDir(cwd);
  try {
    await checkImageOutput(dir);
  } catch (cause) {
    throw attachFailure(new Error('无法写入生图目录 ' + dir + '。请检查目录和写入权限。', { cause }), {
      code: 'output_unavailable', phase: 'prepare', submissionState: 'rejected'
    });
  }
}

/** 本地 Markdown 图片用绝对路径，宿主才能保留右键菜单所需的文件路径。 */
function markdownFilePath(file) {
  if (typeof file !== 'string' || !path.isAbsolute(file) || /^[\\/]{2}/u.test(file) || /[\u0000-\u001f\u007f]/u.test(file)) return '';
  const normalized = path.sep === '\\' ? file.replace(/\\/g, '/') : file;
  return normalized.split('/').map((segment, index) => (
    index === 0 && /^[a-z]:$/i.test(segment)
      ? segment
      : encodeURIComponent(segment).replace(/[()]/g, (char) => char === '(' ? '%28' : '%29')
  )).join('/');
}

function belongsToWorkspace(cwd, file) {
  if (!cwd || !path.isAbsolute(file)) return false;
  const relative = path.relative(cwd, file);
  return relative !== '' && relative !== '..' && !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative);
}
let previewKeyCache = null;
/** 预览 URL 用 HMAC 签名，图片本体留在项目目录，宿主只保存一把很小的 key。 */
function previewKey() {
  const file = path.join(stateDir(), 'preview.key');
  if (previewKeyCache && previewKeyCache.file === file) return previewKeyCache.key;
  ensureDirs();
  let key = null;
  try { key = readFileSync(file); } catch (_error) { key = null; }
  if (!key || key.length !== 32) {
    key = randomBytes(32);
    try {
      writeFileSync(file, key, { mode: 0o600, flag: 'wx' });
    } catch (error) {
      if (!error || error.code !== 'EEXIST') throw error;
      key = readFileSync(file);
    }
    if (!key || key.length !== 32) throw new Error('preview key is invalid');
  }
  previewKeyCache = { file: file, key: key };
  return key;
}
function signPreview(file) {
  const payload = Buffer.from(JSON.stringify({ p: file }), 'utf8').toString('base64url');
  const signature = createHmac('sha256', previewKey()).update(payload).digest('base64url');
  return payload + '.' + signature;
}
function resolvePreviewToken(token) {
  const parts = String(token || '').split('.');
  if (parts.length !== 2) return '';
  const payload = parts[0];
  try {
    const expected = createHmac('sha256', previewKey()).update(payload).digest();
    const actual = Buffer.from(parts[1], 'base64url');
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return '';
    const value = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return value && typeof value.p === 'string' && path.isAbsolute(value.p) ? value.p : '';
  } catch (_error) { return ''; }
}
async function readBody(req) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > MAX_BODY) throw localizedError(new Error('request body is too large'), 'request.bodyTooLarge');
    chunks.push(chunk);
  }
  const text = Buffer.concat(chunks).toString('utf8');
  try {
    return text ? JSON.parse(text) : {};
  } catch (error) {
    throw localizedError(error, 'request.invalidJson');
  }
}
function pickProvider(config, purpose, args) {
  const providers = config.providers || [];
  if (!providers.length) throw new Error('还没有配置生图模型。请先到 DSH 设置 → 生图模型 添加提供商、模型和 API Key。');
  // 提供商和模型只认用户在选择器里选中的那一组：工具参数里传什么都不认，
  // 避免对话模型在失败后绕过用户去别的提供商/模型上重试。
  const active = config.active || {};
  if (!active.providerId) throw new Error('还没有选择当前生图模型。请先到 DSH 设置 → 生图模型 选择当前模型。');
  const provider = providers.find((p) => p.id === active.providerId) || null;
  if (!provider) throw new Error('当前选中的生图提供商不存在，请到设置 → 生图模型重新选择。');
  // 严格只用用户选中的模型：不做「编辑时自动换 sunburst」这类回退，
  // 模型不支持对应能力时由 callImageApi 明确报「不支持」，而不是偷偷换一个。
  // 唯一例外是用户把选择器设为 Auto：此时由工具传进来的 model 决定，且必须在本提供商列表内。
  const activeModel = String(active.model || '').trim();
  if (!activeModel) throw new Error('还没有选择当前生图模型。请先到 DSH 设置 → 生图模型 选择当前模型。');
  const requestedProvider = String((args && args.provider) || '').trim();
  const requestedModel = String((args && args.model) || '').trim();
  // 模型由用户在设置里选定，工具参数只是可选的一致性核对。不让模型复述环境状态：
  // 它会把对话历史里的旧 id 再抄一遍，用户中途切换模型后必定白失败一轮。
  // 传了不一致的值仍然拒绝，防止对话模型自己换提供商/模型。
  if (requestedProvider && requestedProvider !== provider.id && requestedProvider !== provider.name) {
    throw imageSettingsMismatch('提供商由用户在设置里固定（当前：' + (provider.name || provider.id) + '），请求的是 ' + requestedProvider + '。沿用当前提供商');
  }
  let model;
  if (activeModel === 'auto') {
    const models = provider.models || [];
    if (requestedModel && models.length && !models.includes(requestedModel)) {
      throw imageSettingsMismatch('Auto 模式只能选当前提供商列表里的模型 ID');
    }
    if (purpose === 'edit') {
      // Auto 改图：只在能图生图的模型里选。没传 model 时自动取第一个，
      // 传了但不能图生图就报清楚可选项，不要把问题拖到适配器层。
      const choices = args?.editor ? models.filter(id => editorFor(provider, id)?.modes.includes(args.editor))
        : args?.mask === undefined ? models : models.filter(id => imageMaskInput(provider, id));
      if (args?.editor && (!choices.length || (requestedModel && !choices.includes(requestedModel)))) {
        throw imageSettingsMismatch('该模型未启用所需编辑器。请检查特殊输入与能力，勿直接生成。');
      }
      if (args?.mask !== undefined && (!choices.length || (requestedModel && !choices.includes(requestedModel)))) {
        throw imageSettingsMismatch('该模型未启用蒙版，请核对 maskModelIndexes。');
      }
      const picked = pickAutoEditModel(provider, choices, requestedModel);
      if (!picked.model) {
        if (picked.capable.length) {
          throw imageSettingsMismatch('Auto 模式下该模型不支持图生图：' + requestedModel + '。请核对 editModelIndexes');
        }
        throw new Error('Auto 模式下当前提供商没有支持图生图的模型，请到设置 → 生图模型换一个支持编辑的模型。');
      }
      model = picked.model;
    } else {
      if (!models.length) throw new Error('模型列表为空，请让用户先在设置里添加模型。');
      if (!requestedModel) throw imageSettingsMismatch('Auto 模式下要由你选一个模型：从 models 选择并通过 model 传入');
      model = requestedModel;
    }
  } else {
    if (requestedModel && requestedModel !== activeModel) {
      throw imageSettingsMismatch('当前选中的模型是 ' + activeModel + '（提供商 ' + (provider.name || provider.id) + '），请求的是 ' + requestedModel + '。模型只能由用户切换，固定时省略 model');
    }
    model = activeModel;
  }
  if (!(provider.models || []).includes(model)) {
    if (provider.models && provider.models.length) throw new Error('当前模型不在提供商的模型目录里，请到设置 → 生图模型补全。');
    throw new Error('当前提供商还没有模型 ID，请到设置 → 生图模型添加并选择模型。');
  }
  // 固定模型改图：提前说清楚，别等调用上游才报错。
  if (purpose === 'edit' && editCapableModels(provider, [model]).length === 0) {
    throw new Error('该模型不支持图生图：' + model + '。请到设置 → 生图模型换一个支持编辑的模型。');
  }
  // 协议/适配器解析交给 resolveAdapter()：不同模型族的请求形状由适配器描述符定义。
  // API Key 由 resolveProviderCredential() 在请求前从 DSH 凭据库解析，不在这里检查。
  if (!provider.baseUrl) throw new Error('生图提供商缺少 API 地址，请到设置 → 生图模型补全。');
  // 「未选择协议」不发请求：路径、字段名和响应解析全由协议决定，猜一个只会把请求发错
  // （以前是拿协议表的最后一条 openai-images 当默认值，而界面上写着「自动」）。
  if (!selectedProtocolOf(provider)) {
    throw localizedError(
      new Error('提供商 ' + (provider.name || provider.id) + ' 还没有选择 API 协议：请到设置 → 生图模型里选一条（或点「识别协议」）再试。'),
      'adapter.noProtocol',
      { provider: String(provider.name || provider.id || '') }
    );
  }
  return { provider, model };
}
function makeSignal(exec, timeoutMs) {
  const signals = [];
  if (exec && exec.signal) signals.push(exec.signal);
  if (typeof AbortSignal !== 'undefined' && AbortSignal.timeout) signals.push(AbortSignal.timeout(timeoutMs));
  if (!signals.length) return undefined;
  return signals.length > 1 && AbortSignal.any ? AbortSignal.any(signals) : signals[0];
}
/**
 * 生图任务的全局并发槽。
 *
 * 排队和参考图读取共用工具的取消预算。只在持有槽位时保留输入和输出图片。
 */
async function withUpstreamSlot(queue, signal, task) {
  if (!queue) return task();
  const release = await queue.acquire(signal);
  try {
    return await task();
  } finally {
    release();
  }
}

async function saveResult(result, provider, model, cwd, defaults, journal, notes = []) {
  try {
    const final = await finalizeImageAsync(result, { strict: defaults.strict === true }, logHost);
    const saved = await saveImage(final.bytes, sniffType(final.bytes), provider, model, sizeLabel(final.fitted), generatedImageDir(cwd));
    if (final.generated) saved.generated = final.generated;
    if (final.original) {
      const kept = await saveSidecar(final.original, sniffType(final.original), saved.file, logHost);
      if (kept) saved.original = kept;
    }
    const combinedNotes = [final.note, ...notes].filter(Boolean);
    if (result.recovered) saved.note = RECOVERY_NOTICE;
    else if (combinedNotes.length) saved.note = combinedNotes.join('；');
    if (result.jobId) {
      saved.jobId = result.jobId;
      await journal?.update(result.jobId, {
        status: 'saved', file: saved.file, size: saved.size, generated: saved.generated || '',
        original: saved.original || '', note: saved.note || ''
      }).catch((error) => logHost('job journal save update failed: ' + error.message));
    }
    return saved;
  } catch (error) {
    if (result.resumable && result.jobId) {
      error.message += '。可用 resume_job_id=' + result.jobId + ' 继续同一个任务。';
    }
    throw attachFailure(error, {
      code: 'save_failed', phase: 'save', submissionState: 'accepted',
      jobId: result.jobId, resumable: result.resumable === true
    });
  }
}
/**
 * 恢复一个已经提交过的异步任务：不重新提交，只沿任务日志里的
 * submission / taskId / pollTarget 继续轮询并下载。
 *
 * 只支持异步任务；同步任务没有可查询的远端状态，任务日志也不会为它们落盘。
 */
async function resumeImageJob(args, exec, store, snapshot, queue, journal, cwd, onPollRetry) {
  const jobId = String((args && args.resume_job_id) || '').trim();
  if (!jobId) throw new Error('resume_job_id 不能为空');
  const job = await journal.get(jobId);
  if (!job) {
    throw attachFailure(new Error('找不到可恢复的生图任务：' + jobId + '。任务日志只保留最近 7 天，或任务已被清理。'), {
      code: 'job_not_found', phase: 'resume'
    });
  }
  const config = snapshot || await readConfig(store);
  const defaults = (config && config.defaults) || {};

  // 已经保存过、文件还在：直接返回原结果，不再打上游。
  const savedFile = job.status === 'saved' && job.file ? await stat(job.file).catch(() => null) : null;
  if (savedFile?.isFile()) {
    return {
      file: job.file, filename: path.basename(job.file), provider: job.providerName || job.providerId,
      model: job.model, size: job.size, bytes: savedFile.size, contentType: '',
      generated: job.generated || '', original: job.original || '', note: job.note || '', jobId: job.id
    };
  }
  if (job.status === 'submitting') {
    throw attachFailure(new Error('任务提交途中中断，受理状态未知。请先在供应商侧核实任务或账单。'), {
      code: 'submission_unknown', phase: 'resume', submissionState: 'unknown', jobId
    });
  }
  if (job.status === 'failed' || job.status === 'rejected') {
    throw attachFailure(new Error(job.failure || '上游已结束任务，无法继续查询。'), {
      code: 'job_not_resumable', phase: 'resume', jobId
    });
  }

  const provider = config.providers.find((item) => item.id === job.providerId);
  if (!provider) {
    throw attachFailure(new Error('恢复任务所属的提供商已不存在：' + job.providerId + '。请恢复提供商配置后再试。'), {
      code: 'job_provider_missing', phase: 'resume', jobId
    });
  }
  const adapter = resolveAdapter(provider, job.model);
  const kind = job.kind === 'edit' ? 'edit' : 'generate';
  const originOf = (value) => {
    const url = resolveHttpUrl(value);
    return url ? new URL(url).origin : '';
  };
  const route = adapter.routes?.[kind];
  const currentTarget = route ? joinEndpoint(provider.baseUrl, route) : provider.baseUrl;
  if (adapter.id !== job.adapterId || (job.providerOrigin && job.providerOrigin !== originOf(currentTarget))
      || (job.baseOrigin && job.baseOrigin !== originOf(provider.baseUrl))) {
    throw attachFailure(new Error('任务的提供商协议或目标地址已改变。请恢复原配置后继续该任务。'), {
      code: 'job_provider_changed', phase: 'resume', jobId
    });
  }
  const spec = job.taskSpec || taskSpecOf(adapter);
  const submitUrl = job.submitUrl || provider.baseUrl;
  const targets = job.pollTargets?.length ? job.pollTargets : job.pollTarget ? [job.pollTarget]
    : spec ? taskPollTargets(spec, provider, job.submission, job.taskId, submitUrl) : [];
  if (!spec || !targets.length) {
    throw attachFailure(new Error('任务日志缺少可继续查询的状态地址。'), {
      code: 'job_not_resumable', phase: 'resume', jobId
    });
  }
  let resolved;
  try {
    resolved = await resolveProviderCredential(store, provider);
  } catch (error) {
    error.message += '。更新鉴权后可用 resume_job_id=' + jobId + ' 继续该任务。';
    throw attachFailure(error, { phase: 'resume', jobId, resumable: true, submissionState: 'accepted' });
  }
  const signal = makeSignal(exec, 360000);
  return withUpstreamSlot(queue, signal, async () => {
    const result = await followTask(kind, {
        ...adapter, generationProtection: defaults.generationProtection !== false, operationOrigin: originOf(job.submitUrl || currentTarget),
        pollNotFoundPending: job.pollNotFoundPending ?? adapter.pollNotFoundPending,
        waitForTaskSuccess: job.waitForTaskSuccess ?? adapter.waitForTaskSuccess,
        pollOrigins: job.pollOrigins ?? adapter.pollOrigins,
        resultAuthOrigins: job.resultAuthOrigins ?? adapter.resultAuthOrigins,
        pollHeaders: job.pollHeaders ?? adapter.pollHeaders
      },
      resolved, job.submission || {}, submitUrl, { spec, taskId: job.taskId, pollTargets: targets },
      job.fitted, job.model, signal, Date.now() + TOTAL_BUDGET_MS, { journal, onPollRetry, resume: { id: jobId }, note: job.note }
    );
    return saveResult(result, resolved, job.model, cwd, { strict: job.strict ?? defaults.strict }, journal);
  });
}
/** 只保留有值的 params；别的形状一律当没传。 */
function readParamsArg(args) {
  const raw = args && args.params;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const out = {};
  for (const [key, value] of Object.entries(raw)) {
    if (value === undefined || value === null) continue;
    out[key] = value;
  }
  return Object.keys(out).length ? out : null;
}

function imageSizePlan(provider, model, defaults, args, adapter) {
  const requested = resolveSizeRequest(provider, model, defaults, args, adapter);
  const fitted = fitSize(provider, { kind: requested.control, text: requested.arg }, model, adapter);
  fitted.aspect = requested.aspect || fitted.aspect;
  fitted.stitch = requested.stitch === true;
  if (requested.tier && !fitted.tier) fitted.tier = requested.tier;
  if (fitted.rejected) {
    if (defaults.auto !== false && args?.size) throw imageSettingsMismatch(fitted.reason);
    throw new Error(fitted.reason);
  }
  // A ratio or tier needs nominal dimensions for encoding, but it has no exact pixel target.
  const explicit = defaults.auto === false
    ? (requested.control === 'aspect' ? '' : requested.arg)
    : args?.size;
  fitted.requested = parseSize(explicit);
  return { requested, fitted };
}

async function generate(args, exec, store, picked, defaults, queue, journal, cwd, onPollRetry) {
  const preset = selectedPromptPreset(defaults);
  const prompt = preset ? renderPresetPrompt(preset, args.prompt) : String(args.prompt || '').trim();
  if (preset && !prompt) throw new Error('当前预设包含 {prompt}，请在 prompt 中传入要填充的内容。');
  if (!prompt) throw new Error('prompt 不能为空：先按当前模型的提示词公式写好完整提示词。');
  const negativePrompt = preset ? '' : String(args.negative_prompt || '').trim();
  const model = picked.model;
  const provider = await resolveProviderCredential(store, picked.provider);
  const adapter = resolveAdapter(provider, model);
  const profile = resolvePromptProfile(model, adapter);
  const quality = resolveToolQuality(provider, model, defaults, args, adapter);
  const { requested, fitted } = imageSizePlan(provider, model, defaults, args, adapter);
  logHost('generate adapter=' + describeAdapter(adapter) + ' model=' + model + ' promptProfile=' + profile.id + ' quality=' + (quality || 'none') + ' size=' + sizeLabel(fitted) + (fitted.adjusted ? '（' + fitted.reason + '）' : ''));
  const signal = makeSignal(exec, 360000);
  const extraParams = readParamsArg(args);
  // 只在真的用不上时才提：有暴露行的模型（A1111 / 通用路径的参数表）不该被说成「不支持」。
  const paramNotice = paramNoticeOf(provider, model, adapter, extraParams ? Object.keys(extraParams) : []);
  const stitched = preset ? { prompt } : applySizeStitch(prompt, fitted, adapter, provider, model);
  return withUpstreamSlot(queue, signal, async () => {
    await verifyImageOutput(cwd);
    const result = await callImageApi('generate', adapter, provider, {
      model, prompt: stitched.prompt, negativePrompt: negativePrompt || undefined,
      fitted, quality, params: extraParams
    }, signal, { journal, onPollRetry, generationProtection: defaults.generationProtection !== false, strict: defaults.strict === true });
    const saved = await saveResult(result, provider, model, cwd, defaults, journal, [
      stitched.note, requested.note, fitted.reason && '尺寸 ' + fitted.reason, paramNotice
    ]);
    if (result.detectedOutput) await rememberImageOutput(store, picked.provider, model, 'generate', result.detectedOutput);
    return saved;
  });
}
const IMAGE_MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif' };
function isPrivateIpv4(address) {
  const parts = String(address).split('.').map(Number);
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return true;
  const [a, b] = parts;
  return a === 0 || a === 10 || a === 127
    || (a === 100 && b >= 64 && b <= 127)
    || (a === 169 && b === 254)
    || (a === 172 && b >= 16 && b <= 31)
    || (a === 192 && b === 168)
    || (a === 198 && (b === 18 || b === 19))
    || a >= 224;
}
function isPrivateAddress(address) {
  const ip = String(address || '').trim().toLowerCase();
  if (!ip) return true;
  if (isIP(ip) === 4) return isPrivateIpv4(ip);
  if (isIP(ip) !== 6) return true;
  if (ip === '::' || ip === '::1') return true;
  if (/^f[cd][0-9a-f]{2}:/.test(ip)) return true;          // fc00::/7
  if (/^fe[89ab][0-9a-f]:/.test(ip)) return true;          // fe80::/10
  if (/^ff[0-9a-f]{2}:/.test(ip)) return true;             // multicast
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(ip);
  if (mapped) return isPrivateIpv4(mapped[1]);
  if (ip.startsWith('::ffff:')) return true;               // 十六进制写法的 IPv4-mapped，保守拒绝
  return false;
}
async function assertReferenceUrl(raw) {
  if (ALLOW_PRIVATE_REFS) return;
  let parsed;
  try { parsed = new URL(raw); } catch (_error) { throw new Error('参考图 URL 无效：' + raw); }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') throw new Error('参考图只支持 http/https URL：' + raw);
  const host = parsed.hostname.replace(/^\[|\]$/g, '');
  if (!host || host === 'localhost' || host.endsWith('.localhost')) {
    throw new Error('参考图 URL 不能指向本机地址：' + raw + '（如确需使用，请设置 MO_IMAGE_ALLOW_PRIVATE_REFS=1）');
  }
  let addresses;
  if (isIP(host)) {
    addresses = [host];
  } else {
    try {
      addresses = (await lookup(host, { all: true, verbatim: true })).map((item) => item.address);
    } catch (_error) {
      throw new Error('无法解析参考图域名：' + host);
    }
  }
  if (addresses.some(isPrivateAddress)) {
    throw new Error('参考图 URL 不能指向内网地址：' + host + '（如确需使用，请设置 MO_IMAGE_ALLOW_PRIVATE_REFS=1）');
  }
}
/** 手动跟重定向，每一跳都重新做内网检查。 */
async function fetchReferenceResponse(raw, signal) {
  let current = raw;
  for (let hop = 0; hop < 5; hop++) {
    await assertReferenceUrl(current);
    const response = await request(current, { signal: signal, redirect: 'manual' });
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get('location');
      try { await response.body?.cancel(); } catch (_error) { /* ignore */ }
      if (!location) throw new Error('参考图重定向缺少 Location');
      current = new URL(location, current).href;
      continue;
    }
    return response;
  }
  throw new Error('参考图重定向次数过多');
}

function localReferenceFile(raw) {
  const literal = path.resolve(raw);
  if (existsSync(literal)) return literal;
  if (path.isAbsolute(raw) && raw.includes('%')) {
    try {
      const decoded = path.normalize(decodeURIComponent(raw));
      if (markdownFilePath(decoded) === raw && existsSync(decoded)) return decoded;
    } catch (_error) { /* Keep the usual missing-file error for invalid escapes. */ }
  }
  throw new Error('找不到参考图：' + raw);
}

async function readReference(src, signal, index, remoteOnly) {
  const raw = String(src || '').trim();
  if (!raw) throw new Error('第 ' + (index + 1) + ' 张参考图为空');
  if (/^https?:\/\//i.test(raw)) {
    if (remoteOnly) {
      await assertReferenceUrl(raw);
      const url = resolveHttpUrl(raw);
      if (url) return { url, filename: 'ref-' + (index + 1) };
      throw new Error('参考图 URL 无效');
    }
    const response = await fetchReferenceResponse(raw, signal);
    if (!response.ok) {
      try { await response.body?.cancel(); } catch (_error) { /* already closed */ }
      throw new Error('下载参考图失败（第 ' + (index + 1) + ' 张）：HTTP ' + response.status);
    }
    let buffer;
    try {
      buffer = await readResponseBytes(response, MAX_REF_BYTES);
    } catch (error) {
      throw new Error('下载参考图失败（第 ' + (index + 1) + ' 张）：' + String(error && error.message ? error.message : error));
    }
    if (!looksLikeImage(buffer)) throw new Error('参考图不是有效图片（第 ' + (index + 1) + ' 张）：' + raw);
    return { buffer, contentType: sniffType(buffer), filename: 'ref-' + (index + 1) + (/\.(png|jpe?g|webp|gif)$/i.exec(raw) || ['.png'])[0] };
  }
  if (remoteOnly) throw new Error('该模型要求参考图使用可访问的 HTTP(S) URL');
  const file = localReferenceFile(raw);
  const ext = path.extname(file).toLowerCase();
  const info = await stat(file);
  if (!info.isFile()) throw new Error('参考图不是文件：' + raw);
  if (!IMAGE_MIME[ext]) throw new Error('参考图只支持 png / jpg / jpeg / webp / gif：' + raw);
  const local = await open(file, 'r');
  let buffer;
  try {
    const { size } = await local.stat();
    if (size > MAX_REF_BYTES) throw new Error('参考图超过 15MB：' + raw);
    buffer = Buffer.allocUnsafe(size + 1);
    let offset = 0;
    while (offset < buffer.length) {
      signal?.throwIfAborted();
      const { bytesRead } = await local.read(buffer, offset, buffer.length - offset, offset);
      if (!bytesRead) break;
      offset += bytesRead;
    }
    if (offset !== size) throw new Error('参考图读取期间发生变化：' + raw);
    buffer = buffer.subarray(0, size);
  } finally {
    await local.close();
  }
  if (!looksLikeImage(buffer)) throw new Error('参考图不是有效图片：' + raw);
  return { buffer, contentType: sniffType(buffer), filename: path.basename(file) };
}
export function referenceLimitFor(adapter) {
  return adapter && adapter.transport && adapter.transport.edit === 'multipart' ? MAX_REF_TOTAL : MAX_JSON_EDIT_TOTAL;
}

/** 有界并发读取参考图；结果按输入顺序返回。 */
export async function readReferences(sources, signal, totalLimit = MAX_REF_TOTAL, concurrency = MAX_REF_CONCURRENCY, remoteOnly = false) {
  const list = Array.isArray(sources) ? sources : [];
  const images = new Array(list.length);
  let totalBytes = 0;
  let failure = null;
  let nextIndex = 0;
  const controller = new AbortController();
  const activeSignal = signal ? AbortSignal.any([signal, controller.signal]) : controller.signal;
  const worker = async () => {
    while (!failure) {
      const index = nextIndex++;
      if (index >= list.length) return;
      try {
        const image = await readReference(list[index], activeSignal, index, remoteOnly);
        if (failure) return;
        totalBytes += image.buffer?.length || 0;
        if (totalBytes > totalLimit) throw new Error('参考图总大小超过 ' + Math.round(totalLimit / 1024 / 1024) + 'MB，请减少图片数量或压缩后再试。');
        images[index] = image;
      } catch (error) {
        if (!failure) {
          failure = error;
          controller.abort(error);
        }
      }
    }
  };
  const workers = Math.max(1, Math.min(concurrency || 1, list.length));
  await Promise.all(Array.from({ length: workers }, worker));
  if (failure) throw failure;
  return images;
}

async function edit(args, exec, store, picked, defaults, queue, journal, cwd, onPollRetry, prepared) {
  const preset = selectedPromptPreset(defaults);
  const prompt = preset ? renderPresetPrompt(preset, args.prompt) : String(args.prompt || '').trim();
  if (preset && !prompt) throw new Error('当前预设包含 {prompt}，请在 prompt 中传入要填充的内容。');
  if (!prompt) throw new Error('prompt 不能为空：图片编辑需要写清保留什么、只改什么。');
  const negativePrompt = preset ? '' : String(args.negative_prompt || '').trim();
  const sources = Array.isArray(args.images) ? args.images.filter((item) => String(item || '').trim()) : [];
  if (!sources.length) throw new Error('图片编辑至少需要 1 张参考图。');
  if (sources.length > MAX_REF_COUNT) throw new Error('参考图最多 ' + MAX_REF_COUNT + ' 张，当前 ' + sources.length + ' 张。');
  const model = picked.model;
  const provider = await resolveProviderCredential(store, picked.provider);
  const adapter = resolveAdapter(provider, model);
  const masked = args.mask !== undefined || !!exec.editorRegion;
  const maskInput = masked && imageMaskInput(provider, model, adapter, !!exec.editorRegion);
  if (masked && !maskInput) throw imageSettingsMismatch('该模型未启用蒙版或编辑接口不支持蒙版。');
  const region = exec.editorRegion || (masked && { mask: args.mask, format: maskInput.format });
  if (region && (sources.length !== 1 || typeof region.mask !== 'string' || !region.mask.trim()
      || region.format !== maskInput.format || (exec.editorRegion && args.mask !== undefined))) {
    throw imageSettingsMismatch('蒙版编辑需要一张原图和一张同尺寸的 PNG 蒙版。');
  }
  if (region && adapter.id === 'comfyui') sources.push(region.mask);
  assertReferenceCount(adapter.operations?.edit, sources.length);
  if (adapter.id === 'comfyui') {
    assertComfyReferenceCount(sources.length, comfyReferencePlan(provider.modelOptions?.[model])?.count || 1);
  }
  const profile = resolvePromptProfile(model, adapter);
  const quality = resolveToolQuality(provider, model, defaults, args, adapter);
  const { requested, fitted } = imageSizePlan(provider, model, defaults, args, adapter);
  const signal = makeSignal(exec, 360000);
  const totalLimit = referenceLimitFor(adapter);
  logHost('edit adapter=' + describeAdapter(adapter) + ' model=' + model + ' promptProfile=' + profile.id + ' quality=' + (quality || 'none') + ' size=' + sizeLabel(fitted) + ' refs=' + sources.length);
  const extraParams = readParamsArg(args);
  const paramNotice = paramNoticeOf(provider, model, adapter, extraParams ? Object.keys(extraParams) : []);
  const stitched = preset ? { prompt } : applySizeStitch(prompt, fitted, adapter, provider, model);
  return withUpstreamSlot(queue, signal, async () => {
    await verifyImageOutput(cwd);
    const reference = operationFieldsFor(adapter, provider, model, 'edit').image;
    const usesUrl = adapterTakesReferenceUrl(adapter, reference);
    const extra = region && adapter.id !== 'comfyui';
    if (region && ((usesUrl && !/^https?:\/\//i.test(sources[0])) || (maskInput.as === 'url' && !/^https?:\/\//i.test(region.mask)))) {
      throw imageSettingsMismatch('当前图片或蒙版字段需要可访问的 HTTP(S) URL。');
    }
    // Even URL fields must pass the same image and dimension checks before
    // handing the original address to the edit API.
    if (prepared && prepared.reduce((sum, file) => sum + file.buffer.length, 0) > totalLimit) {
      throw attachFailure(new Error('原图和蒙版超过接口大小限制，请缩小图片。'), { submissionState: 'rejected' });
    }
    const images = prepared || await readReferences(extra ? [...sources, region.mask] : sources, signal, totalLimit, MAX_REF_CONCURRENCY, usesUrl && !region);
    const maskImage = extra ? images.pop() : undefined;
    if (region) {
      const mask = maskImage || images[1];
      const size = imageSizeOf(images[0]?.buffer);
      const area = imageSizeOf(mask?.buffer);
      if (!size || !area || mask.contentType !== 'image/png' || size.width !== area.width || size.height !== area.height
        || region.format === 'alpha' && mask.buffer.length >= 4 * 1024 * 1024) {
        throw Object.assign(new Error('蒙版需为与原图同尺寸的 PNG，透明通道蒙版须小于 4 MiB。'), { code: 'badMask' });
      }
      if (usesUrl) images[0].url = resolveHttpUrl(sources[0]);
      if (maskInput.as === 'url') mask.url = resolveHttpUrl(region.mask);
    }
    const result = await callImageApi('edit', adapter, provider, {
      model: model, prompt: stitched.prompt, negativePrompt: negativePrompt || undefined,
      fitted: fitted, quality: quality, images: images, params: extraParams, ...(maskImage && { maskImage, maskInput }),
      ...(prepared && { editorReferences: true })
    }, signal, { journal, onPollRetry, generationProtection: defaults.generationProtection !== false, strict: defaults.strict === true });
    const saved = await saveResult(result, provider, model, cwd, defaults, journal, [
      stitched.note, requested.note, fitted.reason && '尺寸 ' + fitted.reason, paramNotice
    ]);
    if (result.detectedOutput) await rememberImageOutput(store, picked.provider, model, 'edit', result.detectedOutput);
    return saved;
  });
}

function supportsImageRequest(provider, candidate, kind, images, mask) {
  const adapter = resolveAdapter(provider, candidate);
  if (kind === 'generate') return adapterSupportsKind(adapter, kind);
  if (!canEditModel(provider, candidate, adapter) || !Array.isArray(images)) return false;
  if (mask !== undefined) {
    const input = imageMaskInput(provider, candidate, adapter);
    if (!input || images.length !== 1 || (input.as === 'url' && !/^https?:\/\//i.test(mask))) return false;
  }
  assertReferenceCount(adapter.operations?.edit, images.length);
  if (adapter.id === 'comfyui') {
    assertComfyReferenceCount(images.length + Number(mask !== undefined), comfyReferencePlan(provider.modelOptions?.[candidate])?.count || 1);
  }
  const field = operationFieldsFor(adapter, provider, candidate, 'edit').image;
  return !adapterTakesReferenceUrl(adapter, field) || images.every((source) => /^https?:\/\//i.test(String(source).trim()));
}


const TOOL_SKILLS = ['mo-image-generation', 'mo-image-editing'];

// Only include public preset data. Never read credentials or the user's settings.
function modelSetupCatalog() {
  const label = item => item.name || item.labelZh || item.label;
  const lines = ['## 本版本的提供商预设', '',
    '这是生图设置页的内置清单。每行依次列出提供商名称、获取 API Key 的入口、API 地址、模型 ID 示例或添加方式。未收录的平台按自定义接入。', ''];
  for (const item of providerPresetManifest()) {
    lines.push('- ' + [label(item), item.website, item.baseUrl || item.baseUrlPlaceholder,
      item.models[0] || (item.supportsModels || item.modelsPath ? '获取可用模型' : '添加模型')].join(' | '));
  }
  lines.push('', '本地模型可选「' + localPresetManifest().map(label).join('」「') + '」。');
  return lines.join('\n');
}

/** 只解析 SKILL.md 顶部那几个简单字段，不引入 YAML 依赖。 */
function parseSkillMarkdown(raw) {
  const text = String(raw || '');
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(text);
  if (!match) return { meta: {}, body: text };
  const meta = {};
  for (const line of match[1].split(/\r?\n/)) {
    const hit = /^([A-Za-z][A-Za-z0-9_-]*):\s*(.*)$/.exec(line);
    if (!hit) continue;
    let value = hit[2].trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    meta[hit[1]] = value;
  }
  return { meta, body: text.slice(match[0].length) };
}

const settingsViews = new WeakMap();

function imageCandidatePayload(state, model, canEdit) {
  const detail = modelImageState(state.provider, model, state.defaults, canEdit);
  return { ...settingsPayload(detail, { includeParamDetails: true }), ...editorSettings(detail) };
}

function editorSettings(state) {
  const modes = state?.canEdit && state.model !== 'auto' && editorFor(state.provider, state.model)?.modes;
  return modes ? { editors: modes } : {};
}

function settingsView(state, fallbackDefaults) {
  if (!state) return settingsSnapshot(settingsPayload({ defaults: fallbackDefaults }));
  const cached = settingsViews.get(state);
  if (cached) return cached;
  const payload = { ...settingsPayload(state), ...editorSettings(state) };
  if (state.referenceWorkflows?.length) {
    payload.referenceRevision = createHash('sha256').update(stableStringify(state.referenceWorkflows)).digest('hex').slice(0, 16);
  }
  if (state.model === 'auto') {
    const editable = new Set(state.editModels);
    const candidates = state.models.map((model) => {
      // Reference slots have their own revision for the edit tool.
      const { referenceImages, ...settings } = imageCandidatePayload(state, model, editable.has(model));
      return settings;
    });
    const maskIndexes = candidates.flatMap((settings, index) => settings.maskFormat ? [index] : []);
    if (maskIndexes.length) payload.maskModelIndexes = maskIndexes;
    const editors = [...new Set(candidates.flatMap(item => item.editors || []))];
    if (editors.length) payload.editors = editors;
    payload.candidateRevision = createHash('sha256').update(stableStringify(candidates)).digest('hex').slice(0, 16);
  }
  const view = settingsSnapshot(payload);
  settingsViews.set(state, view);
  return view;
}

function imageSettingsAvailable(tools, context) {
  const name = 'mo_image_settings';
  const scope = context?.scope ?? context?.agent;
  if (typeof tools.getRegistration !== 'function') {
    return typeof tools.get !== 'function' || !!tools.get(name, scope, toolStepOf(context));
  }
  // PTC 只声明 run_code，程序内可用的工具仍受当前作用域的注册限制。
  const entries = context?.toolStep?.declarations;
  if (entries && !entries.some(tool => tool.name === name || tool.name === 'run_code')) return false;
  return !!tools.getRegistration(name, scope);
}

/** 把当前模型对应的提示词方言注入系统提示词；模型切换后下一次组装自动更新。 */
function installPromptRecipe(ctx, store, settingsMemory, settingsRegistered, isSetup) {
  const stateText = (context, state) => {
    const session = context?.agent?.session;
    const status = settingsMemory.state(session, settingsView(state).signature);
    if (status !== 'unread') return configStateText(status);
    const available = settingsRegistered && imageSettingsAvailable(ctx.tools, context);
    return configStateText(status, available);
  };
  const register = (target) => {
    if (!target.systemPrompt || typeof target.systemPrompt.section !== 'function') return;
    // 配置状态按会话算：本会话读过、之后配置没变，模型就直接生图，不必再读一遍。
    // 先登记变量，再写占位符：占位符进了提示词、变量却没登记上，整段组装会报错。
    let marker = '';
    if (typeof target.systemPrompt.variable === 'function') {
      try {
        target.effect(() => target.systemPrompt.variable(CONFIG_STATE_VARIABLE, (context) => {
          if (isSetup(context?.agent)) return '';
          try {
            return stateText(context, activeImageState(store));
          } catch (error) {
            logHost('config state marker error: ' + String(error && error.message ? error.message : error));
            return configStateText('unread', settingsRegistered);
          }
        }), 'mo-image: config state');
        marker = CONFIG_STATE_MARKER;
      } catch (error) { logHost('config state marker register error: ' + String(error && error.message ? error.message : error)); }
    }
    // 老宿主没有变量机制就当场算：section 的 text 拿到本次组装的上下文，一样按会话算。
    const sectionText = (context) => {
      if (isSetup(context?.agent)) return '';
      const state = activeImageState(store);
      if (!state) return '';
      const value = marker || stateText(context, state);
      return promptSectionText(state, value, settingsView(state).payload?.editors);
    };
    target.effect(() => target.systemPrompt.section({
      name: 'mo-image:prompt-recipe',
      order: 2950,
      text: (context) => {
        try {
          return sectionText(context);
        } catch (error) {
          logHost('prompt recipe error: ' + String(error && error.message ? error.message : error));
          return '';
        }
      }
    }), 'mo-image: prompt recipe');
    logHost('prompt recipe registered (mo-image:prompt-recipe)');
  };
  try {
    if (typeof ctx.inject === 'function') ctx.inject(['systemPrompt'], register);
    else register(ctx);
  } catch (error) { logHost('prompt recipe install error: ' + String(error && error.message ? error.message : error)); }
}

/** 注册生图、改图和配置指导技能。 */
function installBundledSkills(ctx, imageToolRegistered) {
  const register = (target) => {
    if (!target.skills || typeof target.skills.register !== 'function') return;
    // 设置页入口独立于生图工具，和旧插件共存时也需要配置技能。
    for (const name of ['mo-model-setup', ...(imageToolRegistered ? TOOL_SKILLS : [])]) {
      try {
        const file = fileURLToPath(new URL(`../skills/${name}/SKILL.md`, import.meta.url));
        const parsed = parseSkillMarkdown(readFileSync(file, 'utf8'));
        target.effect(() => target.skills.register({
          name,
          description: parsed.meta.description,
          whenToUse: parsed.meta.whenToUse,
          source: 'runtime',
          content: name === 'mo-model-setup' ? parsed.body + '\n' + modelSetupCatalog() : parsed.body,
          resourceBase: name === 'mo-model-setup'
            ? { kind: 'opaque', description: '设置项和完整预设已在下文，无需读取任何文件。' }
            : { kind: 'directory', path: path.dirname(file) }
        }), 'mo-image: skill ' + name);
        logHost('skill registered: ' + name);
      } catch (error) { logHost('skill register error ' + name + ': ' + String(error && error.message ? error.message : error)); }
    }
  };
  try {
    if (typeof ctx.inject === 'function') ctx.inject(['skills'], register);
    else register(ctx);
  } catch (error) { logHost('skill install error: ' + String(error && error.message ? error.message : error)); }
}

export const name = PLUGIN;
export const inject = ['webServer', 'tools'];

/* ------------------------------------------------- 模型规则下发（尺寸 / 质量） */

/*
 * 规则表（lib/model-rules.js）只有宿主能读到，浏览器 bundle 拿不到；这两个函数把
 * 命中的规则压成 `modelOptions[model].size` / `.quality` 的形状，客户端能直接塞进
 * 表单（「自动检测」按钮），也能原样存回配置当覆盖。
 */

/** 尺寸规则 → `{ mode, field, separator, second, domain }`（规则点名时多带 control）。 */
function publicSizeRule(rule) {
  const size = (rule && rule.size) || {};
  const mode = typeof size.mode === 'string' ? size.mode.trim() : '';
  const field = typeof size.field === 'string' ? size.field.trim() : '';
  const declared = typeof size.separator === 'string' ? size.separator.trim() : '';
  // 尺寸串线上默认用 x 分隔（encodeSize 也是这么兜的）；宽高/比例/档位形态没有分隔符可言。
  const separator = declared || (mode === 'wh-string' ? 'x' : '');
  const value = {
    mode: mode,
    field: field,
    separator: separator,
    second: size.second && typeof size.second === 'object' ? size.second : null,
    domain: rule && rule.domain && typeof rule.domain === 'object' ? rule.domain : {}
  };
  // 面板给哪种控件默认由 mode + domain 推导；规则显式点名的才带出来（向量模型是"面板给比例、线上发像素"）。
  if (typeof size.control === 'string' && size.control) value.control = size.control;
  return value;
}

/** 质量规则 → `{ field, options, default, map }`；没命中就是 null（= 不发质量字段）。 */
function publicQualityRule(rule) {
  const quality = (rule && rule.quality) || {};
  const field = typeof quality.field === 'string' ? quality.field.trim() : '';
  const options = Array.isArray(quality.options) ? quality.options.map((item) => String(item)) : [];
  const fallback = typeof quality.default === 'string' ? quality.default : (options[0] || '');
  return {
    field: field,
    options: options,
    default: fallback,
    map: quality.map && typeof quality.map === 'object' ? quality.map : null
  };
}

/**
 * 字段模板的「会怎么发」快照：三层合并后的结果（用户覆盖 > 模型规则 > 预设）。
 * 面板拿它做只读摘要、一键配置拿它做写入来源；`null` 表示这个逻辑字段不发。
 *
 * 为什么在这里合而不是在客户端：规则表与预设都在宿主里，客户端只拿到结果。
 * 认不出模板就当没有（形状不对的模板在保存时也会被丢一次，不必在这里炸路由）。
 */
function publicFieldsOf(provider, model, adapter) {
  let fields = null;
  try { fields = fieldsFor(adapter, provider, model); } catch (_error) { fields = null; }
  if (!fields || typeof fields !== 'object') return null;
  const out = {};
  for (const [name, spec] of Object.entries(fields)) {
    if (spec === null || spec === false) { out[name] = null; continue; }
    if (spec && typeof spec === 'object' && !Array.isArray(spec)) out[name] = spec;
  }
  return out;
}

/**
 * 一条模型的规则快照：{ rule: { size, quality }, fields, matched }。
 *
 * 尺寸、质量和字段独立匹配。只有默认兜底时，保留协议默认值并允许手动设置。
 */
function ruleSnapshot(provider, model) {
  const baseUrl = provider && provider.baseUrl;
  const unmatched = { rule: { size: null, quality: null }, fields: null, matched: false };
  let adapter;
  try { adapter = resolveAdapter(provider, model); } catch (_error) { return unmatched; }
  const directionUsesProtocol = ['generate', 'edit'].some((kind) => (
    adapter.endpoints?.[kind] && adapter.operations?.[kind]?.input !== 'explicit'
  ));
  // Declarative inputs already carry their own wire mappings. Generic rules must not replace them.
  if (adapter.id === 'custom' && !directionUsesProtocol) return unmatched;
  const sizeRule = sizeRuleFor(provider, model, adapter);
  const qualityRule = detectQualityRule(model, baseUrl, adapter.id);
  const sizeSpecific = Boolean(sizeRule) && sizeRule.generic !== true;
  return {
    rule: {
      size: sizeRule ? publicSizeRule(sizeRule) : null,
      quality: qualityRule ? publicQualityRule(qualityRule) : null
    },
    fields: publicFieldsOf(provider, model, adapter),
    matched: sizeSpecific || Boolean(qualityRule) || Boolean(detectFieldRule(model, baseUrl, adapter.id))
  };
}

/** 复用草稿的协议上下文，规则匹配无需凭据。 */
function detectProviderOf(body) {
  const provider = {
    baseUrl: String((body && body.baseUrl) || '').trim(),
    adapter: String((body && body.adapter) || '').trim(),
    protocol: String((body && body.protocol) || 'openai-images').trim() || 'openai-images'
  };
  for (const name of ['presetId', 'protocolOptions', 'customEndpoints', 'operations']) {
    if (body && Object.hasOwn(body, name)) provider[name] = body[name];
  }
  return provider;
}


/** 批量检测的模型清单：去空白、去重、限量，重复的模型只算一次。 */
function detectModelsOf(raw) {
  const models = [];
  const seen = new Set();
  for (const item of Array.isArray(raw) ? raw : []) {
    const id = String(item || '').trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    models.push(id);
    if (models.length >= 200) break;
  }
  return models;
}

/**
 * 本次拉取里哪些模型算"新增"——规则只对新模型跑，已存在的可能被用户手改过，不能用规则覆盖。
 * 来源优先级：
 *   1. 请求体的 `known`：表单里当前已勾选的模型 id 列表（客户端最清楚，优先）；
 *   2. 已保存的 `provider.models`：按 providerId 找回来的那个提供商原来有哪些模型；
 *   3. 都没有（新建提供商）→ 整批都算新增。
 */
function knownModelsForRequest(provider, providerId, body) {
  if (Array.isArray(body && body.known)) {
    return { source: 'request', models: body.known.map((id) => String(id || '').trim()).filter(Boolean) };
  }
  if (providerId && provider && Array.isArray(provider.models)) {
    return { source: 'provider', models: provider.models.map((id) => String(id || '').trim()).filter(Boolean) };
  }
  return { source: 'none', models: [] };
}

/** 凭据解析失败里，只有「就是没配 Key」这两种算可区分的状态；别的失败不吞。 */
function isMissingCredentialError(error) {
  const code = error && error.localized && error.localized.code;
  return code === 'provider.missingKey' || code === 'provider.missingKeyWithRef';
}

/** Derive a provider the same way for settings probes, model discovery, and saved calls. */
async function draftProviderOf(store, body = {}, { requireBaseUrl = true } = {}) {
  const providerId = String(body.providerId || '').trim();
  let saved;
  if (providerId) {
    const config = await readConfig(store);
    saved = config.providers.find((item) => item.id === providerId);
    if (!saved) throw localizedError(new Error('找不到指定的生图提供商'), 'provider.notFound');
  }
  const draft = { id: 'draft', ...saved };
  for (const name of ['baseUrl', 'adapter', 'protocol', 'presetId', 'optionalKey', 'auth', 'protocolOptions', 'customEndpoints', 'operations']) {
    if (Object.hasOwn(body, name)) draft[name] = body[name];
  }
  const supplied = String(body.key || '').trim();
  if (supplied) {
    draft.key = supplied;
    delete draft.apiKeyEnv;
  }
  validateProviderDraft(draft, { resolve: false });
  const provider = normalizeConfig({ providers: [draft] }).providers[0];
  if (!provider.baseUrl) {
    if (!requireBaseUrl) return { provider, credential: 'unchecked' };
    const error = localizedError(new Error('请先填写 API 地址'), 'provider.missingBaseUrl');
    error.status = 400;
    throw error;
  }
  try {
    return { provider: await resolveProviderCredential(store, provider), credential: 'ok' };
  } catch (error) {
    if (!isMissingCredentialError(error)) throw error;
    return { provider, credential: 'missing' };
  }
}

async function modelsForRequest(store, body) {
  const { provider } = await draftProviderOf(store, body);
  // 没选协议就没有可探测的列表端点（以前这里会退回 OpenAI 兼容的 /models 猜一把）。
  if (!selectedProtocolOf(provider)) {
    throw localizedError(
      new Error('还没有选择 API 协议：先选一条再获取模型列表。'),
      'adapter.noProtocol',
      { provider: String(provider.name || provider.id || '') }
    );
  }
  let adapter = resolveAdapter(provider, '');
  if (!adapterCanListModels(adapter) && !String(provider.adapter || '').trim()) {
    // 没有显式适配器的第三方/兼容网关，退回 OpenAI 兼容的 /models 探测。
    try { adapter = resolveAdapter(Object.assign({}, provider, { adapter: 'openai-images' }), ''); } catch (_error) { /* keep original */ }
  }
  if (!adapterCanListModels(adapter)) throw localizedError(new Error('该部署方式不支持获取模型列表'), 'models.unsupported');
  let entries;
  try {
    entries = await listProviderModelEntries(adapter, provider, AbortSignal.timeout(20000));
  } catch (error) {
    // 没有 /models 的端点常见于网关和特殊版本：提醒用户手动填模型 ID，而不是只甩一个 404。
    const localized = error && error.localized;
    if (localized && localized.code === 'upstream.http' && Number(localized.params && localized.params.status) === 404) {
      const wrapped = localizedError(
        new Error('该地址没有模型列表接口（HTTP 404），请手动填写模型 ID。'),
        'models.notFound'
      );
      wrapped.status = 404;
      throw wrapped;
    }
    throw error;
  }
  const limit = 500;
  const mixed = listsOpenAiCompatibleModels(adapter);
  const first = new Map();
  const images = new Map();
  for (const entry of Array.isArray(entries) ? entries : []) {
    const id = String((entry && entry.id) || '').trim();
    if (!id || first.has(id) || images.has(id)) continue;
    const name = String((entry && entry.name) || '').trim();
    if (first.size < limit) first.set(id, name);
    if (mixed && isLikelyImageModel(id)) images.set(id, name);
    if (mixed ? images.size === limit : first.size === limit) break;
  }
  // 大型兼容目录可能先列数百个文本模型。图片优先保留，显示全部时再用其他模型补足上限。
  const names = Object.create(null);
  const allModels = [];
  let otherBudget = limit - images.size;
  for (const [id, name] of first) {
    if (!images.has(id) && otherBudget-- <= 0) continue;
    allModels.push(id);
    if (name && name !== id) names[id] = name;
  }
  for (const [id, name] of images) {
    if (first.has(id)) continue;
    allModels.push(id);
    if (name && name !== id) names[id] = name;
  }
  const models = mixed ? Array.from(images.keys()) : allModels;
  // 新模型的判定在 provider 还在手里的时候做（providerId 场景下 provider.models 就是已保存的列表）。
  const known = knownModelsForRequest(provider, String(body.providerId || '').trim(), body);
  const knownSet = new Set(known.models);
  const detected = Object.create(null);
  const detectedSnapshots = Object.create(null);
  const detectedModels = [];
  // 只对本次新增的模型算：决定面板"要不要自动填"的是宿主，客户端只管有没有手改过。
  for (const id of models) {
    if (knownSet.has(id)) continue;
    detectedModels.push(id);
    const snapshot = ruleSnapshot(provider, id);
    detected[id] = snapshot.rule;
    detectedSnapshots[id] = snapshot;
  }
  return {
    models: models, allModels: allModels, filteredCount: allModels.length - models.length, names: names,
    // detectedModels 就是 detected 的键（自解释：detected 里只有"本次新增"的模型）。
    detected, detectedModels, detectedSnapshots, knownSource: known.source
  };
}

export function apply(ctx, options = {}) {
  ensureDirs();
  logHost('apply');
  setImageExecutionLogger(logHost);
  setNetworkLogger(logHost);
  const setup = installModelSetupGuard(ctx, logHost);
  // 配置写入是权限问题，不是提示词问题：任何工具调用只要指向插件配置就拒绝。
  try {
    if (ctx.tools && typeof ctx.tools.guard === 'function') {
      ctx.effect(() => ctx.tools.guard(execution => setup.guard(execution)
        || configWriteReason(execution?.arguments, execution?.name)), 'mo-image: config guard');
      logHost('config write guard installed');
    }
  } catch (error) { logHost('config guard install error: ' + String(error && error.message ? error.message : error)); }
  const store = createConfigStore({
    configFile: configFile(),
    ensureDirs: ensureDirs,
    logHost: logHost,
    credentialsAccessor: () => (typeof ctx.get === 'function' ? ctx.get('credentials') : undefined)
  });
  // 上游并发是进程级资源；每个 apply 实例一条队列，测试和多次挂载互不污染。
  const imageQueue = createImageQueue(options.queue && typeof options.queue === 'object' ? options.queue : {});
  // 同一个 callId 的重放复用结果；只在内存里，进程重启后的恢复另由任务日志负责。
  const callRegistry = createCallRegistry();
  const pollRetries = new Map();
  function pollProgress(exec, label = '图片') {
    const key = exec?.agent?.session?.id && exec.callId
      ? encodeURIComponent(JSON.stringify([exec.agent.session.id, exec.callId])) : undefined;
    return (attempt, limit) => {
      if (attempt) logHost(`${label}轮询重试 (${attempt}/${limit})`);
      if (!key) return;
      if (attempt) pollRetries.set(key, { attempt, limit });
      else pollRetries.delete(key);
    };
  }
  const retryPath = '/api/mo-image/poll-retry';
  ctx.effect(() => {
    try {
      return registerPrivateRoute(ctx, {
        kind: 'prefix', path: retryPath,
        handler(req, res) {
          if (req.method !== 'GET') return sendJson(res, 405, { ok: false });
          const key = req.url.slice(retryPath.length + 1);
          return sendJson(res, 200, pollRetries.get(key) || null);
        }
      });
    } catch (error) { logHost('poll progress unavailable: ' + error.message); }
  }, 'mo-image: polling progress');
  const resumeInflight = new Map();
  // 异步任务日志：提交后先落盘，进程重启时还能凭 jobId 找回远端任务。
  const jobJournal = createJobJournal({ dir: path.join(stateDir(), 'jobs') });
  const configResponse = async (config) => ({
    ok: true, config: await publicConfig(store, config),
    adapters: adapterManifest(), authModes: AUTH_MODES.slice(), outputPresets: outputPresetManifest(),
    providerPresets: providerPresetManifest(), localPresets: localPresetManifest(),
    paramDefaults: paramDefaultsManifest(), capabilities: capabilityManifest(config)
  });
  Promise.resolve(jobJournal.prune(7 * 24 * 60 * 60 * 1000))
    .catch((error) => logHost('job journal prune failed: ' + String(error && error.message ? error.message : error)));
  try { store.webOriginHost = new URL(ctx.webServer.getOrigin()).hostname; } catch (_error) { store.webOriginHost = ''; }
  readConfigSync(store);
  // 只读状态服务：工作台等其它插件通过 ctx.get('moImageStatus') 取快照，
  // 不再各自解析 config.json / 凭据库，也不靠模型名猜编辑能力。
  try {
    if (typeof ctx.provide === 'function') {
      ctx.effect(() => ctx.provide('moImageStatus', {
        contract: STATUS_CONTRACT,
        describe: () => describeImageStatus(store)
      }), 'mo-image: status service');
      logHost('status service registered (moImageStatus)');
    }
  } catch (error) { logHost('status service error: ' + String(error && error.message ? error.message : error)); }
  if (canUseCredentials(store)) {
    readConfig(store).catch((error) => logHost('config key migration failed: ' + String(error && error.message ? error.message : error)));
  }
  const settingsMemory = createSettingsMemory(ctx);
  const authorizeOutput = createOutputAuthorization(ctx);

  // 更新检查：宿主启动后预热一次，路由再按 12 小时的新鲜度补查。
  // pluginManager 只有桌面版有；没有它时检查照做，只是点"更新"会退化成命令行提示。
  const updateOptions = options.update && typeof options.update === 'object' ? options.update : {};
  const updateService = createUpdateService({
    currentVersion: pluginVersion(),
    markerFile: path.join(stateDir(), 'update.json'),
    request: typeof updateOptions.request === 'function' ? updateOptions.request : request,
    pluginManager: () => (typeof ctx.get === 'function' ? ctx.get('pluginManager') : undefined),
    log: logHost,
    installDelayMs: Number.isFinite(updateOptions.installDelayMs) ? updateOptions.installDelayMs : 800,
    registryBase: updateOptions.registryBase,
    cdnSources: updateOptions.cdnSources
  });
  // 上次更新成没成，先看标记文件——这一步不能等网络，否则重启后的
  // 完成气泡要晚好几秒才可能被问到。
  Promise.resolve(updateService.hydrate())
    .catch((error) => logHost('update hydrate failed: ' + String(error && error.message ? error.message : error)));
  if (updateOptions.skipCheck !== true) {
    ctx.effect(() => {
      const delay = Number.isFinite(updateOptions.startupDelayMs) ? updateOptions.startupDelayMs : 5000;
      const timer = setTimeout(() => {
        Promise.resolve(updateService.refresh())
          .catch((error) => logHost('update warmup failed: ' + String(error && error.message ? error.message : error)));
      }, delay);
      if (timer && typeof timer.unref === 'function') timer.unref();
      return () => {
        clearTimeout(timer);
        updateService.dispose();
      };
    }, 'mo-image: update check');
  }
  const publicOrigin = () => {
    // DSH_WEB_URL 是宿主对外公布的地址（远程/反代场景也能用）；getOrigin 只是
    // 本地监听地址，不能直接给远端浏览器用。
    try {
      const advertised = String(process.env.DSH_WEB_URL || '').trim();
      if (/^https?:\/\//i.test(advertised)) return advertised.replace(/\/+$/, '');
    } catch (_error) { /* ignore */ }
    try { if (ctx.webServer && typeof ctx.webServer.getOrigin === 'function') return String(ctx.webServer.getOrigin()).replace(/\/+$/, ''); } catch (_error) { /* ignore */ }
    try { const port = ctx.webServer && ctx.webServer.port; if (port) return 'http://127.0.0.1:' + port; } catch (_error) { /* ignore */ }
    return '';
  };

  ctx.effect(() => {
    try {
      return registerPrivateRoute(ctx, {
        kind: 'exact', path: '/api/mo-image/config',
        handler: async (req, res) => {
          try {
            assertLocalRequest(store, req, req.method === 'POST');
            if (req.method === 'GET') {
              const config = await readConfig(store);
              return sendJson(res, 200, await configResponse(config));
            }
            if (req.method === 'POST') {
              const body = await readBody(req);
              const saved = await saveConfigWithCredentials(store, body.config || body);
              return sendJson(res, 200, await configResponse(saved));
            }
            return sendJson(res, 405, errorBody(localizedError(new Error('method not allowed'), 'request.methodNotAllowed')));
          } catch (error) {
            return sendJson(res, Number(error && error.status) || 500, errorBody(error));
          }
        }
      });
    } catch (error) { logHost('config route error: ' + String(error)); return () => {}; }
  }, 'mo-image: config route');

  ctx.effect(() => {
    try {
      return registerPrivateRoute(ctx, {
        kind: 'exact', path: '/api/mo-image/models',
        handler: async (req, res) => {
          try {
            assertLocalRequest(store, req, true);
            if (req.method !== 'POST') return sendJson(res, 405, errorBody(localizedError(new Error('method not allowed'), 'request.methodNotAllowed')));
            const body = await readBody(req);
            const result = await modelsForRequest(store, body || {});
            return sendJson(res, 200, {
              ok: true, models: result.models, allModels: result.allModels,
              filteredCount: result.filteredCount, names: result.names || {},
              // 只对本次新增的模型附规则：detectedModels 是 detected 的键，knownSource 说明
              // "新增"是按请求里的 known（request）、已保存的 provider.models（provider）判的，
              // 还是压根没有已知列表、整批都算新增（none）。
              detected: result.detected, detectedModels: result.detectedModels, detectedSnapshots: result.detectedSnapshots,
              knownSource: result.knownSource || 'none'
            });
          } catch (error) {
            return sendJson(res, Number(error && error.status) || 502, errorBody(error));
          }
        }
      });
    } catch (error) { logHost('models route error: ' + String(error)); return () => {}; }
  }, 'mo-image: models route');

  ctx.effect(() => {
    try {
      return registerPrivateRoute(ctx, {
        kind: 'exact', path: '/api/mo-image/detect-protocol',
        handler: async (req, res) => {
          try {
            assertLocalRequest(store, req, true);
            if (req.method !== 'POST') return sendJson(res, 405, errorBody(localizedError(new Error('method not allowed'), 'request.methodNotAllowed')));
            const body = await readBody(req);
            const draft = await draftProviderOf(store, body);
            const provider = draft.provider;
            // 「识别协议」现在是**一次问一条**：客户端拿到探测顺序后逐条调用，每发一条就把
            // 「正在尝试访问 xxx」写出来——进度是真的，不是假轮播。
            //   - 不带 probe：静态能认就给答案（零请求），否则只返回探测顺序；
            //   - 带 probe：只探这一条路径，返回形状与它能证明的协议；命中即停由客户端做。
            // 失败也把 `status` / `reason` 带回去：401 / 404 / 超时在界面上必须是三句不同的话。
            const probe = String((body && body.probe) || '').trim();
            const options = { expected: body && body.expectedProtocol };
            if (probe) {
              const step = await probeProtocolPath(provider, probe, options);
              // 计划外的路径一个请求都不发：这条路由不是任意路径的 GET 代理。
              if (!step) {
                return sendJson(res, 400, errorBody(localizedError(new Error('unknown probe path'), 'provider.invalidProbe')));
              }
              const answer = {
                ok: true, done: false, probe: step.probe, hit: step.protocols.length > 0,
                shape: step.shape, protocols: step.protocols, status: step.status
              };
              if (step.reason) answer.reason = step.reason;
              return sendJson(res, 200, answer);
            }
            const start = detectProtocolStart(provider, String((body && body.model) || '').trim(), options);
            if (!start.done) {
              const plan = { ok: true, done: false, probes: start.probes };
              // 「缺 Key」是独立状态：客户端据此把失败提示写成「没有可用的 API Key」，
              // 而不是跟「地址不对」一起落进笼统的「没认出协议」。
              if (draft.credential === 'missing') plan.credential = 'missing';
              return sendJson(res, 200, plan);
            }
            const result = start.answer || {};
            const answer = { ok: true, done: true, protocol: result.protocol, matched: result.matched, probed: result.probed };
            // 校验结论与探针命中的路径 / 形状：设置页据此写清提示。
            for (const key of ['probe', 'shape', 'verified', 'suggested', 'suggestedProbe']) {
              if (result[key] !== undefined) answer[key] = result[key];
            }
            // 已知主机带回来的协议级选项（例如方舟的 edit='same'）：客户端一次性写对协议 + 选项。
            if (result.protocolOptions && Object.keys(result.protocolOptions).length) {
              answer.protocolOptions = result.protocolOptions;
            }
            // 鉴权是提供商字段（provider.auth）：Azure 这类主机识别出来时一并给出默认形态。
            if (result.auth) answer.auth = result.auth;
            return sendJson(res, 200, answer);
          } catch (error) {
            return sendJson(res, Number(error && error.status) || 500, errorBody(error));
          }
        }
      });
    } catch (error) { logHost('detect protocol route error: ' + String(error)); return () => {}; }
  }, 'mo-image: detect protocol route');

  ctx.effect(() => {
    try {
      return registerPrivateRoute(ctx, {
        kind: 'exact', path: '/api/mo-image/detect-model-rule',
        handler: async (req, res) => {
          try {
            assertLocalRequest(store, req, true);
            if (req.method !== 'POST') return sendJson(res, 405, errorBody(localizedError(new Error('method not allowed'), 'request.methodNotAllowed')));
            const body = await readBody(req);
            const provider = detectProviderOf(body);
            const baseUrl = provider.baseUrl;
            // 地址是必填：没有它，主机指纹无从谈起；没有模型名，整张规则表都无意义。
            if (!baseUrl) {
              const error = localizedError(new Error('请先填写 API 地址'), 'provider.missingBaseUrl');
              error.status = 400;
              throw error;
            }
            // 批量：一键配置一次问完所有模型（客户端没有规则表，也不想为每个模型发一次请求）。
            // 单模型的老形状保持不动：{ ok, model, size, quality }。
            const models = detectModelsOf(body && body.models);
            if (Array.isArray(body && body.models)) {
              if (!models.length) {
                // 客户端没有对应的 i18n code，保留原文；返回体仍是 errorBody 那一套形状。
                const error = new Error('请先填写模型 ID');
                error.status = 400;
                throw error;
              }
              const rules = Object.create(null);
              const fields = Object.create(null);
              const matched = Object.create(null);
              for (const id of models) {
                const snapshot = ruleSnapshot(provider, id);
                rules[id] = snapshot.rule;
                fields[id] = snapshot.fields;
                matched[id] = snapshot.matched;
              }
              return sendJson(res, 200, { ok: true, models: models, rules: rules, fields: fields, matched: matched });
            }
            const model = String((body && body.model) || '').trim();
            if (!model) {
              const error = new Error('请先填写模型 ID');
              error.status = 400;
              throw error;
            }
            const snapshot = ruleSnapshot(provider, model);
            return sendJson(res, 200, {
              ok: true, model: model, size: snapshot.rule.size, quality: snapshot.rule.quality,
              fields: snapshot.fields, matched: snapshot.matched
            });
          } catch (error) {
            return sendJson(res, Number(error && error.status) || 500, errorBody(error));
          }
        }
      });
    } catch (error) { logHost('detect rule route error: ' + String(error)); return () => {}; }
  }, 'mo-image: detect rule route');

  ctx.effect(() => {
    try {
      return registerPrivateRoute(ctx, {
        kind: 'exact', path: '/api/mo-image/comfy/analyze',
        handler: async (req, res) => {
          try {
            assertLocalRequest(store, req, true);
            if (req.method !== 'POST') return sendJson(res, 405, errorBody(localizedError(new Error('method not allowed'), 'request.methodNotAllowed')));
            const body = await readBody(req);
            const workflow = String(body.workflow || '');
            if (!workflow.trim()) throw new Error('工作流是空的。');
            const { provider } = await draftProviderOf(store, body);
            const analysis = await analyzeComfyWorkflow({
              base: provider.baseUrl, provider, workflow, signal: AbortSignal.timeout(20000)
            });
            return sendJson(res, 200, { ok: true, ...analysis });
          } catch (error) {
            return sendJson(res, 200, { ok: false, error: String(error && error.message ? error.message : error) });
          }
        }
      });
    } catch (error) { logHost('analyze route error: ' + String(error)); return () => {}; }
  }, 'mo-image: analyze route');

  /**
   * 「解析参数」：把工作流里所有原始值输入摊成候选，给设置页勾选成离散参数表的行。
   * 和 /comfy/analyze 分开：那个找落点（映射），这个找可挂参数的输入。
   */
  ctx.effect(() => {
    try {
      return registerPrivateRoute(ctx, {
        kind: 'exact', path: '/api/mo-image/comfy/params',
        handler: async (req, res) => {
          try {
            assertLocalRequest(store, req, true);
            if (req.method !== 'POST') return sendJson(res, 405, errorBody(localizedError(new Error('method not allowed'), 'request.methodNotAllowed')));
            const body = await readBody(req);
            const workflow = String(body.workflow || '');
            if (!workflow.trim()) throw new Error('工作流是空的。');
            const { provider } = await draftProviderOf(store, body, { requireBaseUrl: false });
            const listed = await listComfyParams({
              base: provider.baseUrl, provider, workflow, signal: AbortSignal.timeout(20000)
            });
            return sendJson(res, 200, { ok: true, ...listed });
          } catch (error) {
            // 解析失败必须是可读的一句话，前端直接显示（和 analyze 同一套约定）。
            return sendJson(res, 200, { ok: false, error: String(error && error.message ? error.message : error) });
          }
        }
      });
    } catch (error) { logHost('params route error: ' + String(error)); return () => {}; }
  }, 'mo-image: comfy params route');

  ctx.effect(() => {
    try {
      return registerPrivateRoute(ctx, {
        kind: 'prefix', path: '/api/mo-image/preview',
        handler: async (req, res) => {
          let handle;
          try {
            const url = new URL(req.url, 'http://127.0.0.1');
            if (req.method !== 'GET') return sendJson(res, 405, errorBody(localizedError(new Error('method not allowed'), 'request.methodNotAllowed')));
            const raw = decodeURIComponent(url.pathname.slice('/api/mo-image/preview/'.length));
            let file = resolvePreviewToken(raw);
            if (!file) {
              // 兼容旧版 /preview/<basename>：旧图仍在 DSH 状态目录 out/ 下。
              const name = path.basename(raw);
              if (!/^[a-zA-Z0-9._-]+$/.test(name)) return sendJson(res, 400, { ok: false, error: 'bad filename' });
              file = path.join(outputDir(), name);
            }
            // Where supported, opening a pipe must not wait for a writer before stat can reject it.
            handle = await open(file, constants.O_RDONLY | (constants.O_NONBLOCK ?? 0));
            const info = await handle.stat();
            if (!info.isFile()) return sendJson(res, 404, { ok: false, error: 'not found' });
            const ext = path.extname(file).toLowerCase();
            const type = ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' : ext === '.webp' ? 'image/webp' : ext === '.gif' ? 'image/gif' : 'image/png';
            res.writeHead(200, { 'Content-Type': type, 'Content-Length': info.size, 'Cache-Control': 'private, max-age=3600' });
            if (!info.size) return res.end();
            const stream = handle.createReadStream({ end: info.size - 1 });
            handle = undefined; // The stream owns the file handle, including on client disconnect.
            await pipeline(stream, res);
          } catch (error) {
            if (res.destroyed || res.headersSent) {
              if (!res.destroyed) res.destroy();
              return;
            }
            if (['ENOENT', 'ENOTDIR', 'EISDIR', 'ENXIO'].includes(error?.code)) {
              return sendJson(res, 404, { ok: false, error: 'not found' });
            }
            return sendJson(res, 500, { ok: false, error: 'could not open preview' });
          } finally {
            await handle?.close().catch(() => {});
          }
        }
      });
    } catch (error) { logHost('preview route error: ' + String(error)); return () => {}; }
  }, 'mo-image: preview route');

  ctx.effect(() => {
    try {
      return registerPrivateRoute(ctx, {
        kind: 'exact', path: '/api/mo-image/update',
        handler: async (req, res) => {
          try {
            if (req.method === 'GET') {
              assertLocalRequest(store, req, false);
              const status = updateService.status();
              if (!status.checkedAt || Date.now() - Date.parse(status.checkedAt) > UPDATE_CHECK_TTL_MS) {
                Promise.resolve(updateService.refresh()).catch((error) => logHost('update refresh failed: ' + String(error && error.message ? error.message : error)));
              }
              return sendJson(res, 200, { ok: true, ...status });
            }
            if (req.method === 'POST') {
              assertLocalRequest(store, req, true);
              const body = await readBody(req);
              const action = body && typeof body.action === 'string' ? body.action : '';
              if (action === 'ack') {
                await updateService.ack();
                return sendJson(res, 200, { ok: true });
              }
              if (action === 'apply') {
                // 只装服务端自己查到的最新版；请求体里的版本号不可信。
                const outcome = await updateService.apply();
                if (outcome.ok === false) return sendJson(res, 200, { ok: false, code: outcome.code });
                return sendJson(res, 200, { ok: true });
              }
              return sendJson(res, 400, { ok: false, error: 'unknown action' });
            }
            return sendJson(res, 405, { ok: false, error: 'method not allowed' });
          } catch (error) {
            return sendJson(res, Number(error && error.status) || 500, errorBody(error));
          }
        }
      });
    } catch (error) { logHost('update route error: ' + String(error)); return () => {}; }
  }, 'mo-image: update route');

  const renderImage = (_args, value) => {
    if (value?.editor) {
      const label = { inpaint: '蒙版重绘', outpaint: '扩图', camera: '多角度', layout: '区域构图' }[value.editor.mode];
      return [{ type: 'text', text: '已在回复下方提供「打开' + label + '编辑器」按钮。请提示用户点击按钮，调整后确认生成。尚未提交，请停止调用，无需编造链接。' }];
    }
    if (value?.batch_confirmation) return [{ type: 'text', text: JSON.stringify(value) }];
    // 配置交接：这次没有生成图片，整个返回值按 JSON 交给模型（含 settings），不渲染图片行。
    if (value && value.needsSettings) {
      return [{ type: 'text', text: JSON.stringify({ ...value, settings: settingsForModel(value.settings) }) }];
    }
    const recovered = value?.note === RECOVERY_NOTICE;
    if (recovered && value.pathOnly) return [{ type: 'text', text: RECOVERY_NOTICE }, { type: 'text', text: value.path }];
    let destination = value?.workspaceFile ? markdownFilePath(value.path) : '';
    if (!destination) {
      let ref = '';
      try { ref = value?.path ? signPreview(value.path) : ''; } catch (error) { logHost('preview sign error: ' + String(error && error.message ? error.message : error)); }
      if (!ref) ref = path.basename(value?.path || '');
      destination = publicOrigin() + '/api/mo-image/preview/' + encodeURIComponent(ref);
    }
    const blocks = [{
      type: 'text',
      text: (recovered ? RECOVERY_NOTICE + '\n' : '') + '![生成图片](' + destination + ')'
    }];
    // 本地路径始终作为普通文本给出：预览链接模型读不到，宿主的图片占位符也
    // 不保证带本地路径。主动读取关闭时，模型仍可凭这条路径决定是否 read_image。
    if (value && value.path) blocks.push({ type: 'text', text: '生成图片本地路径：' + value.path });
    if (!recovered && value && value.note) blocks.push({ type: 'text', text: value.note });
    // 异步任务 id 必须让模型看得见：任务中断时，下一轮才有 resume_job_id 可传。
    if (value && value.jobId) blocks.push({ type: 'text', text: '任务 ID ' + value.jobId });
    if (value && value.image) blocks.push({ type: 'image', attachment: value.image });
    return blocks;
  };
  const pendingPresentations = new Map();
  const presentImage = (exec, result) => {
    try {
      const projections = ctx.get && ctx.get('sessionProjections');
      const boundary = projections && exec.agent ? projections.stateOf(exec.agent.session, 'turnBoundary') : undefined;
      if (boundary && boundary.openTurnStartSeq !== null && boundary.lastTurn !== undefined) {
        pendingPresentations.set(exec, {
          session: exec.agent.session, turn: boundary.lastTurn,
          callId: exec.callId, file: result.file, recovered: result.note === RECOVERY_NOTICE
        });
      }
    } catch (error) { logHost('present error: ' + String(error && error.message ? error.message : error)); }
  };
  const flushPresentation = (exec, result) => {
    const item = pendingPresentations.get(exec);
    if (!item) return;
    pendingPresentations.delete(exec);
    if (result && result.isError) return;
    try {
      item.session.append('deliverables/presented', {
        turn: item.turn, callId: item.callId,
        files: [{ path: item.file, description: item.recovered ? RECOVERY_NOTICE : 'AI 生成图片' }]
      });
    } catch (error) { logHost('present append error: ' + String(error && error.message ? error.message : error)); }
  };
  if (typeof ctx.on === 'function') ctx.on('tools/result', flushPresentation);
  const output = {
    schema: {
      type: 'object', additionalProperties: false, required: ['path'],
      properties: {
        path: { type: 'string' },
        editor: { type: 'object', additionalProperties: false, required: ['id', 'mode'],
          properties: { id: { type: 'string' }, mode: { type: 'string', enum: ['inpaint', 'outpaint', 'camera', 'layout'] } } },
        workspaceFile: { type: 'boolean' }, pathOnly: { type: 'boolean' },
        model: { type: 'string' },
        // 成品尺寸与上游原始尺寸：严格模式靠这两个值解释"我缩过 / 上游没按你说的出"。
        size: { type: 'string' },
        generated: { type: 'string' },
        original: { type: 'string' },
        note: { type: 'string' },
        batch_confirmation: { type: 'string' },
        jobId: { type: 'string' },
        // 主动读取开启时把成品图片提交给附件服务，作为 image 块附在工具结果里。
        image: {
          type: 'object', additionalProperties: false,
          required: ['attachmentId', 'mediaType', 'bytes', 'width', 'height'],
          properties: {
            attachmentId: { type: 'string' },
            mediaType: { type: 'string', enum: ['image/png', 'image/jpeg', 'image/webp', 'image/gif'] },
            bytes: { type: 'integer' },
            width: { type: 'integer' },
            height: { type: 'integer' },
            name: { type: 'string' },
            originalDimensions: {
              type: 'object', additionalProperties: false, required: ['width', 'height'],
              properties: { width: { type: 'integer' }, height: { type: 'integer' } }
            }
          }
        },
        // 配置没对齐时用这个形状回答：不生成图片，直接把当前配置交给模型。
        needsSettings: { type: 'boolean' },
        settings: { type: 'object' }
      }
    },
    presentationMeta(_args, result) {
      if (result.editor) return { moImageEditor: result.editor };
      return result.path && !result.pathOnly ? { moImageResult: { token: signPreview(result.path),
        ...(result.workspaceFile && { path: result.path }) } } : null;
    },
    render: renderImage
  };
  // DSH 的工具契约要求每个工具声明 output { schema, render? }；settings
  // 返回值就是给模型看的全部内容：一个最小 JSON（提供商/模型唯一 id + 优化开关 + 一句写法提示）。
  // 全量、增量和未变结果共用同一个 schema。
  const modelsOutput = {
    schema: {
      type: 'object', additionalProperties: false,
      required: ['hint'],
      properties: {
        provider: { type: 'string' },
        model: { type: 'string' },
        promptOptimization: { type: 'boolean' },
        promptPreset: { type: 'object' },
        outputLimit: { type: 'boolean' },
        proactiveRead: { type: 'boolean' },
        canEdit: { type: 'boolean' },
        sizeMode: { type: 'string', enum: ['auto', 'fixed'] },
        qualityMode: { type: 'string', enum: ['auto', 'fixed', 'unsupported'] },
        qualityOptions: { type: 'array', items: { type: 'string' } },
        control: { type: 'string' },
        sizeOptions: { type: 'array', items: { type: 'string' } },
        hint: { type: 'string' },
        revision: { type: 'integer' },
        baseRevision: { type: 'integer' },
        changes: { type: 'object' },
        removed: { type: 'array', items: { type: 'string' } },
        unchanged: { type: 'boolean' },
        models: { type: 'array', items: { type: 'string' } },
        editModels: { type: 'array', items: { type: 'string' } },
        candidateRevision: { type: 'string' },
        referenceModelIndexes: { type: 'array', items: { type: 'integer' } },
        maskModelIndexes: { type: 'array', items: { type: 'integer' } },
        editors: { type: 'array', items: { type: 'string', enum: ['inpaint', 'outpaint', 'camera', 'layout'] } },
        maskFormat: { type: 'string', enum: ['alpha', 'white', 'black'] },
        maskRequiresUrl: { type: 'boolean' },
        referenceRevision: { type: 'string' },
        referenceImages: {
          type: 'array', items: { type: 'object', properties: { index: { type: 'integer' }, purpose: { type: 'string' } } }
        },
        params: { type: 'array', items: { type: 'object' } }
      }
    },
    render: (_args, value) => [{ type: 'text', text: JSON.stringify(settingsForModel(value)) }]
  };

  // 生图前要读过当前配置，但只在「这个会话还没读过」或「配置真的变了」时才需要重读。
  // 记忆按会话保存（见 settings-memory），比较的是配置快照而不是变更次数：用户改了又
  // 改回去、中间没有对话，仍然算没有变化。系统提示词里的「配置状态」用同一个判断。
  //
  // 「读过」= 这一刻的配置已经锁进这次调用的结果（settings 的 payload / 交接的 settings）。
  // 之后用户再改，签名就变了，下一次调用会重新判断；所以这次锁定不会因为后续修改而失真，
  // 进行中的请求也不受后续修改影响。
  //
  // 未读或配置过期时把当前配置交回去，让模型按需调整后再调用。
  const sessionOf = (exec) => (exec && exec.agent && exec.agent.session) || null;
  const settingsHandoff = (exec, mode, snapshot) => {
    const session = sessionOf(exec);
    if (!session) return null; // 没有会话上下文（脚本调用）时无从比对，不拦。
    const current = settingsView(activeImageState(store, snapshot), snapshot.defaults);
    const { payload, signature } = current;
    // 没有选模型不是「配置过期」问题：不记成已读，也别让模型重试到 generate() 里去撞红字。
    if (!payload.model) {
      return {
        path: '',
        needsSettings: true,
        settings: payload,
        note: '还没有选择生图模型，这次没有生成。请让用户先在设置 → 生图模型里选一个，再按 settings 写提示词调用本工具。'
      };
    }
    // 模型不支持改图时不要用交接盖住它：让 edit() 抛那条带模型名、能被本地化的能力错误。
    // 用交接会变成“重写提示词再调用”，重试还是同一个错误，只是多绕一轮。
    if (mode === 'edit' && payload.canEdit === false) return null;
    const step = toolStepOf(exec);
    if (settingsMemory.readInStep(step, signature)) {
      return { path: '', needsSettings: true, note: '这次没有生成。使用同一步返回的配置结果，在下一步重新调用。' };
    }
    const { state, reply } = settingsMemory.read(session, current, { step, onlyIfNeeded: true });
    if (!reply) return null;
    return {
      path: '',
      needsSettings: true,
      settings: reply,
      note: (state === 'stale'
        ? '配置在你上次读取后改过了，这次没有生成。'
        : state === 'refresh' ? '已重新返回完整配置，这次没有生成。' : '本会话还没读过生图配置，这次没有生成。')
        + (reply.changes ? '按变更更新已有配置；找不到对应的基线时用 refresh:true 重读。' : '使用这份 settings。')
        + (payload.promptPreset ? presetPromptGuide(payload.promptPreset.template, payload.promptOptimization)
          : payload.promptOptimization ? '沿用上下文里仍适用的写法和成稿，只调整受影响的部分。' : '提示词沿用用户原话。')
        + '保留仍符合设置的参数，再发起新调用。'
    };
  };

  // 调用身份：同一会话 + 同一个 callId。会话对象用 WeakMap 编号，避免依赖宿主是否
  // 暴露 session id；没有 callId 的脚本入口不做去重（宿主没有稳定身份，猜不得）。
  const sessionIds = new WeakMap();
  let nextSessionId = 0;
  const sessionIdOf = (session) => {
    if (!session || typeof session !== 'object') return 'no-session';
    let id = sessionIds.get(session);
    if (!id) { id = 's' + (++nextSessionId); sessionIds.set(session, id); }
    return id;
  };
  const invocationKey = (exec, tool) => {
    const callId = String((exec && exec.callId) || '').trim();
    if (!callId) return '';
    return tool + ':' + sessionIdOf(sessionOf(exec)) + ':' + callId;
  };
  const configDigests = new WeakMap();
  /** 有效请求摘要：参数 + 配置快照。配置对象换代时重新计算。 */
  const invocationFingerprint = (tool, args, snapshot) => {
    const preset = selectedPromptPreset(snapshot.defaults);
    const input = {
      output_count: args?.output_count, output_index: args?.output_index, batch_confirmation: args?.batch_confirmation,
      prompt: renderPresetPrompt(preset, args?.prompt) ?? '',
      negative_prompt: preset ? '' : String(args?.negative_prompt || ''),
      images: Array.isArray(args && args.images) ? args.images.map((item) => String(item || '')) : [],
      editor: args?.editor, mask: args?.mask,
      size: String((args && args.size) || ''),
      quality: resolveQuality(snapshot.defaults) === 'auto' ? String(args?.quality || '').trim().toLowerCase() : '',
      model: String((args && args.model) || ''),
      provider: String((args && args.provider) || ''),
      params: args && args.params && typeof args.params === 'object' ? args.params : null
    };
    let configDigest = configDigests.get(snapshot);
    if (!configDigest) {
      const provider = snapshot.providers.find((item) => item.id === snapshot.active.providerId);
      const { promptPresets, ...imageDefaults } = snapshot.defaults;
      configDigest = createHash('sha256')
        .update(stableStringify([snapshot.active, imageDefaults, preset || null, provider || null]))
        .digest('hex');
      configDigests.set(snapshot, configDigest);
    }
    return createHash('sha256').update(stableStringify([tool, configDigest, input])).digest('hex');
  };
  const resume = async (args, exec, config) => {
    const id = String(args.resume_job_id).trim();
    const cwd = sessionCwd(ctx, exec);
    let pending = resumeInflight.get(id);
    if (!pending) {
      pending = resumeImageJob(args, exec, store, config, imageQueue, jobJournal, cwd, pollProgress(exec)).finally(() => resumeInflight.delete(id));
      resumeInflight.set(id, pending);
    }
    const result = await pending;
    if (result.note !== RECOVERY_NOTICE || config?.defaults?.proactiveRead) presentImage(exec, result);
    return imagePayload(result, cwd, config?.defaults?.proactiveRead === true);
  };
  // 主动读取开启时，把生成好的成品作为图片附件带入上下文；附件服务拒绝或
  // 失败时只记录日志，结果里仍然保留本地路径，不影响已经完成的生图。
  const attachGeneratedImage = async (result, payload) => {
    try {
      const attachments = ctx.get?.('attachments');
      if (typeof attachments?.saveImage !== 'function') return;
      const data = await readFile(result.file);
      const ref = await attachments.saveImage({ data, mediaType: sniffType(data), name: path.basename(result.file) });
      payload.image = {
        attachmentId: String(ref.attachmentId),
        mediaType: ref.mediaType,
        bytes: ref.bytes,
        width: ref.width,
        height: ref.height,
        ...(ref.name !== undefined ? { name: String(ref.name) } : {}),
        ...(ref.originalDimensions !== undefined ? {
          originalDimensions: { width: ref.originalDimensions.width, height: ref.originalDimensions.height }
        } : {})
      };
    } catch (error) {
      logHost('image attach failed: ' + String(error && error.message ? error.message : error));
    }
  };
  const imagePayload = async (result, cwd, attach = false) => {
    const payload = { path: result.file, model: String(result.model || '') };
    if (!attach && result.note === RECOVERY_NOTICE) return { path: result.file, note: result.note, pathOnly: true };
    let limit;
    try { limit = ctx.get?.('attachments')?.imageLimits?.maxImageBytes; } catch (_error) { /* Optional host service. */ }
    if (belongsToWorkspace(cwd, result.file) && (!Number.isFinite(limit) || result.bytes <= limit)) {
      payload.workspaceFile = true;
    }
    if (result.size) payload.size = String(result.size);
    if (result.generated) payload.generated = String(result.generated);
    if (result.original) payload.original = String(result.original);
    if (result.note) payload.note = result.note;
    // 异步任务 id：日志/恢复入口用；同步任务没有。
    if (result.jobId) payload.jobId = String(result.jobId);
    if (attach) await attachGeneratedImage(result, payload);
    return payload;
  };
  const offerEditor = installImageEditor(ctx, {
    directory: path.join(stateDir(), 'editors'), config: () => readConfig(store), pick: pickProvider, readBody, referenceLimitFor,
    reference: (file, signal) => readReference(file, signal, 0, false), preview: signPreview,
    generate({ current, picked, images, size, prompt, cwd, id, signal }) {
      const args = { images: picked.format ? [images[0].filename] : images.map(item => item.filename), prompt, output_count: 1, output_index: 1,
        ...(current.defaults.auto !== false && { size }) };
      const exec = { callId: id, signal };
      if (picked.format) exec.editorRegion = { format: picked.format, mask: images[1].filename };
      const authorization = authorizeOutput('image', args, exec, current.defaults.outputLimit);
      return authorization.submit(() => edit(args, exec, store, picked, current.defaults, imageQueue, jobJournal,
        cwd, undefined, images), picked);
    }
  });
  const executeImageTool = async (kind, handler, args, exec) => {
    // 交接和请求使用同一份快照。恢复任务独立于当前选择器配置。
    const resuming = Boolean(String(args?.resume_job_id || '').trim());
    const config = await readConfig(store);
    if (resuming && args?.editor === undefined) return resume(args, exec, config);
    if (kind !== 'edit' && args?.mask !== undefined) throw imageSettingsMismatch('蒙版请使用 mo_image_edit。');
    const run = async () => {
      if (kind === 'edit' && args?.editor !== undefined) return offerEditor(args, config, sessionCwd(ctx, exec));
      const handoff = settingsHandoff(exec, kind, config);
      if (handoff) return handoff;
      const authorization = authorizeOutput('image', args, exec, config.defaults.outputLimit);
      if (authorization.warning) return authorization.warning;
      const picked = pickProvider(config, kind, args);
      return authorization.submit(async () => {
        const cwd = sessionCwd(ctx, exec);
        const result = await handler(args, exec, store, picked, config.defaults || {}, imageQueue, jobJournal, cwd, pollProgress(exec)).catch((error) => {
          // A local failure can also be marked rejected. Only an upstream rejection permits a model suggestion.
          const rejectedByProvider = error?.submissionState === 'rejected' && error.phase === 'submit' && Number.isInteger(error.status);
          if (config.active.model !== 'auto' || exec?.signal?.aborted || error?.resumable || !rejectedByProvider) throw error;
          throw autoModelFailure(error, picked.provider, picked.model,
            (candidate) => supportsImageRequest(picked.provider, candidate, kind, args.images, args.mask));
        });
        if (result.note !== RECOVERY_NOTICE || config?.defaults?.proactiveRead) presentImage(exec, result);
        return imagePayload(result, cwd, config.defaults?.proactiveRead === true);
      }, picked);
    };
    // 交接结果也要按 callId 去重，否则重放同一次交接可能直接提交生图。
    const key = invocationKey(exec, kind);
    if (!key) return run();
    const outcome = await callRegistry.run(key, invocationFingerprint(kind, args, config), run);
    return outcome.value;
  };
  const handoffDescription = ' needsSettings means no image request was submitted. Use the returned settings; for a delta, apply changes at baseRevision and delete removed keys. With a prompt preset, pass only the text for {prompt} when promptPreset.template is present, otherwise omit prompt. Keep arguments that still match, then make a new call.';
  const deliveryDescription = ' Report unresolved failures verbatim. If the error includes resume_job_id, tell the user that ID can continue the original job. If Auto lists alternatives, wait for the user to choose before switching models. Never switch providers or tools. With proactiveRead enabled, use read_image on uploaded references when their details help with the task. Otherwise inspect uploads only when the user asks to read them. For recovered results preserve the recovery notice verbatim before the returned image or plain path. Otherwise on success deliver only the returned Markdown image line unless the user requests more. The result always carries the generated image\'s local path for read_image, and with proactiveRead enabled the image itself is attached to the tool result. Never judge, describe, or open the generated image unless asked.';

  // 每个工具单独兜底：一个工具的契约不满足时，不会连带其它工具一起注册失败。
  let settingsRegistered = false;
  let imageToolRegistered = false;
  try {
    ctx.tools.register({
      name: 'mo_image_settings',
      description: 'Read image settings before first generation or editing (配置状态). After that, let the image tool return updates via needsSettings, including periodic and post-compaction full snapshots. Apply changes to baseRevision, delete keys in removed, and keep other values. Arrays replace whole fields. Use refresh:true when a required baseline is missing or after a local settings mismatch. unchanged:true reuses the prior result. In Model Auto, editModelIndexes gives editable indexes in models (zero-based), or "all". Pass model for candidate details when missing or when candidateRevision changes.',
      parameters: {
        type: 'object', additionalProperties: false,
        properties: {
          refresh: { type: 'boolean', description: 'Return the full catalog or candidate if the earlier configuration is unavailable.' },
          model: { type: 'string', description: 'Exact ID from models, or the current selected model. Omit to read the current settings/catalog.' }
        }
      },
      output: modelsOutput,
      timeoutMs: 15000,
      async execute(args, exec) {
        const config = readConfigSync(store);
        const current = activeImageState(store, config);
        const session = sessionOf(exec);
        const requested = String(args?.model || '').trim();
        const readOptions = { step: toolStepOf(exec), refresh: args?.refresh === true };
        if (requested) {
          const allowed = current && (current.model === 'auto'
            ? current.models.includes(requested)
            : current.model === requested);
          if (!allowed) return { hint: '该模型不在当前可选范围内。请从当前设置的模型目录里选择。' };
          const candidate = settingsSnapshot(imageCandidatePayload(current, requested, current.editModels.includes(requested)));
          return settingsMemory.read(session, candidate, { ...readOptions, candidate: true }).reply;
        }
        const view = settingsView(current, config.defaults);
        return settingsMemory.read(session, view, readOptions).reply;
      }
    });
    settingsRegistered = true;
  } catch (error) { logHost('settings tool register error: ' + String(error)); }

  try {
    ctx.tools.register({
      name: 'mo_image_generate',
      description: 'Generate with the active model.' + handoffDescription + ' ' + outputLimitDescription + ' On: complete rough prompts in the model\'s dialect, reusing suitable drafts and preserving exact wording when requested. Off: use the user\'s wording. Load the mo-image-generation skill only for needed guidance missing from context. Pass model only in Model Auto. In Size Auto, choose size if useful; in Quality Auto, use qualityOptions. Fixed selections take precedence.' + deliveryDescription,
      parameters: {
        type: 'object', additionalProperties: false,
        properties: {
          ...outputParameters,
          prompt: { type: 'string', description: 'Final prompt. When optimizing, add relevant subject, action, environment, style, lighting or composition detail. Preserve constraints and quote in-image text exactly.' },
          negative_prompt: { type: 'string', description: 'Optional; only for models that support it. Artifacts/elements to avoid.' },
          size: { type: 'string', description: 'Optional shape like "1024x1536" or an accepted aspect or tier; only honored if sizeMode is "auto".' },
          quality: { type: 'string', description: 'Optional level from qualityOptions. Only honored if qualityMode is "auto".' },
          model: { type: 'string', description: 'Optional outside Auto mode: the picker\'s model is used. In Auto mode pass one id from the active list; other values are rejected — never switch models.' },
          provider: { type: 'string', description: 'Optional. The user-selected provider; validated against the picker, never switched.' },
          params: {
            type: 'object', additionalProperties: true,
            description: 'Optional workflow params from mo_image_settings; omit unneeded ones (defaults apply); unsupported keys are ignored and reported.'
          },
          resume_job_id: { type: 'string', description: 'Optional. Resume a previously submitted async job by its jobId; no new submission is made. Leave prompt/images out unless you are starting a new task.' }
        }
      },
      output, timeoutMs: 360000,
      execute: (args, exec) => executeImageTool('generate', generate, args, exec)
    });
    imageToolRegistered = true;
  } catch (error) { logHost('generate tool register error: ' + String(error)); }

  try {
    ctx.tools.register({
      name: 'mo_image_edit',
      description: 'Edit existing images. For region layouts (even from a blank canvas), changing camera angles, outpainting or painting a mask, offer the matching editor first. This only adds a button below the reply. Tell the user to click it and stop. For direct edits:' + handoffDescription + ' ' + outputLimitDescription + ' On: state the requested changes and what to preserve in the prompt, reusing suitable wording. Off: use the user\'s wording. Load the mo-image-editing skill only for needed guidance missing from context. Respect fixed model, size and quality. Choose size or quality only in its Auto mode. In Model Auto omit model or choose using editModelIndexes. Name references 图1/图2 in order. For a redo without a reference use mo_image_generate.' + deliveryDescription,
      parameters: {
        type: 'object', additionalProperties: false,
        properties: {
          ...outputParameters,
          editor: { type: 'string', enum: ['inpaint', 'outpaint', 'camera', 'layout'], description: 'Use layout for regional composition (区域构图), with optional background and per-box references added by the user. Use camera for interactive viewpoint changes (多角度/换机位), outpaint to extend image borders (扩图), inpaint to brush a local change (蒙版/局部重绘). Pass one original in images or omit for file selection or a blank layout. Optional prompt. Omit mask, counts and resume_job_id. With an existing finished mask use direct edit instead.' },
          prompt: { type: 'string', description: 'Final edit prompt: name each reference (图1/图2); state exactly what changes and that everything else stays.' },
          images: { type: 'array', items: { type: 'string' }, description: '1–16 absolute paths or http(s) URLs. Match the order, purposes and count in referenceImages when present. For candidates in referenceModelIndexes, query mo_image_settings with the model if details are missing or referenceRevision changed. Ask if an image’s role is unclear.' },
          mask: { type: 'string', description: 'Only when maskFormat is declared. Pass one source in images and a same-size PNG mask here, as an absolute path or HTTP(S) URL. maskRequiresUrl requires a URL. The edit area is transparent (alpha), white or black as declared. In Auto choose from maskModelIndexes and check the format first.' },
          negative_prompt: { type: 'string', description: 'Optional; only for models that support it. Artifacts/elements to avoid.' },
          size: { type: 'string', description: 'Optional shape like "1024x1536" or an accepted aspect or tier; only honored if sizeMode is "auto".' },
          quality: { type: 'string', description: 'Optional level from qualityOptions. Only honored if qualityMode is "auto".' },
          model: { type: 'string', description: 'Optional outside Auto mode. In Auto mode omit it (first edit-capable model) or choose an editable ID using editModelIndexes.' },
          provider: { type: 'string', description: 'Optional. The user-selected provider; validated against the picker, never switched.' },
          params: {
            type: 'object', additionalProperties: true,
            description: 'Optional workflow params from mo_image_settings; omit unneeded ones (defaults apply); unsupported keys are ignored and reported.'
          },
          resume_job_id: { type: 'string', description: 'Optional. Resume a previously submitted async job by its jobId; no new submission is made. Leave prompt/images out unless you are starting a new task.' }
        }
      },
      output, timeoutMs: 360000,
      execute: (args, exec) => executeImageTool('edit', edit, args, exec)
    });
    imageToolRegistered = true;
  } catch (error) { logHost('edit tool register error: ' + String(error)); }

  // 避免同名工具已由其他插件注册时，额外注入一套读不到它们状态的提示词。
  if (imageToolRegistered) {
    installPromptRecipe(ctx, store, settingsMemory, settingsRegistered, setup.active);
    try { installImageContext(ctx, logHost, () => readConfigSync(store).defaults.proactiveRead, setup.active); }
    catch (error) { logHost('image context registration failed: ' + error.message); }
  }
  installBundledSkills(ctx, imageToolRegistered);
}
