import { selectedPromptPreset, presetSettings, presetTemplate, presetPromptGuide, promptOptimizationEnabled } from './prompt-presets.js';
/**
 * 生图提示词「方言」描述层。
 *
 * 同一个提示词写给不同模型，效果差别很大：
 *   GPT-Image / DALL·E 3 / FLUX / Nano Banana 更吃自然语言；
 *   Seedream / Qwen-Image / 通义万相 / Kolors 更吃中文叙事；
 *   Stable Diffusion 仍常用短语标签 + negative prompt。
 *
 * 这里只放「怎么写」的知识，不发请求。插件在系统提示词里按当前模型
 * 注入对应规则，完整模板放在 skills/ 里按需加载。
 */

export const GENERATION_FORMULA = '主体 + 动作 + 环境 + 艺术风格 + 光影 + 构图 + 限制条件';
export const EDITING_FORMULA = '动作动词 + 目标元素 + 期望变化 + 风格细节';

function languageLabel(language) {
  if (language === 'en') return '英文优先';
  if (language === 'zh') return '中文优先';
  return '中英皆可，默认跟随用户';
}

/**
 * 模型族 → 提示词写法。match 只看模型 ID，adapter 是模型 ID 认不出时的兜底。
 * 顺序有意义：越具体的族越靠前。
 *
 * `adapter` 只收**还存在的协议 id**：gpt-image / dall-e-3 这两族原来靠 adapter 兜底，
 * 协议合并成 openai-images 之后那个 id 已经不存在（同一条协议下两个族要的写法还相反），
 * 兜底交给它们自己的 match；volcengine-ark 同理（seedream / doubao 的 match 已覆盖）。
 */
const PROFILES = [
  {
    id: 'gpt-image',
    label: 'OpenAI GPT-Image',
    match: /gpt-?image|chatgpt-?image/i,
    language: 'en',
    supportsNegative: false,
    supportsEdit: true,
    textRendering: 'strong',
    rules: [
      '结构：场景/背景 → 主体 → 关键细节 → 明确约束；不要只堆关键词。',
      '先写用途与画幅（电商主图/海报/UI/信息图/摄影），用位置词安排布局和留白。',
      '图中文字用引号原样写出，并指定字体、颜色、大小、位置。'
    ],
    editRule: '只改指定元素，保持身份、构图、文字、光线和背景不变。'
  },
  {
    id: 'dall-e-3',
    label: 'OpenAI DALL·E 3',
    match: /dall-?e-?3/i,
    language: 'en',
    supportsNegative: false,
    supportsEdit: false,
    textRendering: 'weak',
    rules: [
      '用完整自然语言段落（2–5 句），不要关键词列表或标签堆叠。',
      '写清主体、动作、场景、媒介/风格、光线和氛围；细节要明确。',
      '文字渲染弱：避免长文字和 logo；不要用 no/without 否定句。'
    ],
    editRule: '不适合参考图编辑；需要编辑时换用 GPT-Image、Seedream、Nano Banana 等。'
  },
  {
    id: 'nano-banana',
    label: 'Google Nano Banana / Gemini Image',
    match: /nano-?banana|gemini.*(?:image|flash)|imagen/i,
    language: 'any',
    supportsNegative: false,
    supportsEdit: true,
    textRendering: 'strong',
    rules: [
      '自然语言叙事：先主体/动作/场景，再构图、风格、镜头；不要只列关键词。',
      '正向描述：说“空荡的街道”而不是“没有车”。',
      '参考图公式：参考图 + 关系指令 + 新场景；按图1/图2说明用途。'
    ],
    editRule: '强动词开头，只改指定区域，明确保持主体、构图和风格。'
  },
  {
    id: 'seedream',
    label: '字节 Seedream',
    match: /seedream|doubao.*(?:image|t2i)/i,
    language: 'zh',
    supportsNegative: false,
    supportsEdit: true,
    textRendering: 'strong',
    rules: [
      '简洁连贯的中文自然语言：主体 + 行为 + 环境，再补风格、色彩、光影、构图。',
      '不要关键词堆砌；说明用途/类型（海报/电商/角色设定/分镜）和画幅。',
      '支持图1/图2参考和多图输入，按顺序说明每张图的作用。'
    ],
    editRule: '只说清改哪个对象、怎么改、其余保持不变；不要用“它/那个”指代。'
  },
  {
    id: 'qwen-image',
    label: '阿里 Qwen-Image',
    match: /qwen.*image|qwen-?image/i,
    language: 'zh',
    supportsNegative: true,
    supportsEdit: true,
    textRendering: 'strong',
    rules: [
      '中文或英文自然语言，主体、场景、风格、构图写具体；支持长提示词和复杂版面。',
      '文字渲染强：文字放引号中，指定字体、颜色、位置和层级。',
      '需要精确控制时，把“必须出现/必须保留”的内容写成清单。'
    ],
    editRule: '只改指定区域，保持文字、版式和主体不变。'
  },
  {
    id: 'flux',
    label: 'Black Forest Labs FLUX',
    match: /flux|kontext/i,
    language: 'en',
    supportsNegative: false,
    supportsEdit: true,
    textRendering: 'weak',
    rules: [
      '自然语言散文，主体和动作前置；30–80 词最佳，最多约 512 tokens。',
      '顺序：主体 + 动作 + 风格/媒介 + 环境 + 光线 + 镜头/技术细节。',
      'Kontext 编辑：明确“改什么 + 保持什么”，参考图按图1/图2指代。'
    ],
    editRule: 'Kontext 编辑只改目标元素，保持主体、构图、背景和风格一致。'
  },
  {
    id: 'stable-diffusion',
    label: 'Stable Diffusion / Stability',
    match: /stable-?diffusion|sdxl|sd-?3|sd3|stable-image/i,
    adapter: 'stability',
    language: 'en',
    supportsNegative: true,
    supportsEdit: true,
    textRendering: 'weak',
    rules: [
      'SD3.5 用自然语言段落；SDXL/1.5 用逗号分隔的短语标签。',
      '写清风格/媒介、主体、构图、光线、色彩；避免互相冲突的风格词。',
      '文字渲染弱；编辑时说明保留区域和修改区域。'
    ],
    editRule: '说明保留区域和修改区域；需要局部重绘时优先用支持蒙版的模型。'
  },
  {
    id: 'wanx',
    label: '阿里通义万相',
    match: /wanx|wan-?xiang|tongyi.*wan/i,
    adapter: 'dashscope-wanx',
    language: 'zh',
    supportsNegative: true,
    supportsEdit: false,
    textRendering: 'fair',
    rules: [
      '中文自然语言：主体 + 场景 + 风格 + 光影 + 构图，简洁具体。',
      '写清画幅和用途；避免长文字渲染；用可画的细节替代抽象形容词。'
    ],
    editRule: '编辑能力有限；需要局部修改时换支持编辑的模型。'
  },
  {
    id: 'kolors',
    label: '快手 Kolors',
    match: /kolors/i,
    language: 'zh',
    supportsNegative: true,
    supportsEdit: true,
    textRendering: 'fair',
    rules: [
      '中文自然语言，主体、场景、风格、光线、构图写具体；写实/插画均可。',
      '写清人物年龄、发型、服装、材质等可画细节；避免长文字。'
    ],
    editRule: '只改指定对象，保持人物身份、构图和光线不变。'
  }
];

const GENERIC_PROFILE = {
  id: 'generic',
  label: '通用 OpenAI Images 兼容模型',
  match: null,
  adapter: '',
  language: 'any',
  supportsNegative: false,
  supportsEdit: true,
  textRendering: 'fair',
  rules: [
    '自然语言写清主体、动作、环境、风格、光影、构图和限制条件。',
    '具体到材质、颜色、镜头和光线；避免关键词堆砌和空泛质量词。',
    '图中文字用引号；编辑时只改 X，其余保持不变，按图1/图2指代参考图。'
  ],
  editRule: '只改 X，其余保持不变。'
};

export function listPromptProfiles() {
  return PROFILES.map((profile) => ({ id: profile.id, label: profile.label }))
    .concat([{ id: GENERIC_PROFILE.id, label: GENERIC_PROFILE.label }]);
}

/**
 * 按模型 ID 选提示词写法；模型 ID 认不出时退回适配器族。
 * @param {string} modelId
 * @param {{id?: string}|string|null} adapter
 */
export function resolvePromptProfile(modelId, adapter) {
  const model = String(modelId || '');
  for (const profile of PROFILES) {
    if (profile.match && profile.match.test(model)) return profile;
  }
  const adapterId = typeof adapter === 'string' ? adapter : String((adapter && adapter.id) || '');
  if (adapterId) {
    const hit = PROFILES.find((profile) => profile.adapter === adapterId);
    if (hit) return hit;
  }
  return GENERIC_PROFILE;
}

export function describePromptProfile(profile) {
  return profile ? profile.id + ' (' + profile.label + ')' : '';
}

/**
 * 生图前必读的当前配置：给模型看的最小 JSON。
 * 只靠系统提示词时，多轮之后模型会按上一条提示词的习惯继续写，换了模型、关了优化都不看；
 * 把当前状态放进工具结果，能让它每次写之前重读一遍。
 * 非 Auto 模式不带模型清单——清单只在 Auto 模式需要挑模型时才出现。
 * @param {{provider?: object, model?: string, adapter?: {id?: string}|null, models?: string[], promptOptimization?: boolean}} state
 */
/** 尺寸这类参数旧配置里可能存成了 STRING，读的时候按名字纠正一次。 */
const NUMERIC_ROLES = new Set(['width', 'height', 'seed', 'steps', 'batch_size']);

function paramType(param) {
  const type = String(param.type || 'STRING');
  if (NUMERIC_ROLES.has(param.name) && (type === 'STRING' || type === 'string')) return 'INT';
  return type;
}

function qualitySettings(state, catalog) {
  if (!state || (!catalog && state.qualitySpec === undefined)) return {};
  const automatic = state.defaults?.quality === 'auto';
  if (catalog) return { qualityMode: automatic ? 'auto' : 'fixed' };
  if (!state.qualitySpec) return { qualityMode: 'unsupported' };
  if (!automatic) return { qualityMode: 'fixed' };
  return {
    qualityMode: 'auto',
    qualityOptions: state.qualitySpec.options.map((item) => item.value).filter((value) => value !== 'auto')
  };
}

function qualityRuleText(settings) {
  if (settings.qualityMode === 'auto') {
    return '质量为自动：可从 qualityOptions 选一个档位传 quality，不传则用上游默认。目录缺少档位时按候选查询。';
  }
  if (settings.qualityMode === 'fixed') return '质量由选择器固定，不要传 quality。';
  if (settings.qualityMode === 'unsupported') return '当前模型没有独立质量档位，不要传 quality。';
  return '';
}

function imagePromptSettings(state) {
  const preset = selectedPromptPreset(state?.defaults);
  const optimized = promptOptimizationEnabled(preset, state?.promptOptimization ?? state?.defaults?.promptOptimization);
  return { preset, optimized };
}

export function settingsPayload(state, { includeParamDetails = false } = {}) {
  const provider = (state && state.provider) || null;
  const model = String((state && state.model) || '').trim();
  const { preset, optimized } = imagePromptSettings(state);
  const catalog = model === 'auto' && !includeParamDetails;
  const payload = {
    provider: provider ? String(provider.id || '') : '',
    model: model,
    promptOptimization: optimized,
    ...presetSettings(preset),
    outputLimit: state?.defaults?.outputLimit !== false,
    proactiveRead: state?.defaults?.proactiveRead === true,
    canEdit: Boolean(state && state.canEdit),
    ...(state?.maskFormat && { maskFormat: state.maskFormat, ...(state.maskRequiresUrl && { maskRequiresUrl: true }) }),
    // 自动尺寸下模型可以自己填 size；固定尺寸下选择器说了算。
    sizeMode: state && state.sizeMode === 'fixed' ? 'fixed' : 'auto',
    ...qualitySettings(state, catalog),
    hint: ''
  };
  if (!model) {
    payload.hint = '还没有选择生图模型，请让用户先到设置里选一个';
    return payload;
  }
  const qualityHint = qualityRuleText(payload);
  const profile = catalog ? null : resolvePromptProfile(model, state?.adapter);
  if (preset) {
    // Presets only take the slot text. The normal hint may also suggest a separate negative prompt.
    payload.hint = presetPromptGuide(payload.promptPreset.template, optimized, profile?.rules[0]).replace(/。$/, '');
  } else if (catalog) {
    payload.hint = optimized ? '按所选模型的方言写' : '直接用用户原话，不要扩写';
  } else {
    payload.hint = optimized ? (PROFILE_HINTS[profile.id] || profile.label) : '直接用用户原话，不要扩写，不要补 negative prompt';
  }
  if (catalog) {
    payload.hint += '；要确认某个候选的尺寸、编辑能力或可调参数时，传该 model 给 mo_image_settings。';
    if (qualityHint) payload.hint += ' ' + qualityHint;
    payload.models = (Array.isArray(state && state.models) ? state.models : []).filter(Boolean).map(String);
    // 改图只在能图生图的模型里选；没传 model 时插件会自动取第一个。
    payload.editModels = (Array.isArray(state && state.editModels) ? state.editModels : []).filter(Boolean).map(String);
    if (state?.referenceWorkflows?.length) {
      payload.referenceModelIndexes = state.referenceWorkflows.map((item) => item.index);
    }
    return payload;
  }
  const sizeMode = payload.sizeMode;
  if (state?.control && (sizeMode === 'auto' || state.control === 'prompt')) payload.control = String(state.control);
  if (sizeMode === 'fixed') {
    payload.hint += '；尺寸已固定，不要填 size，用户要别的形状就让他去选择器改';
  } else {
    if (state && Array.isArray(state.sizeOptions) && state.sizeOptions.length) {
      payload.sizeOptions = state.sizeOptions.map(String);
    }
    payload.hint += '；尺寸交给模型：可按构图或用户要求填 size（如 1024x1536），默认尺寸合适时留空';
  }
  if (qualityHint) payload.hint += '；' + qualityHint;
  if (state?.referenceImages?.length) {
    payload.referenceImages = state.referenceImages.map(({ index, purpose }) => ({
      index, ...(purpose ? { purpose } : {})
    }));
  }
  const workflowParams = Array.isArray(state && state.workflowParams)
    ? state.workflowParams.filter((param) => param && param.expose !== false)
    : [];
  if (workflowParams.length) {
    // 参数只走结构化的 params，hint 里不再重复列一遍名字。
    // 名字叫 workflowParams 是历史原因：清单里现在既有工作流行，也有 HTTP 参数行（A1111 / 通用路径）。
    payload.params = workflowParams.map((param) => {
      const out = { name: param.name, type: paramType(param) };
      if (Array.isArray(param.options)) out.options = param.options;
      if (param.description) out.description = param.description;
      if (includeParamDetails && param.default !== undefined && param.default !== '') out.default = param.default;
      return out;
    });
    payload.hint += '；可用 params 覆盖这些参数，不传就用默认值';
  }
  return payload;
}

/** The structured result retains the original shape. The model sees each ID only once. */
export function settingsForModel(payload) {
  if (!Array.isArray(payload?.models) || !Array.isArray(payload?.editModels)) return payload;
  const { editModels, models, ...settings } = payload;
  const editable = new Set(editModels);
  const indexes = [];
  for (const [index, model] of models.entries()) if (editable.has(model)) indexes.push(index);
  const editModelIndexes = indexes.length && indexes.length === models.length ? 'all' : indexes;
  return { ...settings, models, editModelIndexes };
}

const OPTIMIZE_PROMPT = '- 优化粗略需求，保留主体、限制、指定语言和逐字文本；已有适用成稿或用户要求原样时直接用。';
const REUSE_GUIDANCE = '- 复用上下文已有写法；缺少所需指引时才加载相应 skill。';

/** 每个模型族一句最短提示：就是 mo_image_settings 里 hint 的内容，别的都不要。 */
const PROFILE_HINTS = {
  'gpt-image': '自然语言：场景→主体→细节→约束；英文优先；无 negative prompt',
  'dall-e-3': '完整自然语言段落；英文优先；无 negative prompt',
  'nano-banana': '自然语言叙事，正向描述；中英皆可',
  seedream: '简洁中文叙事，主体+行为+环境；中文优先',
  'qwen-image': '中文自然语言，可用 negative prompt；中文优先',
  flux: '自然语言散文，主体+动作前置，30–80 词；英文优先；无 negative prompt',
  'stable-diffusion': '自然语言段落或短语标签；英文优先；可用 negative prompt',
  wanx: '中文自然语言，简洁具体；可用 negative prompt',
  kolors: '中文自然语言；可用 negative prompt',
  generic: '自然语言写清主体、动作、环境、风格、光影、构图；中英皆可'
};

/**
 * 生成注入系统提示词的那一节。没有当前模型时返回空串，整节省略。
 * @param {{model?: string, adapter?: {id?: string}|null, editModel?: string, editAdapter?: {id?: string}|null, promptOptimization?: boolean}} state
 */
/** 交付与选择权的硬约束：对话模型只负责把提示词交出去，不评判、不换模型。 */
const DELIVERY_RULES = [
  '- 只交付图片行。除非用户明确要求看图或解说，否则不读取成品、不评价画质、不描述画面。',
  '- 只用选择器里的提供商和模型：不要自行切换，也不要用本地生图、建模、脚本绘图替代。',
  '- 明确失败可调整参数，沿用原模型和序号最多重试 3 次。结果不明不重发，需换模型可以问用户。',
  '- 收到 needsSettings：应用同一步返回的设置，只调整受影响的内容，再发起新调用。'
];

/**
 * 配置状态标记：提示词节里放占位符，由宿主按当前会话插值，所以模型每一步看到的
 * 都是这一刻的状态，而不是注册提示词时的旧值。
 */
export const CONFIG_STATE_VARIABLE = 'mo_image_config';
export const CONFIG_STATE_MARKER = '{{' + CONFIG_STATE_VARIABLE + '}}';

const CONFIG_STATE_TEXT = {
  unread: '本会话还没读过 —— 先调用 mo_image_settings；若返回 unknown tool，直接调用生图/改图工具接收配置',
  stale: '用户刚改过 —— 直接调用生图/改图工具接收增量',
  refresh: '需要重新对齐完整配置 —— 直接调用生图/改图工具接收完整配置',
  fresh: '和上次读到的一致 —— 仍在上下文就不用再读；缺少时用 refresh:true'
};

/**
 * 把配置状态翻成模型能直接照做的一句话。
 * @param {'unread'|'stale'|'refresh'|'fresh'} state
 */
export function configStateText(state, canRead = true) {
  if (state === 'unread' && !canRead) {
    return '本会话还没读过 —— 直接调用生图/改图工具接收配置';
  }
  return CONFIG_STATE_TEXT[state] || CONFIG_STATE_TEXT.unread;
}

/** Auto 行：用户把选择器设为 Auto 时，模型选择权才下放给对话模型。 */
function autoSectionText(state, marker, preset, optimized) {
  return [
    '<mo-image-prompt>',
    '仅生成/编辑图片时使用，其他任务忽略。',
    ...(marker ? ['- 配置状态：' + marker] : []),
    '- 当前模型：Auto。用设置结果中 models 的原始 ID。',
    '- 生图传 model；改图从 editModelIndexes 选，或省略以使用首个可改图模型。',
    '- 缺少候选细节或 candidateRevision 变化时，查询 mo_image_settings({ model })。',
    preset ? presetPromptGuide(presetTemplate(preset), optimized) : optimized
      ? '- 提示词优化：On，按所选模型的方言写。'
      : '- 提示词优化：Off，直接用用户原话，不要扩写，不要套用公式或自动补 negative_prompt。只有用户明确要求优化时才改写。',
    ...(optimized ? [OPTIMIZE_PROMPT] : []),
    REUSE_GUIDANCE,
    sizeRuleText(state, { modelByPicker: false }),
    qualityRuleText(qualitySettings(state, true)),
    ...DELIVERY_RULES,
    '</mo-image-prompt>'
  ].join('\n');
}

/**
 * 尺寸那句话。必须和 settingsPayload 的 sizeMode 一致：
 * 固定尺寸下模型不许传 size，自动尺寸下只有它能决定尺寸。
 * 按模型支持的格式说明怎么填 size，以及尺寸何时会自动写进提示词。
 */
export function sizeRuleText(state, options) {
  const mode = state && state.sizeMode === 'fixed' ? 'fixed' : 'auto';
  const control = String((state && state.control) || '');
  const modelByPicker = !(options && options.modelByPicker === false);
  const tail = modelByPicker
    ? '提供商和模型同样由选择器控制。'
    : '模型必须从当前提供商的目录里选，提供商不能换。';
  const parts = [];
  if (mode === 'fixed') {
    parts.push('- 尺寸由选择器固定，不要传 size；要别的尺寸让用户去选择器改。' + tail);
  } else {
    const sizeValues = Array.isArray(state && state.sizeOptions) ? state.sizeOptions.filter(Boolean) : [];
    parts.push('- 尺寸由你决定：可按构图或用户要求传 size（如 1024x1536），默认尺寸合适时省略；' + tail
      + (sizeValues.length ? '可选尺寸：' + sizeValues.join(' / ') : ''));
  }
  if (mode === 'auto' && control === 'aspect') {
    parts.push('- 该模型只吃宽高比：size 给 3:4 这类比例即可。');
  } else if (control === 'prompt' && !selectedPromptPreset(state?.defaults)) {
    parts.push('- 该模型不收尺寸：尺寸会自动写进提示词，不要重复写。');
  }
  return parts.join('\n');
}

/**
 * 生图提示词节。没有当前模型时返回空串，整节省略。
 * @param {object} state 当前生图配置
 * @param {string} [marker] 配置状态占位符；宿主不能插值时省略，这一行就不出现
 */
export function promptSectionText(state, marker, editors) {
  const section = imagePromptSection(state, marker);
  if (!section || !editors?.length) return section;
  const choices = editors.map(mode => ({ outpaint: '扩图/延展边缘用 outpaint', inpaint: '涂蒙版/局部重绘用 inpaint',
    camera: '多角度/更换机位用 camera（角度由用户在编辑器内设置）',
    layout: '区域构图/多个框分别描述或配图用 layout（可省略背景图，用户在编辑器内逐框添加参考图）' })[mode]);
  return section.replace('</mo-image-prompt>', [
    '- ' + choices.join('，') + '。用户需要这些操作且未提供成品蒙版时，调用 mo_image_edit 的 editor 参数，附原图（可省略）和修改要求。只提示点击回复下方的编辑按钮，等待用户确认，勿直接生成。',
    '</mo-image-prompt>'
  ].join('\n'));
}

function imagePromptSection(state, marker) {
  const model = String((state && state.model) || '').trim();
  if (!model) return '';
  const { preset, optimized } = imagePromptSettings(state);
  if (model === 'auto') return autoSectionText(state, marker, preset, optimized);
  if (preset && !optimized) {
    return ['<mo-image-prompt>', '仅生成/编辑图片时使用，其他任务忽略。', marker && '- 配置状态：' + marker, '- 当前模型：' + model,
      presetPromptGuide(presetTemplate(preset), false), sizeRuleText(state), qualityRuleText(qualitySettings(state, false)),
      ...DELIVERY_RULES, '</mo-image-prompt>'].filter(Boolean).join('\n');
  }
  if (!optimized) {
    return [
      '<mo-image-prompt>',
      '仅生成/编辑图片时使用，其他任务忽略。',
      ...(marker ? ['- 配置状态：' + marker] : []),
      '- 当前模型：' + model + '；提示词优化：Off。',
      ...(state && state.canEdit === false ? ['- 该模型不支持图生图：微调/重做先换支持编辑的模型。'] : []),
      '- 不用传 model：用选择器里的当前模型；传了不一致的值会被拒绝。',
      '- 直接把用户原话当 prompt：不要扩写、改写，不补风格/光线/构图，不替用户做提示词工程。',
      '- 只做最低限度整理：保留主体、动作、文字、语言和限制；分段可原样拼接，不加用户没说的内容。',
      '- 不要自动补 negative_prompt：用户没说的排除项不加。',
      sizeRuleText(state),
      ...(state?.qualitySpec !== undefined ? [qualityRuleText(qualitySettings(state, false))] : []),
      '- 不要套用公式或模板。',
      REUSE_GUIDANCE,
      '- 只有用户明确要求“优化/改写提示词”时，才按当前模型方言改写，并说明是应要求改写。',
      '- 编辑时 prompt 同样只写原话或最小必要修改；images 按用户指定的参考图传。',
      ...DELIVERY_RULES,
      '</mo-image-prompt>'
    ].join('\n');
  }
  const profile = resolvePromptProfile(model, (state && state.adapter) || null);
  const editModel = String((state && state.editModel) || '').trim();
  const editProfile = editModel && editModel !== model
    ? resolvePromptProfile(editModel, (state && state.editAdapter) || (state && state.adapter) || null)
    : null;

  const lines = [];
  lines.push('<mo-image-prompt>');
  lines.push('仅生成/编辑图片时使用，其他任务忽略。');
  if (marker) lines.push('- 配置状态：' + marker);
  lines.push('- 当前模型：' + model + '（' + profile.label + '），按其方言写。');
  if (preset) lines.push(presetPromptGuide(presetTemplate(preset), true));
  lines.push(OPTIMIZE_PROMPT);
  if (state && state.canEdit === false) lines.push('- 该模型不支持图生图：微调/重做先换支持编辑的模型。');
  lines.push('- 不用传 model：用选择器里的当前模型；传了不一致的值会被拒绝。');
  for (const rule of DELIVERY_RULES) lines.push(rule);
  lines.push('生成公式：' + GENERATION_FORMULA + '。');
  for (const rule of profile.rules) lines.push('- ' + rule);
  if (preset) lines.push('- 使用预设时不要传 negative_prompt。');
  else lines.push('- ' + (profile.supportsNegative
    ? '支持 negative prompt：把畸变、水印、多余文字等放进 negative_prompt。'
    : '无 negative prompt：用正面描述和硬约束表达排除项。'));
  lines.push('- 提示词语言：' + languageLabel(profile.language) + '；用户明确指定时从用户。');
  lines.push(sizeRuleText(state));
  if (state?.qualitySpec !== undefined) lines.push(qualityRuleText(qualitySettings(state, false)));
  const exposedParams = Array.isArray(state && state.workflowParams) ? state.workflowParams : [];
  if (exposedParams.length) {
    lines.push('- 按需调整设置结果里的可调参数，拿不准就留空；额外指引见「参数调优」。');
  }
  lines.push('编辑公式：' + EDITING_FORMULA + '。');
  if (editProfile) {
    lines.push('编辑模型：' + editModel + '（' + editProfile.label + '）——' + editProfile.editRule);
  } else {
    lines.push('编辑：' + profile.editRule);
  }
  lines.push(REUSE_GUIDANCE);
  lines.push('</mo-image-prompt>');
  return lines.join('\n');
}
