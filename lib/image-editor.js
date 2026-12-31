import { randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile, rename } from 'node:fs/promises';
import path from 'node:path';
import { resolveAdapter } from './adapters.js';
import { imageEditorOptions } from './image-capabilities.js';
import { pngHeaderOf } from './png-scale.js';
import { presetTemplate, selectedPromptPreset } from './prompt-presets.js';
import { registerPrivateRoute, sendJson } from './web-route.js';

const route = '/api/mo-image/editor';
const maxFile = 15 * 1024 * 1024;
const maxPrompt = 16000;
const invalid = () => Object.assign(new Error('Invalid image or mask'), { status: 400 });

// Render an ordinary image-edit prompt, with no provider-specific camera fields.
function cameraPrompt(body, extra) {
  const read = (key, min, max) => {
    const value = body.get(key);
    if (typeof value !== 'string' || !value.trim() || !Number.isFinite(+value) || +value < min || +value > max) throw invalid();
    return +value;
  };
  const yaw = read('yaw', 0, 360) % 360;
  const pitch = read('pitch', -90, 90);
  const inverted = body.has('roll');
  if (inverted && body.get('roll') !== '180') throw invalid();
  const distance = read('distance', .55, 1.8);
  const direction = ['front', 'front right', 'right side', 'back right', 'back', 'back left', 'left side', 'front left'][Math.round(yaw / 45) % 8];
  const orbit = yaw === 0 ? 'keep the original horizontal viewpoint'
    : `orbit ${Math.min(yaw, 360 - yaw)} degrees to the ${yaw > 180 ? 'left' : 'right'} (${direction} view)`;
  const tilt = pitch === 90 ? 'look straight down from overhead' : pitch === -90 ? 'look straight up from directly below'
    : pitch === 0 ? 'keep the camera level'
    : `look ${pitch > 0 ? 'down from above' : 'up from below'} at ${Math.abs(pitch)} degrees`;
  const framing = distance < .85 ? 'tighter framing' : distance > 1.15 ? 'wider framing' : 'similar framing';
  return [
    'Create one photograph or illustration in the same style as the reference, from the following camera position.',
    `Treat the original camera as 0 degrees. Keep the subject centered, ${orbit} and ${tilt}.`,
    inverted && 'Roll the camera 180 degrees around its optical axis so the view is upside down.',
    `Use ${distance} times the original camera distance with the same focal length (${framing}).`,
    'Move only the camera. Preserve identity, pose, orientation, materials, light sources and scene layout. Infer newly visible surfaces consistently. Output a single view without camera guides, labels or panels.',
    extra.trim()
  ].filter(Boolean).join('\n');
}

// Normalize coordinates to a 1000 × 1000 plane, independent of the display and
// output resolutions. Number only the references that will actually be sent.
function readLayout(body, maxRefs, extra) {
  let data;
  try { data = JSON.parse(body.get('layout')); } catch { throw invalid(); }
  if (typeof data?.background !== 'boolean' || !Array.isArray(data.regions) ||
      !data.regions.length || !Number.isInteger(maxRefs) || maxRefs < 1) throw invalid();
  const first = body.has('image');
  if (data.background && !first) throw invalid();
  // With a full set of subject references, use coordinates alone for placement.
  // A reference's own aspect ratio must never determine the empty canvas size.
  if (!first && !['1024x1024', '1152x864', '864x1152', '1536x864', '864x1536'].includes(data.size)) throw invalid();
  const names = first ? ['image'] : [];
  const lines = [
    'Compose a single cohesive image. Match lighting, scale, perspective and style across the whole scene.',
    data.background ? 'Image 1 is the background. Preserve its composition and details outside the specified areas.'
      : first ? 'Image 1 is only a placement guide. Replace the entire guide with a finished scene, including the background.'
        : 'Create a new background for a ' + data.size + ' canvas. All images are subject references only.',
    extra.trim(),
    'Boxes use [left, top, right, bottom] from 0 to 1000 relative to the canvas, origin at top left.',
    'Keep each element in its assigned box. Use each subject reference only in its assigned region. Do not render layout guides, borders or region labels.'
  ];
  for (const [index, item] of data.regions.entries()) {
    const box = item?.box, key = 'ref-' + index;
    if (!Array.isArray(box) || box.length !== 4 || !box.every(x => Number.isInteger(x) && x >= 0 && x <= 1000)
      || box[0] >= box[2] || box[1] >= box[3] || typeof item.text !== 'string'
      || (!item.text.trim() && !body.has(key))) throw invalid();
    if (body.has(key)) names.push(key);
    lines.push('Region ' + (index + 1) + ' [' + box.join(', ') + ']'
      + (body.has(key) ? ' — use the subject of Image ' + names.length : '') + '. ' + item.text.trim());
  }
  if (!names.length || names.length > maxRefs) throw invalid();
  const allowed = new Set(['layout', 'prompt', ...names]);
  for (const key of body.keys()) if (!allowed.delete(key)) throw invalid();
  const prompt = lines.filter(Boolean).join('\n');
  if (prompt.length > maxPrompt) throw Object.assign(invalid(), { issue: 'layoutLong' });
  return { names, prompt, size: first ? undefined : data.size };
}

// Only the PNGs and the owner's edit instructions come back.
// Never accept a file path, model, destination or provider in a submission.
async function readSubmission(req, { editor, maxRefs, byteLimit }) {
  const type = req.headers['content-type'] || '';
  if (!/^multipart\/form-data;/i.test(type)) throw invalid();
  let length = 0;
  const chunks = [];
  for await (const chunk of req) {
    length += chunk.length;
    if (length > (byteLimit ?? maxFile * 2) + 128 * 1024) throw invalid();
    chunks.push(chunk);
  }
  const body = await new Response(Buffer.concat(chunks), { headers: { 'Content-Type': type } })
    .formData().catch(() => { throw invalid(); });
  const camera = editor === 'camera';
  const text = body.get('prompt') ?? '';
  if (typeof text !== 'string' || text.length > maxPrompt || (camera && body.has('mask'))) throw invalid();
  const layout = editor === 'layout' && readLayout(body, maxRefs, text);
  const prompt = layout ? layout.prompt : camera ? cameraPrompt(body, text) : text;
  if (!prompt.trim() || prompt.length > maxPrompt) throw invalid();
  const images = [];
  let size = layout?.size;
  for (const name of layout ? layout.names : camera ? ['image'] : ['image', 'mask']) {
    const file = body.get(name);
    if (!file?.size || file.size > maxFile || file.type !== 'image/png') throw invalid();
    const buffer = Buffer.from(await file.arrayBuffer());
    const header = pngHeaderOf(buffer);
    if (!header || header.width > 8192 || header.height > 8192 || header.width * header.height > 16777216)
      throw invalid();
    const dimensions = header.width + 'x' + header.height;
    if (!layout && size && dimensions !== size) throw invalid();
    size ||= dimensions;
    images.push({ buffer, filename: name + '.png', contentType: 'image/png' });
  }
  return { prompt, images, size };
}

export function editorFor(provider, model) {
  try { return imageEditorOptions(provider, model, resolveAdapter(provider, model)); }
  catch { return undefined; }
}

export function installImageEditor(ctx, { directory, config, pick, reference, generate, preview, readBody, referenceLimitFor }) {
  const file = id => path.join(directory, id + '.json');
  const busy = new Set();
  // Toolbar drafts only live for the current UI interaction. Avoid writing
  // a file for each open/cancel. Chat tool entries must survive a restart.
  const toolbar = new Map();
  async function save(id, data) {
    if (toolbar.has(id)) {
      toolbar.set(id, data);
      return;
    }
    const temp = file(id) + '.tmp';
    await writeFile(temp, JSON.stringify(data), { mode: 0o600 });
    await rename(temp, file(id));
  }
  function check(current, args) {
    const picked = pick(current, 'edit', args);
    const options = editorFor(picked.provider, picked.model);
    if (!options?.modes.includes(args.editor)) {
      throw new Error('当前模型未启用此编辑器。请检查参考图、编辑接口和模型能力。请勿改为直接生成。');
    }
    if (args.editor === 'layout') return { ...picked, maxRefs: options.maxRefs,
      byteLimit: referenceLimitFor(resolveAdapter(picked.provider, picked.model)) };
    return { ...picked, format: args.editor === 'camera' ? undefined : options.format };
  }
  // A saved turn can be reopened after a restart. Only the opaque id and
  // display mode go to the chat renderer, never a source URL or workspace.
  async function offer(args, current, cwd, transient = false) {
    if (!['inpaint', 'outpaint', 'camera', 'layout'].includes(args.editor) || args.mask !== undefined || args.resume_job_id
        || (args.images !== undefined && (!Array.isArray(args.images) || args.images.length > 1))) {
      throw new Error('编辑器只接收一张原图。请勿同时传入蒙版或恢复任务。');
    }
    const source = args.images?.[0] ?? '';
    if (typeof source !== 'string' || source.length > 8192 ||
        (source && !path.isAbsolute(source) && !/^https?:\/\//i.test(source))) {
      throw new Error('请使用原图的绝对路径或 HTTP(S) 地址，或省略图片让用户选择。');
    }
    const { provider, model, format, maxRefs, byteLimit } = check(current, args);
    const id = randomUUID();
    const preset = selectedPromptPreset(current.defaults);
    const fixed = !!preset && !presetTemplate(preset);
    if (args.editor === 'layout' && fixed) {
      throw Object.assign(new Error('区域构图需要可填写的提示词，请关闭固定预设或使用含 {prompt} 的预设。'), { issue: 'layoutFixed' });
    }
    if (args.editor === 'camera' && fixed) {
      throw Object.assign(new Error('多角度需要可填写的提示词。请关闭固定预设，或使用含 {prompt} 的预设。'), { issue: 'cameraFixed' });
    }
    const prompt = fixed ? preset.content : String(args.prompt || '');
    if (prompt.length > (args.editor === 'camera' ? 15000 : maxPrompt)) throw new Error('编辑提示词过长。');
    if (transient) {
      if (toolbar.size >= 128) {
        const first = [...toolbar.keys()].find(key => !busy.has(key));
        if (!first) throw invalid();
        toolbar.delete(first);
      }
      toolbar.set(id, null);
    } else await mkdir(directory, { recursive: true, mode: 0o700 });
    await save(id, { cwd, source, editor: args.editor, format, maxRefs, byteLimit, prompt, fixed, preset: preset?.content,
      provider: provider.id, model, baseUrl: provider.baseUrl, state: 'ready' });
    return { path: '', model, editor: { id, mode: args.editor } };
  }
  async function handler(req, res, peer) {
    if (req.url === route + '/open' && req.method === 'POST' && req.headers['x-mo-editor'] === 'open') {
      try {
        const { editor, provider, model } = await readBody(req);
        const current = await config();
        const draft = await offer({ editor, provider, model }, current, '', true);
        return sendJson(res, 200, draft.editor);
      } catch (error) { return sendJson(res, 409, { error: ['cameraFixed', 'layoutFixed'].includes(error.issue) ? error.issue : 'changed' }); }
    }
    const match = /^\/api\/mo-image\/editor\/([a-f0-9-]{36})(\/source)?$/.exec(req.url);
    if (!match) return sendJson(res, 404, {});
    const [, id, source] = match;
    const submit = req.method === 'POST' && !source && req.headers['x-mo-editor'] === 'submit';
    if (req.method !== 'GET' && !submit) return sendJson(res, 405, {});
    if (submit && busy.has(id)) return sendJson(res, 409, { error: 'pending' });
    if (submit) busy.add(id);
    try {
      const draft = toolbar.get(id) || JSON.parse(await readFile(file(id), 'utf8'));
      const { state, model, format, prompt, fixed } = draft;
      if (state !== 'ready') {
        if (!source && state === 'done') return sendJson(res, 200, draft);
        return sendJson(res, 409, { error: 'pending' });
      }
      if (source) {
        if (!draft.source) return sendJson(res, 404, {});
        const image = await reference(draft.source, AbortSignal.any([AbortSignal.timeout(30000), ...(peer?.signal ? [peer.signal] : [])]));
        res.writeHead(200, { 'Content-Type': image.contentType, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
        return res.end(image.buffer);
      }
      if (!submit) return sendJson(res, 200, { model, format, prompt, fixed, source: !!draft.source,
        maxRefs: draft.maxRefs, byteLimit: draft.byteLimit });
      const input = await readSubmission(req, draft);
      if (format === 'alpha' && input.images[1].buffer.length >= 4194304) throw invalid();
      const current = await config();
      let picked;
      try { picked = check(current, draft); } catch { /* The picker or the input mapping changed. */ }
      if (!picked || picked.provider.id !== draft.provider || picked.provider.baseUrl !== draft.baseUrl
          || picked.format !== format || picked.maxRefs !== draft.maxRefs || picked.byteLimit !== draft.byteLimit
          || selectedPromptPreset(current.defaults)?.content !== draft.preset) {
        return sendJson(res, 409, { error: 'changed' });
      }
      // Reserve before contacting the provider. Losing the response or
      // restarting DSH must never silently repeat a billable request.
      await save(id, { state: 'pending' });
      let result;
      try {
        result = await generate({ ...input, current, picked, cwd: draft.cwd, id, signal: peer?.signal });
      } catch (error) {
        if (error.submissionState === 'rejected' && !error.resumable) await save(id, draft);
        return sendJson(res, 400, { error: 'failed', message: error.message });
      }
      const done = { state: 'done', token: preview(result.file), note: result.note };
      await save(id, done);
      return sendJson(res, 200, done);
    } catch (error) {
      return sendJson(res, error.code === 'ENOENT' ? 404 : error.status || 500,
        { error: source ? 'source' : error.issue === 'layoutLong' ? 'layoutLong' : 'invalid' });
    } finally {
      if (submit) busy.delete(id);
    }
  }
  ctx.effect(() => registerPrivateRoute(ctx, { kind: 'prefix', path: route, handler }), 'mo-image: chat image editor');
  return offer;
}
