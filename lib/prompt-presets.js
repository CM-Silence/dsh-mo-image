import { createHash } from 'node:crypto';

const PLACEHOLDER = '{prompt}';

const EXAMPLES = {
  image: [
    { id: 'example-image-turnaround', name: '角色三视图', content: '角色设定：{prompt}。白底横向三栏，从左到右分别画同一角色的正面、正侧面和背面。全身入画，自然站立；三栏头顶和脚底对齐，保持身高、服装层次、配色与配件位置一致。' },
    { id: 'example-image-anime', name: '动漫赛璐璐插画', content: '画一张以「{prompt}」为主体的二维动漫插画。用粗细变化的线条勾出轮廓，阴影分成两档清晰色块；背景降低饱和度，让主体的表情和动作一眼可读。' },
    { id: 'example-image-pixel', name: '像素游戏道具', content: '像素 RPG 背包中的单件道具：{prompt}。以 32×32 像素网格设计，居中留边，用有限色板和左上方高光表现材质。放大时保留方形像素边缘，纯色背景，无文字或界面。' },
    { id: 'example-image-isometric', name: '等距游戏场景', content: '将「{prompt}」画成一块完整的等距游戏地图地块。用俯视三分之四视角展示地面和两个侧面，沿一条清晰路径安排入口、地标和终点，柔和阴影标出物体的落点。' }
  ],
  audio: [
    { id: 'example-audio-narration', name: '语音 · 开场白', content: '晚上好。把耳机戴好，今天的故事，从一封没有寄出的信开始。' },
    { id: 'example-audio-foley', name: '音效 · 动作拟音', content: '近距离录制一次动作：{prompt}。起音清晰，保留接触瞬间的材质细节，让余响自然消退。背景安静，无音乐和人声。' },
    { id: 'example-audio-music', name: '配乐 · 探索场景', content: '为「{prompt}」创作可循环的游戏探索配乐。中慢速四拍，木琴演奏简短动机，拨弦低音轻轻回应；末小节回到开头和声，无人声。' }
  ],
  video: [
    { id: 'example-video-push', name: '电影感缓慢推镜', content: '单一连续镜头拍摄「{prompt}」。从交代环境的中远景开始，镜头平稳向主体推进，焦点逐渐落在关键细节上，最后短暂停留。保持光线方向和主体外观连续。' },
    { id: 'example-video-orbit', name: '产品环绕展示', content: '产品：{prompt}。置于简洁的摄影台，产品静止；镜头从正面沿水平圆弧缓慢移动至侧面，保持距离和高度一致，让柔光反射沿表面滑过。全程不切镜。' },
    { id: 'example-video-loop', name: '循环环境镜头', content: '固定机位拍摄「{prompt}」。场景中只有一个细微而周期性的动作，让它缓慢完成一个周期。保持曝光和构图稳定，结尾回到开头的姿态，便于无缝循环。' }
  ]
};

export function normalizePromptLibraries(raw) {
  // The old shared list had no media category. Preserve its IDs and independent copies in each library.
  const legacy = Array.isArray(raw) ? raw : [];
  return Object.fromEntries(Object.entries(EXAMPLES).map(([kind, examples]) => {
    const items = Array.isArray(raw?.[kind]) ? raw[kind]
      : [...legacy, ...examples.filter((sample) => !legacy.some((item) => item?.id === sample.id))];
    const presets = items.filter((item) => typeof item?.id === 'string' && item.id && typeof item.name === 'string'
      && item.name.trim() && typeof item.content === 'string' && item.content.trim())
      .map(({ id, name, content }) => ({ id, name: Array.from(name.trim()).slice(0, 20).join(''), content }));
    return [kind, presets];
  }));
}

export function presetTemplate(preset) {
  return preset?.content.includes(PLACEHOLDER) ? preset.content : undefined;
}

export function promptOptimizationEnabled(preset, preference) {
  return preference !== false && (!preset || Boolean(presetTemplate(preset)));
}

export function presetPromptGuide(template, optimize, modelGuide = '') {
  if (!template) return '系统直接使用选中的提示词预设，省略 prompt。';
  const slot = '根据 promptPreset.template 的上下文，仅用 prompt 提供 {prompt} 处要填入的内容，不要重复预设文字。';
  return slot + (optimize
    ? '提示词优化：On。按当前模型的写法只优化填入内容，以预设上下文为准，保留用户指定的原文。' + modelGuide
    : '提示词优化：Off。沿用用户原话，不要扩写。');
}

export function renderPresetPrompt(preset, input) {
  if (!preset) return input;
  const template = presetTemplate(preset);
  if (!template) return preset.content;
  if (typeof input !== 'string' || !input.trim()) return undefined;
  return template.replaceAll(PLACEHOLDER, () => input);
}

export function selectedPromptPreset(defaults, selection = defaults, kind = 'image') {
  if (!selection?.promptPresetId) return undefined;
  return defaults?.promptPresets?.[kind]?.find((preset) => preset.id === selection.promptPresetId);
}

// Only templates need to expose their surrounding text for the model to fill the slot.
export function presetSettings(preset) {
  return preset ? { promptPreset: {
    name: preset.name, ...(presetTemplate(preset) && { template: preset.content }),
    revision: createHash('sha256').update(JSON.stringify([preset.id, preset.content])).digest('hex').slice(0, 16)
  } } : {};
}
