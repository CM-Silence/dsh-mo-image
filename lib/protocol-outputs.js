import { outputProfile, outputProfiles } from './output-profiles.js';

/* ------------------------------- 通用网关（openai-images）的输出候选列表 */
/*
 * 一条 OpenAI 兼容网关的提交响应可能是四样东西，**顺序就是行为**：
 *   1. 直接出图（`data[0].url` / `data[0].b64_json`）；
 *   2. 任务包络（`task_id` / `polling_url` / `urls.get` …）；
 *   3. 202/302 + `Location`（没有任务体）；
 *   4. 都不是时，任意位置的图片（`decodeImagePayload` 的三轮扫描）。
 *
 * 迁移前这四步写死在 `image-execution.js` 的 `if (adapter.autoAsync)` 里；现在全在数据里。
 * 下面的键表与顺序**照抄** `adapter-kit.js` 的原常量，一个都没改；改动顺序就是行为变更。
 */

/** 任务包络的探测层：迁移前 taskNodes() 的访问顺序（顶层 → data → output → result）。 */
const TASK_NODE_PREFIXES = ['', 'data.', 'output.', 'result.'];
/** 键优先于层级：`data.task_id` 压过顶层的 `id`。 */
const taskPaths = (keys, suffixes) => keys.flatMap((key) => TASK_NODE_PREFIXES.flatMap(
  (prefix) => (suffixes || ['']).map((suffix) => prefix + key + suffix)
));

const GENERIC_TASK_ID_KEYS = [
  'task_id', 'taskId', 'job_id', 'jobId', 'request_id', 'requestId',
  'generation_id', 'generationId', 'prediction_id', 'predictionId', 'id'
];
const GENERIC_TASK_URL_KEYS = [
  'polling_url', 'pollingUrl', 'poll_url', 'pollUrl', 'status_url', 'statusUrl',
  'task_url', 'taskUrl', 'get_url', 'getUrl', 'result_url', 'resultUrl'
];
const GENERIC_STATUS_KEYS = ['task_status', 'taskStatus', 'status', 'state'];
const GENERIC_RESULT_KEYS = [
  'output_images', 'outputImages', 'images', 'image_urls', 'data', 'outputs', 'output',
  'result', 'results', 'artifacts', 'files', 'url', 'image_url', 'imageUrl', 'b64_json', 'base64', 'image'
];
const GENERIC_ERROR_KEYS = ['error', 'errors', 'fail_reason', 'error_message'];
const GENERIC_MESSAGE_KEYS = GENERIC_ERROR_KEYS.concat(['message', 'msg', 'detail', 'logs', 'reason']);
// 迁移前是三个 Set：成功 9 个词、失败 9 个词（比较时统一大写）。
const GENERIC_SUCCESS_WORDS = [
  'SUCCEED', 'SUCCEEDED', 'SUCCESS', 'SUCCESSFUL', 'COMPLETED', 'COMPLETE', 'DONE', 'FINISHED', 'READY'
];
const GENERIC_FAILURE_WORDS = [
  'FAILED', 'FAILURE', 'ERROR', 'CANCELED', 'CANCELLED', 'ABORTED', 'REJECTED', 'EXPIRED', 'MODERATED'
];

/**
 * 读轮询载荷的那一半（状态词 / 失败文案 / 结果图 / 退避），两条任务候选共用。
 * 包络从哪来（响应体 vs Location 头）不影响怎么读它。
 */
const GENERIC_TASK_READING = {
  // 状态词：键优先序 = task_status → taskStatus → status → state；每个键先看标量，
  // 再看它自己的 .status / .state（迁移前 statusTextOf 的嵌套分支）。
  statusPath: taskPaths(GENERIC_STATUS_KEYS, ['', '.status', '.state']),
  success: GENERIC_SUCCESS_WORDS.slice(),
  failure: GENERIC_FAILURE_WORDS.slice(),
  // 没有状态词但带错误字段也算失败（迁移前 taskErrorOf 的那条判断）。
  errorPath: taskPaths(GENERIC_ERROR_KEYS),
  // 失败文案：先错误字段，再 message / msg / detail / logs / reason，逐层深挖。
  failureMessagePath: taskPaths(GENERIC_MESSAGE_KEYS),
  // 结果字段：键表顺序（url 在 b64_json 之前），按层展开；最后 scan 兜底。
  resultPath: taskPaths(GENERIC_RESULT_KEYS),
  scan: true,
  intervalMs: 2000,
  timeoutMs: 300000,
  maxBytes: 32 * 1024 * 1024,
  emptyMessage: '生图接口没有返回图片'
};

/**
 * `openai-images` 的输出候选列表。**这不是「几种写法」，是一份判定顺序**：
 * 先认现成的图，再认任务包络，再认 Location，最后才是「随便哪儿找一张」。
 *
 * 两处与直觉不同的地方（都是迁移前的事实，不是笔误）：
 *   - 第一项**没有** `scan`：`scan` 一旦提前，带任务包络的响应里只要有个图片链接就会被当成
 *     最终结果，轮询再也不会发生（`generic-async` 的「顶层 url 不是图片要退回轮询」就是这条）；
 *   - `pick` 里 url 在 b64_json **之前**：同一份 `data[0]` 两样都有时，迁移前选的是 url
 *     （`taskImageOf` 的键表顺序），不是 base64（`decodeImagePayload` 的扫描顺序）。
 */
const GENERIC_GATEWAY_OUTPUT = outputProfiles([
  {
    kind: 'json',
    pick: [{ path: 'data.0.url', as: 'url' }, { path: 'data.0.b64_json', as: 'base64' }],
    maxBytes: 32 * 1024 * 1024,
    emptyMessage: '生图接口没有返回图片'
  },
  {
    kind: 'task',
    // 轮询地址的三种来源按「响应里给的 → 按 id 拼」排；派生规则的三条顺序照抄 taskPollUrls()。
    idPath: taskPaths(GENERIC_TASK_ID_KEYS),
    pollUrlPath: taskPaths(GENERIC_TASK_URL_KEYS.concat(['urls.get'])),
    path: ['{root}/v1/tasks/{taskId}', '/tasks/{taskId}', '{submitUrl}/{taskId}'],
    ...GENERIC_TASK_READING
  },
  {
    kind: 'task',
    // 202 + Location：任务体是空的，地址只在响应头里。放在包络之后、兜底扫描之前——
    // 迁移前就是这个顺序（先认包络，再认 Location，最后才扫描）。
    pollUrlFrom: 'location',
    ...GENERIC_TASK_READING
  },
  {
    kind: 'json',
    scan: true,
    maxBytes: 32 * 1024 * 1024,
    emptyMessage: '生图接口没有返回图片'
  }
], 'openai-images');

// 协议默认值与显式返回格式共用同一份已校验的描述符。
export const PROTOCOL_OUTPUTS = Object.freeze({
  'openai-images': GENERIC_GATEWAY_OUTPUT,
  // Explicit opt-in. Read only result fields, never recursively scan the
  // prompt, reference images, safety thumbnails or the entire task object.
  'relay-images': outputProfile({
    kind: 'json', requireFinal: true,
    from: [
      { path: 'data[]', any: ['b64_json', 'url', 'image_url.url', 'image_url', ''] },
      { path: 'output[]', where: [{ path: 'type', equals: 'image_generation_call' },
        ...['in_progress', 'failed', 'cancelled', 'incomplete'].map(notEquals => ({ path: 'status', notEquals }))], any: ['result'] },
      { path: 'candidates.0.content.parts[]', select: 'last', where: [{ path: 'thought', notEquals: true }],
        any: ['inlineData.data', 'inline_data.data', 'fileData.fileUri', 'file_data.file_uri'] },
      { path: 'choices.0.message.images[]', any: ['image_url.url', 'imageUrl.url', 'url', ''] },
      ...['choices.0.message', 'output.choices.0.message', 'run.output.output.choices.0.message']
        .map(prefix => ({ path: prefix + '.content[]', any: ['image_url.url', 'image_url', 'image', 'url'] })),
      ...['data.url', 'data.b64_json', 'data.image_url', 'data.result_url', 'result_url', 'image_url', 'url',
        'b64_json', 'base64', 'image', 'images[].url', 'output.images[].url', 'result.images[].url',
        'data.resultJson.resultUrls[]', 'data.resultUrls[]', 'output[]', 'assets[].url',
        'data.results[].url', 'data.results[]', 'result.urls[]', 'resultUrls[]'].map(path => ({ path })),
      ...['choices.0.message.content', 'output_text', 'output[].content[].text', 'run.output.output.choices.0.message.content']
        .map(path => ({ path, text: [
        { regex: 'data:image/[a-z+]+;base64,[A-Za-z0-9+/=\\r\\n]+', as: 'base64' },
        { regex: '(?<=!\\[[^\\]\\r\\n]{0,256}\\]\\()(?:https?://|\\.?/(?!/))[^\\s)"\'<>]+' },
        { regex: 'https?://[^\\s)"\'<>]+\\.(?:png|jpe?g|webp|gif)(?:\\?[^\\s)"\'<>]*)?', as: 'url' },
        { regex: '^https?://[^\\s"\'<>]+$', as: 'url' }
        ] })),
      ...['data[].url', 'url', 'image_url', 'result_url'].map(path => ({ path, as: 'relative' }))
    ],
    maxBytes: 64 * 1024 * 1024,
    emptyMessage: '未找到可用的图片结果'
  }, 'relay-images'),
  'task-images': outputProfile({
    ...GENERIC_TASK_READING, kind: 'task', scan: false,
    idPath: taskPaths(GENERIC_TASK_ID_KEYS), pollUrlPath: ['polling_url', 'status_url', 'urls.get'],
    path: '{root}/v1/images/tasks/{taskId}',
    failure: [...GENERIC_FAILURE_WORDS, 'FAIL'],
    resultPath: ['result_url', 'result_urls[]', 'data.result_url', 'data[].url', 'data[].b64_json', 'data.data[].url',
      'data.outputs[].url', 'result.images[].url', 'output.images[].url', 'output[]', 'assets[].url',
      'data.results[].url', 'data.results[]', 'resultUrls[]', 'image_url', 'url']
  }, 'task-images'),
  'task-kie': outputProfile({
    ...GENERIC_TASK_READING, kind: 'task', scan: false,
    idPath: ['data.taskId', 'taskId'], statusPath: ['data.state', 'state'],
    path: '{root}/api/v1/jobs/recordInfo?taskId={taskId}',
    failure: [...GENERIC_FAILURE_WORDS, 'FAIL'], failureMessagePath: ['data.failMsg', 'failMsg', 'msg'],
    resultPath: ['data.resultJson.resultUrls[]', 'resultJson.resultUrls[]', 'data.resultUrls[]']
  }, 'task-kie'),
  'google-gemini': outputProfile({
    kind: 'json',
    pick: [{
      path: 'candidates.0.content.parts[]',
      as: 'base64',
      select: 'last',
      where: [{ path: 'thought', notEquals: true }],
      any: ['inlineData.data', 'inline_data.data'],
      contentTypePath: ['inlineData.mimeType', 'inline_data.mime_type']
    }],
    maxBytes: 48 * 1024 * 1024,
    emptyMessage: 'Gemini 没有返回图片',
    // 迁移前的报错会带 finishReason（有才带）：描述符只声明「从哪读、怎么标」。
    emptyDetail: { path: 'candidates.0.finishReason', label: 'finishReason' }
  }, 'google-gemini'),
  'recraft': outputProfile({
    kind: 'json',
    scan: true,
    maxBytes: 32 * 1024 * 1024,
    emptyMessage: 'Recraft 没有返回图片'
  }, 'recraft'),
  'ideogram': outputProfile({
    kind: 'json',
    pick: [
      { path: 'data.0.b64_json', as: 'base64' },
      { path: 'data.0.url', as: 'url' }
    ],
    scan: true,
    maxBytes: 32 * 1024 * 1024,
    // 无图时 scan 先抛 decodeImagePayload 自己的两句话；这里显式写下默认值，
    // 免得以后关掉 scan 时文案悄悄变了。
    emptyMessage: '生图接口没有返回图片'
  }, 'ideogram'),
  'stability': outputProfile({
    kind: 'binary',
    maxBytes: 32 * 1024 * 1024,
    emptyMessage: '生图接口没有返回图片'
  }, 'stability'),
  'dashscope-wanx': outputProfile({
    kind: 'task',
    path: '/tasks/{taskId}',
    idPath: 'output.task_id',
    statusPath: 'output.task_status',
    resultPath: 'output.results',
    success: ['SUCCEEDED'],
    failure: ['FAILED', 'CANCELED', 'UNKNOWN'],
    intervalMs: 2000,
    // §7.3-11：timeoutMs 现在没有读取方（超时统一由 TOTAL_BUDGET_MS 决定）。
    // 保留原值是「纯搬运」的一部分；把它接上是另一件事，别照抄进后面的协议。
    timeoutMs: 300000,
    // 轮询响应沿用执行器原来的 32MB 上限；无图文案与 decodeImagePayload 的默认一致。
    maxBytes: 32 * 1024 * 1024,
    emptyMessage: '生图接口没有返回图片'
  }, 'dashscope-wanx'),
  'a1111': outputProfile({
    kind: 'json',
    pick: [{ path: 'images.0', as: 'base64' }],
    maxBytes: 50 * 1024 * 1024,
    emptyMessage: 'A1111 没有返回图片'
  }, 'a1111'),
  'comfyui': outputProfile({
    kind: 'task',
    idPath: 'prompt_id',
    path: '/history/{taskId}',
    completeWhen: 'key',
    dynamicKey: { from: 'taskId' },
    statusPath: 'status.status_str',
    // 完成与否不看状态词（见 completeWhen）；这里只认「执行失败」那一个词。
    success: [],
    failure: ['error'],
    failureMessagePath: [
      'status.messages.*.1.exception_message',
      'status.messages.*.1.exception_type'
    ],
    resultPath: 'outputs.*.images.0',
    thenUrl: {
      template: '/view?filename={filename}&subfolder={subfolder}&type={type}',
      // 迁移前是 `image.subfolder || ''` / `image.type || 'output'`。
      defaults: { subfolder: '', type: 'output' }
    },
    // 1s 起步、每次 ×1.15～1.3、5s 封顶（迁移前这里是 COMFY_POLL_* + nextComfyPollDelay）。
    backoff: { startMs: 1000, maxMs: 5000, jitter: true },
    // 超时仍是 5 分钟（本地队列可能排很久），由 comfyui 的驱动读取。
    timeoutMs: 300000,
    // 迁移前 readJsonResponse(poll, 10MB)。
    maxBytes: 10 * 1024 * 1024,
    emptyMessage: 'ComfyUI 没有返回图片'
  }, 'comfyui'),
  'swarmui': outputProfile({
    kind: 'json',
    from: [
      { path: 'images.0', as: 'dataUrl' },
      { path: 'images.0', as: 'url' },
      { path: 'images.0', as: 'relative' }
    ],
    maxBytes: 5 * 1024 * 1024,
    emptyMessage: 'SwarmUI 没有返回图片'
  }, 'swarmui'),
  'openai-responses': outputProfile({
    kind: 'json',
    pick: [{
      path: 'output[]',
      as: 'base64',
      any: ['result'],
      where: [{ path: 'type', equals: 'image_generation_call' }]
    }],
    maxBytes: 64 * 1024 * 1024,
    emptyMessage: 'Responses API 没有返回图片（检查 tool_choice 与主模型是否支持 image_generation）'
  }, 'openai-responses'),
  'openrouter-images': outputProfile({
    kind: 'json',
    pick: [{ path: 'data.0.b64_json', as: 'base64', contentTypePath: 'media_type' }],
    maxBytes: 64 * 1024 * 1024,
    emptyMessage: 'OpenRouter 没有返回图片'
  }, 'openrouter-images'),
  'tokenhub-hy-image': outputProfile({
    kind: 'json',
    pick: [{ path: 'choices.0.delta.image.url', as: 'url' }],
    maxBytes: 2 * 1024 * 1024,
    emptyMessage: '腾讯云 TokenHub 没有返回最终图片，请在 TokenHub 查看请求状态。'
  }, 'tokenhub-hy-image'),
  'openai-chat': outputProfile({
    kind: 'json',
    from: [
      { path: 'choices.0.message.images[]', as: 'auto', any: ['image_url.url', 'url', ''] },
      {
        path: 'choices.0.message.content',
        text: [
          { regex: "data:image/[a-z+]+;base64,[A-Za-z0-9+/=\\r\\n]+", as: 'base64' },
          { regex: "https?://[^\\s)\"'<>]+\\.(?:png|jpe?g|webp)(?:\\?[^\\s)\"'<>]*)?", as: 'url' }
        ]
      }
    ],
    scan: true,
    maxBytes: 64 * 1024 * 1024,
    emptyMessage: '该中转没有返回图片（检查 modalities 或换用 OpenRouter 专用接口）'
  }, 'openai-chat'),
  'dashscope-wanx-multimodal': outputProfile({
    kind: 'task',
    path: '/tasks/{taskId}',
    idPath: 'output.task_id',
    statusPath: 'output.task_status',
    resultPath: 'output.choices[].message.content[].image',
    resultAs: 'url',
    success: ['SUCCEEDED'],
    failure: ['FAILED', 'CANCELED', 'UNKNOWN'],
    failureMessagePath: ['output.message', 'message', 'output.code', 'code'],
    intervalMs: 2000,
    maxBytes: 32 * 1024 * 1024,
    emptyMessage: '百炼万相没有返回图片'
  }, 'dashscope-wanx-multimodal'),
  'dashscope-qwen-image': outputProfile({
    kind: 'json',
    pick: [{ path: 'output.choices.0.message.content[].image', as: 'url' }],
    maxBytes: 32 * 1024 * 1024,
    emptyMessage: '百炼 Qwen-Image 没有返回图片'
  }, 'dashscope-qwen-image'),
  'bfl': outputProfile({
    kind: 'task',
    pollUrlPath: 'polling_url',
    statusPath: 'status',
    success: ['READY'],
    failure: ['ERROR', 'REQUEST MODERATED', 'CONTENT MODERATED', 'NO CARD GENERATED', 'TASK NOT FOUND'],
    // 失败文案来自 payload.detail（迁移前 resolve/statusOf 里就是这么取的）。
    failureMessagePath: ['detail'],
    resultPath: 'result.sample',
    intervalMs: 1000,
    // 没有读取方（超时统一由 TOTAL_BUDGET_MS 决定），保留原值，见计划 §7.3-11。
    timeoutMs: 300000,
    maxBytes: 32 * 1024 * 1024,
    emptyMessage: 'BFL 任务完成了但没有返回图片'
  }, 'bfl'),
  'fal': outputProfile({
    kind: 'task',
    pollUrlPath: 'status_url',
    statusPath: 'status',
    success: ['COMPLETED'],
    // 空数组：迁移前的 statusOf 对 COMPLETED 以外的状态词一律当「还在跑」，
    // 失败信号只看 error 字段（errorPath）。加 'ERROR' 会是行为变更。
    failure: [],
    errorPath: 'error',
    resultPath: 'images.0.url',
    via: {
      kind: 'json-get',
      urlPath: ['submission.response_url', 'payload.response_url'],
      // 迁移前是 readJsonResponse(response, 64MB)；不写就会静默变成默认 10MB。
      maxBytes: 64 * 1024 * 1024
    },
    intervalMs: 1000,
    timeoutMs: 300000,
    maxBytes: 32 * 1024 * 1024,
    emptyMessage: 'fal 没有返回图片'
  }, 'fal'),
  'replicate': outputProfile({
    kind: 'task',
    pollUrlPath: 'urls.get',
    statusPath: 'status',
    success: ['succeeded'],
    failure: ['failed', 'canceled', 'aborted'],
    failureMessagePath: ['error'],
    resultPath: 'output',
    intervalMs: 1000,
    timeoutMs: 300000,
    maxBytes: 32 * 1024 * 1024,
    emptyMessage: 'Replicate 任务完成了但没有返回图片'
  }, 'replicate'),
  'modelscope': outputProfile({
    kind: 'task',
    idPath: 'task_id',
    path: '{root}/v1/tasks/{taskId}',
    statusPath: 'task_status',
    success: ['SUCCEED', 'SUCCEEDED', 'SUCCESS'],
    failure: ['FAILED', 'CANCELED', 'CANCELLED', 'ERROR'],
    // 迁移前是 firstMessage() 的递归挖法，键顺序一致；errors:{message} 这类嵌套由深挖覆盖。
    failureMessagePath: ['message', 'msg', 'detail', 'error', 'errors', 'reason', 'logs'],
    resultPath: ['output_images', 'data.0.url'],
    intervalMs: 2000,
    timeoutMs: 300000,
    maxBytes: 32 * 1024 * 1024,
    emptyMessage: 'ModelScope 任务完成了但没有返回图片'
  }, 'modelscope')
});
