import { imageMaskInput, MAX_REFS, supportsCameraEdit } from './status.js';

// Shared with the settings form. A profile can only narrow a supported edit
// operation. Keep canvasCapabilities compatible with existing image settings.
export function createImageContract() {
  const image = (images, generate = true, mask = false) => ({ generate, images, mask, outpaint: mask });
  const rules = {
    image: [
      ['GPT Image', /(?:gpt-?image-?(?:1(?:-mini|-5)?|2(?:-(?:5|6)-(?:sunburst|flare))?)|chatgpt-image-latest)/, image(16, true, true)],
      ['Gemini 2.5 Flash Image', /(?:gemini-?2-5-?flash-?image|nano-?banana)/, image(3)],
      ['Gemini 3 Pro Image', /(?:gemini-?3(?:-0)?-?pro-?image|nano-?banana-?pro)/, image(14)],
      ['Gemini 3.1 Flash Image', /(?:gemini-?3-1-?flash-?image|nano-?banana-?2)/, image(14)],
      ['Gemini 3.1 Flash Lite Image', /(?:gemini-?3-1-?flash-?lite-?image|nano-?banana-?2-?lite)/, image(1)],
      ['Nano Banana 2.1 / 3', /(?:gemini-?)?nano-?banana-?(?:2-1|3)/, image(14)],
      ['Qwen Image 3.0', /(?:qwen|千问)-?(?:image|图像)-?3-0(?:-pro)?/, image(3)],
      ['Qwen Image 2.1', /(?:qwen|千问)-?(?:image|图像)-?2-1(?:-pro|-turbo)?/, image(10)],
      ['Qwen Image 2.0', /(?:qwen|千问)-?(?:image|图像)-?2-0(?:-pro)?/, image(3)],
      ['Qwen Image Edit Plus / Max', /qwen-?image-?edit-?(?:plus|max|2509|2511)/, image(3, false)],
      ['Qwen Image Edit', /qwen-?image-?edit/, image(1, false)],
      ['Qwen Image', /qwen-?image(?:-plus|-max|-2512)?/, image(0)],
      ['Seedream 4 / 5 Lite', /(?:seedream|即梦)-?(?:4-(?:0|5)|5-0-lite)/, image(14)],
      ['Seedream 5 Pro / Flash / 5.5', /(?:seedream|即梦)-?(?:5-0-(?:pro|flash)|5-5)/, image(10)],
      ['MiniMax H3 Image', /(?:mini-?max-?)?h3-?image(?:-highspeed)?/, image(16)],
      ['Wan T2I', /wan(?:-?2-6-?t2i|x-?2-1-?t2i-(?:turbo|plus))/, image(0)],
      ['Wan 2.7 Image', /(?:wan|万相)-?2-7-?image(?:-pro)?/, image(9)],
      ['Hunyuan Image 3.5', /(?:hy|hunyuan)-?image-?v?3-5/, image(16)],
      ['MOSS Image', /moss-?image-?(?:sft|base)(?:-1-0)?/, { ...image(0), layout: true }],
      ['Z-Image Turbo', /z-?image-?turbo/, { ...image(0), negative: false }],
      ['Z-Image', /z-?image(?:-base)?/, image(0)],
      ['Wan 2.6 Image', /wan-?2-6-?image/, image(4, false)],
      ['FLUX.1 Schnell / Dev', /flux-?1-?(?:schnell|dev)(?:-fp8)?/, image(0)],
      ['FLUX 3 Image', /flux-?3-?image/, image(10)],
      ['Grok Imagine Image 2.0', /grok-?imagine-?image-?2-0/, image(5)],
      ['FLUX.2 Pro / Max / Flex', /flux-?2-?(?:pro|max|flex)/, image(8)],
      ['FLUX.2 Klein', /flux-?2-?klein(?:-4b|-9b)?/, image(4)],
      ['FLUX.1 Kontext', /flux-?(?:(?:1|pro)-?)?kontext(?:-pro|-max|-dev)?/, image(1)],
      ['Stable Diffusion 3 / 3.5', /(?:sd|stable-diffusion)-?3(?:-5)?-(?:large(?:-turbo)?|medium|flash)/, image(1)],
      ['Recraft V3 / V4 / V4.1', /recraft-?v(?:3|4(?:-1)?)/, image(1)],
      ['Recraft V2', /recraft-?v2/, image(0)],
      ['Ideogram 3 / 4', /ideogram-?(?:3|4(?:-transparent)?)/, image(0)],
      ['Ideogram 4.6', /ideogram-?4-6/, image(5, true, true)],
      ['Ideogram 4.5', /ideogram-?4-5/, image(5, true, true)]
    ]
  };
  const families = /(?:^|-)(?:gpt-?image|chatgpt-image|nano-?banana|gemini|qwen|seedream|seedance|wan(?=-?\d)|flux|grok-?imagine|ideogram|recraft|mini-?max|cog-?video|kling|cosy-?voice|seed-?audio|eleven|moss-?image|z-?image|vidu|即梦|千问|万相|可灵)/g;
  // Separators, case, dated snapshots and common relay decorations are
  // interchangeable. Never strip an arbitrary version or a feature suffix.
  const canonical = value => String(value || '').slice(0, 512).normalize('NFKC').toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fff]+/g, '-').replace(/^-|-$/g, '')
    .replace(/(?:-(?:preview|latest-preview|official|官方|官转|直连|中转|国内|国际|国内版|国际版|(?:1|2|4|8)k|20\d\d-\d\d-\d\d|(?:20)?\d{6}))+$/, '');
  for (const rows of Object.values(rules)) {
    for (const row of rows) row[1] = new RegExp('(?:^|-)(?:' + row[1].source + ')$');
  }

  function identify(kind, value) {
    const key = canonical(value)
      .replace(/(?:^|-)(qwen|flux|gemini|mini-?max|seedream|seedance|ideogram|kling)-(?=\1(?:-|$))/g, '-')
      .replace(/(?:^|-)(?:可灵-?(?=kling)|即梦-?(?=seedream|seedance)|千问-?(?=qwen)|万相-?(?=wan))/g, '-');
    if (!key) return;
    const names = key.match(families) || [];
    // "Gemini Nano Banana" is a single product name.
    if (names.length > 1 && !(names.length === 2 && /gemini-nano-?banana/.test(key))) return null;
    const matches = rules[kind].filter(([, pattern]) => pattern.test(key));
    if (matches.length !== 1) return names.length ? null : undefined;
    const [profile, , options] = matches[0];
    return { profile, ...options };
  }

  const shortLabels = new Map([['GPT Image', /^gpt-?image$/]]);

  // Only confirmed shutdowns on the actual first-party host. A third-party
  // gateway or a private deployment may continue to serve the same ID.
  function canvasRetiredOn(kind, model, baseUrl) {
    if (kind !== 'image' || !baseUrl) return;
    const endpoint = String(baseUrl).trim();
    if (/^https?:\/\/api\.openai\.com(?::\d+)?(?:\/|$)/i.test(endpoint)) {
      const key = canonical(model);
      if (/^gpt-?image-?1$/.test(key)) return '2026-10-23';
      if (/^(?:gpt-?image-?1-(?:mini|5)|chatgpt-image-latest)$/.test(key)) return '2026-12-01';
    }
    if (/^https?:\/\/generativelanguage\.googleapis\.com(?::\d+)?(?:\/|$)/i.test(endpoint)
        && /^(?:models\/)?gemini-(?:3-pro|3\.1-flash)-image-preview$/i.test(String(model).trim())) return '2026-06-25';
  }

  function matchCanvasCapabilities(kind, model, name, protocol, baseUrl) {
    if (!Object.hasOwn(rules, kind) || !String(model || '').trim() || canonical(model) === 'auto') return;
    if (canvasRetiredOn(kind, model, baseUrl)) return;
    // A workflow, not its checkpoint name, owns the input slots.
    if (protocol === 'comfyui') return;
    if (kind === 'image' && protocol === 'a1111') return { profile: 'A1111 · img2img', ...image(1, true, true) };
    if (kind === 'image' && protocol === 'stability' && canonical(model) === 'core') {
      return { profile: 'Stable Image Core', ...image(0) };
    }
    const byId = identify(kind, model);
    const alias = shortLabels.get(byId?.profile)?.test(canonical(name))
      ? undefined : identify(kind, name);
    if (byId === null || byId && (alias === null || alias && byId.profile !== alias.profile)) return;
    const result = byId || alias || undefined;
    if (!result) return;
    if (kind === 'image' && ['GPT Image', 'Seedream 4 / 5 Lite', 'Seedream 5 Pro / Flash / 5.5',
        'Qwen Image 2.1', 'MOSS Image'].includes(result.profile)) result.negative = false;
    if (kind === 'image' && protocol === 'fal' && result.profile === 'FLUX.2 Pro / Max / Flex'
      && /(?:^|-)flux-?2-?pro$/.test(canonical(model))) return { ...result, images: 9 };
    // The supported mask encoding depends on the actual API, not a relay alias.
    if (kind === 'image' && result.mask && !((protocol === 'openai-images' && result.profile === 'GPT Image')
      || (protocol === 'ideogram' && result.profile.startsWith('Ideogram ')))) {
      return { ...result, mask: false, outpaint: false };
    }
    return result;
  }

  const maxValues = { image: { images: 16 } };
  function normalizeCanvasCapabilities(kind, value) {
    if (!Object.hasOwn(rules, kind) || !value || typeof value !== 'object' || Array.isArray(value)) return;
    if (value.mode === 'auto') return { mode: 'auto' };
    if (value.mode !== 'manual') return;
    const out = { mode: 'manual', generate: value.generate !== false };
    if (value.layout === true) out.layout = true;
    if (value.negative === false) out.negative = false;
    out.mask = value.mask === true;
    out.outpaint = value.outpaint === true;
    out.images = Number.isInteger(value.images) && value.images > 0 ? Math.min(maxValues.image.images, value.images) : 0;
    if (!out.images) out.outpaint = out.mask = false;
    return out;
  }
  return { matchCanvasCapabilities, normalizeCanvasCapabilities, canvasMaxValues: maxValues };
}
export const { matchCanvasCapabilities, normalizeCanvasCapabilities } = createImageContract();

// Keep these bounds aligned with the concrete request builders. An
// oversized request should be rejected before a provider drops references.
function imageLimit(adapter, model) {
  if (adapter.maxEditImages) return adapter.maxEditImages;
  if (['a1111', 'recraft'].includes(adapter.id)) return 1;
  if (adapter.id === 'modelscope') return 10;
  if (adapter.id === 'bfl') return /^flux-3/i.test(model) ? 10 : /kontext|ultra/i.test(model) ? 4 : 8;
  if (adapter.id === 'dashscope-qwen-image') return /^qwen-image-2[.-]1(?:-|$)/i.test(model) ? 10 : 3;
  return 16;
}

// Both editors send local pixels. Direct tool calls with a caller-supplied
// mask still require an explicit mask field and can use URL-only transports.
function regionEditorOptions(provider, model, adapter) {
  const entry = provider.modelOptions?.[model];
  const saved = normalizeCanvasCapabilities('image', entry?.canvasCapabilities);
  const input = imageMaskInput(provider, model, adapter, true);
  if (!input) return;
  // With no override, allow an explicit mask field or a known native
  // model/transport pair. Unknown models never inherit a guessed mask.
  if (!saved && entry?.mask?.enabled) return { modes: ['inpaint', 'outpaint'], format: input.format };
  const config = saved?.mode === 'manual' ? saved
    : matchCanvasCapabilities('image', model, provider.names?.[model], adapter.id, provider.baseUrl);
  if (!config?.images || (adapter.id === 'comfyui' && config.images < 2)) return;
  const modes = [];
  if (config.mask) modes.push('inpaint');
  if (config.outpaint) modes.push('outpaint');
  if (modes.length) return { modes, format: input.format };
}

export function imageEditorOptions(provider, model, adapter) {
  const region = regionEditorOptions(provider, model, adapter);
  const saved = normalizeCanvasCapabilities('image', provider.modelOptions?.[model]?.canvasCapabilities);
  const limits = saved?.mode === 'auto'
    ? matchCanvasCapabilities('image', model, provider.names?.[model], adapter.id, provider.baseUrl) : saved;
  if (limits?.images === 0 || !supportsCameraEdit(provider, model, adapter)) return region;
  const modes = [...(region?.modes || []), 'camera'];
  const known = limits || matchCanvasCapabilities('image', model, provider.names?.[model], adapter.id, provider.baseUrl);
  const ceiling = adapter.operations?.edit?.maxImages;
  const maxRefs = adapter.id === 'comfyui' ? 1
    : Math.min(MAX_REFS, imageLimit(adapter, model), ceiling ?? MAX_REFS, known?.images ?? MAX_REFS);
  if (maxRefs < 1) return { ...region, modes };
  return { ...region, modes: [...modes, 'layout'], maxRefs };
}
