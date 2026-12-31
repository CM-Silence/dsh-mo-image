window.__ModuleLoader__.load({
  id: 'dsh-mo-image',
  factory: (require) => {
    const React = require('react');
    const ReactDOM = require('react-dom');
    const h = React.createElement;
    const createPortal = ReactDOM && typeof ReactDOM.createPortal === 'function' ? ReactDOM.createPortal.bind(ReactDOM) : (node) => node;
    let DshSegmentedControl = null;
    let DshMenuSurface = null;
    let DshMenuGroup = null;
    let DshInput = null;
    let observeStickyMenuGroups = null;
    let IconChevronDown = null;
    let IconChevronRight = null;
    let IconCheck = null;
    let IconTrash = null;
    let IconPlus = null;
    let IconCloseFill = null;
    let IconDragHandle = null;
    let DshToast = null;
    let DshModal = null;
    let DshButton = null;
    let DshTooltip = null;
    let IconInfo = null;
    let useRowDragPreviewPrimitive = null;
    try {
      const primitives = require('@deepseek-ai/dsh-client-ui-primitives');
      DshSegmentedControl = primitives.SegmentedControl || null;
      DshMenuSurface = primitives.MenuSurface || null;
      DshMenuGroup = primitives.MenuGroup || null;
      DshInput = primitives.Input || null;
      observeStickyMenuGroups = primitives.observeStickyMenuGroups || null;
      IconChevronDown = primitives.IconChevronDownOutlineRegular || null;
      IconChevronRight = primitives.IconChevronRightOutlineRegular || null;
      IconCheck = primitives.IconCheckOutlineRegular || null;
      IconTrash = primitives.IconTrashOutlineRegular || null;
      IconPlus = primitives.IconPlusOutlineRegular || null;
      IconCloseFill = primitives.IconCloseFillRegular || null;
      IconDragHandle = primitives.IconDragHandleOutlineRegular || null;
      DshToast = primitives.Toast || null;
      DshModal = primitives.Modal || null;
      DshButton = primitives.Button || null;
      DshTooltip = primitives.Tooltip || null;
      IconInfo = primitives.IconInfoOutlineRegular || null;
      useRowDragPreviewPrimitive = typeof primitives.useRowDragPreview === 'function' ? primitives.useRowDragPreview : null;
    } catch (_error) { /* optional */ }

    /** 行拖动预览是 DSH 原语；拿不到时拖动照旧，只是少了跟随指针的浮层。*/
    function useNoopRowDragPreview() {
      return React.useMemo(() => ({ start() {}, clear() { return false; } }), []);
    }
    const useModelRowDragPreview = useRowDragPreviewPrimitive || useNoopRowDragPreview;

    // 适配器、云端 provider preset 和本地部署器都由宿主下发，客户端不再维护
    // 第二份 preset/能力表；这里只保留加载后的只读快照。
    // paramDefaults 是「这个协议零配置时该有哪些参数行」（目前只有 A1111）。
    // authModes 是鉴权方式的取值表（宿主 `AUTH_MODES`）：鉴权是提供商字段，与协议无关。
    let imageCatalog = { adapters: [], providerPresets: [], localPresets: [], capabilities: [], paramDefaults: {}, authModes: [], outputPresets: [] };

    /**
     * 鉴权方式的取值（没有任何协议级声明，不随协议变）。
     * 宿主清单没到（首屏 / 老清单）时用这份兜底，顺序与宿主一致。
     */
    const AUTH_MODES_FALLBACK = ['bearer', 'api-key', 'x-key', 'fal-key', 'custom', 'none', 'basic', 'query'];
    function authModesForUi() {
      const declared = imageCatalog.authModes;
      return Array.isArray(declared) && declared.length ? declared : AUTH_MODES_FALLBACK;
    }
    /** `provider.auth` 归一（面板显示用）：认不出的 mode 回落到 bearer，免得下拉没有选中项。 */
    function authDraftOf(provider) {
      const source = provider && provider.auth && typeof provider.auth === 'object' ? provider.auth : {};
      return { ...source };
    }

    // 文案统一走 DSH 的 locale 服务；MESSAGES 由 locale/messages.csv 生成。
    const NS = 'dsh-mo-image';
    const hasOwn = (object, key) => Object.prototype.hasOwnProperty.call(object, key);

    /** 没有 locale 服务时的兜底翻译（DSH Web 运行时不会走到这里）。 */
    function fallbackTranslate(key, params) {
      const table = MESSAGES.zh || {};
      const template = hasOwn(table, key) ? table[key] : key;
      if (!params) return template;
      return template.replace(/\{(\w+)\}/g, (match, name) => name in params ? String(params[name]) : match);
    }

    /** 取翻译；key 不存在时返回回退值，用于宿主下发的数据（如 local preset 提示）。 */
    function translatedOr(translate, key, fallback) {
      const value = translate(key);
      return value === key ? fallback : value;
    }

    /** 把宿主返回的 code/params 展开成当前语言的完整报错；没有 code 时保留原文。 */
    function serverErrorText(translate, error) {
      const code = error && error.code ? String(error.code) : '';
      const params = error && error.params && typeof error.params === 'object' ? error.params : {};
      if (code === 'network.failed') {
        const via = params.via === 'proxy'
          ? translate('serverError.network.viaIndirect')
          : translate('serverError.network.viaDirect');
        const hint = params.hint
          ? translatedOr(translate, 'serverError.network.hint.' + params.hint, '')
          : '';
        return translate('serverError.network.format', {
          host: params.host || '', cause: params.cause || '', via: via, hint: hint
        }).trim();
      }
      if (code === 'provider.missingKey' || code === 'provider.missingKeyWithRef') {
        return params.ref
          ? translate('serverError.provider.missingKeyWithRef', { provider: params.provider || '', ref: params.ref })
          : translate('serverError.provider.missingKey', { provider: params.provider || '' });
      }
      if (code === 'upstream.http' || code === 'upstream.httpNoDetail') {
        return params.detail
          ? translate('serverError.upstream.http', { status: params.status || '', detail: params.detail })
          : translate('serverError.upstream.httpNoDetail', { status: params.status || '' });
      }
      if (code) {
        const key = 'serverError.' + code;
        const value = translate(key, params);
        if (value !== key) return value;
      }
      if (!code && error && error.name === 'AbortError') return translate('errors.localTimeout');
      if (!code && error && /Failed to fetch|NetworkError|Load failed|fetch failed/i.test(String(error.message || ''))) {
        return translate('errors.localUnreachable');
      }
      return error && error.message ? String(error.message) : String(error);
    }

    /** 把设置接口的 JSON 错误转成 Error（保留 code/params 供 serverErrorText 使用）。 */
    function responseError(data, status, fallbackKey, translate) {
      const payload = data && typeof data === 'object' ? data : {};
      const error = new Error(payload.error ? String(payload.error) : translate(fallbackKey, { status: status }));
      if (payload.code) {
        error.code = String(payload.code);
        error.params = payload.params && typeof payload.params === 'object' ? payload.params : {};
      }
      return error;
    }

    /**
     * 一次没命中的探针属于哪一类失败。`status` 是宿主带回来的 HTTP 状态（0 = 没拿到响应），
     * `reason` 只补状态说不出来的那两种（timeout / network）。返回 null = 没有具体指针。
     *
     * rank 就是「该怪谁」的优先级：401/403 怪 Key，404 怪地址，5xx 怪服务端，超时 / 连不上
     * 怪网络。多条探针都失败时取 rank 最高的那条而不是最后一条——公网 `/models` 打头，
     * 它回 401 时后面几条本地端点天然是 404，不能让 404 把「Key 不对」盖掉。
     */
    function probeIssueOf(step) {
      const probe = String((step && step.probe) || '');
      const status = Number(step && step.status) || 0;
      const reason = String((step && step.reason) || '');
      if (status === 401 || status === 403) return { kind: 'auth', status: status, probe: probe, rank: 5 };
      if (status === 404) return { kind: 'endpoint', status: status, probe: probe, rank: 4 };
      if (status >= 400) return { kind: 'http', status: status, probe: probe, rank: 3 };
      if (reason === 'timeout') return { kind: 'timeout', status: status, probe: probe, rank: 2 };
      if (reason === 'network') return { kind: 'network', status: status, probe: probe, rank: 1 };
      if (reason === 'unreadable' || reason === 'invalid') {
        return { kind: 'invalid', status: status, probe: probe, rank: 0 };
      }
      return null;
    }

    /** 两条失败取更该报警的那条；同 rank 保留先出现的（探针顺序本身就是优先级）。 */
    function dominantProbeIssue(current, next) {
      if (!next) return current;
      if (!current) return next;
      return next.rank > current.rank ? next : current;
    }

    /**
     * 失败指针 → 提示文案。401/404 这类是「与协议有关」的结论；连不上 / 超时只说连不上，
     * 不评价「像不像」（连都没连上，无从判断），地址给拼好的完整 URL。
     */
    function probeIssueText(translate, issue, credentialMissing) {
      if (!issue) return '';
      const probe = issue.probe || '';
      if (issue.kind === 'auth') {
        return credentialMissing
          ? translate('form.detectProtocolNoKey', { probe: probe })
          : translate('form.detectProtocolAuthFailed', { probe: probe, status: issue.status });
      }
      if (issue.kind === 'endpoint') {
        return translate('form.detectProtocolNoEndpoint', { probe: probe, status: issue.status });
      }
      if (issue.kind === 'timeout') {
        return translate('form.detectProtocolTimeout', { url: issue.url || probe });
      }
      if (issue.kind === 'network') {
        return translate('form.detectProtocolUnreachable', { url: issue.url || probe });
      }
      if (issue.kind === 'http') {
        return translate('form.detectProtocolHttpError', { probe: probe, status: issue.status });
      }
      return '';
    }

    // 按宿主返回的顺序逐条探测，切换草稿后忽略旧结果。
    function useProtocolDetection(t, draft) {
      const [note, setNote] = React.useState({});
      const pending = React.useRef(null);
      if (pending.current && pending.current.draft !== draft) pending.current = null;
      React.useEffect(() => () => { pending.current = null; }, []);
      const reset = () => { pending.current = null; setNote({}); };
      const run = async ({ baseUrl, url, payload, expected, expectedRoute, apply, accepts = (id) => id === expected }) => {
        if (pending.current) return;
        if (!baseUrl) return setNote({ tone: 'warn', text: t('form.fetchNeedsBaseUrl') });
        const request = { draft };
        pending.current = request;
        const current = () => pending.current === request;
        const ask = async (probe) => {
          const { response, data } = await fetchTimedJson(url, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(probe ? { ...payload, probe } : payload)
          }, 20000);
          if (!response.ok) throw responseError(data, response.status, 'errors.detectProtocol', t);
          return data || {};
        };
        setNote({ busy: true, text: t('form.detectProtocolBusy') });
        try {
          const start = await ask();
          if (!current()) return;
          if (start.done || Array.isArray(start.protocols)) return apply(start);
          const probes = Array.isArray(start.probes) ? start.probes.filter((path) => typeof path === 'string' && path) : [];
          if (!probes.length) throw new Error(t('errors.detectProtocol'));
          let issue;
          let suggested;
          let fallback;
          for (const probe of probes) {
            setNote({ busy: true, text: t('form.detectProtocolTrying', { path: probe }) });
            const step = await ask(probe);
            if (!current()) return;
            const protocols = Array.isArray(step.protocols) ? step.protocols.filter((id) => typeof id === 'string' && id) : [];
            if (!protocols.length) {
              issue = dominantProbeIssue(issue, probeIssueOf({ ...step, probe }));
              continue;
            }
            const hit = { ...step, probe, protocols, probed: true };
            if (step.fallback) fallback ||= hit;
            else if (!expected || protocols.some(accepts)) return apply(hit);
            else suggested ||= hit;
          }
          if (fallback && (!expected || fallback.protocols.some(accepts))) return apply(fallback);
          const connectionProbe = probes.includes(expectedRoute) ? expectedRoute : probes[0];
          const failure = issue && { ...issue, url: joinRoute(start.baseUrl || baseUrl, connectionProbe) };
          apply({
            ...(suggested || fallback), protocols: (suggested || fallback)?.protocols || [],
            probed: true, lastProbe: probes[probes.length - 1], issueKind: issue?.kind,
            issue: probeIssueText(t, failure, start.credential === 'missing')
          });
        } catch (error) {
          if (current()) setNote({ tone: 'warn', text: serverErrorText(t, error) });
        } finally {
          if (current()) pending.current = null;
        }
      };
      const stale = note.busy ? pending.current?.draft !== draft : note.forDraft && note.forDraft !== draft;
      return { note: stale ? {} : note, setNote, reset, run };
    }

    function protocolDetectionNote(t, result, label, suggested) {
      const { verified, issue, issueKind, lastProbe, probe, shape } = result;
      const withLast = (message) => lastProbe ? message + t('form.detectProtocolLastTried', { path: lastProbe }) : message;
      if (verified === false) {
        const mismatch = suggested ? t('form.detectProtocolMismatchSuggested', { protocol: label, suggested })
          : t('form.detectProtocolMismatch', { protocol: label });
        const text = !issue ? withLast(mismatch) : ['network', 'timeout'].includes(issueKind)
          ? issue : mismatch + t('form.detectProtocolIssueSuffix', { issue });
        return { tone: 'warn', text };
      }
      if (!label) {
        const text = issue ? issue.replace(/[。．.]$/, '') + t('form.detectProtocolSwitchedToCustom')
          : withLast(t('form.detectProtocolCustom'));
        return { tone: 'warn', text };
      }
      const details = probe && shape && !result.fallback;
      const key = verified ? (details ? 'form.detectProtocolVerifiedProbe' : 'form.detectProtocolVerified')
        : details ? 'form.detectProtocolProbe' : result.matched ? 'form.detectProtocolMatched' : 'form.detectProtocolCompatible';
      return { tone: 'ok', text: t(key, { protocol: label, probe,
        shape: details ? translatedOr(t, 'form.probeShape.' + shape, shape) : '' }) };
    }

    function providerPresetsForUi() {
      return imageCatalog.providerPresets.filter((item) => item && item.id && item.baseUrl);
    }

    function localPresetsForUi() {
      return imageCatalog.localPresets.filter((item) => item && item.id && item.baseUrl);
    }

    /** 端点归一化：忽略大小写和末尾斜杠；只用于比对，不参与请求。 */
    function normalizeEndpoint(value) {
      return String(value || '').trim().replace(/\/+$/, '').toLowerCase();
    }

    /**
     * 是否内置的云端提供商：端点与宿主下发的 provider preset 一致。
     * 这类提供商有名字、有官网，不是「自定义」端点；只有用户自己填地址的才打这个标。
     */
    function isBuiltinProvider(provider) {
      const endpoint = normalizeEndpoint(provider && provider.baseUrl);
      if (!endpoint) return false;
      return providerPresetsForUi().some((preset) => normalizeEndpoint(preset.baseUrl) === endpoint);
    }

    /**
     * 本地部署器：地址由预设自动填好，身份就是部署器本身（换端口 / 换机器还是它）。
     * 列表里的「本地」标签按这条判。
     */
    function isLocalDeployment(provider) {
      if (provider?.presetId) {
        if (imageCatalog.localPresets.some((preset) => preset?.id === provider.presetId)) return true;
        if (imageCatalog.providerPresets.some((preset) => preset?.id === provider.presetId)) return false;
      }
      return Boolean(provider && provider.optionalKey)
        || ['a1111', 'comfyui', 'swarmui'].includes(String((provider && provider.adapter) || ''));
    }

    /**
     * 「自定义」提供商：列表里的「自定义」标签与编辑页顶部的「未识别出来源」红字共用
     * 这一份判据，两处不能各说各话。
     *
     * 用户自己填的端点（地址不在任何预设里、也不是本地部署器）算；自定义协议也算——
     * 请求形状是用户自己写的，不因为地址像哪家预设就变成预设来源。
     */
    function isCustomProvider(provider) {
      if (provider?.presetId) return false;
      if (provider?.presetId === '') return true;
      if (String((provider && provider.adapter) || '') === 'custom') return true;
      if (isLocalDeployment(provider)) return false;
      return !isBuiltinProvider(provider);
    }

    function presetDraftOf(preset = {}) {
      return {
        name: preset.name || '',
        baseUrl: preset.baseUrl || '',
        adapter: preset.adapter || '',
        protocol: preset.protocol || 'openai-images',
        protocolOptions: { ...preset.protocolOptions },
        auth: authDraftOf(preset),
        optionalKey: !!preset.optionalKey,
        presetId: preset.id || '',
        hostModel: preset.hostModel || '',
        operations: preset.operations,
        customEndpoints: { ...preset.customEndpoints },
        modelOptions: { ...preset.modelOptions },
        models: (preset.models || []).slice(),
        names: { ...preset.names },
        key: '',
        apiKeyEnv: '',
        keySource: ''
      };
    }

    // DSH 的组件样式是 CSS Modules：类名形如「构建前缀_语义名」。前缀会随
    // DSH 版本/构建变化，所以这里不写死完整类名，只保留语义名；运行时从当前
    // 已加载的样式表里解析出前缀，再拼成真实类名。这样 DSH 升级换了 hash，
    // 或者美化插件重写了同一批类名的样式，插件都能继续复用当前样式。
    const SETTINGS_CLASS_LOCALS = {
      section: 'section', title: 'title', intro: 'intro',
      rows: 'rows', rowCard: 'rowCard', rowHead: 'rowHead',
      rowIdentity: 'rowIdentity', rowName: 'rowName', rowTag: 'rowTag',
      credentialDot: 'credentialDot', credentialDotConfigured: 'credentialDotConfigured', credentialDotMissing: 'credentialDotMissing',
      rowActions: 'rowActions', secondaryButton: 'secondaryButton', primaryButton: 'primaryButton', dangerButton: 'dangerButton', linkButton: 'linkButton',
      addBlock: 'addBlock', addActions: 'addActions', addButton: 'addButton', addCard: 'addCard',
      addModes: 'addModes', addPanel: 'addPanel', advancedHint: 'advancedHint',
      editor: 'editor', editorHeader: 'editorHeader', editorTitle: 'editorTitle', editorRoute: 'editorRoute', editorActions: 'editorActions',
      field: 'field', fieldLabel: 'fieldLabel', input: 'input', selectInput: 'selectInput',
      customized: 'customized', customizedSummary: 'customizedSummary', customizedBody: 'customizedBody',
      // 协议 label 右侧的问号：沿用设置页的 helpButton（16×16 圆形边框、cursor:help）。
      helpButton: 'helpButton',
      modelCatalog: 'modelCatalog', modelCatalogHeading: 'modelCatalogHeading', modelCatalogTitle: 'modelCatalogTitle', modelCatalogMeta: 'modelCatalogMeta',
      modelList: 'modelList', modelListHead: 'modelListHead', modelEntry: 'modelEntry', modelRow: 'modelRow', modelEmpty: 'modelEmpty',
      addModelButton: 'addModelButton', iconButton: 'iconButton', iconButtonDanger: 'iconButtonDanger',
      // 模型行保留独立的拖动把手、ID、显示名称和尾部控件。
      modelField: 'modelField', modelFieldLabel: 'modelFieldLabel', modelName: 'modelName', modelNameLabel: 'modelNameLabel',
      modelDragHandle: 'modelDragHandle', modelDragPreview: 'modelDragPreview',
      // 展开后的「模型选项」两块折叠区（输入设置 / 输出设置）不再套 modelAdvanced 容器：
      // 它们直接是 .modelRow 的网格子项（见 MODEL_ROW_SECTION_STYLE）。
      candidate: 'candidate', candidateEmpty: 'candidateEmpty', candidateId: 'candidateId', candidateLabel: 'candidateLabel',
      candidateList: 'candidateList', candidateSearch: 'candidateSearch', candidateToolbar: 'candidateToolbar',
      fetchDialog: 'fetchDialog', error: 'error',
      // 两列数字 + 尾部控件：沿用设置页里「推理深度的最 最大」那一。
    modelReasoningRow: 'modelReasoningRow',
      modelReasoningValueInput: 'modelReasoningValueInput'
    };
    const MODEL_CLASS_LOCALS = {
      root: 'root',
      trigger: 'trigger',
      triggerIcon: 'triggerIcon',
      triggerLabel: 'triggerLabel',
      triggerEffort: 'triggerEffort',
      chevron: 'chevron',
      chevronOpen: 'chevronOpen',
      menu: 'menu',
      searchRow: 'searchRow',
      search: 'search',
      searchWithQuery: 'searchWithQuery',
      searchClear: 'searchClear',
      groups: 'groups',
      option: 'option',
      modelOption: 'modelOption',
      optionActive: 'optionActive',
      optionCopy: 'optionCopy',
      modelName: 'modelName',
      check: 'check',
      selected: 'selected',
      empty: 'empty',
      cell: 'cell',
      cellLabel: 'cellLabel',
      cellValue: 'cellValue',
      cellChevron: 'cellChevron'
    };
    // 只有运行时解析不到前缀时才用它们兜底；正常路径都以当前样式表为准。
    const CLASS_FALLBACK_PREFIX = { settings: '_3nPmjq_', model: 'wq12jW_' };
    // Keep controls intact when a translated row outgrows the available panel width.
    const SETTINGS_LAYOUT_CSS = `
.mo-image-tools {
  position:fixed; z-index:10000; display:flex; gap:2px; padding:4px;
  border-radius:10px; background:rgba(24,25,28,.83); color:white;
  box-shadow:0 2px 10px #0003; backdrop-filter:blur(12px); max-width:calc(100vw - 12px);
}
.mo-image-tools[role="menu"] {
  flex-direction:column; min-width:148px; padding:5px;
  background:var(--dsw-alias-bg-layer-2,Canvas); color:var(--dsw-alias-label-primary,CanvasText);
  border:1px solid var(--dsw-alias-border-l3,#8885);
}
.mo-image-tools button {
  display:flex; align-items:center; justify-content:center; gap:10px; min-width:30px; height:30px;
  border:0; border-radius:7px; background:transparent; color:inherit; cursor:pointer; font:inherit; font-size:13px;
}
.mo-image-tools[role="menu"] button { justify-content:flex-start; padding:0 10px; height:34px; }
.mo-image-tools button:is(:hover,:focus-visible) { background:color-mix(in srgb,currentColor 14%,transparent); }
.mo-image-tools button[data-divider] { margin-inline-start:5px; }
.mo-image-tools[role="menu"] button[data-divider] { margin:4px 0 0; border-top:1px solid #8883; }
.mo-image-notice { position:fixed; bottom:15vh; left:50%; transform:translateX(-50%); z-index:10002; padding:9px 16px; border-radius:10px; background:#222e; color:white; }
.mo-image-editor {
  color:var(--dsw-alias-label-primary,CanvasText); background:var(--dsw-alias-bg-layer-2,Canvas);
  width:min(700px,94vw); max-height:92vh; border:1px solid var(--dsw-alias-border-l3,#8884);
  border-radius:16px; padding:18px; box-sizing:border-box; box-shadow:0 12px 70px #0004;
}
.mo-image-editor::backdrop { background:#08090b99; }
.mo-image-editor[open] { display:grid; gap:14px; grid-template-columns:minmax(0,1fr); font-size:13px; }
.mo-image-editor header,.mo-image-editor footer,.mo-image-editor fieldset,.mo-image-editor label {
  display:flex; align-items:center; flex-wrap:wrap; gap:8px; padding:0; border:0; margin:0; min-width:0;
}
.mo-image-editor header strong { font-size:16px; }
.mo-image-editor header span { opacity:.66; overflow-wrap:anywhere; }
.mo-image-editor header button,.mo-image-editor footer button { margin-inline-start:auto; }
.mo-image-editor :is(button,input,textarea) { color:inherit; font:inherit; border:1px solid var(--dsw-alias-border-l3,#8886); border-radius:8px; background:transparent; padding:6px 10px; }
.mo-image-editor button { cursor:pointer; }
.mo-image-editor button:is(:hover,[aria-pressed="true"]) { background:color-mix(in srgb,currentColor 10%,transparent); }
.mo-image-editor footer button { background:var(--dsw-alias-state-business-primary,#2962d8); color:white; padding:8px 18px; border:none; }
.mo-image-editor :disabled { opacity:.55; cursor:default; }
.mo-image-editor input[type="number"] { width:70px; padding:5px; }
.mo-image-editor input[type="range"] { width:110px; padding:0; }
.mo-image-editor textarea { resize:vertical; min-height:50px; }
.mo-edit-stage { position:relative; margin:auto; touch-action:none; user-select:none; background:repeating-conic-gradient(#8883 0% 25%,#8881 0% 50%) 0/18px 18px; }
.mo-edit-stage img,.mo-edit-stage canvas,.mo-edit-guide { position:absolute; pointer-events:none; }
.mo-edit-stage img { max-width:none; max-height:none; }
.mo-edit-stage canvas { inset:0; width:100%; height:100%; opacity:.6; }
.mo-edit-guide { box-sizing:border-box; outline:1px dashed white; box-shadow:0 0 0 1px #171717; }
.mo-edit-ring { transform:translate(-50%,-50%); border:1px solid white; border-radius:50%; outline:none; box-shadow:0 0 0 1px #0009,inset 0 0 0 1px #0009; }
.mo-edit-viewport { overflow:hidden; display:grid; place-items:center; height:46vh; padding:12px; position:relative; }
.mo-edit-frame { outline:2px solid #528cff; }
.mo-edit-padding { position:absolute; background:#568cff55; pointer-events:none; }
.mo-edit-stage [data-mo-edge] { position:absolute; display:grid; place-items:center; pointer-events:auto; touch-action:none; }
.mo-edit-stage [data-mo-edge]::after { content:''; width:var(--grip-width,10px); height:var(--grip-height,10px); background:white; border-radius:3px; box-shadow:0 0 0 1px #326ce5,0 1px 4px #0004; }
.mo-edit-stage [data-mo-edge]:hover::after { background:#bed6ff; }
.mo-edit-selected { outline:1.5px solid #528cff; box-shadow:0 0 0 2px #fff9; }
.mo-edit-selected [data-mo-edge]::after { width:8px; height:8px; border-radius:2px; }
.mo-image-editor .mo-edit-tools { gap:5px; }
.mo-edit-tools button { display:inline-flex; gap:5px; align-items:center; }
.mo-edit-pair { display:inline-flex; gap:2px; border-radius:9px; background:color-mix(in srgb,currentColor 6%,transparent); padding:3px; }
.mo-edit-pair button { border:none; border-radius:6px; padding:7px; }
.mo-edit-pair button[aria-pressed="true"] { background:var(--dsw-alias-state-business-primary,#2962d8); color:white; }
.mo-edit-tools label:has(input[type="range"]) { margin-inline:5px; }
.mo-edit-tools output { font-variant-numeric:tabular-nums; margin-inline-start:auto; opacity:.75; }
.mo-edit-history { display:inline-flex; gap:5px; }
.mo-image-editor.mo-layout-editor { width:min(940px,95vw); overflow:auto; }
.mo-layout-editor a { color:inherit; justify-self:end; text-decoration:underline; }
.mo-image-editor .mo-layout-fields {
  display:grid; grid-template-columns:minmax(0,1fr) minmax(260px,32%); align-items:stretch; gap:16px;
}
.mo-layout-left,.mo-layout-right,.mo-layout-card { display:flex; min-width:0; flex-direction:column; gap:12px; }
.mo-layout-bar { display:flex; align-items:center; flex-wrap:wrap; gap:6px; }
.mo-layout-bar button:last-child { margin-inline-start:auto; }
.mo-layout-bar select {
  font:inherit; color:inherit; border-radius:8px; border:1px solid #8886; padding:6px;
  background:var(--dsw-alias-bg-layer-2,Canvas); margin-inline-end:auto;
}
.mo-layout-view {
  flex:1; min-height:min(50vh,400px); position:relative; border-radius:12px; background:#151920;
  border:1px solid #8883; display:grid; place-items:center; container-type:size; padding:16px;
  grid-template-columns:minmax(0,1fr); grid-template-rows:minmax(0,1fr);
}
.mo-layout-stage {
  background:linear-gradient(90deg,#ffffff0c 1px,transparent 1px) center / 10% 10%,
    linear-gradient(#ffffff0c 1px,transparent 1px) center / 10% 10%,#262c36;
  outline:1px solid #ffffff38; border-radius:3px;
}
.mo-layout-stage img { inset:0; width:100%; height:100%; object-fit:contain; }
.mo-layout-guide { position:absolute; inset:0; display:grid; place-items:center; text-align:center; pointer-events:none;
  color:white; text-shadow:0 1px 5px #111,0 1px 8px #111; padding:10px; }
.mo-layout-stage [data-layout-box] {
  position:absolute; border-radius:3px; box-shadow:inset 0 0 0 2px var(--color),0 0 0 1px #14182050; cursor:move;
}
.mo-layout-stage [data-active] { z-index:1; outline:1px solid white; }
.mo-layout-inside { position:absolute; inset:2px; overflow:hidden; pointer-events:none; }
.mo-layout-inside img { opacity:.86; }
.mo-layout-caption {
  position:absolute; bottom:4px; left:4px; max-width:calc(100% - 20px); overflow:hidden; white-space:nowrap;
  text-overflow:ellipsis; background:#141821ce; color:white; padding:2px 6px; font-size:12px; border-radius:5px;
}
.mo-layout-number { display:grid; place-items:center; height:22px; min-width:22px; border-radius:6px; font-weight:650; color:#0d1827; }
.mo-layout-inside .mo-layout-number { position:absolute; left:4px; top:4px; }
.mo-layout-card { padding:12px; border-radius:12px; border:1px solid var(--dsw-alias-border-l3,#8886); }
.mo-layout-card textarea { min-width:0; width:100%; box-sizing:border-box; line-height:1.55; background:#8881; }
.mo-layout-tabs { display:flex; flex-wrap:wrap; gap:4px; max-height:98px; overflow:auto; }
.mo-layout-tabs button { padding:2px; border-color:transparent; }
.mo-layout-tabs button[aria-pressed="true"] { border-color:currentColor; }
.mo-layout-file { display:flex; align-items:center; gap:6px; min-width:0; }
.mo-layout-file label {
  cursor:pointer; position:relative; flex:1; flex-wrap:nowrap; padding:6px; border:1px dashed #8889; border-radius:8px;
}
.mo-layout-file label:is(:hover,:focus-within) { border-color:#7ca9ff; background:#4386f512; }
.mo-layout-file label img,.mo-layout-file label span:first-child {
  flex:none; display:grid; place-items:center; width:36px; height:36px; border-radius:5px; object-fit:contain; background:#8882; font-size:20px;
}
.mo-layout-file input[type="file"] { position:absolute; padding:0; border:0; inset:0; width:100%; height:100%; opacity:0; cursor:pointer; }
.mo-layout-file label:has(input:disabled) { opacity:.52; cursor:default; }
.mo-layout-file input[type="file"]:disabled { cursor:default; }
.mo-layout-hint { opacity:.76; line-height:1.6; flex:1 1 170px; }
.mo-layout-card span.mo-layout-hint { flex:none; }
@media (max-width:720px) {
  .mo-image-editor .mo-layout-fields { grid-template-columns:minmax(0,1fr); gap:10px; }
  .mo-layout-view { min-height:30vh; padding:12px; }
  .mo-layout-editor .mo-layout-bar :is(button,select) { padding:5px; }
  .mo-layout-right,.mo-layout-left,.mo-layout-card { gap:8px; }
  .mo-layout-card { padding:9px; }
  .mo-layout-editor footer { position:sticky; bottom:-12px; background:var(--dsw-alias-bg-layer-2,Canvas); padding:10px 0; z-index:2; }
}
.mo-camera-viewport {
  position:relative; height:clamp(215px,min(54vw,45vh),380px); border-radius:12px; overflow:hidden;
  display:flex; flex-direction:column;
  background:radial-gradient(ellipse at 50% 50%,#2b3341,#171c25 82%);
  color:#ecf3ff; user-select:none; touch-action:none; cursor:grab; outline:none;
}
.mo-camera-viewport:focus-visible { box-shadow:inset 0 0 0 2px #78adff; }
.mo-camera-viewport[data-dragging] { cursor:grabbing; }
.mo-camera-stage {
  --mo-map-size:clamp(86px,22cqw,150px);
  position:relative; flex:1; min-height:0; margin:0 6px 8px; container-type:size; display:flex; align-items:center; justify-content:center;
  background:radial-gradient(circle,#b7d5ff25 .9px,transparent 1px) center / 18px 18px;
  pointer-events:none;
}
.mo-camera-photo {
  position:relative; flex:none; transform-style:preserve-3d; will-change:transform;
}
.mo-camera-photo img, .mo-camera-back {
  position:absolute; inset:0; width:100%; height:100%; max-width:none; max-height:none; border-radius:4px;
  background:#343b46; outline:1px solid #ffffff5c; outline-offset:-1px; backface-visibility:hidden;
  box-shadow:0 12px 28px #0004;
}
.mo-camera-back {
  transform:rotateY(180deg);
  background:linear-gradient(90deg,#888 1px,transparent 1px) center / 16px 16px,
    linear-gradient(#888 1px,transparent 1px) center / 16px 16px, #626262;
}
.mo-camera-photo::before, .mo-camera-photo::after {
  content:''; position:absolute; background:#b4bdcb;
}
.mo-camera-photo::before {
  left:var(--mo-edge-x); top:0; width:2px; height:100%; margin-left:-1px; transform:rotateY(90deg);
}
.mo-camera-photo::after {
  top:var(--mo-edge-y); left:0; height:2px; width:100%; margin-top:-1px; transform:rotateX(90deg);
}
.mo-camera-map {
  position:absolute; right:4px; bottom:2px; width:var(--mo-map-size); height:auto; box-sizing:border-box;
  border-radius:12px; background:#111722de; border:1px solid #ffffff24; pointer-events:none;
}
.mo-camera-readout {
  display:flex; flex-wrap:wrap; gap:3px 8px; padding:10px 12px 7px; font-size:12px; line-height:1.25;
  font-variant-numeric:tabular-nums; pointer-events:none;
}
.mo-camera-readout span { margin-inline-start:auto; color:#c2d8fa; }
.mo-image-editor .mo-camera-presets { display:grid; grid-template-columns:repeat(auto-fit,minmax(70px,1fr)); gap:6px; }
.mo-camera-presets button { padding:7px 4px; line-height:1.4; overflow-wrap:anywhere; }
.mo-camera-presets button[aria-pressed="true"] { background:var(--dsw-alias-state-business-primary,#2962d8); color:white; border-color:transparent; }
.mo-image-editor .mo-camera-footer span { flex:1 1 190px; line-height:1.5; opacity:.78; }
@media (max-width:560px) {
  .mo-image-editor .mo-camera-presets { grid-template-columns:repeat(4,minmax(0,1fr)); }
  .mo-camera-readout { font-size:11px; padding:7px 10px 5px; }
  .mo-camera-map { right:0; bottom:0; border-radius:8px; }
  .mo-image-editor[open] { padding:12px; gap:10px; }
  .mo-image-editor .mo-edit-tools label { gap:4px; }
  .mo-image-editor input[type="number"] { width:52px; box-sizing:border-box; }
  .mo-image-editor input[type="number"]::-webkit-inner-spin-button { appearance:none; }
  .mo-edit-viewport { height:39vh; }
  .mo-edit-history span { display:none; }
  .mo-edit-history button { padding:8px; }
}
.mo-image-editor [role="alert"] { color:var(--dsw-alias-state-error-primary,#df584f); }
[data-mo-chat-image] { display:block; margin:8px 0; padding:0; border:0; background:none; cursor:zoom-in; max-width:100%; }
[data-mo-chat-image] img { display:block; border-radius:12px; width:auto; max-width:100%; max-height:60vh; }
[data-tool][data-state="running"] [data-mo-retry]::after {
  content: " · " attr(data-mo-retry);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
      [data-mo-image-seat] > .cmes-trigger > .cmes-bolt { color:#000; }
      body[data-ds-dark-theme] [data-mo-image-seat] > .cmes-trigger > .cmes-bolt { color:#fff; }
      [data-mo-image-codex-popover] .cmes-main, [data-mo-image-codex-popover] .cmes-main * { cursor:default; }
      [data-mo-image-codex-popover] .cmes-rail:not([data-pressed]):not(.dragging) .cmes-knob.hovered { transform:scale(1.08); }
      [data-mo-image-codex-popover] .cmes-rail:not([data-pressed]) .cmes-dot.hovered { transform:scale(1.5); }
      [data-mo-image-codex-popover] .cmes-fast { left:7px; }
      [data-mo-image-codex-popover] .cmes-fast.active { color:var(--cmes-accent,#3988f6); }
      [data-mo-image-codex-popover].peak .cmes-fast.active { color:var(--cmes-accentPeak,#9b48eb); }
      [data-mo-image-codex-popover] .cmes-rowValue {
        margin-inline-start:auto; min-width:0; max-width:48%; text-align:right; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;
      }
      /* DSH 0.4 移除了原有的折叠区、目录和文字按钮样式。旧版和主题仍可覆盖这些默认值。 */
      @layer mo-image-settings {
        .mo-image-fold, .mo-image-catalog { border-top: .5px solid var(--dsw-alias-border-l2); }
        .mo-image-fold { padding-top: 10px; }
        .mo-image-fold-body, .mo-image-catalog { padding-top: 12px; }
        .mo-image-field-group, .mo-image-fold-body, .mo-image-catalog { display: flex; flex-direction: column; }
        .mo-image-field-group, .mo-image-fold-body { gap: 12px; }
        [data-mo-image-auth-mode]:not(:last-child) { margin-bottom: 6px; }
        .mo-image-catalog { gap: 10px; position: relative; }
        [data-mo-image-catalog-heading] {
          display: flex; flex-direction: column; gap: 2px; font-size: 12px; line-height: 18px;
        }
        [data-mo-image-catalog-heading] > span { color: var(--dsw-alias-label-secondary); font-weight: 500; }
        [data-mo-image-catalog-heading] > p { color: var(--dsw-alias-label-tertiary); margin: 0; }
        .mo-image-text-action {
          box-sizing: border-box; display: inline-flex; align-items: center;
          height: 28px; padding: 0 10px; border: 0; border-radius: var(--dsw-radius-sm);
          background: transparent; color: var(--dsw-alias-label-tertiary);
          font: inherit; font-size: 12px; line-height: 18px; cursor: pointer;
        }
        .mo-image-text-action:disabled { opacity: .4; cursor: default; }
        .mo-image-text-action:focus-visible {
          outline: 2px solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
        }
        @media (hover: hover) {
          .mo-image-text-action:hover:not(:disabled) {
            color: var(--dsw-alias-label-secondary); background: var(--dsw-alias-interactive-bg-hover);
          }
        }
      }
      .mo-image-fold[open] > summary::before { transform: rotate(45deg) translate(-1px, -1px); }
      /* 0.4 的四列 subgrid 没有把手列。插件有五个控件，展开的选项面板另占整行。 */
      .mo-image-model-drag:not(:disabled) { cursor: grab; }
      div.mo-image-model-entry { padding-inline: 6px; }
      .mo-image-model-entry > .mo-image-model-row {
        grid-template-columns: auto minmax(0, 1.4fr) minmax(0, 1fr) auto auto;
      }
      .mo-image-model-row > .mo-image-model-name { grid-area: 1 / 3; }
      @container (max-width: 440px) {
        .mo-image-model-entry > .mo-image-model-row { grid-template-columns: auto minmax(0, 1fr) auto auto; }
        .mo-image-model-row > .mo-image-model-name { grid-area: 2 / 1 / auto / -1; }
        .mo-image-model-row:not([data-expanded]) > .mo-image-model-name { display: none; }
      }
      [data-mo-image-wrap-row], [data-mo-image-protocol-row] {
        flex-wrap: wrap;
        row-gap: 6px;
      }
      [data-mo-image-wrap-row] > * { max-width: 100%; }
      [data-mo-image-wrap-row] > button,
      [data-mo-image-catalog-actions] > button { white-space: nowrap; }
      [data-mo-image-protocol-row] > select[data-mo-image-protocol] { width: min(12rem, 100%); max-width: none; }
      [data-mo-image-detect-protocol] { margin-inline-start: auto; }
      [data-mo-image-catalog-actions] {
        flex-wrap: wrap;
        justify-content: flex-end;
        margin-inline-start: auto;
      }
      [data-mo-image-catalog-heading],
      [data-mo-image-settings] [data-mo-image-provider-name],
      [data-mo-image-prose],
      [data-mo-image-settings] [role="alert"] { min-width: 0; overflow-wrap: anywhere; }
      [data-mo-image-mode-group] { min-width: 0; overflow-x: auto; }
      [data-mo-image-mode-fallback] { box-sizing: border-box; max-width: 100%; flex-wrap: wrap; }
      [data-mo-image-mode-group] button { white-space: nowrap; }
      [data-mo-image-settings] [data-param-table] { grid-auto-columns: minmax(0, 1fr); overflow-x: auto !important; }
      [data-mo-image-settings] [data-param-table] > [data-param-grid] { min-width: 20rem !important; }
      [data-mo-image-settings] [data-param-table="common"] > [data-param-grid] { min-width: 26rem !important; }
      [data-mo-image-settings] [data-param-grid$=":head"] > span { white-space: normal !important; overflow-wrap: anywhere; }
      [data-mo-image-dialog] { box-sizing: border-box; max-height: calc(100vh - 32px); overflow-y: auto !important; }
      @media (pointer: coarse) {
        html[data-dsh-app-layout] [data-mo-image-seat] > button { min-width: 44px; min-height: 44px; }
      }
      html[data-dsh-go-island-form="panel"] [data-mo-image-seat] { display: block; width: 100%; min-width: 0; }
      html[data-dsh-go-island-form="panel"] [data-mo-image-seat] > button { min-height: 44px; padding-inline: 8px; }
      [data-mo-image-seat] [data-mo-image-inline-menu] {
        position: static; z-index: auto; width: 100%; min-width: 0; max-width: 100%;
        max-height: none; margin: 4px 0 0; box-sizing: border-box;
      }
    `;
    const CLASS_STYLE_SOURCES = {
      settings: {
        packageIds: ['@deepseek-ai/dsh-client-ui-settings-models'],
        styleIds: ['ModelsSection.module.css'],
        anchors: ['modelCatalog', 'addModelButton', 'modelRow']
      },
      model: {
        packageIds: ['@deepseek-ai/dsh-client-ui-model-selection'],
        styleIds: ['ModelSelect.module.css'],
        anchors: ['triggerEffort', 'modelOption', 'triggerLabel']
      }
    };
    const resolvedClassPrefix = { ...CLASS_FALLBACK_PREFIX };
    let themeClassRevision = 0;

    function buildClassMap(locals, prefix) {
      const map = {};
      for (const key of Object.keys(locals)) map[key] = prefix + locals[key];
      return map;
    }

    // 保留宿主类供主题使用，同时为跨版本结构不同的控件提供稳定的插件类名。
    function buildSettingsClassMap() {
      const map = buildClassMap(SETTINGS_CLASS_LOCALS, resolvedClassPrefix.settings);
      map.customized = 'mo-image-fold ' + map.customized;
      map.customizedBody = 'mo-image-fold-body ' + map.customizedBody;
      map.linkButton = 'mo-image-text-action ' + map.linkButton;
      map.modelCatalog = 'mo-image-catalog ' + map.modelCatalog;
      // DSH 的拖动预览克隆模型行后会移除 data-row-key，布局只依赖类名。
      map.modelEntry = 'mo-image-model-entry ' + map.modelEntry;
      map.modelRow = 'mo-image-model-row ' + map.modelRow;
      map.modelName = 'mo-image-model-name ' + map.modelName;
      map.modelDragHandle = 'mo-image-model-drag ' + map.modelDragHandle;
      return map;
    }

    /** 从 CSS 里找出「.前缀语义名」中的前缀；找不到返回空串。 */
    function classPrefixInCss(css, anchors) {
      if (!css) return '';
      for (const anchor of anchors) {
        const match = new RegExp('\\.([A-Za-z0-9_-]+?)' + anchor + '\\b').exec(css);
        if (match) return match[1];
      }
      return '';
    }

    /** 收集当前已注入的样式文本；一次刷新只遍历 DOM 一遍。 */
    function collectStyleTags() {
      const tags = [];
      if (typeof document === 'undefined') return tags;
      for (const tag of document.querySelectorAll('style')) {
        const text = tag.textContent || '';
        if (!text) continue;
        tags.push({
          text: text,
          cssId: tag.getAttribute('data-plugin-css') || '',
          owner: tag.getAttribute('data-plugin') || ''
        });
      }
      return tags;
    }

    /** 从已收集的样式里按优先级取文本；all 惰性拼接，命中 preferred 时不复制全量 CSS。 */
    function loadedStyleText(tags, packageIds, styleIds) {
      const preferred = [];
      const scoped = [];
      for (const tag of tags) {
        if (styleIds.some((id) => tag.cssId.endsWith(id))) preferred.push(tag.text);
        if (packageIds.indexOf(tag.owner) !== -1) scoped.push(tag.text);
      }
      return {
        preferred: preferred.join('\n'),
        scoped: scoped.join('\n'),
        all: () => tags.map((tag) => tag.text).join('\n')
      };
    }

    /** 优先从对话里真实渲染的 DSH 模型选择器读取类名前缀。 */
    function classPrefixFromHostModel() {
      if (typeof document === 'undefined') return '';
      const label = document.querySelector('[data-model-id]');
      const button = label && label.closest('button[aria-haspopup="menu"]');
      if (!button) return '';
      const root = button.parentElement;
      if (root) {
        for (const name of root.classList) {
          if (name.length > 5 && name.endsWith('_root')) return name.slice(0, -'root'.length);
        }
      }
      for (const name of button.classList) {
        if (name.length > 8 && name.endsWith('_trigger')) return name.slice(0, -'trigger'.length);
      }
      return '';
    }

    /** 最后兜底：直接从 CSSOM 读规则文本，兼容不用 <style> 注入的实现。 */
    function cssomText() {
      if (typeof document === 'undefined') return '';
      let text = '';
      const collect = (sheet) => {
        try {
          for (const rule of sheet.cssRules) text += rule.cssText + '\n';
        } catch (_error) { /* 跨域或已失效的样式表 */ }
      };
      for (const sheet of document.styleSheets) collect(sheet);
      for (const sheet of document.adoptedStyleSheets || []) collect(sheet);
      return text;
    }

    function resolveClassPrefix(kind, tags) {
      const source = CLASS_STYLE_SOURCES[kind];
      const styles = loadedStyleText(tags, source.packageIds, source.styleIds);
      const cssPrefix = classPrefixInCss(styles.preferred, source.anchors)
        || classPrefixInCss(styles.scoped, source.anchors)
        || classPrefixInCss(styles.all(), source.anchors)
        || classPrefixInCss(cssomText(), source.anchors);
      if (cssPrefix) return cssPrefix;
      // 样式表还没注入时，再退回对话里真实渲染的模型选择器。
  return kind === 'model' ? classPrefixFromHostModel() : '';
    }

    let MC = buildSettingsClassMap();
    let MS = buildClassMap(MODEL_CLASS_LOCALS, resolvedClassPrefix.model);

    // ── 生图席的皮肤 ──────────────────────────────────────────────────
    // official：宿主原版对话模型选择器（优先，类 材质/键盘行为全部对齐）。
    // codex   ：dsh-codex-selector 启用时，复用它的 cmes-* 样式。
    // generic ：未知的接管型美化插件。没公共协议，只能采样它触发器的实际样式。
    //           弹层回退到原版材质；保证并排不违和，不承诺像素级。
    const SEAT_SKIN = { OFFICIAL: 'official', CODEX: 'codex', GENERIC: 'generic' };
    const CODEX_SELECTOR_PLUGIN = 'dsh-codex-selector';
    const ACTIVE_PLUGIN_FIBER = 2; // Cordis FiberState.ACTIVE
    let seatPluginLoader;
    let resolvedSeatSkin = SEAT_SKIN.OFFICIAL;

    /** 找到和生图席同一排的对话模型触发器；找不到就不冒 generic。*/
    function findChatTriggerNear(seatEl) {
      if (!seatEl || typeof seatEl.closest !== 'function') return null;
      let node = seatEl;
      // 只往上找三层：slot 包装  standardControls  输入行。再往上就会碰。
      // 左侧的权 计划按钮，把普通的 aria-haspopup 误认成模型选择器。
  for (let depth = 0; depth < 3 && node; depth += 1) {
        node = node.parentElement;
        if (!node || typeof node.querySelectorAll !== 'function') break;
        const buttons = node.querySelectorAll('button[aria-haspopup="menu"], button[aria-haspopup="dialog"]');
        for (const button of buttons) {
          if (!seatEl.contains(button)) return button;
        }
        if (node.querySelectorAll('button').length > 10) break;
      }
      return null;
    }

    function isCodexSelectorEnabled() {
      if (seatPluginLoader) {
        for (const entry of seatPluginLoader.entries()) {
          if (entry.options?.name === CODEX_SELECTOR_PLUGIN && !entry.disabled
            && entry.fiber?.state === ACTIVE_PLUGIN_FIBER) return true;
        }
        return false;
      }
      // Older clients may only expose the startup list of active web plugins.
      const entries = typeof window === 'undefined' ? null : window.__DSH_BOOT__?.entries;
      return Array.isArray(entries) && entries.some((entry) => entry?.id === CODEX_SELECTOR_PLUGIN);
    }

    // 未知接管型皮肤没有公共协议：只采样它触发器的实际尺寸/字体/颜色，套。
    // 我们的触发器上；弹层仍走原版材质。够用，但不承诺像素级一致。
    const TRIGGER_STYLE_KEYS = [
      'height', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft',
      'gap', 'fontSize', 'lineHeight', 'color', 'borderRadius', 'maxWidth', 'fontFamily'
    ];
    function pickTriggerStyle(computed) {
      if (!computed) return null;
      const out = {};
      let found = false;
      for (const key of TRIGGER_STYLE_KEYS) {
        const value = computed[key];
        if (typeof value === 'string' && value) { out[key] = value; found = true; }
      }
      return found ? out : null;
    }
    function genericChatTriggerStyle() {
      if (typeof document === 'undefined' || typeof window === 'undefined') return null;
      if (typeof window.getComputedStyle !== 'function') return null;
      const seat = document.querySelector('[data-mo-image-seat]');
      const trigger = findChatTriggerNear(seat);
      if (!trigger) return null;
      try { return pickTriggerStyle(window.getComputedStyle(trigger)); } catch (_error) { return null; }
    }

    function detectSeatSkin() {
      if (typeof document === 'undefined') return SEAT_SKIN.OFFICIAL;
      if (isCodexSelectorEnabled()) return SEAT_SKIN.CODEX;
      if (document.querySelector('[data-model-id]')) return SEAT_SKIN.OFFICIAL;
      const seat = document.querySelector('[data-mo-image-seat]');
      return findChatTriggerNear(seat) ? SEAT_SKIN.GENERIC : SEAT_SKIN.OFFICIAL;
    }

    function seatSkinNow() {
      return resolvedSeatSkin;
    }

    function refreshClassPrefixes() {
      let changed = false;
      const tags = collectStyleTags();
      for (const kind of Object.keys(CLASS_STYLE_SOURCES)) {
        const prefix = resolveClassPrefix(kind, tags);
        if (prefix && prefix !== resolvedClassPrefix[kind]) {
          resolvedClassPrefix[kind] = prefix;
          changed = true;
        }
      }
      if (!changed) return false;
      MC = buildSettingsClassMap();
      MS = buildClassMap(MODEL_CLASS_LOCALS, resolvedClassPrefix.model);
      return true;
    }
    function refreshSeatSkin() {
      const skin = detectSeatSkin();
      if (skin === resolvedSeatSkin) return false;
      resolvedSeatSkin = skin;
      return true;
    }
    /** 重新解析类名前缀与皮肤；变化时通知已挂载的组件重绘。*/
    function refreshThemeClasses() {
      const prefixesChanged = refreshClassPrefixes();
      const skinChanged = refreshSeatSkin();
      if (!prefixesChanged && !skinChanged) return false;
      themeClassRevision += 1;
      try { window.dispatchEvent(new Event('mo-image-theme')); } catch (_error) { /* ignore */ }
      return true;
    }

    // ── Codex 皮肤的几何与粒子 ────────────────────────────────────────
    // 几何取自 dsh-codex-model-effort-selector（MIT）的实测值：272×104 卡片。
    // 30px 旋钮 2px 内缩轨道。这里只保留生图席需要的部分。
    const CODEX_POPOVER_WIDTH = 272;
    const CODEX_QUALITY_HEIGHT = 104;
    const CODEX_MODEL_HEIGHT = 58;
    const CODEX_MARGIN = 12;
    // Mirrors the upstream CSS metrics (codex 1.1.2). Keep them in one place:
    // when upstream changes a row height, these are the only numbers to revisit.
    const CODEX_PAGE_TRANSITION = 'transform .3s cubic-bezier(.32,.72,.28,1)';
    const CODEX_VIEWPORT_TRANSITION = 'height .3s cubic-bezier(.32,.72,.28,1)';
    const CODEX_PAGE_BASE = {
      position: 'absolute', top: 0, left: 0, width: '100%', height: '100%',
      display: 'flex', flexDirection: 'column', overflow: 'hidden',
      transition: CODEX_PAGE_TRANSITION
    };
    const CODEX_METRICS = {
      pad: 20,
      head: 36,
      row: 41,
      model: 39,
      listMax: 252,
      listPad: 4,
      search: 40,
      empty: 48,
      section: 30
    };
    const CODEX_LIST_STYLE = {
      flex: '1 1 auto', minHeight: 0, maxHeight: CODEX_METRICS.listMax,
      overflowY: 'auto', overscrollBehavior: 'contain', boxSizing: 'border-box'
    };

    function measureCodexListHeight(list) {
      const pane = list?.closest('.cmes-models');
      const content = list?.firstElementChild;
      if (!pane || !content) return null;
      const listStyle = getComputedStyle(list);
      const paneStyle = getComputedStyle(pane);
      const maxHeight = parseFloat(listStyle.maxHeight);
      const contentHeight = content.offsetHeight + parseFloat(listStyle.paddingTop) + parseFloat(listStyle.paddingBottom);
      return Math.ceil(list.offsetTop + Math.min(contentHeight, Number.isFinite(maxHeight) ? maxHeight : Infinity)
        + parseFloat(paneStyle.paddingTop) + parseFloat(paneStyle.paddingBottom));
    }

    function useCodexListHeight(listRef, page, open) {
      const [size, setSize] = React.useState(null);
      React.useLayoutEffect(() => {
        if (!open || !listRef.current) return;
        const list = listRef.current;
        const measure = () => {
          const height = measureCodexListHeight(list);
          if (height !== null) {
            setSize(previous => previous?.page === page && previous.height === height ? previous : { page, height });
          }
        };
        measure();
        if (typeof ResizeObserver === 'undefined') return;
        const observer = new ResizeObserver(measure);
        observer.observe(list.firstElementChild);
        for (let item = list.previousElementSibling; item; item = item.previousElementSibling) observer.observe(item);
        return () => observer.disconnect();
      }, [listRef, page, open]);
      return size?.page === page ? size.height : null;
    }

    function codexListContent(...children) {
      return h('div', { className: 'cmes-list-content', style: { display: 'flow-root' } }, ...children);
    }

    function codexPlacement(rect, viewport, width, margin) {
      const pad = Number.isFinite(margin) ? margin : CODEX_MARGIN;
      const viewWidth = viewport && Number.isFinite(viewport.width) ? viewport.width : 0;
      const viewHeight = viewport && Number.isFinite(viewport.height) ? viewport.height : 0;
      const boxWidth = Number.isFinite(width) ? width : CODEX_POPOVER_WIDTH;
      const trigger = rect || { left: 0, top: 0, width: 0 };
      const bottom = Math.max(pad, Math.min(viewHeight - Number(trigger.top || 0) + 8,
        viewHeight - CODEX_QUALITY_HEIGHT - pad));
      const rawLeft = Number(trigger.left || 0) + Number(trigger.width || 0) - boxWidth;
      const maxLeft = Math.max(pad, viewWidth - boxWidth - pad);
      return {
        left: Math.min(Math.max(rawLeft, pad), maxLeft),
        bottom: bottom
      };
    }

    // 星尘相位用黄金比低差异序列、高度用独立哈希，保证重渲染不跳变。
    const CODEX_PHI = 0.6180339887498949;
    function codexHash01(n) {
      const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
      return x - Math.floor(x);
    }
    function buildCodexSparkles(count) {
      const out = [];
      for (let i = 0; i < count; i += 1) {
        const b = 0.5 + 0.5 * codexHash01(i * 7 + 3);
        out.push({
          key: i,
          phase: (100 - 92 * (i * CODEX_PHI % 1)) / 108,
          top: (8 + 84 * codexHash01(i * 13 + 5)).toFixed(1) + '%',
          b: b.toFixed(2),
          dur: (3.2 + 2.4 * codexHash01(i * 3 + 11)).toFixed(2) + 's',
          delay: (-(i * CODEX_PHI % 1) * 5.6).toFixed(2) + 's',
          travel: 1800 + 1800 * codexHash01(i * 19 + 7)
        });
      }
      return out;
    }

    /** Codex's one-field dust engine, shared with the selector's rail. */
    function createCodexDustMotion(rail, sparkles) {
      const paths = Array.from(rail.querySelectorAll('.cmes-sp-path'));
      const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)');
      let animations = [];
      let state = { active: false, fast: false, peak: false };
      let rate = 0;
      let frame = 0;

      function stop() {
        cancelAnimationFrame(frame);
        frame = 0;
        animations.forEach((animation) => animation.pause());
        rail.removeAttribute('data-animating');
      }

      function setRate(value) {
        rate = value;
        const speed = reduced?.matches ? value / 2.6 : value;
        animations.forEach((animation) => {
          animation.updatePlaybackRate(speed);
          if (value === 0) animation.pause();
          else if (animation.playState === 'paused') animation.play();
        });
      }

      function refresh() {
        stop();
        if (!state.active || document.hidden) return;
        if (!(state.fast || state.peak || rate > 0)) return;
        rail.setAttribute('data-animating', '');
        if (!animations.length) {
          animations = paths.flatMap((node, i) => {
            if (typeof node.animate !== 'function') return [];
            const { travel, phase } = sparkles[i];
            const animation = node.animate([
              { transform: 'translateX(0)', opacity: 0, offset: 0 },
              { opacity: 1, offset: 0.04 },
              { opacity: 1, offset: 0.96 },
              { transform: 'translateX(-108%)', opacity: 0, offset: 1 }
            ], { duration: travel, iterations: Infinity, easing: 'linear' });
            animation.pause();
            animation.currentTime = phase * travel;
            return [animation];
          });
        }
        setRate(rate);
        const target = state.fast ? 1 : 0;
        if (rate === target) return;
        const from = rate;
        const started = performance.now();
        const duration = state.fast ? 1050 : 850;
        function ramp(now) {
          const progress = Math.min(1, (now - started) / duration);
          const eased = progress * progress * (3 - 2 * progress);
          setRate(from + (target - from) * eased);
          if (progress < 1) frame = requestAnimationFrame(ramp);
          else {
            frame = 0;
            if (!state.fast && !state.peak) rail.removeAttribute('data-animating');
          }
        }
        frame = requestAnimationFrame(ramp);
      }

      document.addEventListener('visibilitychange', refresh);
      reduced?.addEventListener('change', refresh);
      return {
        setState(next) {
          /* Once Fast starts from Ultra, keep every tick hidden for the rest
           * of this Fast activation, even after moving to a lower level. */
          if (!next.fast) rail.removeAttribute('data-fast-ticks-hidden');
          else if (next.peak) rail.setAttribute('data-fast-ticks-hidden', '');
          state = next;
          refresh();
        },
        destroy() {
          stop();
          rail.removeAttribute('data-fast-ticks-hidden');
          animations.forEach((animation) => animation.cancel());
          document.removeEventListener('visibilitychange', refresh);
          reduced?.removeEventListener('change', refresh);
        }
      };
    }

    // Codex 皮肤浅色/深色两套色板（MIT，dsh-codex-model-effort-selector）。
    // 生图质量档复用它：蓝  紫，峰值档才点燃紫罗兰。
    const CODEX_FILL = {
      off: '#8a8a8f', minimal: '#4a8ef8', low: '#3a83f7', medium: '#4a72f2',
      high: '#5f5ce8', xhigh: '#7b48e8', max: '#914ef6'
    };
    const CODEX_INK = {
      off: '#707073', minimal: '#2b62bd', low: '#2f6fd0', medium: '#3a55b8',
      high: '#4a3fc0', xhigh: '#6a35c8', max: '#8b46ee'
    };
    const CODEX_FILL_DARK = {
      off: '#737378', minimal: '#3684ff', low: '#448dff', medium: '#6e90ff',
      high: '#928fff', xhigh: '#b18dff', max: '#bd91ff'
    };
    const CODEX_INK_DARK = {
      off: '#a9a9ae', minimal: '#73a9ff', low: '#76aafe', medium: '#8ba7ff',
      high: '#a4a2ff', xhigh: '#bc9cff', max: '#c39bff'
    };
    function codexFillFor(value, dark, index, total) {
      const bucket = qualityBucketOf(value);
      if (bucket) return (dark ? CODEX_FILL_DARK : CODEX_FILL)[bucket];
      if (Number.isInteger(index) && total > 1) {
        const t = index / (total - 1);
        return codexMixHex(
          dark ? CODEX_FILL_DARK.low : CODEX_FILL.low,
          dark ? CODEX_FILL_DARK.max : CODEX_FILL.max,
          t
        );
      }
      return dark ? '#448dff' : '#3a83f7';
    }
    function codexInkFor(value, dark, index, total) {
      const bucket = qualityBucketOf(value);
      if (bucket) return (dark ? CODEX_INK_DARK : CODEX_INK)[bucket];
      if (Number.isInteger(index) && total > 1) {
        const t = index / (total - 1);
        return codexMixHex(
          dark ? CODEX_INK_DARK.low : CODEX_INK.low,
          dark ? CODEX_INK_DARK.max : CODEX_INK.max,
          t
        );
      }
      return dark ? '#76aafe' : '#2f6fd0';
    }
    function codexMixHex(a, b, t) {
      const pa = [1, 3, 5].map((index) => parseInt(String(a).substr(index, 2), 16));
      const pb = [1, 3, 5].map((index) => parseInt(String(b).substr(index, 2), 16));
      const out = pa.map((value, index) => Math.round(value + (pb[index] - value) * t));
      return '#' + out.map((value) => value.toString(16).padStart(2, '0')).join('');
    }
    function codexTrackFor(fill, dark) {
      return codexMixHex(dark ? '#232324' : '#e8e7e8', fill, 0.22);
    }

    // 一次性抵达峰值档的粒子绽放；确定性哈希，重渲染不会重排。
    function buildCodexBloom(count) {
      const out = [];
      for (let i = 0; i < count; i += 1) {
        const side = i % 2 === 0 ? 1 : -1;
        const t = codexHash01(i * 5 + 2);
        const deg = side > 0 ? 108 + 56 * t : 180 + (72 - 56 * t);
        const angle = deg * Math.PI / 180;
        const near = 9 + 5 * codexHash01(i * 11 + 7);
        const far = 0.72 + 0.55 * codexHash01(i * 17 + 3);
        const rx = 34 + 12 * codexHash01(i * 23 + 13);
        const ry = 20 + 9 * codexHash01(i * 29 + 19);
        out.push({
          key: i,
          x0: (Math.cos(angle) * near).toFixed(1) + 'px',
          y0: (Math.sin(angle) * near).toFixed(1) + 'px',
          x1: (Math.cos(angle) * rx * far).toFixed(1) + 'px',
          y1: (Math.sin(angle) * ry * far).toFixed(1) + 'px',
          sz: (3.4 + 2.6 * codexHash01(i * 31 + 5)).toFixed(1) + 'px',
          bmax: (0.70 + 0.30 * codexHash01(i * 37 + 23)).toFixed(2),
          bd: (0.6 + 0.3 * codexHash01(i * 41 + 11)).toFixed(2) + 's',
          bdel: (0.05 * codexHash01(i * 43 + 17)).toFixed(3) + 's'
        });
      }
      return out;
    }

    function useThemeClassRevision() {
      const [, setRevision] = React.useState(0);
      React.useEffect(() => {
        const sync = () => setRevision(themeClassRevision);
        window.addEventListener('mo-image-theme', sync);
        sync();
        return () => window.removeEventListener('mo-image-theme', sync);
      }, []);
    }

    // 质量档位由宿主按「当前模型」下发；不同适配器的挡位名称、数量都不同，
    // 不支持的模型直接隐藏这一栏。
    const IMAGE_DEFAULT_QUALITY = 'high';
    const IMAGE_MIN_SIDE = 64;
    const IMAGE_MAX_SIDE = 4096;

    function normalizeQuality(value) {
      const raw = String(value || '').trim().toLowerCase();
      // 档位可以自定义（模型选项里能加），这里只做结构兜底，和服务端保持同一套口径。
      return /^[a-z0-9][a-z0-9._-]{0,31}$/.test(raw) ? raw : IMAGE_DEFAULT_QUALITY;
    }

    function qualitySpecFor(providerId, model) {
      const provider = imageCatalog.capabilities.find((item) => item && item.providerId === providerId);
      const entry = provider && Array.isArray(provider.models)
        ? provider.models.find((item) => item && item.model === model)
        : undefined;
      const spec = entry && entry.quality;
      return spec && Array.isArray(spec.options) && spec.options.length ? spec : null;
    }

    function selectorQualitySpec(providerId, model, override) {
      let spec = override === undefined ? qualitySpecFor(providerId, model) : override;
      if (override === undefined && model === 'auto') {
        const provider = imageCatalog.capabilities.find((entry) => entry?.providerId === providerId);
        const options = new Map();
        for (const entry of provider?.models || []) {
          if (!Array.isArray(entry?.quality?.options) || !entry.quality.options.length) continue;
          spec ||= entry.quality;
          for (const option of entry.quality.options) {
            if (!options.has(option.value)) options.set(option.value, option);
          }
        }
        if (spec) spec = { ...spec, options: [...options.values()] };
      }
      if (!spec || !spec.options?.length) return null;
      if (spec.options.some((item) => item.value === 'auto')) return spec;
      return { ...spec, options: [...spec.options, { value: 'auto', label: 'Auto' }] };
    }

    /**
     * 尺寸能力：由宿主按「提供商 + 模型」下发，查不到就按宽高输入框渲染。
     * control: 'wh' | 'aspect' | 'preset' | 'prompt'
     */
    function sizeSpecFor(providerId, model) {
      const provider = imageCatalog.capabilities.find((item) => item && item.providerId === providerId);
      const entry = provider && Array.isArray(provider.models)
        ? provider.models.find((item) => item && item.model === model)
        : undefined;
      const spec = entry && entry.size;
      return spec && typeof spec === 'object' ? spec : null;
    }

    function sizeControlOf(spec) {
      const control = spec && spec.control ? String(spec.control) : 'wh';
      return ['wh', 'aspect', 'preset', 'prompt'].includes(control) ? control : 'wh';
    }

    /**
     * 参考图能力：宿主按「提供商 + 模型」下发的**声明层**模板（预设 + 模型规则算出来的
     * 那条，不含用户覆盖）。面板拿它当「支持参考图」的默认勾选值——用户没勾过也能看出
     * 这家网关收不收参考图；取消勾选写的是 `fields.image = null`，所以它不能跟着覆盖走。
     */
    function imageSpecFor(providerId, model) {
      const provider = imageCatalog.capabilities.find((item) => item && item.providerId === providerId);
      const entry = provider && Array.isArray(provider.models)
        ? provider.models.find((item) => item && item.model === model)
        : undefined;
      const spec = entry && entry.image;
      return spec && typeof spec === 'object' && !Array.isArray(spec) ? spec : null;
    }

    /**
     * 面板上的「有效编码方式」：用户没选（空串）时按适配器下发的形态推导。
     * 只用来决定参数名 label 与要摆几个输入，不参与线上取值（写入的仍是 `mode`）。
     * prompt 单独留一档：那种模型不发字段名，面板就不该摆一个改不了任何东西的输入。
     */
    function effectiveSizeMode(mode, spec) {
      const picked = String(mode || '');
      if (picked) return picked;
      const style = String((spec && spec.style) || 'string');
      const control = sizeControlOf(spec);
      if (style === 'width-height') return 'wh-fields';
      if (style === 'aspect' || control === 'aspect') return 'aspect';
      if (control === 'prompt') return 'prompt';
      return 'wh-string';
    }

    /* ── 参数键与键锁 ────────────────────────────────────────────────
     *
     * 模型选项里可以单独上锁的键：七个输入键（尺寸 / 质量 / 参数表 / 参考图 …）加一个
     * `operations`（「输出设置」整块，返回格式是协议定的，锁它和锁输入参数同义）。
     * 锁的语义是「该值不可被修改」：框内控件禁用，一键配置与单点自动检测都跳过它。
     * 锁状态只存与默认不同的键。
     *
     * 默认锁状态只看「这个提供商是不是从预设带来的」（provider.presetId）：
     *   有 presetId → 全锁（预设已经把字段模板配好了，面板只该显示摘要）；
     *   没有 → 不锁（自配的网关与老配置都要能直接改）。
     * 参数归部署端的三条（ComfyUI / A1111 / SwarmUI）例外：它们的输入键默认不锁，
     * 返回格式仍然是协议定的，照锁。
     * 早先按 adapter !== 'custom' 判，会把 adapter 为空的中转站一起锁死——那是最常见的一档，
     * 也是这次改回「看来源」的原因。老配置没有 presetId，按不锁处理（宁可放宽）。
     */
    const PARAM_KEYS = ['size', 'quality', 'prompt', 'negative', 'model', 'n', 'image', 'operations'];
    /**
     * 「输入设置」那一块管的七个键（PARAM_KEYS 去掉 `operations`）。
     *
     * `operations` 是「输出设置」的锁，两块的整块锁各管各的：一键配置配好一个模型之后锁的是
     * 输入（见 configureModels），返回格式不跟着动——它由协议 / 预设决定。
     */
    const INPUT_LOCK_KEYS = PARAM_KEYS.filter((key) => key !== 'operations');
    const PARAM_LABELS = {
      size: 'form.paramSize', quality: 'form.paramQuality', prompt: 'form.paramPrompt',
      negative: 'form.paramNegative', model: 'form.paramModel', n: 'form.paramN', image: 'form.paramImage',
      operations: 'form.outputSettings'
    };
    /** 六个逻辑字段里由「字段模板」管的五个（尺寸与质量各自单独一块）。 */
    const FIELD_KEYS = ['prompt', 'negative', 'model', 'n', 'image'];

    /**
     * 参数由部署端决定的协议：ComfyUI / A1111 / SwarmUI。
     *
     * 它们的尺寸、质量、采样器都写在 workflow 或 sdapi 参数里，规则表（/detect-model-rule）
     * 里根本没有这些键——「一键配置」对这三种协议没有可写的东西。
     * 预设仍沿用统一的输入和输出锁，用户解锁后按实际部署填写工作流或参数。
     * localai / sd-server / openai-gateway 走 OpenAI 兼容字段，不在这里。
     * 也别按 baseUrl 判本地：跑在本机的兼容网关照样该有「一键配置」、照样该有锁。
     */
    const WORKFLOW_PARAM_ADAPTERS = ['a1111', 'comfyui', 'swarmui'];

    /**
     * 协议下拉默认只列这几条常用协议。
     *
     * 绝大多数提供商的协议由预设决定（presetId 在的时候根本不用手选），手选协议主要是给
     * 中转站用的——这几条就够。厂商原生 / 本地部署 / 异步任务属于长尾，收进「更多协议…」
     * 里展开；展开后的顺序与分组由宿主的 adapterManifest（adapter.group）给。
     */
    const COMMON_PROTOCOLS = ['openai-images', 'openai-chat', 'openai-responses', 'google-gemini'];

    /** 「更多协议…」的哨兵值：选中它只展开列表，绝不写进配置——它也不是一条协议。 */
    const PROTOCOL_MORE = '__more__';
    // Matches the OpenAI Images response preset, including URL-based responses.
    const OPENAI_OUTPUT_EXAMPLE = [
      '{',
      '  "kind": "json",',
      '  "pick": [',
      '    {"path": "data.0.b64_json", "as": "base64"},',
      '    {"path": "data.0.url", "as": "url"}',
      '  ]',
      '}'
    ].join('\n');

    /**
     * 「自定义」协议的 id。
     *
     * 它不在宿主的 adapterManifest 里（清单只有真实协议，自定义是按需拼出来的适配器），
     * 标签走 i18n，下拉里由客户端固定补一条。所以凡是「把 draft.adapter 原样回显成选项」的
     * 地方都要先把它排掉：否则一个 adapter 为 custom 的提供商会让下拉里出现两条同值选项，
     * 一条是裸 id、一条是正经标签。
     */
    const CUSTOM_PROTOCOL = 'custom';
    const isCustomProtocol = (id) => String(id || '') === CUSTOM_PROTOCOL;

    /**
     * 模型行（`.modelRow`）里我们自己塞的选项面板：整行铺开，不参与那一行的列宽计算。
     *
     * 列模板与窄屏重排由 SETTINGS_LAYOUT_CSS 管理，内联列宽会盖住容器查询。
     * 但面板得自己声明跨行：漏了这条，它会被当成下一个网格项排进第 1 列，把 `auto` 轨道
     * 撑大、压塌同一列里的两个输入框。
     */
    const MODEL_ROW_PANEL_STYLE = { gridColumn: '1 / -1', minWidth: 0 };

    /**
     * 模型行里「输入设置」与「输出设置」这两块折叠区的样式：同一份，两块都直接挂在 `.modelRow`
     * 上（同一层兄弟节点、中间没有容器）。
     *
     * 除了跨行，还显式写 `width: 100%`：宽度只由这一层决定，不靠外层容器的内边距凑——两块的
     * 父节点相同、内联样式相同，左右边缘才会完全重合，右端的锁才在同一条竖线上。
     */
    const MODEL_ROW_SECTION_STYLE = { gridColumn: '1 / -1', width: '100%', minWidth: 0 };

    /**
     * 表单里重复出现过好几次的那几组行内样式：抽成常量只为去重，值与原字面量**逐字段相同**。
     *
     * 这是等价替换，视觉一像素都不许动：test/client-protocol-panel.test.mjs 里有一份
     * 渲染基线（test/fixtures/provider-form-styles.baseline.json）盯着每个节点的内联样式，
     * 改了这里任何一个值都会被逐行比对抓出来。
     *
     * 命名按用途，不按长相；每条上面写清楚谁在用，加新用法前先看看能不能复用。
     */
    // label 与问号 / 锁 / 识别按钮同一行：两端都可收缩，长文案不会把问号挤出去。
    const FIELD_LABEL_ROW_STYLE = { display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 };
    const DETECT_ROW_STYLE = { display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 };
    const DETECT_SELECT_STYLE = { flex: '1 1 auto', minWidth: 0 };
    const PAIRED_FIELDS_STYLE = { display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 8 };
    // 参数行：横跨「输入设置」的两列网格，label + 控件 + 尾部提示同一行。
    const PARAM_ROW_STYLE = { gridColumn: '1 / -1', display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 };
    // 说明文字与 label：容器已经给了间距，自身不再带默认外边距（p / span / label 都用）。
    const FLUSH_TEXT_STYLE = { margin: 0 };
    // 尺寸这类「长得像行、点了却没动作」的行：别显示手型光标。
    const STATIC_ROW_STYLE = { cursor: 'default' };
    const DISABLED_SIZE_LINK_STYLE = { ...STATIC_ROW_STYLE, opacity: 0.5 };
    // 勾选框 / 单选：不参与伸缩，也不带默认外边距把同一行的字推偏。
    const CHOICE_INPUT_STYLE = { flex: 'none', margin: 0 };
    // 尾部定宽控件（尺寸下拉、解锁按钮）：宽度跟内容走，不参与拉伸。
    const FIXED_CONTROL_STYLE = { flex: 'none' };
    // 「添加一项」按钮所在的行：靠右收在表格末尾。
    const ADD_ROW_STYLE = { display: 'flex', justifyContent: 'flex-end' };

    /**
     * 参数归部署端：ComfyUI / A1111 / SwarmUI。
     *
     * 这三条协议的输入由那台机器上装了什么决定（sampler 清单、checkpoint、工作流节点），
     * 预设说不出，所以它们的输入由工作流或本地参数表配置，跳过通用的一键配置。
     */
    function paramsOwnedByDeployment(provider) {
      return WORKFLOW_PARAM_ADAPTERS
        .includes(String((provider && provider.adapter) || '').trim().toLowerCase());
    }

    function modelSectionsLockedByDefault(provider) {
      return Boolean(String(provider?.presetId || '').trim());
    }

    function lockDefaultsFor(provider) {
      const preset = modelSectionsLockedByDefault(provider);
      return Object.fromEntries(PARAM_KEYS.map((key) => [key, preset]));
    }

    /** 某个模型当前的锁状态（缺省项按提供商的默认值补）。 */
    function lockedMapOf(entry, provider) {
      const defaults = lockDefaultsFor(provider);
      const raw = entry && entry.locked && typeof entry.locked === 'object' && !Array.isArray(entry.locked)
        ? entry.locked
        : {};
      const out = {};
      for (const key of PARAM_KEYS) out[key] = typeof raw[key] === 'boolean' ? raw[key] : defaults[key];
      if (raw.input === true) for (const key of INPUT_LOCK_KEYS) out[key] = true;
      return out;
    }

    /** 写一个键的锁；与默认值相同的就不写，配置里只留被改过的那几个。 */
    function writeLock(entry, key, locked, provider) {
      writeLocks(entry, [key], locked, provider);
    }

    /**
     * 把一组键设成同一个锁态，其余键保持现状。
     *
     * 只写「与默认不同」的那几个：`locked` 里永远只存偏差，默认值改了也不会留下陈旧的布尔。
     */
    function writeLocks(entry, keys, locked, provider) {
      const defaults = lockDefaultsFor(provider);
      // An imported input lock takes precedence over stale per-field values.
      const current = lockedMapOf(entry, provider);
      for (const name of keys) current[name] = !!locked;
      const next = {};
      for (const name of PARAM_KEYS) if (current[name] !== defaults[name]) next[name] = current[name];
      if (Object.keys(next).length) entry.locked = next;
      else delete entry.locked;
    }

    /** 全部键一起设：整块锁用（输入键之外还含返回格式那一个）。 */
    function writeAllLocks(entry, locked, provider) {
      writeLocks(entry, PARAM_KEYS, locked, provider);
    }

    /** 字段模板的「写在哪」：路径 / 按序号展开的名字 / multipart 字段名都算。 */
    function fieldPathOf(template) {
      if (!template || typeof template !== 'object' || Array.isArray(template)) return '';
      if (typeof template.path === 'string' && template.path.trim()) return template.path.trim();
      if (typeof template.numbered === 'string' && template.numbered.trim()) return template.numbered.trim();
      if (typeof template.multipart === 'string' && template.multipart.trim()) return template.multipart.trim();
      return '';
    }

    /** 编辑字段名时保留模板原来的形状：multipart / numbered 不会被手填改成扁平路径。 */
    function fieldKindOf(template) {
      if (!template || typeof template !== 'object' || Array.isArray(template)) return 'path';
      if ('multipart' in template) return 'multipart';
      if ('numbered' in template) return 'numbered';
      return 'path';
    }

    /**
     * 造一条字段模板。字段名为空就返回 null：`{ path: '' }` 这类模板过不了
     * field-templates 的编译（path 必须非空），写进配置会让请求直接失败。
     * 传法（as）只挂在认它的形状上——multipart 的白名单里没有 as，硬塞会变成坏模板。
     */
    function fieldTemplateOf(kind, name, as) {
      const target = String(name === undefined || name === null ? '' : name).trim();
      if (!target) return null;
      const template = kind === 'multipart' ? { multipart: target } : kind === 'numbered' ? { numbered: target } : { path: target };
      if (as && kind !== 'multipart') template.as = as;
      return template;
    }

    /**
     * 还没配上字段名的传法（`fieldsAs`）：参考图的「传法」可以先选、字段名后填，
     * 那时模板造不出来（空 path 是坏配置），就先把它记在这里，等字段名填上时并进模板。
     *
     * 它只是草稿里的暂存：config-store 的模型选项只认 workflow / mapping / params /
     * expose / size / fields / quality / locked，保存时这个键自然被丢掉——所以配置里
     * 永远不会出现「只有 as、没有 path」的模板。
     */
    function pendingFieldAsOf(entry, key) {
      const map = entry && entry.fieldsAs && typeof entry.fieldsAs === 'object' && !Array.isArray(entry.fieldsAs)
        ? entry.fieldsAs
        : null;
      const value = map && typeof map[key] === 'string' ? map[key] : '';
      return value === 'dataUrl' || value === 'base64' || value === 'url' ? value : '';
    }

    /* ── 参考图的「多图策略」 ──────────────────────────────────────────
     *
     * 三种策略不是三个字段，而是同一份 `fields.image` 的三种形状——读回来从形状反推，
     * 写回去按形状落盘（field-templates 只认这六种形状，加一个 strategy 键会让模板整个坏掉）：
     *
     *   single   { path: 'image' } / { multipart: 'image' }    同一个字段；一张是标量
     *   array    { path: 'image[]' } / { multipart: 'image[]' } 全部追加到同一个字段的数组
     *   numbered { numbered: 'image' }                         image / image_2 / image_3 …
     *
     * `[]` 是「位置」的一部分（追加到数组），不是字段名的一部分，所以输入框里只放底座，
     * 后缀归策略管：切策略时字段名和传法都不会被改掉。
     */

    /** 模板 → 策略。认不出的形状按单张摆（面板总得显示一个值）。 */
    function imageStrategyOf(template) {
      if (!template || typeof template !== 'object' || Array.isArray(template)) return 'single';
      if (typeof template.numbered === 'string' && template.numbered.trim()) return 'numbered';
      return fieldPathOf(template).endsWith('[]') ? 'array' : 'single';
    }

    /** 字段名的底座：去掉策略负责的 [] 后缀（image[] → image）。 */
    function imageNameOf(template) {
      return fieldPathOf(template).replace(/\[\]$/, '');
    }

    /**
     * 模板的「挂法」：multipart 的字段名只能留在 multipart 形状上（换成 path 的话，
     * 表单端点里的参考图会被静默丢掉——multipartFields 只认 multipart），所以策略只在
     * 同一个挂法里换字段名。numbered 没有挂法可言，退回 JSON 路径。
     */
    function imageKindOf(template) {
      const kind = fieldKindOf(template);
      return kind === 'numbered' ? 'path' : kind;
    }

    /**
     * 按策略造一条参考图模板。字段名为空返回 null（空 path 是坏配置，见 fieldTemplateOf）。
     * 字段名自带 [] 也可以：后缀由策略统一给，叠不出 [][]。
     */
    function imageTemplateOf(kind, strategy, name, as) {
      const base = String(name === undefined || name === null ? '' : name).trim().replace(/\[\]$/, '');
      if (!base) return null;
      if (strategy === 'numbered') return fieldTemplateOf('numbered', base, as);
      return fieldTemplateOf(kind === 'multipart' ? 'multipart' : 'path', strategy === 'array' ? base + '[]' : base, as);
    }

    /**
     * 检测路由的返回 → `{ [model]: { rule, fields, matched } }`。
     * 批量与单点共用这一份形状，面板与合并逻辑都不再关心接口长什么样。
     */
    function ruleEntriesOf(data) {
      const out = Object.create(null);
      const rules = (data && data.rules) || {};
      const matchedMap = data && data.matched && typeof data.matched === 'object' ? data.matched : null;
      for (const model of Object.keys(rules)) {
        out[model] = {
          rule: rules[model] && typeof rules[model] === 'object' ? rules[model] : {},
          fields: data && data.fields && typeof data.fields === 'object' ? (data.fields[model] || null) : null,
          // 老宿主没有 matched 表：宁可当成命中，也不要让面板突然什么都不填。
          matched: matchedMap ? matchedMap[model] === true : true
        };
      }
      return out;
    }

    function ruleModelIds(ids) {
      return [...new Set(ids.map((id) => String(id || '').trim()).filter(Boolean))];
    }

    function connectionBaseOf(provider, operations) {
      const baseUrl = provider.baseUrl.trim();
      if (baseUrl || provider.adapter !== 'custom') return baseUrl;
      // Legacy providers can have relative operation paths over an absolute custom endpoint.
      const endpoints = provider.customEndpoints || {};
      const paths = ['generate', 'edit', 'models'].map((kind) => operations?.[kind]?.path ?? endpoints[kind]);
      for (const path of [...paths, endpoints.generate, endpoints.edit, endpoints.models]) {
        if (!path) continue;
        try {
          const url = new URL(path);
          if (['http:', 'https:'].includes(url.protocol)) return url.origin;
        } catch (_error) { /* Relative paths need a base URL. */ }
      }
      return '';
    }

    function ruleProviderOf(provider, operations = provider.operations) {
      return {
        baseUrl: connectionBaseOf(provider, operations),
        adapter: provider.adapter,
        protocol: provider.protocol,
        presetId: provider.presetId,
        protocolOptions: provider.protocolOptions,
        customEndpoints: provider.adapter === 'custom' ? provider.customEndpoints : undefined,
        operations: provider.adapter === 'custom' ? operations : undefined
      };
    }

    // 服务端每批最多接受 200 个模型。
    const RULE_MODEL_BATCH_SIZE = 200;

    /** 尺寸规则 → modelOptions 里能存的覆盖对象（domain 只属于规则，不落盘）。 */
    function sizeOverrideFromRule(size) {
      if (!size || typeof size !== 'object') return null;
      const mode = typeof size.mode === 'string' ? size.mode.trim() : '';
      // mode none 表示不发这个字段，没有值可写；写进去也只会变成一条空覆盖。
      if (!mode || mode === 'none') return null;
      const next = { mode: mode };
      if (typeof size.field === 'string' && size.field.trim()) next.field = size.field.trim();
      if (typeof size.separator === 'string' && size.separator.trim()) next.separator = size.separator.trim();
      // 规则点名的面板控件（向量模型是「面板给比例、线上发像素」）：不抄过去的话，
      // 覆盖层会把 control 推回宽高，面板控件就变了。
      if (typeof size.control === 'string' && size.control.trim()) next.control = size.control.trim();
      if (size.second && typeof size.second === 'object' && size.second.field) {
        next.second = {
          from: size.second.from === 'tier' ? 'tier' : 'aspect',
          field: String(size.second.field)
        };
      }
      return next;
    }

    /**
     * 质量覆盖的形状兜底：面板只认这一份，两种写法都读得动。
     *
     *   { supported, field, options: [{ label, value, default }] }   ← 「质量」方框（新）
     *   { field, options: [string], default: string }                ← 老配置
     *
     * 老形状按「收质量」（supported 缺省即 true）+ 空显示名处理，顶层 default 折成某一条上的
     * 标记——面板只有「单选」这一种表达。这里不做小写化、去重、去 `off`：那是 config-store
     * 落盘时的活，编辑过程中就地把行改掉会让用户打不出字。
     */
    function qualityStateOf(raw) {
      const source = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
      const options = (Array.isArray(source.options) ? source.options : []).map((item) => {
        const object = Boolean(item) && typeof item === 'object' && !Array.isArray(item);
        return {
          label: object && typeof item.label === 'string' ? item.label : '',
          value: String(object
            ? (item.value === undefined || item.value === null ? '' : item.value)
            : (item === undefined || item === null ? '' : item)).trim(),
          default: object && item.default === true
        };
      });
      const declared = String(source.default || '').trim().toLowerCase();
      if (declared && !options.some((item) => item.default)) {
        const hit = options.find((item) => item.value.toLowerCase() === declared);
        if (hit) hit.default = true;
      }
      return {
        supported: source.supported !== false,
        field: typeof source.field === 'string' ? source.field.trim() : '',
        options: options
      };
    }

    /** 质量规则 → modelOptions 里能存的覆盖对象（新形状：勾选 + 挡位表 + 那一条的默认标记）。 */
    function qualityOverrideFromRule(quality) {
      if (!quality || typeof quality !== 'object') return null;
      const next = { supported: true };
      if (typeof quality.field === 'string' && quality.field.trim()) next.field = quality.field.trim();
      const wanted = String(quality.default || '').trim().toLowerCase();
      if (Array.isArray(quality.options) && quality.options.length) {
        next.options = quality.options.map((item) => String(item)).map((value) => ({
          label: '',
          value: value,
          default: Boolean(wanted) && value.trim().toLowerCase() === wanted
        }));
      }
      if (quality.map && typeof quality.map === 'object' && !Array.isArray(quality.map)) next.map = { ...quality.map };
      if (wanted) next.default = wanted;
      // 只有 supported 一条不算「规则给了质量说明」：没有字段名、档位表、值映射就没什么可写的。
      return next.field || next.options || next.map ? next : null;
    }

    /**
     * 把本次规则检测并入 modelOptions。
     *
     * 合并顺序（逐模型、逐键）：
     *   1. `matched === false` 的模型一个键都不写（规则没认出它，写了也只是把兜底冻住）；
     *   2. 上锁的键直接跳过——这正是锁的意义；
     *   3. 尺寸只在规则给了 mode 且不是 `none` 时写；质量只在规则命中时写
     *      （并在字段模板里没有 quality 时补一条 `{ path }`，否则质量参数永远发不出去）；
     *   4. 五个字段模板只在规则给出非 null 模板时写（null = 显式不发，不落盘）；
     *   5. `lock: true` 时，配置成功的模型锁住整块输入。
     *
     * @returns {{ modelOptions: object, configured: number, unmatched: number, skipped: number }}
     */
    function mergeRuleResult(provider, modelOptions, entries, options) {
      const source = modelOptions && typeof modelOptions === 'object' ? modelOptions : {};
      const out = { ...source };
      const lockConfigured = !!(options && options.lock === true);
      const only = options && Array.isArray(options.models) ? options.models : null;
      const models = only || Object.keys(entries || {});
      const stats = { configured: 0, unmatched: 0, skipped: 0 };
      for (const model of models) {
        const hit = entries && hasOwn(entries, model) ? entries[model] : null;
        if (!hit || hit.matched === false) { stats.unmatched += 1; continue; }
        const entry = { ...(out[model] || {}) };
        const locks = lockedMapOf(entry, provider);
        let wrote = 0;
        let held = 0;
        const apply = (key, put) => {
          if (locks[key]) { held += 1; return; }
          put();
          wrote += 1;
        };
        const size = sizeOverrideFromRule(hit.rule && hit.rule.size);
        if (size) apply('size', () => { entry.size = size; });
        const quality = qualityOverrideFromRule(hit.rule && hit.rule.quality);
        if (quality) {
          // 用户明确关掉过这个模型的质量（「质量」方框里取消勾选）就跟上锁一样别再打开，
          // 否则一键配置会把「这个模型不发质量参数」这个决定悄悄撤销。
          const declined = Boolean(entry.quality) && typeof entry.quality === 'object'
            && entry.quality.supported === false;
          if (declined) held += 1;
          else {
            apply('quality', () => {
              entry.quality = quality;
              // 质量参数的闸门是字段模板：模板里没有 quality 的话，写多少档位也发不出去。
              const fields = { ...(entry.fields || {}) };
              const hasQuality = fields.quality !== undefined && fields.quality !== null && fields.quality !== false;
              if (!hasQuality && typeof quality.field === 'string' && quality.field) {
                fields.quality = { path: quality.field };
                entry.fields = fields;
              }
            });
          }
        }
        const resolved = hit.fields && typeof hit.fields === 'object' ? hit.fields : null;
        if (resolved) {
          // 用户在「参考图」方框里取消过勾选（`image: null` / `false` = 显式不发）就像上锁
          // 一样挡住规则：那是「这个模型不发参考图」的决定，别被一键配置悄悄撤销。
          const declined = Boolean(entry.fields && typeof entry.fields === 'object')
            && (entry.fields.image === null || entry.fields.image === false);
          for (const key of FIELD_KEYS) {
            const spec = resolved[key];
            // 没给（undefined）与显式不发（null）都不写：规则已经决定了不发，落盘只会挡住后续重试。
            if (spec === undefined || spec === null || spec === false) continue;
            if (key === 'image' && declined) { held += 1; continue; }
            apply(key, () => {
              const fields = { ...(entry.fields || {}) };
              fields[key] = spec;
              entry.fields = fields;
              // 已经存过离散参数表（「常规」）的模型：内置行的名字就是字段路径，
              // 一起更新，免得配置里 fields 与 params 各说一个名字。用户删掉的行不复活，
              // 行级上锁的行也不动——那正是行锁的意义。
              const fieldName = fieldPathOf(spec);
              if (fieldName && Array.isArray(entry.params)) {
                entry.params = entry.params.map((row) => (
                  row && row.role === key && row.locked !== true ? { ...row, name: fieldName } : row
                ));
              }
            });
          }
        }
        if (wrote) {
          if (lockConfigured) writeLocks(entry, INPUT_LOCK_KEYS, true, provider);
          stats.configured += 1;
          out[model] = entry;
        }
        else if (held) stats.skipped += 1;
        else stats.unmatched += 1;
      }
      return { modelOptions: out, configured: stats.configured, unmatched: stats.unmatched, skipped: stats.skipped };
    }

    /** 尺寸的一级显示值：和面板里实际的控件保持一致。 */
    function sizeValueLabel(spec, defaults, translate) {
      const t = translate || fallbackTranslate;
      if (!defaults || defaults.auto) return t('seat.sizeAutoValue');
      const control = sizeControlOf(spec);
      if (control === 'aspect') {
        const aspects = spec && Array.isArray(spec.aspects) ? spec.aspects : [];
        const aspect = String(defaults.aspect || '') || String(aspects[0] || '');
        const tier = String(defaults.tier || '');
        return [aspect, tier].filter(Boolean).join(' · ') || t('seat.sizeAutoValue');
      }
      if (control === 'preset') {
        const preset = String(defaults.preset || '');
        return /^\d+x\d+$/.test(preset) ? preset.split('x').join(' × ') : preset;
      }
      return defaults.width + ' × ' + defaults.height;
    }

    function qualityValueFor(value, spec) {
      const raw = normalizeQuality(value);
      if (spec) {
        if (spec.options.some((item) => item.value === raw)) return raw;
        const alias = spec.aliases && spec.aliases[raw];
        if (alias && spec.options.some((item) => item.value === alias)) return alias;
        if (spec.default && spec.options.some((item) => item.value === spec.default)) return spec.default;
        return spec.options[0].value;
      }
      return raw;
    }

    function qualityLabelFor(value, spec, translate) {
      if (!spec) return '';
      const wanted = qualityValueFor(value, spec);
      const hit = spec.options.find((item) => item.value === wanted);
      // 用户在「质量」方框里写了显示名就用他的（哪怕值是内置档位，比如 low 写成「省钱档」）；
      // 没写才回落到本地化词表。spec.labels 只有覆盖层会带。
      const custom = spec.labels && spec.labels[wanted] ? String(spec.labels[wanted]) : '';
      if (custom) return custom;
      return translatedOr(translate || fallbackTranslate, 'quality.' + wanted, hit ? hit.label : wanted);
    }

    // ── 质量滑条（Codex 皮肤的「推理强度」位 ──────────────────────────
    // 生图适配器下发的 options 已经是语义顺序（off    max）。Auto 是模。
    // 不是画质档，紧挨着 Off 放，避免它被当成最高档排到滑条最右端。
    function orderedQualityLevels(options) {
      const list = Array.isArray(options) ? options.slice() : [];
      const autoAt = list.findIndex((item) => item && item.value === 'auto');
      if (autoAt < 0) return list;
      const auto = list.splice(autoAt, 1)[0];
      const offAt = list.findIndex((item) => item && item.value === 'off');
      list.splice(offAt >= 0 ? offAt + 1 : 0, 0, auto);
      return list;
    }
    function qualityRailLevels(spec) {
      if (!spec || !Array.isArray(spec.options)) return [];
      return orderedQualityLevels(spec.options)
        .map((item) => ({
          value: String(item && item.value || '').trim().toLowerCase(),
          label: String(item && item.label || '')
        }))
        .filter((item) => item.value);
    }
    // 复用 Codex 推理档的色相轴（  紫）与每档上限；auto/未知值返 null。
    //  fillFor 走兜底色，不冒充「Ultra」。
    const QUALITY_BUCKET = {
      off: 'off',
      turbo: 'minimal',
      low: 'low',
      minimal: 'low',
      standard: 'medium',
      medium: 'medium',
      default: 'medium',
      high: 'high',
      hd: 'xhigh',
      quality: 'xhigh',
      xhigh: 'xhigh',
      max: 'max',
      ultra: 'max'
    };
    function qualityBucketOf(value) {
      return QUALITY_BUCKET[String(value || '').trim().toLowerCase()] || null;
    }

    function clampSide(value, fallback) {
      const number = Number(value);
      if (!Number.isFinite(number) || number <= 0) return fallback;
      return Math.min(IMAGE_MAX_SIDE, Math.max(IMAGE_MIN_SIDE, Math.round(number)));
    }

    function normalizeDefaults(raw) {
      const source = raw && typeof raw === 'object' ? raw : {};
      let width = Number(source.width) || 0;
      let height = Number(source.height) || 0;
      if (!width || !height) {
        // 兼容上一版的 { size: "1024x1024" }
        const legacy = /^(\d{2,5})x(\d{2,5})$/.exec(String(source.size || '').trim().toLowerCase());
        if (legacy) { width = Number(legacy[1]); height = Number(legacy[2]); }
      }
      const side = { width: clampSide(width, 1024), height: clampSide(height, 1024) };
      return {
        quality: normalizeQuality(source.quality),
        auto: source.auto === undefined ? true : !!source.auto,
        width: side.width,
        height: side.height,
        // 尺寸的另外三个形态（比例 / 档位 / 白名单值）与 strict 必须原样带过，
        // 少一个就会在写回时被这个归一化吃掉——勾了没反应就是这么来的。
        aspect: String(source.aspect || '').trim(),
        tier: String(source.tier || '').trim(),
        preset: String(source.preset || '').trim() || (side.width + 'x' + side.height),
        strict: !!source.strict,
        ...(source.promptPresets && { promptPresets: source.promptPresets }),
        ...(source.promptPresetId && typeof source.promptPresetId === 'string' && { promptPresetId: source.promptPresetId }),
        promptOptimization: source.promptOptimization === undefined ? true : !!source.promptOptimization,
        outputLimit: source.outputLimit !== false,
        generationProtection: source.generationProtection !== false,
        proactiveRead: source.proactiveRead === true
      };
    }

    function sizeLabelOf(defaults, translate, spec) {
      return sizeValueLabel(spec, defaults, translate);
    }

    function makeId() {
      return 'p-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
    }

    function modelDisplayName(provider, model) {
      const id = String(model || '');
      const alias = provider && provider.names && typeof provider.names[id] === 'string' ? provider.names[id].trim() : '';
      return alias || id;
    }

    // Both skins render the same seat; keep the store reads and writes here so
    // official and codex can never drift apart on "no model" or quality fallback.
    function deriveSeatView(store, translate, qualitySpecOverride) {
      const safe = store || { providers: [], active: { providerId: '', model: '' }, defaults: normalizeDefaults(null) };
      const providers = Array.isArray(safe.providers) ? safe.providers : [];
      const defaults = safe.defaults || normalizeDefaults(null);
      const active = activeImageConfig(safe);
      const activeProvider = providers.find((provider) => provider.id === active.providerId) || providers[0] || null;
      const hasAnyModel = providers.some((provider) => Array.isArray(provider.models) && provider.models.length > 0);
      const activeModelName = hasAnyModel && active.model === 'auto'
        ? translate('seat.auto')
        : (hasAnyModel && active.model ? modelDisplayName(activeProvider, active.model) : '');
      const qualitySpec = selectorQualitySpec(active.providerId, active.model, qualitySpecOverride);
      return {
        defaults: defaults,
        active: active,
        activeProvider: activeProvider,
        hasAnyModel: hasAnyModel,
        activeModelName: activeModelName,
        triggerLabel: activeModelName || translate('seat.fallback'),
        qualitySpec: qualitySpec,
        qualityValue: qualityValueFor(defaults.quality, qualitySpec),
        qualityLabel: qualityLabelFor(defaults.quality, qualitySpec, translate)
      };
    }
    function commitSeatDefaults(store, defaults, setStore, patch, translate) {
      const next = writeImageStore({ ...store, defaults: { ...defaults, ...patch } }, translate);
      setStore(next);
      return next;
    }
    function commitSeatModel(store, defaults, setStore, providerId, model, translate) {
      const targetSpec = selectorQualitySpec(providerId, model);
      const next = writeImageStore({
        ...store,
        active: { providerId: providerId, model: model },
        defaults: { ...defaults, quality: targetSpec ? qualityValueFor(defaults.quality, targetSpec) : defaults.quality }
      }, translate);
      setStore(next);
      return next;
    }

    const normalizeCache = new WeakMap();
    const normalizedStores = new WeakSet();

    function normalizeImageStore(raw) {
      if (raw && typeof raw === 'object') {
        if (normalizedStores.has(raw)) return raw;
        const cached = normalizeCache.get(raw);
        if (cached) return cached;
      }
      const out = normalizeImageStoreUncached(raw);
      if (raw && typeof raw === 'object') normalizeCache.set(raw, out);
      normalizedStores.add(out);
      return out;
    }

    function normalizeImageStoreUncached(raw) {
      const out = { providers: [], active: { providerId: '', model: '' }, defaults: normalizeDefaults(raw && raw.defaults) };
      if (!raw || typeof raw !== 'object') return out;
      if (Array.isArray(raw.providers)) {
        const seen = new Set();
        out.providers = raw.providers.map((item, i) => {
          const p = item && typeof item === 'object' ? item : {};
          const id = String(p.id || makeId());
          const models = Array.from(new Set((Array.isArray(p.models) ? p.models : []).map((m) => String(m || '').trim()).filter(Boolean)));
          const names = {};
          if (p.names && typeof p.names === 'object') {
            for (const model of models) {
              if (typeof p.names[model] === 'string') names[model] = p.names[model];
            }
          }
          // 服务端才 provider 字段的权威；这里保留未知字段，避免客户端白名。
          //  normalizeConfig 漂移（adapter/protocol 就曾因此丢失）。
  return {
            ...p,
            id: id,
            name: String(p.name || ''),
            baseUrl: String(p.baseUrl || ''),
            key: String(p.key || ''),
            apiKeyEnv: String(p.apiKeyEnv || ''),
            keySource: String(p.keySource || ''),
            adapter: String(p.adapter || ''),
            customEndpoints: { ...(p.customEndpoints || {}) },
            protocol: String(p.protocol || 'openai-images'),
            hasKey: !!(p.hasKey || p.key),
            optionalKey: !!p.optionalKey,
            models: models,
            names: names
          };
        });
        const active = raw.active || {};
        const provider = out.providers.find((p) => p.id === active.providerId) || out.providers.find((p) => p.models.length);
        if (provider) {
          const model = (active.model === 'auto' || provider.models.includes(active.model)) ? active.model : (provider.models[0] || '');
          out.active = { providerId: provider.id, model: model };
        }
        return out;
      }
      if (raw.baseUrl || raw.model) {
        const models = raw.model ? [String(raw.model)] : [];
        const provider = {
          id: makeId(), name: '', baseUrl: String(raw.baseUrl || ''),
          key: String(raw.key || ''), apiKeyEnv: '', keySource: '', adapter: '', protocol: 'openai-images', hasKey: !!raw.key, optionalKey: false, models: models, names: {}
        };
        out.providers = [provider];
        out.active = { providerId: provider.id, model: models[0] || '' };
      }
      return out;
    }

    let imageStoreCache = { providers: [], active: { providerId: '', model: '' } };
    let imageStoreLoaded = false;
    let imageStoreLoadPromise = null;

    function applyCatalog(data) {
      if (!data) return;
      if (Array.isArray(data.adapters)) imageCatalog.adapters = data.adapters;
      if (Array.isArray(data.providerPresets)) imageCatalog.providerPresets = data.providerPresets;
      if (Array.isArray(data.localPresets)) imageCatalog.localPresets = data.localPresets;
      if (Array.isArray(data.capabilities)) imageCatalog.capabilities = data.capabilities;
      if (Array.isArray(data.authModes) && data.authModes.length) imageCatalog.authModes = data.authModes;
      if (Array.isArray(data.outputPresets)) imageCatalog.outputPresets = data.outputPresets;
      if (data.paramDefaults && typeof data.paramDefaults === 'object') imageCatalog.paramDefaults = data.paramDefaults;
    }

    async function fetchTimedJson(url, options, timeoutMs) {
      const nativeTimeout = typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function';
      const controller = nativeTimeout ? null : new AbortController();
      const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
      try {
        const signal = controller ? controller.signal : AbortSignal.timeout(timeoutMs);
        const response = await fetch(url, { ...options, signal });
        const data = response ? await response.json().catch(() => ({})) : {};
        return { response, data };
      } finally {
        if (timer !== null) clearTimeout(timer);
      }
    }

    function loadImageStore(translate) {
      const t = translate || fallbackTranslate;
      if (imageStoreLoadPromise) return imageStoreLoadPromise;
      imageStoreLoadPromise = (async () => {
        try {
          const { response, data } = await fetchTimedJson('/api/mo-image/config', { cache: 'no-store' }, 15000);
          if (!response.ok) throw responseError(data, response.status, 'errors.loadConfig', t);
          applyCatalog(data);
          imageStoreCache = normalizeImageStore(data.config);
          imageStoreLoaded = true;
          window.dispatchEvent(new Event('mo-image-config'));
        } catch (error) {
          try { window.dispatchEvent(new CustomEvent('mo-image-config-error', { detail: { message: serverErrorText(t, error) } })); } catch (_error) { /* ignore */ }
        } finally {
          imageStoreLoadPromise = null;
        }
      })();
      return imageStoreLoadPromise;
    }

    function readImageStore() {
      return normalizeImageStore(imageStoreCache);
    }

    function activeImageConfig(store) {
      const s = store || readImageStore();
      const p = s.providers.find((x) => x.id === s.active.providerId) || s.providers[0];
      return {
        baseUrl: p ? p.baseUrl : '',
        key: p ? p.key : '',
        model: s.active.model || (p && p.models[0]) || '',
        providerId: p ? p.id : ''
      };
    }

    let configWriteChain = Promise.resolve();
    let configWriteSeq = 0;
    function writeImageStore(store, translate, waitForSave = false) {
      const t = translate || fallbackTranslate;
      const next = normalizeImageStore(store);
      const seq = ++configWriteSeq;
      if (!waitForSave) {
        imageStoreCache = next;
        try { window.dispatchEvent(new Event('mo-image-config')); } catch (_error) { /* ignore */ }
      }
      const saving = configWriteChain.then(async () => {
        try {
          const { response, data } = await fetchTimedJson('/api/mo-image/config', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ config: next })
          }, 15000);
          if (!response.ok) throw responseError(data, response.status, 'errors.saveConfig', t);
          if (seq === configWriteSeq && data.config) {
            applyCatalog(data);
            imageStoreCache = normalizeImageStore(data.config);
            window.dispatchEvent(new Event('mo-image-config'));
          }
          if (seq === configWriteSeq) window.dispatchEvent(new CustomEvent('mo-image-config-saved'));
          return data.config ? normalizeImageStore(data.config) : next;
        } catch (error) {
          // Awaited writes report failures in their editor. Only fire-and-forget
          // writes need the global error channel.
          if (!waitForSave && seq === configWriteSeq) try {
            window.dispatchEvent(new CustomEvent('mo-image-config-error', {
              detail: { message: serverErrorText(t, error) }
            }));
          } catch (_error) { /* ignore */ }
          throw error;
        }
      });
      configWriteChain = saving.catch(() => {});
      return waitForSave ? saving : next;
    }

    function useImageStore(options) {
      const t = (options && options.t) || fallbackTranslate;
      const [store, setStore] = React.useState(readImageStore);
      const [error, setError] = React.useState('');
      const [loaded, setLoaded] = React.useState(imageStoreLoaded);
      React.useEffect(() => {
        const sync = () => {
          setStore(readImageStore());
          setLoaded(imageStoreLoaded);
        };
        const onError = (event) => setError((event && event.detail && event.detail.message) || t('errors.saveFailed'));
        const onSaved = () => setError('');
        window.addEventListener('mo-image-config', sync);
        window.addEventListener('storage', sync);
        window.addEventListener('mo-image-config-error', onError);
        if (options && options.saved) window.addEventListener('mo-image-config-saved', onSaved);
        if (!imageStoreLoaded) loadImageStore(t);
        sync();
        return () => {
          window.removeEventListener('mo-image-config', sync);
          window.removeEventListener('storage', sync);
          window.removeEventListener('mo-image-config-error', onError);
          if (options && options.saved) window.removeEventListener('mo-image-config-saved', onSaved);
        };
      }, []);
      return { store, setStore, error, setError, loaded };
    }

    const MODEL_SETTINGS = {
      image: {
        title: 'section.title',
        intro: 'section.intro', hints: { catalog: 'form.modeCatalogHint', local: 'form.modeLocalHint', custom: 'form.modeCustomHint' },
        protocol: { customId: CUSTOM_PROTOCOL, commonIds: COMMON_PROTOCOLS, endpoints: [
          { key: 'generate', labelKey: 'form.route.generate', placeholder: '/images/generations' },
          { key: 'edit', labelKey: 'form.route.edit', placeholder: '/images/edits' },
          { key: 'models', labelKey: 'form.route.models', placeholder: '/models' }
        ] }
      }
    };

    function providerConnectionIssue(protocol, baseUrl) {
      if (!protocol) return 'form.protocolRequired';
      if (!baseUrl) return 'form.baseUrlRequired';
      return '';
    }

    function providerForSave(provider) {
      // Resolve selection against exactly the IDs that will be persisted.
      const ids = provider.models.filter((id) => id.trim() && id.trim() !== 'auto');
      const byId = (entries) => Object.fromEntries(ids.filter((id) => hasOwn(entries, id))
        .map((id) => [id.trim(), entries[id]]));
      return { ...provider, models: ruleModelIds(ids), names: byId(provider.names), modelOptions: byId(provider.modelOptions) };
    }

    function activeAfterProviderEdit(providers, active = {}) {
      // Auto is scoped to a provider and needs at least one real model.
      const firstModel = (provider) => provider.models.find((id) => id && id !== 'auto');
      const previous = providers.find((provider) => provider.id === active.providerId);
      const next = previous && firstModel(previous) ? previous : providers.find(firstModel);
      if (!next) return { providerId: '', model: '' };
      if (previous === next && (active.model === 'auto' || next.models.includes(active.model))) return active;
      return { providerId: next.id, model: firstModel(next) };
    }

    function useModelDiscovery({ t, models, names, connection, builtIn, scopeKey, onAdopt }) {
      const [state, setState] = React.useState({});
      const [query, setQuery] = React.useState('');
      const [flipped, setFlipped] = React.useState(() => new Set());
      const [showAll, setShowAll] = React.useState(false);
      const searchRef = React.useRef(null);
      const requestRef = React.useRef(null);
      const scopeRef = React.useRef(null);
      const key = scopeKey || JSON.stringify(connection);
      if (scopeRef.current?.key !== key) scopeRef.current = { key };
      const scope = scopeRef.current;
      const current = state.scope === scope ? state : {};
      const open = (ids, names = {}, allModels = ids, filteredCount = 0, snapshots) => {
        setQuery('');
        setFlipped(new Set());
        setShowAll(ids.length === 0 && allModels.length > 0);
        setState({ scope, models: ids, names, allModels, filteredCount, snapshots });
      };
      const fetchModels = async () => {
        if (requestRef.current?.scope === scope) return;
        const request = { scope };
        requestRef.current = request;
        setState({ scope, loading: true });
        const isCurrent = () => requestRef.current === request && scopeRef.current === scope;
        try {
          const { response, data } = await fetchTimedJson('/api/mo-image/models', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ...connection, known: models.filter(Boolean) })
          }, 30000);
          if (!isCurrent()) return;
          if (!response.ok) throw responseError(data, response.status, 'errors.fetchModels', t);
          const ids = Array.isArray(data.models) ? data.models : [];
          const allModels = Array.isArray(data.allModels) ? data.allModels : ids;
          if (!ids.length && !allModels.length) throw new Error(t('errors.noModels'));
          open(ids, data.names, allModels, Number(data.filteredCount) || 0, data.detectedSnapshots);
        } catch (error) {
          if (isCurrent()) setState({ scope, error: serverErrorText(t, error) });
        } finally {
          if (requestRef.current === request) requestRef.current = null;
        }
      };
      const fetched = (showAll ? current.allModels : current.models) || [];
      const discoveredNames = current.names || {};
      const { kept, added, ...selection } = modelCandidateSelection(
        t, fetched, discoveredNames, models, names, query, flipped, setFlipped);
      const openPreset = () => { requestRef.current = null; open(builtIn); };
      React.useEffect(() => {
        if (!current.models) return undefined;
        const timer = setTimeout(() => searchRef.current?.focus(), 0);
        return () => clearTimeout(timer);
      }, [current.models]);
      const close = () => setState({});
      const dialog = h(ModelFetchDialog, {
        ...selection, t, open: Boolean(current.models), query, onQuery: setQuery, models: fetched,
        searchRef, showAll, onShowAll: setShowAll, filteredCount: current.filteredCount,
        onClose: close,
        onAdopt: () => {
          if (!current.models || selection.emptiesList || scopeRef.current !== scope) return;
          onAdopt(kept, added, discoveredNames, current.snapshots);
          close();
        }
      });
      return { state: current, fetchModels, openPreset, dialog };
    }

    function ModelConfigurationNotice({ notice, catalog }) {
      return notice?.text ? h('p', { className: notice.error ? MC.error : MC.advancedHint,
        ...(catalog && !notice.error && { 'data-rule-notice': '' }),
        role: notice.error ? 'alert' : 'status' }, notice.text) : null;
    }

    /**
     * 获取可用模型弹窗。版式照抄对话模型设置的选择模型弹窗：DSH 的 Modal
     * （标题 + 说明 + 关闭钮 + 底栏）+ 搜索行 + 勾选列表 + 两个描边按钮。
     * 只有拿不到这些原语时才退回插件自己的浮层，结构保持同一套类名。
     */
    function modelCandidateSelection(t, candidates, discoveredNames, configured, names, query, flipped, setFlipped) {
      const displayNames = { ...discoveredNames,
        ...Object.fromEntries(Object.entries(names || {}).filter(([, name]) => name?.trim())) };
      const configuredIds = new Set(configured.filter(Boolean));
      const pickedByDefault = (id) => configuredIds.size === 0 || configuredIds.has(id);
      const isPicked = (id) => pickedByDefault(id) !== flipped.has(id);
      const needle = query.trim().toLowerCase();
      const catalog = { names: displayNames, models: candidates };
      const visible = needle ? candidates.filter((id) => id.toLowerCase().includes(needle)
        || modelDisplayName(catalog, id).toLowerCase().includes(needle)) : candidates;
      const allPicked = visible.length > 0 && visible.every(isPicked);
      const listed = new Set(candidates);
      const kept = configured.filter((id) => !listed.has(id) || isPicked(id));
      const added = candidates.filter((id) => !configuredIds.has(id) && isPicked(id));
      return {
        names: displayNames, visible, allPicked, isPicked, kept, added,
        emptiesList: configuredIds.size > 0 && !kept.some(Boolean) && !added.length,
        onToggle: (id) => setFlipped((previous) => {
          const next = new Set(previous);
          if (!next.delete(id)) next.add(id);
          return next;
        }),
        onToggleAll: () => setFlipped((previous) => {
          const next = new Set(previous);
          for (const id of visible) {
            if (pickedByDefault(id) === !allPicked) next.delete(id);
            else next.add(id);
          }
          return next;
        })
      };
    }

    function ModelFetchDialog(props) {
      const t = props.t || fallbackTranslate;
      const visible = props.visible || [];
      const names = props.names || {};
      const list = visible.length
        ? h('ul', { className: MC.candidateList },
          visible.map((id) => h('li', { className: MC.candidate, key: id },
            h('label', { className: MC.candidateLabel },
              h('input', {
                type: 'checkbox', checked: props.isPicked(id),
                onChange: () => props.onToggle(id)
              }),
              h(TipSpan, {
                className: MC.candidateId,
                tip: typeof names[id] === 'string' && names[id] ? names[id] : id,
                tipOptions: { width: 260, onlyWhenClipped: true },
                children: id
              })
            )
          ))
        )
        : h('p', { className: MC.candidateEmpty, role: 'status' }, t('picker.noMatches'));
      const toolbar = h('div', { className: MC.candidateToolbar, 'data-mo-image-wrap-row': '' },
        h('input', {
          ref: props.searchRef, className: MC.input + ' ' + MC.candidateSearch, type: 'search',
          value: props.query, placeholder: t('picker.search'), 'aria-label': t('picker.search'),
          onChange: (event) => props.onQuery(event.target.value)
        }),
        DshButton
          ? h(DshButton, {
            variant: 'ghost', size: 'sm', disabled: !visible.length, onClick: props.onToggleAll
          }, props.allPicked ? t('picker.deselectAll') : t('picker.selectAll'))
          : h('button', {
            type: 'button', className: MC.linkButton, disabled: !visible.length, onClick: props.onToggleAll
          }, props.allPicked ? t('picker.deselectAll') : t('picker.selectAll'))
      );
      const filtered = props.filteredCount > 0
        ? h('div', { style: { display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' } },
          h('label', { style: { display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--dsw-alias-label-secondary)' } },
            h('input', {
              type: 'checkbox', checked: !!props.showAll,
              onChange: (event) => props.onShowAll(event.target.checked)
            }),
            t('picker.showAll')
          ),
          h('span', { className: MC.advancedHint, style: FLUSH_TEXT_STYLE },
            t('picker.filtered', { count: props.filteredCount })
          )
        )
        : null;
      const cancelButton = DshButton
        ? h(DshButton, { variant: 'outline', onClick: props.onClose }, t('form.cancel'))
        : h('button', { type: 'button', className: MC.secondaryButton, onClick: props.onClose }, t('form.cancel'));
      const adoptBase = DshButton
        ? h(DshButton, {
          variant: 'outline', disabled: !!props.emptiesList,
          onClick: props.onAdopt
        }, t('picker.adopt'))
        : h('button', {
          type: 'button', className: MC.primaryButton, disabled: !!props.emptiesList,
          onClick: props.onAdopt
        }, t('picker.adopt'));
      // 按钮被禁用时说明原因：气泡挂在外面那层，禁用按钮自己收不到指针事件。
      const adoptButton = props.emptiesList
        ? h(TipSpan, {
          style: { display: 'inline-flex', minWidth: 0 },
          tip: t('picker.keepOne'),
          children: adoptBase
        })
        : adoptBase;
      if (DshModal) {
        return h(DshModal, {
          open: !!props.open, onClose: props.onClose,
          title: t('picker.title'), closeLabel: t('picker.close'),
          description: t('picker.description'), className: MC.fetchDialog,
          footer: h(React.Fragment, null, cancelButton, adoptButton)
        }, h(React.Fragment, null, toolbar, filtered, list));
      }
      if (!props.open) return null;
      return createPortal(h('div', {
        style: {
          position: 'fixed', inset: 0, zIndex: 10000, padding: 16,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          background: 'rgba(0, 0, 0, 0.45)'
        },
        onMouseDown: (event) => { if (event.target === event.currentTarget) props.onClose(); }
      }, h('div', {
        role: 'dialog', 'aria-modal': 'true', 'aria-label': t('picker.title'), tabIndex: -1,
        'data-mo-image-dialog': '',
        onKeyDown: (event) => {
          if (event.key === 'Escape') { event.stopPropagation(); props.onClose(); }
        },
        style: {
          width: 'min(520px, 100%)', maxHeight: 'min(82vh, 760px)', overflow: 'hidden',
          display: 'flex', flexDirection: 'column', gap: 12, padding: '16px 18px',
          border: '0.5px solid var(--dsw-alias-border-l3)', borderRadius: 'var(--dsw-radius-xl)',
          background: 'var(--dsw-alias-bg-module-platform)', color: 'var(--dsw-alias-label-primary)',
          boxShadow: '0 18px 48px rgba(0, 0, 0, 0.28)'
        }
      },
        h('div', { 'data-mo-image-wrap-row': '', style: { display: 'flex', alignItems: 'center', gap: 8 } },
          h('strong', { style: { fontSize: 15 } }, t('picker.title')),
          h('button', { type: 'button', className: MC.linkButton, style: { marginLeft: 'auto' }, onClick: props.onClose }, t('picker.close'))
        ),
        h('p', { className: MC.advancedHint, style: FLUSH_TEXT_STYLE }, t('picker.description')),
        toolbar,
        filtered,
        list,
        h('div', { 'data-mo-image-wrap-row': '', style: { display: 'flex', justifyContent: 'flex-end', gap: 8 } }, cancelButton, adoptButton)
      )), document.body);
    }

    // Provider forms supply fields and actions. All entry modes use this layout.
    function providerAdvancedSection(t, marker, open, onToggle, content) {
      return h('details', {
        className: MC.customized, ...(marker && { [marker]: '' }), open: !!open, onToggle
      },
        h('summary', { className: MC.customizedSummary }, t('form.advanced')),
        h('div', { className: MC.customizedBody }, ...content)
      );
    }

    function ProviderFormLayout({
      t = fallbackTranslate, entry, compact, fields, presetSourced, notice, advancedOpen, onAdvancedToggle,
      protocolFields, advancedFields, convert, modelPicker, preset, busy, preparing = false, error, onClose, onSave
    }) {
      const visibleProtocol = presetSourced ? [] : protocolFields;
      const fold = (marker, ...content) =>
        providerAdvancedSection(t, marker, advancedOpen, onAdvancedToggle, content.flat(1).filter(Boolean));
      const credentials = [fields.key, fields.credentials];
      let body;
      if (compact) {
        body = [notice, ...credentials, fold('data-mo-image-advanced', fields.name, fields.url, visibleProtocol, advancedFields, convert)];
      } else if (entry.mode !== 'custom') {
        const local = entry.mode === 'local';
        const label = t(local ? 'form.localDeployer' : 'form.provider');
        body = preset.choices.length ? [
          providerPresetField({ ...preset, t, label, local }),
          local ? fields.name : null,
          ...credentials,
          fold(local ? 'data-mo-image-local-advanced' : null, fields.url, preset.advanced)
        ] : [
          h('p', { className: MC.advancedHint }, t(preset.emptyKey)),
          ...(preset.keepFieldsWhenEmpty ? [local ? fields.name : null, ...credentials,
            fold(local ? 'data-mo-image-local-advanced' : null, fields.url, preset.advanced)] : [])
        ];
      } else {
        body = [notice, fields.name, fields.url, ...credentials, ...visibleProtocol, ...advancedFields];
      }
      const submit = (event) => {
        event?.preventDefault?.();
        if (!busy && !preparing) return onSave();
      };
      return h('form', { className: MC.editor, onSubmit: submit, noValidate: true,
        'aria-busy': busy || preparing || undefined, inert: busy ? 'inert' : undefined },
        entry ? providerModeHeader(t, entry) : null, ...body,
        providerFormActions(t, { busy, preparing, error, onClose, onSave: submit }), modelPicker);
    }

    function providerField(label, control, key) {
      return h('div', { className: MC.field, key },
        h('label', { className: MC.fieldLabel }, label), control);
    }

    function providerFormActions(t, { busy, preparing, error, onClose, onSave }) {
      return h(React.Fragment, null,
        error ? h('p', { className: MC.error, role: 'alert' }, error) : null,
        h('div', { className: MC.editorActions, 'data-mo-image-wrap-row': '' },
          h('button', { type: 'button', className: MC.secondaryButton, disabled: busy, onClick: onClose }, t('form.cancel')),
          h('button', { type: 'button', className: MC.primaryButton,
            disabled: busy || preparing, onClick: onSave }, t(busy ? 'form.saving' : 'form.save'))));
    }

    function useProviderMode(groups, applyPreset, busy, initial = {}) {
      const [mode, setMode] = React.useState('catalog');
      const [selected, setSelected] = React.useState(initial);
      const presetFor = (group) => {
        const choices = groups[group] || [];
        return choices.find((preset) => preset.id === selected[group]) || choices[0];
      };
      const choosePreset = (id) => {
        if (busy) return;
        const preset = groups[mode]?.find((item) => item.id === id);
        if (!preset) return;
        setSelected((previous) => ({ ...previous, [mode]: id }));
        applyPreset(preset);
      };
      const switchMode = (next) => {
        if (busy || next === mode) return;
        setMode(next);
        // Remember only the choice. Never carry keys or overrides to a new provider.
        applyPreset(presetFor(next));
      };
      const activePreset = presetFor(mode);
      return { mode, switchMode, activePreset, presetField: {
        choices: groups[mode] || [], selected: activePreset, value: activePreset?.id || '',
        onChange: choosePreset, emptyKey: mode === 'local' ? 'form.localPresetsMissing' : 'form.emptyPresets'
      } };
    }

    function providerConnectionFields(t, draft, patch, {
      busy, keyName, keySaved, keyRequired, optionalKeyHint, urlPlaceholder, credentials
    }) {
      const input = (key, props) => h('input', {
        className: MC.input, value: draft[key], disabled: busy,
        onChange: (event) => patch({ [key]: event.target.value }), ...props
      });
      const basic = draft.auth?.mode === 'basic';
      const keyHint = keySaved || optionalKeyHint || 'form.keyEnter';
      return {
        name: providerField(t('form.displayName'), input('name', { placeholder: t('form.displayName') })),
        url: providerField(t('form.baseUrl'), input('baseUrl', {
          type: 'url', placeholder: urlPlaceholder || 'https://gateway.example/v1',
          onChange: (event) => patch({ baseUrl: event.target.value })
        })),
        key: draft.auth?.mode === 'none' && !keyRequired ? null :
          providerField(t(basic ? 'form.authBasicCredential' : 'form.apiKey'), input(keyName, {
            type: 'password', autoComplete: 'new-password',
            placeholder: basic && !keySaved ? 'username:password' : t(keyHint)
          })),
        credentials
      };
    }

    // 提供商编辑流程共用草稿、协议识别、模型目录和保存校验。
    function useProviderForm({ kind = 'image', t = fallbackTranslate, isNew, busy = false, error, onClose, onSave }, {
      draft, setDraft, groups, initial, applyPreset, patch = (next) => setDraft((prev) => ({ ...prev, ...next })),
      scopedEditors, onModelsChange, workflowScope = draft.workflow
    }) {
      const [advanced, setAdvanced] = React.useState(() => isNew && groups.catalog[0]?.baseUrl === '');
      const [submitError, setSubmitError] = React.useState('');
      const [optionsFor, setOptionsFor] = React.useState('');
      const [convertConfirm, setConvertConfirm] = React.useState(false);
      const [justConverted, setJustConverted] = React.useState(false);
      const [expansion, setExpansion] = React.useState('');
      const detection = useProtocolDetection(t, draft);
      const workflows = useWorkflowRequests(draft, workflowScope);
      const latestDraft = React.useRef(draft);
      latestDraft.current = draft;
      // A validation error describes the submitted draft, not later edits.
      React.useEffect(() => { setSubmitError(''); }, [draft]);
      const resetProtocol = () => {
        detection.reset();
        setExpansion('');
      };
      const selectPreset = (preset) => {
        resetProtocol();
        setOptionsFor('');
        if (preset?.baseUrl === '') setAdvanced(true);
        applyPreset(preset);
      };
      const { mode, switchMode, activePreset, presetField } = useProviderMode(groups, selectPreset, busy, initial);
      const presetSourced = isNew ? mode !== 'custom' : !!draft.presetId;
      React.useEffect(() => {
        if (isNew && presetSourced && !draft.presetId && activePreset) selectPreset(activePreset);
      }, [isNew, presetSourced, draft.presetId, activePreset]);

      const rows = useModelRows(draft, (next) => {
        if (next.models) onModelsChange?.();
        patch(next);
      }, optionsFor, setOptionsFor, scopedEditors);
      const catalog = { t, busy, rows, draft, latestDraft, presetSourced };
      const protocolSpec = MODEL_SETTINGS[kind].protocol;
      const protocolFields = ({ detect, onChange, ...fields }) => providerProtocolFields({
        ...protocolSpec, ...fields, baseUrl: draft.baseUrl, t, disabled: busy, expansion, setExpansion, note: detection.note,
        detect: { disabled: busy, loading: detection.note.busy, onClick: detect },
        onChange: (id) => { resetProtocol(); onChange(id); }
      });
      const authField = (defaultAuth, modes = AUTH_MODES_FALLBACK) => providerAuthField(
        draft.auth, defaultAuth, modes, (next) => patch({ auth: { ...draft.auth, ...next } }), t);

      const convert = !isNew && presetSourced ? providerConvertControl(t, convertConfirm, setConvertConfirm, () => {
        // 切换只改变来源。地址、模型、凭据及现有覆盖配置等到保存时一起提交。
        patch({ presetId: '' });
        setJustConverted(true);
        setConvertConfirm(false);
      }) : null;
      const convertedNotice = justConverted ? h('p', {
        className: MC.advancedHint, style: { margin: 0, display: 'flex', alignItems: 'center', gap: 8 },
        'data-mo-image-converted': ''
      }, h('span', { className: MC.rowTag }, t('tag.custom')), t('form.convertedHint')) : null;
      const render = ({
        protocol, baseUrl = draft.baseUrl.trim(), serialize, connection, notice, presetName,
        presetFields = [], beforeModels = [], afterModels = [], protocolFields, models
      }) => {
        const save = async () => {
          setSubmitError('');
          try {
            const issue = providerConnectionIssue(protocol, baseUrl);
            if (issue) throw new Error(t(issue));
            await onSave(serialize());
          } catch (failure) {
            setAdvanced(true);
            setSubmitError(serverErrorText(t, failure));
          }
        };
        const fields = providerConnectionFields(t, draft, (next) => {
          if (hasOwn(next, 'baseUrl')) detection.reset();
          patch(next);
        }, { busy, ...connection });
        return ProviderFormLayout({
          t, compact: !isNew, entry: isNew ? { kind, mode, switchMode } : null,
          preset: { ...presetField, nameOf: presetName, keepFieldsWhenEmpty: mode === 'local',
            advanced: [...presetFields, models.modelDirectory] },
          presetSourced, notice: notice || convertedNotice, convert, fields, protocolFields,
          advancedFields: [...beforeModels, models.modelDirectory, ...afterModels],
          advancedOpen: advanced, onAdvancedToggle: (event) => setAdvanced(event.currentTarget.open),
          busy, preparing: !!(detection.note.busy || workflows.pending || models.configuring), error: submitError || error,
          onClose, onSave: save, modelPicker: models.modelPicker
        });
      };
      return { mode, activePreset, presetSourced, latestDraft, catalog, detection, protocolSpec, workflows,
        protocolFields, authField, setOptionsFor, setExpansion, render };
    }

    function providerModeHeader(t, { kind, mode, switchMode }) {
      return h('div', { className: MC.addModes, 'data-mo-image-mode-group': '' },
        providerModeControl('mo-' + kind + '-add-mode', mode, switchMode, t),
        h('p', { className: MC.advancedHint }, t(MODEL_SETTINGS[kind].hints[mode])));
    }

    function providerModeControl(id, mode, switchMode, t) {
      const options = [
        { value: 'catalog', label: t('form.modeCatalog') },
        { value: 'local', label: t('form.modeLocal') },
        { value: 'custom', label: t('form.modeCustom') }
      ];
      return DshSegmentedControl
        ? h(DshSegmentedControl, { id, label: t('form.addMode'), value: mode, options, onChange: switchMode })
        : h('div', { 'data-mo-image-mode-fallback': '', style: { display: 'inline-flex', alignItems: 'center', gap: 4, padding: 4, borderRadius: 'var(--dsw-radius-lg)', background: 'var(--dsw-alias-bg-layer-1)' } },
            options.map(({ value, label }) => h('button', {
              key: value, type: 'button', onClick: () => switchMode(value), 'aria-pressed': mode === value,
              style: { height: 28, padding: '0 12px', border: value === mode ? '.5px solid var(--dsw-alias-border-l3)' : 0, borderRadius: 'var(--dsw-radius-md)', background: value === mode ? 'var(--dsw-alias-bg-layer-2)' : 'transparent', color: value === mode ? 'var(--dsw-alias-label-primary)' : 'var(--dsw-alias-label-tertiary)', fontFamily: 'inherit', fontSize: 12, cursor: 'pointer' }
            }, label)));
    }

    function providerWebsiteLink(website, label) {
      return website ? h('a', {
        key: website,
        href: website, target: '_blank', rel: 'noopener noreferrer',
        style: {
          fontSize: 12, lineHeight: '18px', color: 'var(--dsw-alias-state-business-primary)',
          textDecoration: 'underline', whiteSpace: 'nowrap'
        }
      }, label) : null;
    }

    function providerSetupLinks(docs, t) {
      const label = t('form.providerDocs');
      if (docs.length === 1) return providerWebsiteLink(docs[0].url, label);
      return h(React.Fragment, null, h('span', { style: { fontSize: 12 } }, label),
        ...docs.map(({ name, url }) => providerWebsiteLink(url, name)));
    }

    // Only a write freezes the editor. While a workflow is being analyzed the
    // user can still edit, but an outdated result must never patch the new row.
    function useWorkflowRequests(draft, scope) {
      const jobs = React.useRef(new Map());
      const [requests, setRequests] = React.useState([]);
      const matches = (job) => job.scope === scope && draft.models.includes(job.id)
        && draft.modelOptions[job.id] === job.entry;
      const active = requests.filter(matches);
      React.useEffect(() => {
        const pending = jobs.current;
        for (const [id, job] of pending) if (!matches(job)) pending.delete(id);
        if (active.length !== requests.length) setRequests([...pending.values()]);
      }, [draft, scope]);
      React.useEffect(() => () => jobs.current.clear(), []);
      const run = async (id, load, apply, fail) => {
        const pending = jobs.current;
        if (pending.has(id)) return;
        const job = { id, entry: draft.modelOptions[id], scope };
        pending.set(id, job);
        setRequests([...pending.values()]);
        try {
          const result = await load();
          if (pending.get(id) === job) apply(result);
        } catch (error) {
          if (pending.get(id) === job) fail(error);
        } finally {
          if (pending.get(id) === job) {
            pending.delete(id);
            setRequests([...pending.values()]);
          }
        }
      };
      return { run, pending: active.length > 0, loading: (id) => active.some((job) => job.id === id) };
    }

    function modelConfigureButton(t, action, { loading = false, disabled = false, bulk = false } = {}) {
      return h(TipButton, {
        className: MC.linkButton, disabled: loading || disabled,
        onClick: (event) => {
          event?.preventDefault?.();
          event?.stopPropagation?.();
          return action();
        }
      }, t(loading ? 'form.bulkConfiguring' : bulk ? 'form.bulkConfigureAll' : 'form.configureOne'));
    }

    function useParameterRemoval() {
      const [pending, setPending] = React.useState('');
      const timer = React.useRef(0);
      React.useEffect(() => () => clearTimeout(timer.current), []);
      const confirm = (key, remove) => {
        clearTimeout(timer.current);
        if (pending === key) {
          setPending('');
          remove();
          return;
        }
        setPending(key);
        timer.current = setTimeout(() => setPending(''), 3000);
      };
      return { pending, confirm };
    }

    function providerPresetField({ t, label, choices, selected, value, onChange, nameOf, local }) {
      return h('div', { className: MC.field },
        h('div', { style: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' } },
          h('label', { className: MC.fieldLabel }, label),
          local && selected?.setupDocs?.length ? providerSetupLinks(selected.setupDocs, t)
            : providerWebsiteLink(selected?.website, t(local ? 'form.providerDocs' : 'form.providerWebsite'))),
        h('select', {
          className: MC.input + ' ' + MC.selectInput, value, 'aria-label': label,
          onChange: (event) => onChange(event.target.value)
        }, choices.map((item) => h('option', { key: item.id, value: item.id }, nameOf(item))))
      );
    }

    // Keep identity while a user clears an ID or temporarily types another row's
    // ID. A symbol can't collide with a real model or the provider's '' scope,
    // and never ends up in the saved JSON.
    function useModelRows(draft, patch, optionsFor, setOptionsFor, scopedEditors = []) {
      const [binding, setBinding] = React.useState(null);
      const { models, names, modelOptions } = draft;
      const keys = binding?.models === models ? binding.keys : models;
      const rows = models.map((id, index) => ({ id, key: keys[index] }));
      const replace = (next, discovered = {}) => {
        const claimed = new Set(next.filter(({ id, key }) => id === key && id).map(({ id }) => id));
        const ids = next.map((row) => row.id);
        const nextKeys = next.map(({ id, key }) => {
          if (id && (id === key || !claimed.has(id))) {
            claimed.add(id);
            return id;
          }
          return Symbol();
        });
        const remap = (entries) => Object.fromEntries(next.flatMap(({ key }, index) =>
          key !== undefined && hasOwn(entries, key) ? [[nextKeys[index], entries[key]]] : []));
        const nextNames = Object.fromEntries(next.map(({ key, id }, index) => [nextKeys[index],
          (key !== undefined && hasOwn(names, key) && names[key]) ||
          (hasOwn(discovered, id) && typeof discovered[id] === 'string' ? discovered[id] : '')]));
        if (optionsFor && !next.some(({ key, id }) => key === optionsFor && id === key)) setOptionsFor('');
        for (const setScopes of scopedEditors) {
          setScopes((prev) => ({ ...(hasOwn(prev, '') && { '': prev[''] }), ...remap(prev) }));
        }
        setBinding({ models: ids, keys: nextKeys });
        const change = { models: ids, names: nextNames, modelOptions: remap(modelOptions) };
        patch(change);
        return { ...draft, ...change };
      };
      return {
        models, names, keys, optionsFor, setOptionsFor,
        addModel: () => replace([...rows, { id: '' }]),
        removeModel: (index) => replace(rows.filter((_, at) => at !== index)),
        updateModelName: (index, name) => patch({ names: { ...names, [keys[index]]: name } }),
        updateModelId: (index, id) => {
          if (models[index] !== id) replace(rows.map((row, at) => at === index ? { ...row, id } : row));
        },
        moveModel: (from, to) => {
          if (from === to || !rows[from] || !rows[to]) return;
          const ordered = rows.slice();
          ordered.splice(to, 0, ordered.splice(from, 1)[0]);
          replace(ordered);
        },
        adopt: (kept, added, discovered) => {
          const keep = new Set(kept);
          return replace([...rows.filter(({ id }) => keep.has(id)), ...added.map((id) => ({ id }))], discovered);
        }
      };
    }

    function useProviderModelCatalog({
      t, busy, rows, draft, latestDraft, presetSourced, setDraft, expandOnNameFocus, renderOptions,
      canFetchModels, connectionBase, connection, builtIn, scopeKey, configure, feedback
    }) {
      const { models, names, keys, optionsFor, setOptionsFor, moveModel, updateModelId, updateModelName, removeModel, addModel } = rows;
      const catalog = useModelDiscovery({
        t, models, names, connection, builtIn, scopeKey,
        onAdopt: (kept, added, discovered, snapshots) => {
          if (busy || latestDraft.current !== draft) return;
          const adopted = rows.adopt(kept, added, discovered);
          if (added.length && !presetSourced) configure?.apply(added, { target: adopted, snapshots, bulk: true });
        }
      });
      const modelFetch = catalog.state;
      const configurable = configure ? ruleModelIds(models).filter((id) => !configure.locked(id)) : [];
      const configureButton = (model) => {
        if (!configure) return null;
        const bulk = model === undefined;
        const ids = bulk ? configurable : [model];
        return modelConfigureButton(t, () => configure.apply(ids, { target: draft, bulk }), {
          bulk, loading: configure.loading, disabled: busy || (bulk ? !ids.length : configure.locked(model))
        });
      };
      const bulkButton = configureButton();
      const needsAddress = canFetchModels && !connectionBase;
      const [dragFrom, setDragFrom] = React.useState(-1);
      const [dropAt, setDropAt] = React.useState(null);
      const rowDragPreview = useModelRowDragPreview(MC.modelDragPreview);
      const endRowDrag = () => { setDragFrom(-1); setDropAt(null); };
      const rowHalf = (event) => {
        const rect = event.currentTarget.getBoundingClientRect();
        return event.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
      };
      // 输入框沿用宿主样式，显示名称的位置随模型行的可用宽度调整。
      const modelField = (field, index, id) => {
        const key = keys[index];
        const savedName = hasOwn(names, key) && typeof names[key] === 'string' ? names[key] : '';
        const isId = field === 'id';
        return h('label', {
          className: MC.modelField + (isId ? '' : ' ' + MC.modelName)
        },
          isId ? null : h('span', { className: MC.modelFieldLabel + ' ' + MC.modelNameLabel }, t('form.displayName')),
          h('input', {
            className: MC.input, type: 'text', disabled: busy || undefined,
            value: isId ? id : savedName,
            placeholder: t(isId ? 'form.modelId' : 'form.displayName'),
            style: { minWidth: 0 },
            'aria-label': t(isId ? 'form.modelId' : 'form.displayName') + ' ' + (index + 1),
            // 聚焦显示名称时，沿用 ComfyUI 自动展开模型选项的行为。
            onFocus: !isId && key === id && expandOnNameFocus && optionsFor !== id ? () => setOptionsFor(id) : undefined,
            onChange: (event) => (isId ? updateModelId : updateModelName)(index, event.target.value)
          })
        );
      };
      const modelDragHandle = (index) => {
        const button = h(TipButton, {
          className: MC.iconButton + ' ' + MC.modelDragHandle,
          disabled: busy || undefined,
          tip: DshTooltip ? '' : t('form.reorderModelHelp'),
          attributes: {
            'aria-label': t('form.reorderModel') + ' ' + (index + 1),
            'aria-keyshortcuts': 'ArrowUp ArrowDown',
            'aria-description': t('form.reorderModelHelp'),
            draggable: !busy,
            onDragStart: (event) => {
              if (event.dataTransfer) {
                event.dataTransfer.effectAllowed = 'move';
                try { event.dataTransfer.setData('application/x-mo-image-model-order', String(index)); } catch (_error) { /* ignore */ }
              }
              setDragFrom(index);
              try {
                const row = event.currentTarget.closest('[data-row-key]');
                if (row) rowDragPreview.start(event, row);
              } catch (_error) { /* 预览失败不影响拖动本身 */ }
            },
            onDragEnd: () => { rowDragPreview.clear(); endRowDrag(); },
            onKeyDown: (event) => {
              if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
              event.preventDefault();
              event.stopPropagation();
              moveModel(index, index + (event.key === 'ArrowUp' ? -1 : 1));
            }
          },
          children: IconDragHandle ? h(IconDragHandle, { size: 14 }) : '\u22ee'
        });
        return DshTooltip ? h(DshTooltip, { label: t('form.reorderModelHelp'), portal: true }, button) : button;
      };
      const modelDirectory = h('div', {
        className: MC.modelCatalog
      },
        h('div', { className: MC.modelListHead, 'data-mo-image-wrap-row': '', style: { display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 } },
          h('div', { className: MC.modelCatalogHeading, 'data-mo-image-catalog-heading': '' },
            h('span', { className: MC.modelCatalogTitle }, t('form.modelDirectory')),
            h('p', { className: MC.modelCatalogMeta }, models.length ? t('form.modelDirectoryCustom') : t('form.modelDirectoryDefault'))
          ),
          h('div', { 'data-mo-image-catalog-actions': '', style: { display: 'flex', alignItems: 'center', gap: 8, flex: 'none' } },
            bulkButton,
            canFetchModels && builtIn.length ? h(TipButton, {
              className: MC.linkButton, disabled: busy || modelFetch.loading, onClick: catalog.openPreset,
              children: t('form.choosePresetModels')
            }) : null,
            canFetchModels || builtIn.length ? h(TipButton, {
              className: MC.linkButton,
              disabled: busy || modelFetch.loading || needsAddress,
              tip: needsAddress ? t('form.fetchNeedsBaseUrl') : '',
              onClick: canFetchModels ? catalog.fetchModels : catalog.openPreset,
              children: modelFetch.loading ? t('form.fetching') : t(canFetchModels ? 'form.fetchModels' : 'form.fetchPresetModels')
            }) : null
          )
        ),
        modelFetch.error ? h('p', { className: MC.error, role: 'alert' }, modelFetch.error) : null,
        // 一键配置的结果：配了几条、几条没命中（没命中的才会需要展开「输入设置」手填）。
        h(ModelConfigurationNotice, { notice: feedback, catalog: true }),
        models.length ? h('div', { className: MC.modelList },
          models.map((model, index) => {
            const dragging = dragFrom === index;
            const target = !dragging && dragFrom >= 0 && dropAt && dropAt.index === index ? dropAt.half : null;
            const available = keys[index] === model && !!model.trim();
            const optionsOpen = available && optionsFor === model;
            return h('div', {
              className: MC.modelEntry,
              key: index,
              'data-row-key': String(index),
              'data-dragging': dragging || undefined,
              'data-drop-target': target || undefined,
              onDragOver: (event) => {
                if (dragFrom < 0) return;
                event.preventDefault();
                if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
                const half = rowHalf(event);
                setDropAt((current) => (current && current.index === index && current.half === half ? current : { index: index, half: half }));
              },
              onDragLeave: (event) => {
                if (event.relatedTarget && event.currentTarget.contains(event.relatedTarget)) return;
                setDropAt((current) => (current && current.index === index ? null : current));
              },
              onDrop: (event) => {
                if (dragFrom < 0) return;
                event.preventDefault();
                const insertion = index + (rowHalf(event) === 'after' ? 1 : 0);
                moveModel(dragFrom, insertion > dragFrom ? insertion - 1 : insertion);
                endRowDrag();
              }
            },
              h('div', {
                className: MC.modelRow,
                'data-expanded': optionsOpen || undefined
              },
                modelDragHandle(index),
                modelField('id', index, model),
                // 「模型选项」：和 DSH 设置页一致，是 ID 与删除之间的折叠箭头图标按钮。
                // 没有办法展开时**不删掉这个按钮，只禁用**：同一份列表里有的行有箭头、有的没有，
                // 看着像漏渲染；禁用态还顺带说明「这里本来有东西，只是这份配置不由你改」。
                h(TipButton, {
                  className: MC.iconButton,
                  tip: t('form.modelOptions'),
                  disabled: busy || !available,
                  onClick: (event) => {
                    // 禁用态下浏览器不会触发点击，但测试与键盘路径可能直接调到这里：再挡一次。
                    if (busy || !available) return;
                    event.currentTarget.focus();
                    setOptionsFor(optionsOpen ? '' : model);
                  },
                  attributes: {
                    'aria-label': t('form.modelOptions') + ' ' + (index + 1),
                    'aria-expanded': optionsOpen,
                    'data-mo-image-model-options': available ? 'available' : 'unavailable'
                  },
                  children: optionsOpen
                    ? (IconChevronDown ? h(IconChevronDown, {}) : '\u25be')
                    : (IconChevronRight ? h(IconChevronRight, {}) : '\u25b8')
                }),
                h(RowDeleteButton, {
                  tip: t('form.deleteModel'),
                  disabled: busy || undefined,
                  onClick: () => removeModel(index),
                  attributes: { 'aria-label': t('form.deleteModel') + ' ' + (index + 1) }
                }),
                modelField('name', index, model),
                ...(optionsOpen ? renderOptions(model, configureButton(model)) : [])
              )
            );
          })
        ) : h('div', { className: MC.modelEmpty }, t('form.modelEmpty')),
        h('button', { type: 'button', className: MC.addModelButton, onClick: addModel, disabled: busy || undefined },
          IconPlus ? h(IconPlus, { size: 14 }) : null,
          t('form.addModel')
        )
      );
      return { modelDirectory, modelPicker: catalog.dialog, configuring: configure?.loading };
    }

    /** 协议声明的是相对路径，面板里要看的是拼好 baseUrl 之后真正会被请求的地址。 */
    function joinRoute(base, route) {
      const path = String(route || '').trim();
      if (!path) return '';
      if (/^https?:\/\//i.test(path)) return path;
      const root = String(base || '').trim().replace(/\/+$/, '');
      if (!root) return path;
      const [withoutHash] = root.split('#');
      const queryAt = withoutHash.indexOf('?');
      const prefix = queryAt < 0 ? withoutHash : withoutHash.slice(0, queryAt);
      const url = prefix.replace(/\/+$/, '') + '/' + path.replace(/^\/+/, '');
      if (queryAt < 0) return url;
      try {
        const target = new URL(url);
        const overridden = new Set(target.searchParams.keys());
        for (const [name, value] of new URLSearchParams(withoutHash.slice(queryAt + 1))) {
          if (!overridden.has(name)) target.searchParams.append(name, value);
        }
        return target.href.replace(/%7Bmodel%7D/gi, '{model}');
      } catch (_error) { return url; }
    }

    // The settings pages supply protocol names, routes and storage callbacks. Picker
    // expansion, the help text and editable endpoints all come from the same route list.
    // Suggestions only. Selecting a route never replaces the body, auth or output format.
    function routePresets(key, baseUrl) {
      const paths = key === 'models' ? ['/v1/models', '/v1beta/models']
        : key === 'edit' ? ['/v1/images/edits', '/v1/images/generations']
        : ['/v1/images/generations', '/api/v1/jobs/createTask'];
      const base = String(baseUrl || '').split(/[?#]/)[0].replace(/\/+$/, '');
      const version = /\/v\d+(?:beta)?$/i.exec(base)?.[0];
      return paths.flatMap(path => {
        if (version && path.startsWith(version + '/')) return [path.slice(version.length)];
        if (version && base.endsWith('/api' + version) && path.startsWith('/api' + version + '/')) return [path.slice(4 + version.length)];
        if (version) return [];
        return [base.endsWith('/api') && path.startsWith('/api/') ? path.slice(4) : path];
      });
    }

    // Keep catalog names and persisted IDs stable. The protocol picker explains
    // where a request goes, while the output picker describes what it reads.
    const IMAGE_ROUTES = {
      bfl: '/v1/{model}', fal: '/{model}', replicate: '/models/{model}/predictions',
      ideogram: '/v2/image/generate/{model}', stability: '/v2beta/stable-image/generate',
      'dashscope-qwen-image': 'multimodal-generation/generation', 'dashscope-wanx': 'text2image/image-synthesis'
    };
    const IMAGE_OUTPUT_FIELDS = {
      openai: 'b64_json / url',
      'openai-images': 'data[0] / task_id / Location',
      'openai-chat': 'choices[0].message · images / Markdown',
      'openai-responses': 'output[].result · image_generation_call',
      'openrouter-images': 'data[0].b64_json + media_type',
      'google-gemini': 'parts[].inlineData.data',
      recraft: 'JSON · URL / Base64', ideogram: 'data[0] · Base64 / URL', stability: 'image/*',
      'dashscope-qwen-image': 'output.choices[].message.content[].image',
      'dashscope-wanx': 'output.task_id → output.results',
      'dashscope-wanx-multimodal': 'output.task_id → output.choices',
      'tokenhub-hy-image': 'choices[0].delta.image.url',
      a1111: 'images[0] · Base64', comfyui: 'prompt_id → /history → /view',
      swarmui: 'images[0] · Data URL / URL',
      bfl: 'polling_url → result.sample', fal: 'status_url → response_url → images[0].url',
      replicate: 'urls.get → output', modelscope: 'task_id → output_images / data[0].url',
      'image-url': 'image_url / url', 'image-base64': 'image / base64',
      'task-json': 'task_id / job_id / id → /tasks/{id}', binary: 'image/*'
    };
    function providerProtocolFields({
      t, value, adapters, commonIds, customId, labelOf, routes, baseUrl, expansion, setExpansion,
      onChange, onRouteChange, detect, note, disabled = false
    }) {
      const protocolText = (adapter) => {
        const path = IMAGE_ROUTES[adapter.id] || adapter.routes?.generate;
        return [labelOf(adapter), path].filter(Boolean).join(' · ');
      };
      const option = adapter => h('option', { key: adapter.id, value: adapter.id }, protocolText(adapter));
      const nodes = [];
      if (!value) nodes.push(h('option', { key: 'unset', value: '', disabled: true }, t('form.protocolUnset')));
      const available = adapters.filter((item) => item.id !== customId);
      const byId = new Map(available.map((item) => [item.id, item]));
      if (expansion) {
        const groups = new Map();
        for (const adapter of available) {
          const group = adapter.group || '';
          if (!groups.has(group)) groups.set(group, []);
          groups.get(group).push(option(adapter));
        }
        for (const [group, items] of groups) {
          const key = 'protocolGroup.' + group;
          const label = group && t(key);
          nodes.push(label && label !== key ? h('optgroup', { key: group, label }, items)
            : h(React.Fragment, { key: group }, items));
        }
      } else {
        for (const id of commonIds) {
          const item = byId.get(id);
          if (item) nodes.push(option(item));
        }
      }
      // Keep a selected long-tail or retired protocol visible when the menu is collapsed.
      const selected = byId.get(value);
      if (value && value !== customId && (!selected || (!expansion && !commonIds.includes(value)))) {
        nodes.push(option(selected || { id: value, label: value }));
      }
      nodes.push(h('option', { key: customId, value: customId }, t('form.customProtocol') + ' · HTTP'));
      if (!expansion && available.some((a) => !commonIds.includes(a.id))) {
        nodes.push(h('option', { key: 'more', value: PROTOCOL_MORE }, t('form.protocolMore')));
      }
      const expand = (select) => {
        if (typeof select?.showPicker === 'function' && typeof ReactDOM?.flushSync === 'function') {
          ReactDOM.flushSync(() => setExpansion('picker'));
          try { select.showPicker(); return; } catch (_error) { /* Embedded webviews can reject the native picker. */ }
        }
        setExpansion('list');
      };
      const listOpen = expansion === 'list';
      const help = routes.length ? h(RouteHelp, { className: MC.helpButton, label: t('form.protocolRoutes'),
        text: routes.map(({ label, path, displayPath }) => label + '：' + ((displayPath ?? path) || t('form.routeUnsupported'))).join('\n')
      }) : null;
      const picker = h('div', { className: MC.field, 'data-mo-protocol-field': '' },
        h('div', { 'data-mo-image-protocol-label-row': '', style: FIELD_LABEL_ROW_STYLE },
          h('label', { className: MC.fieldLabel, style: FLUSH_TEXT_STYLE }, t('form.protocol')), help),
        h('div', { 'data-mo-image-protocol-row': '',
          style: listOpen ? { ...DETECT_ROW_STYLE, alignItems: 'flex-start' } : DETECT_ROW_STYLE },
          h('select', {
            className: MC.input + ' ' + MC.selectInput, 'data-mo-image-protocol': '',
            'aria-label': t('form.protocol'), disabled: disabled || undefined, value: value || '',
            title: selected ? protocolText(selected) : undefined,
            style: listOpen ? { ...DETECT_SELECT_STYLE, height: 'auto' } : DETECT_SELECT_STYLE,
            size: listOpen ? 8 : undefined,
            onBlur: listOpen ? () => setExpansion('') : undefined,
            onKeyDown: listOpen ? (event) => { if (event.key === 'Escape') setExpansion(''); } : undefined,
            onChange: (event) => {
              const id = event.target.value;
              if (id === PROTOCOL_MORE) { expand(event.currentTarget); return; }
              setExpansion('');
              onChange(id);
            }
          }, nodes),
          protocolDetectButton(t, detect)),
        !value ? h('p', { className: MC.advancedHint, style: FLUSH_TEXT_STYLE, 'data-mo-image-protocol-unset': '' },
          t('form.protocolRequired')) : null,
        note?.text ? h('p', { className: MC.advancedHint, style: FLUSH_TEXT_STYLE, role: 'status',
          'data-mo-image-prose': '', 'data-mo-image-protocol-note': note.tone || 'info' }, note.text) : null);
      const endpoints = value === customId && onRouteChange ? h('div', {
        className: 'mo-image-field-group'
      }, ...routes.map(({ key, label, path, placeholder }) => {
        const paths = routePresets(key, baseUrl);
        const id = 'mo-routes-' + customId + '-' + key;
        return h('label', { key, className: MC.field },
          h('span', { className: MC.fieldLabel }, label),
          h('input', { className: MC.input, name: 'route-' + key, value: path || '', placeholder, disabled: disabled || undefined,
            list: paths.length ? id : undefined, onChange: (event) => onRouteChange(key, event.target.value) }),
          paths.length ? h('datalist', { id }, paths.map(value => h('option', { key: value, value }))) : null);
      })) : null;
      return [picker, endpoints];
    }

    function protocolDetectButton(t, { loading = false, disabled = false, onClick }) {
      const detectSpinner = () => h('span', {
        'data-mo-image-spinner': '',
        'aria-hidden': 'true',
        style: { display: 'inline-flex', width: 12, height: 12, marginRight: 6, verticalAlign: '-1px' }
      }, h('svg', { viewBox: '0 0 16 16', width: 12, height: 12, focusable: 'false' },
        h('circle', {
          cx: 8, cy: 8, r: 6, fill: 'none',
          stroke: 'currentColor', strokeOpacity: 0.25, strokeWidth: 2
        }),
        h('path', {
          d: 'M8 2a6 6 0 0 1 6 6', fill: 'none',
          stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round'
        }, h('animateTransform', {
          attributeName: 'transform', type: 'rotate', from: '0 8 8', to: '360 8 8',
          dur: '0.9s', repeatCount: 'indefinite'
        }))));
      return h('button', {
        type: 'button', className: MC.linkButton,
        'data-mo-image-detect-protocol': '', title: t('form.detectProtocol'),
        disabled: disabled || loading, 'aria-busy': loading ? 'true' : undefined,
        style: { flex: 'none', whiteSpace: 'nowrap', display: 'inline-flex', alignItems: 'center' },
        onClick
      }, loading ? h(React.Fragment, null, detectSpinner(), t('form.detectProtocolBusy')) : t('form.detectProtocol'));
    }

    function providerAuthField(auth, defaultAuth, modes, update, t) {
      const authText = (suffix) => t('form.auth' + (suffix || ''));
      const declared = String(auth.mode || '');
      const protocolDefault = defaultAuth && modes.includes(defaultAuth.mode)
        ? defaultAuth.mode
        : (modes.includes('bearer') ? 'bearer' : (modes[0] || ''));
      const mode = modes.includes(declared) ? declared : protocolDefault;
      const defaultCustom = defaultAuth?.mode === 'custom' ? defaultAuth : {};
      // 改一项不动其它项：切回 custom 时上次填的头名/前缀还在，省一次重填。
      const customFields = mode === 'custom'
        ? h('div', { 'data-mo-image-auth-custom': '', className: 'mo-image-field-group' },
            h('div', { className: MC.field },
              h('label', { className: MC.fieldLabel }, authText('Header')),
              h('input', {
                className: MC.input,
                name: 'auth-header',
              value: String(auth.header ?? defaultCustom.header ?? ''),
                placeholder: 'X-API-Key',
              onChange: (e) => update({ mode, header: e.target.value })
              })),
            h('div', { className: MC.field },
              h('label', { className: MC.fieldLabel }, authText('Prefix')),
              h('input', {
                className: MC.input,
                name: 'auth-prefix',
              value: String(auth.prefix ?? defaultCustom.prefix ?? ''),
                placeholder: 'Bearer ',
              onChange: (e) => update({ mode, header: auth.header ?? defaultCustom.header, prefix: e.target.value })
              })))
        : null;
      const queryField = mode === 'query' ? h('label', { className: MC.field },
        h('span', { className: MC.fieldLabel }, authText('QueryName')),
        h('input', {
          className: MC.input,
          name: 'auth-query',
          value: String(auth.name || ''),
          placeholder: 'api_key',
          onChange: (e) => update({ name: e.target.value })
        })
      ) : null;
      return h('div', { className: MC.field, 'data-mo-image-auth': '' },
        h('div', {
          'data-mo-image-auth-label-row': '',
          style: FIELD_LABEL_ROW_STYLE
        },
          h('label', { className: MC.fieldLabel, style: FLUSH_TEXT_STYLE }, authText('')),
          h(HelpTip, {
            text: authText('Hint'),
            label: authText(''),
            attributes: { 'data-mo-image-auth-help': '' }
          })),
        h('select', {
          className: MC.input + ' ' + MC.selectInput,
          'data-mo-image-auth-mode': '',
          value: mode,
          onChange: (e) => update(e.target.value === 'custom'
            ? { mode: 'custom', header: auth.header ?? defaultCustom.header }
            : { mode: e.target.value })
        },
        modes.map((value) => h('option', { key: value, value: value }, authText('.' + value)))),
        customFields,
        queryField
      );
    }

    function providerConvertControl(t, convertConfirm, setConvertConfirm, onConfirm) {
      return convertConfirm
        ? h('div', {
            'data-mo-image-convert-custom': '',
            'data-mo-image-convert-confirm': '',
            style: { display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 8 }
          },
            h('div', { style: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' } },
              h('button', {
                type: 'button',
                className: MC.addModelButton,
                'data-mo-image-convert-step': 'confirm',
                onClick: onConfirm
              },
                IconCheck ? h(IconCheck, { size: 14 }) : null,
                t('form.convertToCustomConfirm')),
              h('button', {
                type: 'button',
                className: MC.linkButton,
                'data-mo-image-convert-step': 'cancel',
                onClick: () => setConvertConfirm(false)
              }, t('form.cancel'))),
            h('p', {
              className: MC.advancedHint,
              style: { ...FLUSH_TEXT_STYLE, color: 'var(--dsw-alias-state-warn-primary)' },
              'data-mo-image-convert-warning': ''
            }, t('form.convertToCustomWarning')))
        : h('div', {
            'data-mo-image-convert-custom': '',
            style: { display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 8 }
          },
            h('button', {
              type: 'button',
              className: MC.addModelButton,
              'data-mo-image-convert-step': 'idle',
              onClick: () => setConvertConfirm(true)
            },
              IconChevronRight ? h(IconChevronRight, { size: 14 }) : null,
              t('form.convertToCustom')),
            h('p', { className: MC.advancedHint, style: FLUSH_TEXT_STYLE }, t('form.convertToCustomHint'))
          );
    }

    // The host loads a single client bundle. The contract is checked against image-capabilities.js.
    const { matchCanvasCapabilities, normalizeCanvasCapabilities, canvasMaxValues } = (
      function createImageContract() {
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
    )();

    function ReferenceLimit({ t, value, disabled, onChange }) {
      // An empty input while retyping a number must not disable the feature.
      const [empty, setEmpty] = React.useState(false);
      const max = canvasMaxValues.image.images;
      return h('input', { className: MC.input, type: 'number', min: 1, max, step: 1,
        value: empty ? '' : value, style: { width: 74, flex: 'none' }, disabled,
        'aria-label': t('canvas.images'), 'data-mo-canvas-field': 'images', onBlur: () => setEmpty(false),
        onChange: e => {
          setEmpty(!e.target.value);
          const next = Number(e.target.value);
          if (Number.isInteger(next) && next > 0) onChange(Math.min(next, max));
        } });
    }

    function ImageProviderForm(props) {
      useThemeClassRevision();
      const t = props.t || fallbackTranslate;
      const isNew = !!props.isNew;
      // 尺寸交给模型（自动）时，面板里才需要显示宽高落在哪。
      const [draft, setDraft] = React.useState(() => ({
        ...props.provider,
        id: props.provider.id,
        name: props.provider.name || '',
        baseUrl: props.provider.baseUrl || '',
        key: isNew ? (props.provider.key || '') : '',
        apiKeyEnv: props.provider.apiKeyEnv || '',
        keySource: props.provider.keySource || '',
        adapter: props.provider.adapter || '',
        customEndpoints: { ...(props.provider.customEndpoints || {}) },
        hostModel: props.provider.hostModel || '',
        protocol: props.provider.protocol || 'openai-images',
        // 协议级选项（edit）：只存用户真的选过的值，缺省 = 协议声明的默认值。
        protocolOptions: { ...(props.provider.protocolOptions || {}) },
        // 鉴权方式是提供商字段（provider.auth）：不跟协议走，所以单独一栏。
        auth: authDraftOf(props.provider),
        optionalKey: !!props.provider.optionalKey,
        // 预设来源：决定锁的默认值（有它全锁）与「一键配置」显不显示。
        presetId: props.provider.presetId,
        models: (props.provider.models || []).slice(),
        names: { ...(props.provider.names || {}) },
        modelOptions: { ...(props.provider.modelOptions || {}) }
      }));
      // 按作用域存已选的预设和未保存的 JSON 文本。空作用域表示提供商。
      const [operationOverrides, setOperationOverrides] = React.useState({});
      const [outputJsonDrafts, setOutputJsonDrafts] = React.useState({});
      const saving = !!props.busy;
      // 工作流解析结果与用户确认过的映射，按模型 id 分开存。
      const [workflowAnalysis, setWorkflowAnalysis] = React.useState({});
      // 参数行删除的二次确认：只活在这一屏（不落盘）。3 秒没点第二次就复原。
      const { pending: pendingParamRemove, confirm: confirmParamRemove } = useParameterRemoval();
      const [ruleFeedback, setRuleState] = React.useState({});
      const ruleRequest = React.useRef(null);
      const ruleScopeRef = React.useRef(null);
      const providerPresets = providerPresetsForUi();
      const localPresets = localPresetsForUi();
      const deploymentOwned = paramsOwnedByDeployment(draft);
      /**
       * 协议确定 = 认得出是哪一条具体协议（清单里有、不是「自定义」）。
       *
       * 协议确定后隐藏返回格式。鉴权默认随协议，A1111 部署可启用 HTTP Basic，
       * 也可由反向代理接管鉴权，所以保留选择入口。
       */
      const protocolLocked = Boolean(draft.adapter) && !isCustomProtocol(draft.adapter);
      const a1111AuthConfigurable = draft.adapter === 'a1111';
      const operationsOf = (model) => {
        const scope = model || '';
        if (hasOwn(operationOverrides, scope)) return operationOverrides[scope];
        return model ? draft.modelOptions[model]?.operations : draft.operations;
      };
      const updateOutputJson = (scope, kind, value) => {
        setOutputJsonDrafts((prev) => {
          const entries = { ...(hasOwn(prev, scope) ? prev[scope] : null) };
          if (value === undefined) delete entries[kind];
          else entries[kind] = value;
          if (Object.keys(entries).length) return { ...prev, [scope]: entries };
          const next = { ...prev };
          delete next[scope];
          return next;
        });
      };
      const providerOperations = operationsOf('');
      const connectionDraft = () => {
        return {
          providerId: isNew ? '' : draft.id,
          baseUrl: draft.baseUrl.trim(),
          adapter: draft.adapter,
          protocol: draft.protocol,
          presetId: draft.presetId,
          protocolOptions: draft.protocolOptions,
          auth: draft.auth,
          optionalKey: draft.optionalKey,
          customEndpoints: draft.customEndpoints,
          operations: providerOperations || null,
          key: draft.key.trim()
        };
      };
      const customRouteValue = (kind) => String(providerOperations?.[kind]?.path ?? draft.customEndpoints?.[kind] ?? '');
      const customPathOf = (kind) => customRouteValue(kind).trim();
      const [ruleProvider, ruleSignature] = React.useMemo(() => {
        const provider = ruleProviderOf(draft, providerOperations);
        return [provider, JSON.stringify(provider)];
      }, [
        draft.baseUrl, draft.adapter, draft.protocol, draft.presetId, draft.protocolOptions, draft.customEndpoints, providerOperations
      ]);
      const connectionBase = ruleProvider.baseUrl;
      const previousScope = ruleScopeRef.current;
      if (!previousScope || previousScope.signature !== ruleSignature || previousScope.id !== draft.id
        || previousScope.auth !== draft.auth || previousScope.key !== draft.key) {
        ruleScopeRef.current = { signature: ruleSignature, id: draft.id, auth: draft.auth, key: draft.key };
      }
      const ruleScope = ruleScopeRef.current;
      const form = useProviderForm(props, {
        draft, setDraft, groups: { catalog: providerPresets, local: localPresets },
        initial: { catalog: 'openai', local: 'sd-server' }, workflowScope: ruleScope,
        scopedEditors: [setOperationOverrides, setOutputJsonDrafts, setWorkflowAnalysis],
        applyPreset: (next) => {
          setOperationOverrides({});
          setOutputJsonDrafts({});
          setWorkflowAnalysis({});
          setDraft((previous) => ({ ...previous, ...presetDraftOf(next) }));
        }
      });
      const { mode, activePreset, presetSourced, latestDraft, detection, protocolSpec, workflows } = form;
      const ruleState = ruleFeedback.scope === ruleScope && ruleFeedback.models === draft.models ? ruleFeedback : {};
      // 「未选择协议」时不给拉取入口：没有协议就没有可探测的列表端点（宿主那边同样会拒）。
      const catalogAdapter = imageCatalog.adapters.find((item) => item?.id === draft.adapter);
      const canFetchModels = !draft.adapter
        ? false
        : draft.adapter === 'custom'
          ? Boolean(customPathOf('models'))
          : Boolean(catalogAdapter?.supportsModels && !catalogAdapter.presetModelsOnly);
      const cloudPreset = presetSourced ? providerPresets.find((item) => item.id === draft.presetId) : null;
      const presetModels = cloudPreset?.catalogModels || cloudPreset?.models
        || (!canFetchModels ? catalogAdapter?.presetModels : undefined) || [];
      /** 当前协议声明的协议级选项（edit）：没有选项的协议整块不渲染。 */
      const protocolOptions = (() => {
        const hit = imageCatalog.adapters.find((item) => item && item.id === (draft.adapter || ''));
        return hit && Array.isArray(hit.options) ? hit.options.filter((spec) => spec && spec.name) : [];
      })();
      /** 某个选项当前生效的取值：没选过（或存坏了）就回落到协议声明的默认值。 */
      const protocolOptionValueOf = (spec) => {
        const raw = String((draft.protocolOptions || {})[spec.name] || '');
        return spec.values.includes(raw) ? raw : spec.default;
      };
      /**
       * 协议声明的三条地址。
       * 带协议级选项的协议（现在只有 openai-images 的 edit）会给出每个取值下的地址，
       * 这里按当前选择叠一层——「edit:'same' 就是 /images/generations」这种知识
       * 只写在宿主（lib/adapters.js 的 PROTOCOL_OPTIONS），客户端不复制一份。
       */
      const routesOf = (id) => {
        const hit = imageCatalog.adapters.find((item) => item && item.id === id);
        let routes = (hit && hit.routes) || { generate: '', edit: '', models: '' };
        const withRoutes = (hit && Array.isArray(hit.options) ? hit.options : [])
          .filter((spec) => spec && spec.routes && typeof spec.routes === 'object');
        for (const spec of withRoutes) {
          const picked = protocolOptionValueOf(spec);
          const overrides = spec.routes[picked];
          if (overrides) routes = { ...routes, ...overrides };
        }
        return routes;
      };
      const imageRoutes = routesOf(draft.adapter);
      const routes = protocolSpec.endpoints.map(({ key, labelKey, placeholder }) => {
        const path = isCustomProtocol(draft.adapter) ? customRouteValue(key) : imageRoutes[key];
        return { key, label: t(labelKey), path, placeholder, displayPath: joinRoute(connectionBase, path) };
      });
      const changeRoute = (kind, value) => {
        if (providerOperations?.[kind]?.path !== undefined) {
          setOperationOverrides((prev) => {
            const config = hasOwn(prev, '') ? prev[''] : providerOperations;
            return { ...prev, '': { ...config, [kind]: { ...config[kind], path: value } } };
          });
        }
        setDraft((prev) => ({ ...prev, customEndpoints: { ...prev.customEndpoints, [kind]: value } }));
      };
      const protocolFields = (() => {
        /**
         * 协议名：宿主下发的 label 是 i18n key（protocol.<id>），按当前语言翻；认不出的 key
         * 退回 id——老清单或测试夹具里是纯文本 label，就原样显示。
         */
        const protocolLabelOf = (item) => {
          const raw = String((item && item.label) || '');
          const id = String((item && item.id) || '');
          if (!raw.startsWith('protocol.')) return raw || id;
          const value = t(raw);
          return value === raw ? id : value;
        };
        const adapterOptions = imageCatalog.adapters.filter((item) => item && item.id);
        const selectProtocol = (adapter, detected) => {
          const changed = draft.adapter !== adapter;
          if (changed) {
            setOperationOverrides({});
            setOutputJsonDrafts({});
          }
          setDraft((prev) => {
            // 旧配置中的 protocol=custom 会覆盖 adapter，切换时同步这两个字段。
            const next = { ...prev, adapter, protocol: isCustomProtocol(adapter) ? 'custom' : 'openai-images',
              protocolOptions: { ...detected?.protocolOptions },
              auth: detected ? (prev.auth?.mode ? prev.auth : detected.auth || prev.auth) : {} };
            if (changed) {
              delete next.operations;
              next.modelOptions = Object.fromEntries(Reflect.ownKeys(prev.modelOptions).map((id) => {
                const { operations, ...rest } = prev.modelOptions[id] || {};
                return [id, rest];
              }));
            }
            if (detected && isCustomProtocol(adapter)) {
              const endpoints = prev.customEndpoints;
              next.customEndpoints = {
                generate: endpoints.generate || '/images/generations',
                edit: endpoints.edit || '/images/edits',
                models: endpoints.models || '/models'
              };
            }
            return next;
          });
        };
        /**
         * 「识别协议」按钮（原来是下拉里的「自动识别」一项）。
         *
         * 一次识别 = 客户端驱动的一小段循环，**每轮只问宿主一条路径**：
         *   1. 先问一次（不带 probe）：宿主做静态判定——主机 + 模型名认得出具体协议，
         *      或者地址是已知的 OpenAI 兼容主机，就直接给结论，一个上游请求都不发；
         *   2. 认不出来时宿主只返回**探测顺序**（公网 `/models` 打头、再试本地那三条，
         *      内网反过来），客户端按顺序逐条请求，每发一条就把「正在尝试访问 xxx」
         *      写进提示——用户看到的是真实进度，不是假轮播；
         *   3. 哪条回来说的形状能证明某个协议就停（宿主只翻译形状，「命中即停」与
         *      顺序都在这里）；全都不中就切自定义，提示里带上最后试过的路径。
         *
         * **手选过协议时改成「只校验」**：下拉里已经是某条具体协议（不是「自动」、
         * 不是「自定义」），就把它作为 expectedProtocol 一起送去；宿主的顺序会以
         * 那条协议自己的探针打头，这里**不写回任何字段**（协议、协议级选项一律不动）。
         * 没通过时把「看起来像谁」写进提示，要不要采纳由用户点下拉决定。
         */
        /** 把一次「终局」结论写回界面：切协议 / 写提示 / 校验模式一个字都不改 draft。 */
        const applyDetectResult = (data) => {
          const protocol = String((data && data.protocol) || '').trim();
          if (!protocol) throw new Error(t('errors.detectProtocol'));
          const label = protocolLabelOf({ id: protocol, label: 'protocol.' + protocol });
          const suggestion = data.suggested
            ? protocolLabelOf({ id: data.suggested, label: 'protocol.' + data.suggested }) : '';
          detection.setNote(protocolDetectionNote(t, { ...data, fallback: protocol === 'openai-images' },
            protocol === 'custom' ? '' : label, suggestion));
          if (typeof data.verified === 'boolean') return;
          // 切协议 = 换一套协议级选项。宿主认出「已知主机」时会连选项一起给
          // （Azure 的鉴权头形态是 api-key、方舟的编辑端点是同一个 generations），
          // 那是这次识别的结论，照抄；没给就是全走默认。自定义兜底顺手把三条相对地址
          // 填好（与 baseUrl 拼）。
          const detectedOptions = data && data.protocolOptions && typeof data.protocolOptions === 'object'
            ? data.protocolOptions
            : {};
          // 鉴权（provider.auth）是提供商字段：识别出 Azure 这类「只认某个头」的主机时一并带回来；
          // 没带就保留用户自己填的那一栏——一次识别不该把鉴权清空。
          const detectedMode = String((data && data.auth && data.auth.mode) || '');
          const detectedAuth = authModesForUi().includes(detectedMode) ? authDraftOf(data) : null;
          selectProtocol(protocol, { protocolOptions: detectedOptions, auth: detectedAuth });
          form.setExpansion('');
        };
        const detectProtocol = () => {
          const expected = adapterOptions.find((item) => item.id === draft.adapter && item.id !== protocolSpec.customId);
          const expectedProtocol = expected?.id || '';
          return detection.run({
            baseUrl: connectionBase, url: '/api/mo-image/detect-protocol',
            expected: expectedProtocol, expectedRoute: expected?.routes?.models,
            payload: { ...connectionDraft(), model: ruleModelIds(draft.models)[0] || '', expectedProtocol },
            apply: (result) => {
              if (result.done) return applyDetectResult(result);
              const protocols = result.protocols;
              applyDetectResult(expected ? {
                ...result, protocol: expected.id, verified: protocols.includes(expected.id), suggested: protocols[0]
              } : { ...result, protocol: protocols[0] || protocolSpec.customId });
            }
          });
        };
        return form.protocolFields({
          value: draft.adapter, adapters: adapterOptions, labelOf: protocolLabelOf, routes,
          onRouteChange: changeRoute, detect: detectProtocol, onChange: (id) => selectProtocol(id)
        });
      })();
      /**
       * 协议级选项（现在只剩图生图端点 edit）。
       *
       * 文案键是拼出来的（form.protocolOption <name> / <value> / Hint），所以先把键拼成
       * 变量再交给 t()，不写字面量参数——半截键会被 test/locales.test.mjs 的
       * 「every literal t() key」用例当成一个真的键。缺失的键由同一文件的
       * 「dynamic protocol option keys」用例兜住。
       */
      const protocolOptionText = (suffix) => {
        const key = 'form.protocolOption.' + suffix;
        return t(key);
      };
      /** 单个协议级选项的控件（现在只剩图生图端点）：位置固定在协议下拉下面，跟协议一起常显。 */
      const protocolOptionField = (spec) => {
        const hintText = protocolOptionText(spec.name + 'Hint');
        // 图生图端点只显示路径本身；none 说「不支持」。
        const valueText = (value) => {
          if (spec.name !== 'edit') return protocolOptionText(spec.name + '.' + value);
          if (value === 'edits') return '/images/edits';
          if (value === 'same') return '/images/generations';
          return t('form.routeUnsupported');
        };
        return h('div', { className: MC.field, key: spec.name },
          h('div', {
            'data-protocol-option-label': spec.name,
            style: FIELD_LABEL_ROW_STYLE
          },
            h('label', { className: MC.fieldLabel, style: FLUSH_TEXT_STYLE }, protocolOptionText(spec.name))),
          h('select', {
            className: MC.input + ' ' + MC.selectInput,
            'data-mo-image-protocol-option': spec.name,
            value: protocolOptionValueOf(spec),
            onChange: (e) => setDraft((prev) => ({
              ...prev,
              protocolOptions: { ...(prev.protocolOptions || {}), [spec.name]: e.target.value }
            }))
          }, spec.values.map((value) => h('option', { key: value, value: value }, valueText(value)))),
          spec.name === 'edit'
            ? null
            : h('p', { className: MC.advancedHint, style: FLUSH_TEXT_STYLE }, hintText)
        );
      };
      /**
       * 鉴权方式：**提供商自己的字段**（`provider.auth`），不是协议级选项。
       *
       * 为什么放在这里、为什么常显：它回答「这个地址怎么认证」，和 API 地址是一对，所以紧跟
       * 在地址下面、排在协议下拉上面，不跟着「自定义设置」折叠。识别协议失败的绝大多数原因是 401，
       * 鉴权摆在协议上方，排查时不用在地址区和协议区之间来回看。
       * 也正因为它是提供商字段，**任何协议下都显示**——切到 ComfyUI / 百炼 / Gemini 不会消失。
       *
       * 文案键是拼出来的（form.auth / form.auth.<mode> / form.authHint），所以先把键拼成变量
       * 再交给 t()，不写字面量参数（见 test/locales.test.mjs 的说明）。
       */
      const authPreset = providerPresets.concat(localPresets).find((item) => item.id === draft.presetId
        && item.adapter === draft.adapter);
      const adapterAuth = imageCatalog.adapters.find((item) => item.id === draft.adapter)?.defaultAuth;
      const authField = form.authField(a1111AuthConfigurable ? adapterAuth : authPreset?.defaultAuth || adapterAuth,
        authModesForUi());
      // 协议级选项（图生图端点）紧跟协议下拉、常显：它是协议的属性，不进「自定义设置」折叠区。
      const protocolOptionsField = protocolOptions.length
        ? h('div', { style: { display: 'flex', flexDirection: 'column', gap: 10 } },
            protocolOptions.map((spec) => protocolOptionField(spec))
          )
        : null;
      const customTransports = isCustomProtocol(draft.adapter) && !protocolLocked ? ['generate', 'edit'].map(kind => {
        const operation = providerOperations?.[kind];
        if (!customPathOf(kind) || operation?.method === 'GET' || operation?.transport && !['json', 'multipart'].includes(operation.transport)) return null;
        const label = t(kind === 'edit' ? 'form.route.edit' : 'form.route.generate') + ' · ' + t('form.transport');
        return providerField(label, h('select', { className: MC.input + ' ' + MC.selectInput, 'aria-label': label,
          value: operation?.transport || (kind === 'edit' ? 'multipart' : 'json'),
          disabled: !!props.busy, 'data-mo-transport': kind,
          onChange: e => {
            const transport = e.target.value;
            setOperationOverrides(prev => {
              const config = (hasOwn(prev, '') ? prev[''] : providerOperations) || {};
              return { ...prev, '': { ...config, [kind]: { ...config[kind], transport } } };
            });
          }
        }, h('option', { value: 'json' }, 'JSON'), h('option', { value: 'multipart' }, 'multipart/form-data')), 'transport.' + kind);
      }) : [];
      /** 某个作用域（提供商 / 某个模型）当前的操作配置。 */
      const operationConfigOf = (model) => operationsOf(model) || {};
      const jsonOutputDraftOf = (scope) => hasOwn(outputJsonDrafts, scope) ? outputJsonDrafts[scope] : undefined;
      const outputLabel = preset => {
        const label = translatedOr(t, 'form.outputPreset.' + preset, translatedOr(t, 'protocol.' + preset, preset));
        return [label, IMAGE_OUTPUT_FIELDS[preset]].filter(Boolean).join(' · ');
      };
      const protocolOutputLabel = () => {
        if (draft.adapter !== 'dashscope-wanx') return outputLabel(draft.adapter);
        // 万相按模型选择普通或多模态响应。混用时列出两种实际格式。
        const formats = new Set(draft.models.filter(id => id.trim()).map(id =>
          /\bwan2\.(?:6-t2i|7-image)\b/i.test(id) ? 'dashscope-wanx-multimodal' : draft.adapter));
        return formats.size ? [...formats].map(outputLabel).join(' / ') : outputLabel(draft.adapter);
      };
      const operationOutputSelect = (kind, model, locked) => {
        const scope = model || '';
        const current = operationConfigOf(model);
        const presets = imageCatalog.outputPresets.filter((name) => name !== 'auto');
        const value = current[kind]?.output;
        const json = jsonOutputDraftOf(scope)?.[kind]
          ?? (value && typeof value === 'object' ? JSON.stringify(value, null, 2) : undefined);
        const explicit = presets.includes(value);
        const legacy = json === undefined && !explicit && Boolean(value) && value !== 'auto';
        const protocolUnset = !draft.adapter;
        const requiresExplicitFormat = protocolUnset || (!model && isCustomProtocol(draft.adapter));
        const defaultOption = requiresExplicitFormat ? '' : 'inherit';
        const selected = protocolUnset ? defaultOption
          : json !== undefined ? 'custom-json' : legacy ? 'custom' : explicit ? value : defaultOption;
        const operationLabel = 'form.route.' + kind;
        const label = t('form.operationOutput', { operation: t(operationLabel) });
        const setFormat = (next) => {
          if (next === 'custom-json') return updateOutputJson(scope, kind, json ?? '');
          updateOutputJson(scope, kind, undefined);
          setOperationOverrides((prev) => {
            const config = { ...(hasOwn(prev, scope) ? prev[scope] : current) };
            const entry = { ...config[kind] };
            if (next === 'inherit') delete entry.output;
            else entry.output = next;
            if (Object.keys(entry).length) config[kind] = entry;
            else delete config[kind];
            return { ...prev, [scope]: config };
          });
        };
        const defaultLabel = requiresExplicitFormat ? t('form.protocolUnset')
          : model ? t('form.outputPreset.inherit') : t('form.outputPreset.protocol', { format: protocolOutputLabel() });
        const picker = h('select', {
            className: MC.input + ' ' + MC.selectInput, 'aria-label': label,
            'data-mo-image-output-preset': kind,
            title: selected === defaultOption ? defaultLabel : selected === 'custom-json' ? t('form.outputPreset.customJson')
              : legacy ? t('form.outputPreset.customLegacy') : outputLabel(selected),
            value: selected, disabled: protocolUnset || !!locked || !!props.busy,
            onChange: event => setFormat(event.target.value)
          },
            h('option', { value: defaultOption, disabled: requiresExplicitFormat }, defaultLabel),
            presets.map((preset) => h('option', { key: preset, value: preset }, outputLabel(preset))),
            h('option', { value: 'custom-json' }, t('form.outputPreset.customJson')),
            legacy ? h('option', { value: 'custom', disabled: true, 'data-mo-image-output-legacy': '' }, t('form.outputPreset.customLegacy')) : null);
        const select = providerField(label, picker, kind);
        const editor = protocolUnset || json === undefined ? null : h('label', { className: MC.field, key: kind },
          h('span', { className: MC.fieldLabel }, label + ' · JSON'),
          h('textarea', {
            className: MC.input,
            'data-mo-image-output-json': kind,
            placeholder: OPENAI_OUTPUT_EXAMPLE,
            rows: 7, maxLength: 64 * 1024, spellCheck: false, disabled: !!locked,
            value: json,
            onChange: (event) => updateOutputJson(scope, kind, event.target.value)
          }));
        return { select, editor, detecting: selected === 'detect' };
      };
      /** 这里存着用户以前手写、匹配不到预设的 output（保留原值，不静默丢弃）。 */
      const hasLegacyOutput = (model) => {
        if (!draft.adapter) return false;
        const presets = imageCatalog.outputPresets;
        return ['generate', 'edit'].some((kind) => {
          const value = operationConfigOf(model)?.[kind]?.output;
          return typeof value === 'string' && Boolean(value) && !presets.includes(value);
        });
      };
      // 提供商与模型共用同一套预设和描述符控件。描述符默认折叠在下拉项内。
      const outputPresetPanel = (model, locked) => {
        const declaration = imageCatalog.adapters.find((entry) => entry.id === draft.adapter);
        const noEditRoute = !isCustomProtocol(draft.adapter) && (
          (presetSourced && isLocalDeployment(draft) && declaration?.routes && !routesOf(draft.adapter).edit)
          || draft.protocolOptions?.edit === 'none'
        );
        const fields = ['generate', 'edit'].map((kind) => operationOutputSelect(kind, model,
          locked || (kind === 'edit' && noEditRoute && operationConfigOf(model).edit?.output === undefined)));
        return h('div', {
          className: MC.field,
          'data-mo-image-output-presets': model || 'provider',
          // 模型行是网格：面板整行铺开（见 MODEL_ROW_PANEL_STYLE），展开不会挤压上面的输入框。
          style: { ...MODEL_ROW_PANEL_STYLE, display: 'flex', flexDirection: 'column', gap: 6 }
        },
          // 两个下拉各占半宽、并排一行：它们本来就短，不占两行。
          h('div', { style: PAIRED_FIELDS_STYLE }, fields.map((field) => field.select)),
          fields.some(field => field.detecting) ? h('p', { className: MC.advancedHint, style: FLUSH_TEXT_STYLE },
            t('form.outputPreset.detectHint')) : null,
          fields.some((field) => field.editor)
            ? h('p', { className: MC.advancedHint, style: FLUSH_TEXT_STYLE }, t('form.outputPreset.jsonExample'))
            : null,
          ...fields.map((field) => field.editor),
          hasLegacyOutput(model)
            ? h('p', {
                className: MC.advancedHint,
                style: FLUSH_TEXT_STYLE,
                'data-mo-image-output-legacy-hint': ''
              }, t('form.outputPreset.customLegacyHint'))
            : null);
      };
      /**
       * 提供商这一层的返回格式：跟着协议这一组直接摆开（不再单套一层折叠区）。
       * 协议确定的提供商整块不渲染它（见 protocolSettingsFields）。
       */
      const operationEditor = () => outputPresetPanel(null, false);
      // Responses API 的顶层模型是「调度模型」，只有这个协议需要填。
      const hostModelField = !presetSourced && draft.adapter === 'openai-responses'
        ? h('div', { className: MC.field },
            h('label', { className: MC.fieldLabel }, t('form.hostModel')),
            h('input', {
              className: MC.input,
              value: draft.hostModel || 'gpt-5.2',
              placeholder: 'gpt-5.2',
              onChange: (e) => setDraft({ ...draft, hostModel: e.target.value })
            }),
            h('p', { className: MC.advancedHint, style: FLUSH_TEXT_STYLE }, t('form.hostModelHint'))
          )
        : null;
      const modelWorkflowOf = (id) => {
        const entry = draft.modelOptions[id];
        return entry && typeof entry.workflow === 'string' ? entry.workflow : '';
      };
      /** 统一改某个模型的选项：函数式更新，避免连续 setDraft 用同一份旧 draft 互相覆盖。 */
      const updateModelEntry = (id, mutate) => {
        setDraft((prev) => {
          const modelOptions = { ...prev.modelOptions };
          const entry = { ...(modelOptions[id] || {}) };
          mutate(entry);
          // 只留下真正有内容的条目：锁、字段模板、质量覆盖与尺寸一样是这个模型的家当。
          if (entry.workflow || entry.params || entry.expose || entry.size
            || entry.fields || entry.fieldsAs || entry.quality || entry.locked || entry.mapping || entry.operations || entry.mask || entry.canvasCapabilities) modelOptions[id] = entry;
          else delete modelOptions[id];
          return { ...prev, modelOptions: modelOptions };
        });
      };
      const paramsAllLocked = (id, provider = draft) => {
        const locks = lockedMapOf(provider.modelOptions[id], provider);
        return INPUT_LOCK_KEYS.every((key) => locks[key]);
      };
      /** 三条入口共用同一批规则与写入逻辑，只给当前草稿里未被改动的模型应用结果。 */
      const configureModels = async (ids, { target: targetDraft, snapshots }) => {
        const models = ruleModelIds(Array.isArray(ids) ? ids : [ids]).filter((id) => !paramsAllLocked(id, targetDraft));
        if (!models.length) return;
        const current = ruleRequest.current;
        if (current?.pending && current.scope === ruleScope && current.models === targetDraft.models) return;
        const request = { scope: ruleScope, models: targetDraft.models, pending: true };
        ruleRequest.current = request;
        const isCurrent = () => ruleRequest.current === request && ruleScopeRef.current === ruleScope
          && (latestDraft.current.models === request.models || latestDraft.current === draft);
        const feedback = { scope: ruleScope, models: request.models };
        if (!ruleProvider.baseUrl) {
          request.pending = false;
          setRuleState({ ...feedback, error: t('form.fetchNeedsBaseUrl') });
          return;
        }
        const entries = Object.create(null);
        for (const id of models) {
          const entry = snapshots && hasOwn(snapshots, id) ? snapshots[id] : null;
          if (entry && typeof entry.matched === 'boolean') entries[id] = entry;
        }
        const missing = models.filter((id) => !hasOwn(entries, id));
        try {
          if (missing.length) setRuleState({ ...feedback, loading: true });
          for (let offset = 0; offset < missing.length; offset += RULE_MODEL_BATCH_SIZE) {
            const batch = missing.slice(offset, offset + RULE_MODEL_BATCH_SIZE);
            const { response, data } = await fetchTimedJson('/api/mo-image/detect-model-rule', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ ...ruleProvider, models: batch })
            }, 20000);
            if (!isCurrent()) return;
            if (!response.ok) throw responseError(data, response.status, 'errors.detectRule', t);
            const detected = ruleEntriesOf(data);
            for (const id of batch) if (hasOwn(detected, id)) entries[id] = detected[id];
          }
          if (!isCurrent()) return;
          const merge = (currentDraft) => {
            const applicable = models.filter((id) => currentDraft.modelOptions[id] === targetDraft.modelOptions[id]);
            return mergeRuleResult(currentDraft, currentDraft.modelOptions, entries, { lock: true, models: applicable });
          };
          const previewDraft = latestDraft.current === draft ? targetDraft : latestDraft.current;
          const stats = merge(previewDraft);
          setDraft((prev) => {
            if (!isCurrent() || prev.models !== request.models || prev.auth !== ruleScope.auth || prev.key !== ruleScope.key) return prev;
            const operations = prev.operations === draft.operations ? providerOperations : prev.operations;
            if (JSON.stringify(ruleProviderOf(prev, operations)) !== ruleScope.signature) return prev;
            const result = prev === previewDraft ? stats : merge(prev);
            return result.configured ? { ...prev, modelOptions: result.modelOptions } : prev;
          });
          const notice = stats.configured
            ? t('form.bulkConfigDone', { count: stats.configured, unmatched: stats.unmatched })
            : (stats.unmatched ? t('form.bulkConfigNone') : t('form.bulkConfigSkipped'));
          setRuleState({ ...feedback, notice });
        } catch (error) {
          if (isCurrent()) setRuleState({ ...feedback, error: serverErrorText(t, error) });
        } finally {
          request.pending = false;
        }
      };
      const toggleParamsLock = (id) => updateModelEntry(id, (entry) => {
        writeLocks(entry, INPUT_LOCK_KEYS, !paramsAllLocked(id), draft);
      });
      const toggleLock = (id, key) => updateModelEntry(id, (entry) => {
        const next = !lockedMapOf(entry, draft)[key];
        writeLock(entry, key, next, draft);
      });
      /**
       * 「常规」参数表的整块锁：显示沿用 prompt 这个键，落盘把四个逻辑字段一起写。
       * 只写 prompt 的话，一键配置/自动检测仍会按负向词/模型/张数各自的锁去改它们。
       */
      const toggleCommonLock = (id) => updateModelEntry(id, (entry) => {
        const next = !lockedMapOf(entry, draft).prompt;
        for (const key of ['prompt', 'negative', 'model', 'n']) writeLock(entry, key, next, draft);
      });
      const setModelWorkflow = (id, workflow) => {
        setWorkflowAnalysis((prev) => ({ ...prev, [id]: null }));
        updateModelEntry(id, (entry) => {
          if (workflow.trim()) {
            entry.workflow = workflow;
            return;
          }
          if (entry.mapping?.quality) delete entry.quality;
          delete entry.workflow;
          delete entry.mapping;
          delete entry.params;
          delete entry.expose;
        });
      };
      const isManagedComfyRow = (row, mapping) => {
        if (!row || !row.node || !row.input) return false;
        const reserved = /^(prompt|positive_prompt|positivePrompt|negative_prompt|negativePrompt|width|height)$/i;
        return reserved.test(row.name) || reserved.test(row.input)
          || ['prompt', 'negative_prompt', 'width', 'height', 'quality', 'image'].some((role) => {
            const target = mapping?.[role];
            return target && target.node === row.node && target.input === row.input;
          });
      };

      /** 一起保存自动映射、质量档位和可选工作流参数。 */
      const applyAnalysis = (id, analysis) => updateModelEntry(id, (entry) => {
        const previousMapping = entry.mapping;
        if (analysis.mapping) {
          const image = previousMapping?.image;
          const keepImage = image && analysis.candidates?.image?.some((target) =>
            target.node === image.node && target.input === image.input);
          entry.mapping = keepImage ? { ...analysis.mapping, image } : analysis.mapping;
          if (analysis.quality) entry.quality = analysis.quality;
          else if (previousMapping?.quality) delete entry.quality;
        }
        const incoming = Array.isArray(analysis.params) ? analysis.params : [];
        const saved = Array.isArray(entry.params) ? entry.params : [];
        const merged = saved.filter((row) => !isManagedComfyRow(row, entry.mapping)
          && !isManagedComfyRow(row, previousMapping));
        for (const param of incoming) {
          if (!param || !param.node || !param.input) continue;
          if (isManagedComfyRow(param, entry.mapping)) continue;
          if (merged.some((row) => row && row.node === param.node && row.input === param.input)) continue;
          const row = { name: param.name, node: param.node, input: param.input, type: paramTypeOf(param.type, 'text') };
          if (param.role === true) row.role = true;
          merged.push(row);
        }
        if (merged.length) entry.params = merged;
        else delete entry.params;
      });

      /** 一行是不是工作流行（有节点落点）：和宿主 config-store 用同一个判据。 */
      const isWorkflowRow = (row) => Boolean(row) && (row.node !== undefined || row.input !== undefined);

      /** 提示词与负面词永远不是参数行：它们走工具自己的参数（和宿主同一个清单）。 */

      /**
       * 某个参数键是不是「暴露给对话模型」：行的 expose 或老配置的开关表，任一为真即可
       * （和宿主 workflowParamsOf 的口径一致；两者打架时以「暴露」为准）。
       */
      const exposedOf = (id, name) => {
        const entry = draft.modelOptions[id];
        const rows = Array.isArray(entry && entry.params) ? entry.params : [];
        const row = rows.find((item) => item && item.name === name);
        if (row && row.expose === true) return true;
        const map = entry && entry.expose;
        if (map && hasOwn(map, name)) return map[name] === true;
        return row ? row.expose === true : false;
      };

      /**
       * 改某个参数键的暴露开关。
       *
       * 新配置写在行上；老配置的开关表里同名的键同时清掉，否则「取消勾选」会被
       * 那份老开关表重新打开（workflowParamsOf 取两者的或）。
       */
      const setExposed = (id, name, checked) => updateModelEntry(id, (entry) => {
        const rows = Array.isArray(entry.params) ? entry.params.map((row) => ({ ...row })) : [];
        const hit = rows.find((row) => row && row.name === name);
        if (hit) hit.expose = !!checked;
        if (rows.length) entry.params = rows;
        if (entry.expose && hasOwn(entry.expose, name)) {
          const map = { ...entry.expose };
          delete map[name];
          if (Object.keys(map).length) entry.expose = map;
          else delete entry.expose;
        }
      });
      /** 把工作流交给宿主解析，结果原样留着给面板渲染。 */
      const analyzeModelWorkflow = (id) => {
        const workflow = modelWorkflowOf(id);
        if (!workflow.trim() || saving || lockedMapOf(draft.modelOptions[id], draft).prompt) return;
        setWorkflowAnalysis((prev) => ({ ...prev, [id]: null }));
        return workflows.run(id, async () => {
          const { data } = await fetchTimedJson('/api/mo-image/comfy/analyze', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ...connectionDraft(), workflow })
          }, 60000);
          if (!data.ok) throw new Error(data.error || t('form.modelMappingFailed'));
          return data;
        }, (data) => {
          setWorkflowAnalysis((prev) => ({ ...prev, [id]: { analysis: data } }));
          // mapping 和 params 必须一次写进 draft：连着两次 setDraft 会互相覆盖。
          if (data.mapping || (Array.isArray(data.params) && data.params.length)) {
            applyAnalysis(id, data);
          }
        }, (error) => setWorkflowAnalysis((prev) => ({ ...prev, [id]: { error: serverErrorText(t, error) } })));
      };
      const workflowAnalysisResult = (id) => {
        const state = workflowAnalysis[id];
        if (!state) return null;
        if (state.error) {
          return h('p', { className: MC.advancedHint, style: { gridColumn: '1 / -1', margin: 0 } },
            t('form.modelMappingFailed') + '：' + state.error);
        }
        const analysis = state.analysis || {};
        const warnings = Array.isArray(analysis.warnings) ? analysis.warnings.slice() : [];
        if (analysis.ambiguousImage && !draft.modelOptions[id]?.mapping?.image) {
          warnings.push(t('form.modelMappingAmbiguousImage'));
        }
        return h('div', { style: { gridColumn: '1 / -1', display: 'grid', gap: 8 } },
          h('p', { className: MC.advancedHint, style: FLUSH_TEXT_STYLE },
            (analysis.format === 'ui' ? t('form.modelMappingFormatUi') : t('form.modelMappingFormatApi'))
            + ' · ' + t('form.modelMappingSampler') + ' ' + (analysis.samplerId || '—')),
          ...warnings.map((line, at) => h('p', { key: 'warn' + at, className: MC.advancedHint, style: { margin: 0, opacity: 0.8 } }, line)),
          h('p', { className: MC.advancedHint, style: FLUSH_TEXT_STYLE }, t('form.modelAutoInjectHint'))
        );
      };
      // 没有自己的 ComfyUI 工作流时，先插一个能跑 SD/SDXL 的骨架，改起来比重写快。
      const modelWorkflowTemplate = () => JSON.stringify({
        '1': { class_type: 'CheckpointLoaderSimple', inputs: { ckpt_name: '{{model}}' } },
        '2': { class_type: 'CLIPTextEncode', inputs: { clip: ['1', 1], text: '{{prompt}}' } },
        '3': { class_type: 'CLIPTextEncode', inputs: { clip: ['1', 1], text: '{{negative_prompt}}' } },
        '4': { class_type: 'EmptyLatentImage', inputs: { width: '{{width}}', height: '{{height}}', batch_size: 1 } },
        '5': {
          class_type: 'KSampler',
          inputs: {
            seed: '{{seed}}', steps: 20, cfg: 7, sampler_name: 'euler', scheduler: 'normal', denoise: 1,
            model: ['1', 0], positive: ['2', 0], negative: ['3', 0], latent_image: ['4', 0]
          }
        },
        '6': { class_type: 'VAEDecode', inputs: { samples: ['5', 0], vae: ['1', 2] } },
        '7': { class_type: 'SaveImage', inputs: { filename_prefix: 'dsh-mo-image', images: ['6', 0] } }
      }, null, 2);
      /**
       * 键名右侧的锁图标：上锁 = 该值不可被修改（输入框禁用、自动填跳过）。
       * `options.stopPropagation` 给挂在 <summary> 里的锁用：点锁只解/上锁，不顺手开合折叠区。
       */
      const lockButton = (id, key, locked, labelText, options) => h(BoxLockButton, {
        className: MC.iconButton,
        locked: locked,
        tip: locked ? t('form.lockOn') : t('form.lockOff'),
        onClick: (event) => {
          if (event && typeof event.preventDefault === 'function') event.preventDefault();
          if (options && options.stopPropagation && event && typeof event.stopPropagation === 'function') {
            event.stopPropagation();
          }
          // 「常规」参数表的锁复用了 prompt 这个键：整块上锁 = 四个逻辑字段的锁一起落。
          if (key === 'prompt' && labelText) toggleCommonLock(id);
          else toggleLock(id, key);
        },
        attributes: {
          'data-lock-key': key,
          'data-locked': locked ? 'true' : 'false',
          'aria-pressed': locked ? 'true' : 'false',
          'aria-label': t('form.paramLock') + ': ' + (labelText || t(PARAM_LABELS[key]))
        }
      });
      /**
       * 参数行 label 的宽度：定值，所有行的输入框都从同一个 x 起（对齐是固定宽度换来的）。
       * 上一版按 label 内容自适应，德语/俄语的长键名会把输入框挤到看不见；这一版反过来：
       * label 只占这一格，超出的部分截断，悬停看全名。
       */
      const PARAM_LABEL_WIDTH = 88;
      /** 行 label：固定宽度 + 单行截断；flex:none 让它不参与伸缩，输入框的起点就钉死了。 */
      const PARAM_LABEL_STYLE = {
        margin: 0, flex: 'none',
        width: PARAM_LABEL_WIDTH, minWidth: PARAM_LABEL_WIDTH,
        overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap'
      };
      /**
       * 方框标题：比正文大一号并加粗 —— 正文 label 是 12px，这里 14px / 600，标题行才像标题。
       * 标题行没有输入框，不需要固定列宽；锁仍然紧跟标题（位置不变）。
       * 颜色显式取正文主色：宿主的 modelFieldLabel 是次要灰（深色主题下发虚），方框标题是这一块
       * 的名字，应该跟正文一个层次；行 label、表头、提示文字仍保留原来的灰。
       */
      const PARAM_BOX_TITLE_STYLE = {
        margin: 0, flex: '0 1 auto', minWidth: 0,
        fontSize: 14, fontWeight: 600,
        color: 'var(--dsw-alias-label-primary)',
        overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap'
      };
      /** 行 label / 方框标题：截断时悬停立刻给出全名（和问号同一套自绘气泡，不用原生 title）。 */
      const paramRowLabel = (text) => h(ParamLabel, {
        className: MC.modelFieldLabel, style: PARAM_LABEL_STYLE, text: text
      });
      const paramBoxTitle = (text) => h(ParamLabel, {
        className: MC.modelFieldLabel, style: PARAM_BOX_TITLE_STYLE, text: text
      });
      /** 参数输入：吃掉剩下的宽度；min-width 0 才允许被压窄。 */
      const PARAM_INPUT_STYLE = { flex: '1 1 auto', minWidth: 0 };
      /**
       * 一行参数：label 左、输入中间自适应、尾部控件（锁）在行尾。
       * 单输入的参数就用这一行；多输入的参数放进 paramBox，每行一个输入。
       */
      const paramLine = (labelText, control, trailing, rowKey) => h('div', {
        'data-param-row': rowKey || undefined,
        // gridColumn 只在「输入设置」那块多列网格里起作用：一行占满，不被切成两栏。
        style: PARAM_ROW_STYLE
      }, paramRowLabel(labelText), control, trailing || null);
      /**
       * 参数方框：一律横跨整行、占满面板宽度（面板本身是两列网格，不写 gridColumn 就只占半宽）。
       * 多输入的参数把锁挂在标题行；单输入参数收在一起时（「常规」）每个键自己一行带锁，
       * 标题行只留标题。
       */
      const paramBox = (id, key, locks, titleText, rows, options) => {
        const lockInHead = !(options && options.lockInHead === false);
        const lockLabel = options && options.lockLabel ? options.lockLabel : '';
        // 方框标识与锁键通常同名；「常规」整张表复用 prompt 这个键（见 toggleCommonLock）。
        const lockKey = options && options.lockKey ? options.lockKey : key;
        // 标题行上的额外操作（enum / 模型方框把行级的暴露 / 删除 / 行锁摆在这里）。
        const headExtra = options && Array.isArray(options.headExtra) ? options.headExtra : [];
        // 框内校验没过（模型参数名留空）：整框描红，提示就在框里。
        const invalid = !!(options && options.invalid);
        return h('div', {
          'data-param-box': key,
          'data-param-invalid': invalid ? 'true' : undefined,
          style: {
            gridColumn: '1 / -1', justifySelf: 'stretch',
            width: '100%', boxSizing: 'border-box',
            display: 'grid', gap: 6, minWidth: 0,
            padding: '8px 10px',
            border: '.5px solid ' + (invalid
              ? 'var(--dsw-alias-state-error-primary)'
              : 'var(--dsw-alias-border-l3)'),
            borderRadius: 'var(--dsw-radius-md, 8px)'
          }
        },
          h('div', { style: FIELD_LABEL_ROW_STYLE },
            paramBoxTitle(titleText),
            lockInHead ? lockButton(id, lockKey, !!locks[lockKey], lockLabel) : null,
            ...headExtra),
          ...rows
        );
      };
      /**
       * 「尺寸」方框：编码方式 + 参数名，锁在标题行。
       * 参数名跟着编码方式变：宽+高 是两个键名（宽 / 高），比例+分辨率 是比例字段与分辨率
       * （或档位）字段，其余是一个参数名，prompt 形态则没有键名可填。
       */
      const sizeOptionsPanel = (id, locks) => {
        const locked = !!locks.size;
        const entry = (draft.modelOptions[id] && draft.modelOptions[id].size) || {};
        const spec = sizeSpecFor(draft.id, id);
        const setSize = (patch) => updateModelEntry(id, (next) => {
          const merged = { ...(next.size || {}), ...patch };
          for (const key of Object.keys(merged)) if (!merged[key]) delete merged[key];
          if (Object.keys(merged).length) next.size = merged;
          else delete next.size;
        });
        const mode = String(entry.mode || '');
        const effective = effectiveSizeMode(mode, spec);
        const defaultControl = spec ? sizeControlOf(spec) : 'wh';
        const defaultStyle = String((spec && spec.style) || 'string');
        // 分隔符只在「一个字段写宽x高」时有意义；其余形态没有分隔符这回事。
        const showSeparator = mode === 'wh-string'
          || (!mode && defaultControl === 'wh' && defaultStyle !== 'width-height');
        const second = (entry.second && typeof entry.second === 'object') ? entry.second : {};
        const setSecond = (patch) => updateModelEntry(id, (next) => {
          const size = { ...(next.size || {}) };
          const merged = { ...(size.second || {}), ...patch };
          for (const key of Object.keys(merged)) if (!merged[key]) delete merged[key];
          if (merged.field) size.second = merged;
          else delete size.second;
          if (Object.keys(size).length) next.size = size;
          else delete next.size;
        });
        const sepValue = String(entry.separator || '');
        const sepCustomValue = sepValue && sepValue !== 'x' && sepValue !== '*' ? sepValue : '';
        const sepChoice = sepCustomValue ? '__custom' : (sepValue || 'x');
        const modes = [
          { value: '', label: t('form.sizeModeDefault') },
          { value: 'wh-string', label: t('form.sizeModeWhString') },
          { value: 'wh-fields', label: t('form.sizeModeWhFields') },
          { value: 'aspect', label: t('form.sizeModeAspect') },
          { value: 'tier', label: t('form.sizeModeTier') },
          { value: 'prompt', label: t('form.sizeModePrompt') }
        ];
        const rows = [];
        rows.push(h(TipFieldRow, {
          rowKey: 'size:mode',
          label: t('form.sizeMode'),
          labelStyle: PARAM_LABEL_STYLE,
          tip: t('form.sizeParamsHint'),
          control: 'select',
          controlClassName: MC.input + ' ' + MC.selectInput,
          controlStyle: PARAM_INPUT_STYLE,
          attributes: { 'data-param-key': 'size', 'aria-label': t('form.sizeMode') },
          disabled: locked,
          value: mode,
          onChange: (event) => setSize({ mode: String(event.target.value) }),
          options: modes.map((option) => h('option', { key: option.value, value: option.value }, option.label))
        }));
        // 宽+高 的两个键名：field 是宽、second.field 是高（留空就用 width / height）。
        // 说明（留空用默认 / 支持 a.b.c 嵌套路径）挂在输入框的即时气泡上，不用原生 title。
        const nameFieldRow = (rowKey, labelText, value, placeholder, onChange) => h(TipFieldRow, {
          rowKey: rowKey,
          label: labelText,
          labelStyle: PARAM_LABEL_STYLE,
          tip: t('form.sizeFieldHint'),
          controlClassName: MC.input,
          controlStyle: PARAM_INPUT_STYLE,
          attributes: { 'data-param-key': 'size', 'aria-label': labelText },
          disabled: locked,
          value: String(value || ''),
          placeholder: placeholder,
          onChange: onChange
        });
        if (effective === 'wh-fields') {
          rows.push(nameFieldRow('size:width', t('form.sizeFieldWidth'), entry.field || 'width', 'width',
            (event) => setSize({ field: event.target.value.trim() })));
          rows.push(nameFieldRow('size:height', t('form.sizeFieldHeight'), second.field || 'height', 'height',
            (event) => setSecond({ field: event.target.value.trim() })));
        } else if (effective === 'aspect') {
          rows.push(nameFieldRow('size:field', t('form.sizeFieldAspect'), entry.field,
            String((spec && spec.field) || '') || 'aspect_ratio',
            (event) => setSize({ field: event.target.value.trim() })));
          rows.push(h(TipSecondRow, {
            rowKey: 'size:second',
            // 这个 label 在 `from: 'tier'` 时略偏：那时发的是档位名（1K / 2K），不是分辨率。
            // 两种取值共用一个字段，label 只按「比例之外的那一格」命名，不为它再拆一个文案。
            label: t('form.sizeFieldResolution'),
            labelStyle: PARAM_LABEL_STYLE,
            tip: t('form.sizeSecondHint'),
            controlClassName: MC.input + ' ' + MC.selectInput,
            controlStyle: PARAM_INPUT_STYLE,
            attributes: { 'data-param-key': 'size', 'aria-label': t('form.sizeFieldResolution') },
            disabled: locked,
            value: String(second.field || ''),
            placeholder: 'imageSize',
            onChange: (event) => setSecond({ field: event.target.value.trim() }),
            secondary: second.field ? h('select', {
              className: MC.input + ' ' + MC.selectInput,
              style: FIXED_CONTROL_STYLE,
              'data-param-key': 'size',
              'aria-label': t('form.sizeSecond'),
              disabled: locked,
              value: second.from === 'tier' ? 'tier' : 'aspect',
              onChange: (event) => setSecond({ from: String(event.target.value) })
            }, [
              { value: 'aspect', label: t('seat.sizeAspect') },
              { value: 'tier', label: t('seat.sizeTier') }
            ].map((option) => h('option', { key: option.value, value: option.value }, option.label))) : null
          }));
        } else if (effective !== 'prompt') {
          rows.push(nameFieldRow('size:field', t('form.sizeField'), entry.field,
            String((spec && spec.field) || 'size'),
            (event) => setSize({ field: event.target.value.trim() })));
        }
        if (showSeparator) {
          rows.push(paramLine(t('form.sizeSeparator'),
            h('div', { style: { display: 'flex', gap: 8, alignItems: 'center', flex: '1 1 auto', minWidth: 0 } },
              h('select', {
                className: MC.input + ' ' + MC.selectInput,
                style: FIXED_CONTROL_STYLE,
                'data-param-key': 'size',
                disabled: locked,
                value: sepChoice,
                onChange: (event) => {
                  const next = String(event.target.value);
                  // 选「自定义」先落一个占位符，输入框才有值可改。
                  setSize({ separator: next === '__custom' ? (sepCustomValue || '|') : next });
                }
              }, [
                { value: 'x', label: 'x' },
                { value: '*', label: '*' },
                { value: '__custom', label: t('form.sizeSeparatorCustom') }
              ].map((option) => h('option', { key: option.value, value: option.value }, option.label))),
              sepChoice === '__custom' ? h('input', {
                className: MC.input + ' ' + MC.selectInput, type: 'text', maxLength: 4,
                style: PARAM_INPUT_STYLE,
                'data-param-key': 'size',
                'aria-label': t('form.sizeSeparator'),
                disabled: locked,
                value: String(entry.separator || ''),
                placeholder: '|',
                onChange: (event) => setSize({ separator: event.target.value })
              }) : null),
            null, 'size:separator'));
        }
        return paramBox(id, 'size', locks, t('form.paramSize'), rows);
      };
      /**
       * 「质量」方框：收不收 + 参数名 + 挡位表。和「尺寸」同级的一块（质量不再是「常规」里的一行）。
       *
       *   ① 勾「支持质量参数」= 这个模型收质量参数；不勾时下面的参数名与挡位表**整块不渲染**
       *      （不勾的话填什么都不会发出去，摆着只会误导）。
       *   ② 参数名 = 质量写到哪个字段，留空跟随规则；支持 a.b.c 嵌套。
       *   ③ 挡位表：挡位名（显示给用户看的）/ 值（真正发出去的）/ 是否默认（单选）/ 删除，
       *      行序就是下拉里的顺序，末尾「+ 添加挡位」。
       *
       * 参数名要**两处一起写**：quality.field 喂面板与识别路由，fields.quality 才是真正
       * 决定 body 落点的字段模板（和 mergeRuleResult 里补模板是同一个理由）。勾选时若模板
       * 还没有 quality，也顺手补一条——否则勾了照样发不出去。
       */
      const qualityOptionsPanel = (id, locks) => {
        const locked = !!locks.quality;
        const entry = draft.modelOptions[id] || {};
        const configured = Boolean(entry.quality) && typeof entry.quality === 'object' && !Array.isArray(entry.quality);
        const stored = qualityStateOf(configured ? entry.quality : {});
        // 没配过的时候摆的是宿主下发的能力（规则 + 预设算出来的那一份）：
        // 模型根本不收质量 → 复选框不勾；收 → 勾上，并把它现在的档位先列出来。
        const capability = qualitySpecFor(draft.id, id);
        const fallbackOptions = capability && Array.isArray(capability.options)
          ? capability.options
            .filter((item) => item && item.value && item.value !== 'off')
            .map((item) => ({
              label: String((item && item.label) || ''),
              value: String((item && item.value) || ''),
              default: Boolean(capability.default) && item.value === capability.default
            }))
          : [];
        const state = {
          supported: configured ? stored.supported : Boolean(capability),
          field: stored.field,
          options: stored.options.length ? stored.options : fallbackOptions
        };
        /**
         * 写回质量覆盖：一律写成新形状（supported / field / options / default），
         * 面板不编辑的键（值映射 map）原样留着。空值的行留着——用户正要在里面打字。
         */
        const writeQuality = (mutate) => updateModelEntry(id, (next) => {
          const previous = next.quality && typeof next.quality === 'object' && !Array.isArray(next.quality)
            ? next.quality
            : {};
          const nextState = qualityStateOf(previous);
          mutate(nextState, next);
          const options = nextState.options.map((item) => ({
            label: String(item.label || '').trim(),
            value: String(item.value || '').trim(),
            default: !!item.default
          }));
          // 默认档最多一个：单选是唯一的表达，多个 true 只留第一个。
          const chosen = options.find((item) => item.default);
          for (const item of options) item.default = Boolean(chosen) && item === chosen;
          const quality = { supported: nextState.supported };
          if (nextState.field) quality.field = nextState.field;
          if (options.length) quality.options = options;
          if (chosen && chosen.value) quality.default = chosen.value;
          if (previous.map && typeof previous.map === 'object' && !Array.isArray(previous.map)) {
            quality.map = { ...previous.map };
          }
          next.quality = quality;
        });
        /**
         * 改挡位表：没配过的时候先把宿主下发的那份抄进来，第一次编辑就落在它上面
         * （否则改的是一条「还没存在于配置里」的行，改动会凭空消失）。
         */
        const seedOptions = (nextState) => {
          if (!nextState.options.length) nextState.options = fallbackOptions.map((item) => ({ ...item }));
          return nextState.options;
        };
        /** 勾选 / 取消勾选；勾上时给字段模板补上 quality 这条闸门。 */
        const setSupported = (on) => writeQuality((nextState, next) => {
          nextState.supported = !!on;
          if (!on) return;
          const fields = { ...(next.fields || {}) };
          const hasQuality = fields.quality !== undefined && fields.quality !== null && fields.quality !== false;
          if (!hasQuality) fields.quality = { path: nextState.field || 'quality' };
          next.fields = fields;
        });
        /** 参数名：quality.field 与字段模板一起改，留空就删掉模板覆盖（回落到规则/预设）。 */
        const setFieldName = (text) => writeQuality((nextState, next) => {
          nextState.field = text || '';
          const fields = { ...(next.fields || {}) };
          if (!text) delete fields.quality;
          else {
            // 保留模板原来的形状（multipart / numbered 不会被手填改成扁平路径）。
            const template = fields.quality;
            const kind = fieldKindOf(template);
            const as = template && typeof template === 'object' && typeof template.as === 'string' ? template.as : '';
            fields.quality = fieldTemplateOf(kind, text, as);
          }
          if (Object.keys(fields).length) next.fields = fields;
          else delete next.fields;
        });
        const setOption = (index, patch) => writeQuality((nextState) => {
          nextState.options = seedOptions(nextState)
            .map((item, at) => (at === index ? { ...item, ...patch } : item));
        });
        const removeOption = (index) => writeQuality((nextState) => {
          nextState.options = seedOptions(nextState).filter((_item, at) => at !== index);
        });
        const addOption = () => writeQuality((nextState) => {
          const options = seedOptions(nextState);
          nextState.options = options.concat({ label: '', value: '', default: options.length === 0 });
        });
        const setDefaultOption = (index) => writeQuality((nextState) => {
          nextState.options = seedOptions(nextState).map((item, at) => ({ ...item, default: at === index }));
        });

        const rows = [];
        // ① 收不收：这是整块的总闸，永远在。
        rows.push(paramLine(t('form.qualitySupported'), h('input', {
          type: 'checkbox',
          style: CHOICE_INPUT_STYLE,
          'data-param-key': 'quality',
          'aria-label': t('form.qualitySupported'),
          disabled: locked,
          checked: state.supported,
          onChange: (event) => setSupported(!!event.target.checked)
        }), null, 'quality:supported'));
        if (state.supported) {
          // ② 参数名：留空跟随规则；嵌套路径由 config-store 与字段模板各自认。
          rows.push(h(TipFieldRow, {
            rowKey: 'quality:field',
            label: t('form.qualityField'),
            labelStyle: PARAM_LABEL_STYLE,
            tip: t('form.sizeFieldHint'),
            controlClassName: MC.input,
            controlStyle: PARAM_INPUT_STYLE,
            attributes: { 'data-param-key': 'quality.field', 'aria-label': t('form.qualityField') },
            disabled: locked,
            value: state.field,
            placeholder: 'quality',
            onChange: (event) => setFieldName(event.target.value.trim())
          }));

          // ③ 挡位表：和「常规」参数表同一套 grid（挡位名 / 值 / 是否默认 / 操作），行尾删除。
          // 表头与表体是「挡位表」的行，不是「参数行」（后者是 label + 一个控件的那种），
          // 所以用 data-param-grid 而不是 data-param-row，别去污染参数行的全局约定。
          rows.push(h('div', {
            'data-param-table': 'quality',
            role: 'region', 'aria-label': t('form.qualityOptionLabel'), tabIndex: 0,
            style: SUBTABLE_FRAME
          },
            h('div', { 'data-param-grid': 'quality:head', style: SUBTABLE_HEAD },
              commonHeadCell(t('form.qualityOptionLabel'), 'label'),
              commonHeadCell(t('form.qualityOptionValue'), 'value'),
              commonHeadCell(t('form.qualityOptionDefault'), 'default'),
              commonHeadCell(t('form.paramActions'), 'actions')
            ),
            state.options.map((option, index) => h('div', {
              key: 'option-' + index,
              'data-param-grid': 'quality:option',
              'data-param-index': String(index),
              style: subtableRow(index === 0)
            },
              h(ParamCellInput, {
                value: option.label,
                disabled: locked,
                onChange: (event) => setOption(index, { label: event.target.value }),
                className: MC.input,
                style: COMMON_PARAM_CONTROL,
                attributes: {
                  'data-param-key': 'quality.option.label',
                  'aria-label': t('form.qualityOptionLabel') + ' ' + (index + 1),
                  placeholder: t('form.qualityOptionLabel')
                }
              }),
              h(ParamCellInput, {
                value: option.value,
                disabled: locked,
                onChange: (event) => setOption(index, { value: event.target.value.trim() }),
                className: MC.input,
                style: COMMON_PARAM_CONTROL,
                attributes: {
                  'data-param-key': 'quality.option.value',
                  'aria-label': t('form.qualityOptionValue') + ' ' + (index + 1),
                  placeholder: 'low'
                }
              }),
              h('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'center', minWidth: 0 } },
                h('input', {
                  type: 'radio',
                  style: CHOICE_INPUT_STYLE,
                  name: 'quality-default-' + id,
                  'data-param-key': 'quality.option.default',
                  'aria-label': t('form.qualityOptionDefault') + ' ' + (index + 1),
                  disabled: locked,
                  checked: option.default,
                  onChange: () => setDefaultOption(index)
                })),
              h('div', { style: { display: 'flex', justifyContent: 'flex-end', minWidth: 0 } },
                h(RowDeleteButton, {
                  style: COMMON_PARAM_ACTION,
                  disabled: locked,
                  tip: t('form.qualityRemoveOption'),
                  onClick: () => removeOption(index),
                  attributes: {
                    'data-param-key': 'quality.option.remove',
                    'aria-label': t('form.qualityRemoveOption') + ' ' + (index + 1)
                  }
                }))
            ))
          ));
          rows.push(h('div', { style: ADD_ROW_STYLE },
            h('button', {
              type: 'button', className: MC.linkButton,
              'data-param-key': 'quality.option.add',
              disabled: locked,
              onClick: addOption
            }, IconPlus ? h(IconPlus, { size: 14 }) : null, t('form.qualityAddOption'))
          ));
        }
        return paramBox(id, 'quality', locks, t(PARAM_LABELS.quality), rows);
      };
      /**
       * 「常规」方框：一张离散参数表，一行一个参数（prompt / negative / n + 用户行）。
       *
       * 数据落在 modelOptions[id].params（形状见 config-store 的 sanitizeParamTable）：
       *   { role?, name, type, default, description, expose, options?, locked? }
       *
       * 呈现是一张五列表格（参数名 / 类型 / 默认值 / 描述 / 操作）：工作流的落点只留在
       * 数据里（node / input 不渲染），所有操作（暴露 / 行级锁 / 删除）在行尾。
       * 表里只装 text / number / boolean 的行——enum 行搬进各自的方框（见 enumBox），
       * 一张表混两种形状时 enum 的选项表没地方摆。locked 只挡一键配置与自动检测，
       * 手动编辑照旧。
       *
       * 内置四行与 fields 里的逻辑字段是同一件事：行名就是字段模板的 path，改名同步
       * fields[role]（保留 multipart / numbered 形状），删行就是去掉那条模板覆盖（回落到
       * 规则/预设）。用户新增的行没有 role，只存在参数表里。
       * 老配置没有 params 时按 fields 派生，没有字段模板的行不显示；提示词是固定第一行。
       * 模型行（role:model）也在数据里，但渲染在自己那个方框（见 modelBox）：固定、不可删、
       * 没有暴露开关——是否暴露由选择器是不是「自动」在运行时推导，行上不写 expose。
       */
      const COMMON_PARAM_ROLES = ['prompt', 'negative', 'model', 'n'];
      const COMMON_PARAM_TYPES = ['text', 'number', 'boolean', 'enum', 'json'];
      const PARAM_TYPE_ALIASES = {
        int: 'number', integer: 'number', float: 'number', double: 'number',
        string: 'text', str: 'text', bool: 'boolean'
      };
      const COMMON_PARAM_NAMES = { prompt: 'prompt', negative: 'negative_prompt', model: 'model', n: 'n' };
      /** 内置行的默认值 / 描述（描述是给对话模型看的，用户可改）。 */
      const commonParamSpec = (role) => {
        switch (role) {
          case 'negative': return { type: 'text', default: '', description: t('form.paramDescNegative') };
          case 'model': return { type: 'text', default: '', description: t('form.paramDescModel') };
          case 'n': return { type: 'number', default: '1', description: t('form.paramDescN') };
          default: return { type: 'text', default: '', description: t('form.paramDescPrompt') };
        }
      };
      const paramTypeOf = (value, fallback) => {
        const raw = String(value || '').trim().toLowerCase();
        // 老配置的工作流参数写的是 INT / FLOAT / STRING，读进来折成表里的四个值。
        const type = PARAM_TYPE_ALIASES[raw] || raw;
        return COMMON_PARAM_TYPES.includes(type) ? type : fallback;
      };
      /** A1111 那六行的说明：字段名 → i18n key（描述是给人看的，落在表里可改）。 */
      const A1111_PARAM_DESCRIPTIONS = {
        steps: 'param.steps.desc',
        cfg_scale: 'param.cfg.desc',
        sampler_name: 'param.sampler_name.desc',
        scheduler: 'param.scheduler.desc',
        seed: 'param.seed.desc',
        denoising_strength: 'param.denoise.desc'
      };
      /**
       * 协议预置行：宿主下发的参数清单（paramDefaults）加一行行描述。
       * A1111 的采样参数就是这样第一次出现在空表里的；老配置的开关表状态一并带过来，
       * 免得「以前勾着 steps」在表里看着像没勾。
       */
      const paramSeedRows = (id, kind) => {
        const list = imageCatalog.paramDefaults && Array.isArray(imageCatalog.paramDefaults[kind])
          ? imageCatalog.paramDefaults[kind]
          : [];
        return list.map((param) => {
          const name = String((param && param.name) || '').trim();
          const descKey = A1111_PARAM_DESCRIPTIONS[name];
          return {
            role: '',
            workflow: false,
            name: name,
            type: paramTypeOf(param && param.type, 'text'),
            default: String(param && param.default !== undefined && param.default !== null ? param.default : ''),
            description: descKey ? t(descKey) : '',
            expose: exposedOf(id, name),
            options: []
          };
        }).filter((row) => row.name);
      };
      /** 选项数组：空字符串也留着——用户刚点「添加选项」还没打字，那一行不能凭空消失。 */
      const paramOptionsOf = (value) => (Array.isArray(value)
        ? value.map((item) => String(item === undefined || item === null ? '' : item))
        : []);
      /**
       * 「常规」参数表 + 「模型」方框：一张表两种绑定，外加一个特殊行。
       *
       *   工作流行   有 `node` / `input`：指向 ComfyUI 工作流里哪个节点的哪个输入。
       *              解析工作流 / 解析参数的产物，行里带着默认值与推断出的类型。
       *   HTTP 行    `name` 是请求体路径：云端网关与 A1111 的 sdapi 字段名。
       *   内置四行  带 role（prompt / negative / model / n），行名与字段模板双向同步。
       *              其中模型行搬出了这张表，单独一个「模型」方框（见 modelBox）：
       *              每个请求都要带模型名，它不该和可增删的普通行摆在一起。
       *
       * 判据只有形状（有没有节点落点），和宿主 config-store 的 sanitizeParams 一致。
       * workflow 协议（ComfyUI / A1111）没有字段模板，不给内置四行——它们的参数
       * 全是「请求体字段」或「工作流落点」，多出来的 role 行只会写进去占位。
       *
       * @param {{roles?:boolean, workflow?:boolean, seed?:string, allowAdd?:boolean}} [options]
       */
      const paramFieldsPanel = (id, locks, options) => {
        const settings = options || {};
        const hasRoles = settings.roles !== false;
        const entry = draft.modelOptions[id] || {};
        const fieldEntry = entry.fields && typeof entry.fields === 'object' ? entry.fields : {};
        const stored = Array.isArray(entry.params)
          ? entry.params.filter((row) => row && typeof row === 'object' && !Array.isArray(row)
            && (!settings.workflow || !isManagedComfyRow(row, entry.mapping)))
          : [];
        const savedByRole = new Map();
        for (const row of stored) {
          const role = COMMON_PARAM_ROLES.includes(String(row.role || '')) ? String(row.role) : '';
          if (role && !savedByRole.has(role)) savedByRole.set(role, row);
        }
        // 行数据：内置四行以字段模板为准（params 是兼容老配置的种子），其余行全看 params。
        const rows = [];
        if (hasRoles) {
          for (const role of COMMON_PARAM_ROLES) {
            const spec = commonParamSpec(role);
            const saved = savedByRole.get(role) || null;
            const savedName = saved && typeof saved.name === 'string' ? saved.name : null;
            const fieldName = fieldPathOf(fieldEntry[role]);
            // 提示词与模型是固定行，永远在（模型默认参数名 model）；用户清空的名字保持空，
            // 留给模型框标红提示，别自己弹回默认值。
            const fallback = role === 'prompt'
              ? COMMON_PARAM_NAMES.prompt
              : (role === 'model' ? COMMON_PARAM_NAMES.model : '');
            const name = fieldName
              || (savedName !== null ? savedName.trim() : fallback);
            // 没有字段模板、也没存过这一行 → 不显示；固定行例外。
            if (!name && role !== 'prompt' && role !== 'model') continue;
            const built = {
              role,
              name,
              type: role === 'prompt' ? 'text' : paramTypeOf(saved && saved.type, spec.type),
              default: role === 'prompt' ? '' : (saved && typeof saved.default === 'string' ? saved.default : spec.default),
              description: saved && typeof saved.description === 'string' ? saved.description : spec.description,
              options: paramOptionsOf(saved && saved.options),
              locked: Boolean(saved && saved.locked === true)
            };
            // 模型行没有「暴露」这回事：它由选择器（是不是自动）在运行时推导，
            // 框里没有控件、行上不写 expose，老配置里存过的值也不读。
            if (role !== 'model') {
              built.expose = role === 'prompt' ? true : Boolean(saved && saved.expose === true);
            }
            rows.push(built);
          }
        }
        for (const row of stored) {
          if (COMMON_PARAM_ROLES.includes(String(row.role || ''))) continue;
          rows.push({
            role: '',
            // 工作流行的 role: true 是解析器留下的标记（宽高/种子/模型这类角色参数），
            // 面板不显示它，但写回去时要带着，免得一次保存把它抹掉。
            keepRole: row.role === true,
            workflow: isWorkflowRow(row),
            node: typeof row.node === 'string' ? row.node : '',
            input: typeof row.input === 'string' ? row.input : '',
            name: typeof row.name === 'string' ? row.name : '',
            type: paramTypeOf(row.type, 'text'),
            default: typeof row.default === 'string' ? row.default : '',
            description: typeof row.description === 'string' ? row.description : '',
            expose: exposedOf(id, String(row.name || '')) || row.expose === true,
            options: paramOptionsOf(row.options),
            locked: row.locked === true
          });
        }
        // 协议预置行：A1111 第一次展开时把默认采样参数摆出来（存不存由用户保存时决定）。
        if (!rows.length && settings.seed) rows.push(...paramSeedRows(id, settings.seed));
        const locked = !!locks.prompt;
        /** 行 → params：空名字的行也留着（用户正在输入，保存时由 config-store 丢掉）。 */
        const applyRows = (next, nextRows) => {
          const out = [];
          for (const row of nextRows) {
            const row2 = {
              name: String(row.name || '').trim(),
              type: COMMON_PARAM_TYPES.includes(row.type) ? row.type : 'text',
              default: String(row.default === undefined || row.default === null ? '' : row.default),
              description: String(row.description || '')
            };
            // 提示词固定暴露；模型行不写 expose——它在运行时按「选择器是不是自动」推导，
            // 写了也没人读，只会变成假数据。
            if (row.role !== 'model') row2.expose = row.role === 'prompt' ? true : !!row.expose;
            if (row.workflow) {
              // 工作流行必须带着落点落盘；落点丢了这个参数就写不进工作流。
              row2.node = String(row.node || '').trim();
              row2.input = String(row.input || '').trim();
              if (!row2.name) row2.name = row2.input;
              if (row.keepRole === true) row2.role = true;
            } else if (row.role) {
              row2.role = row.role;
              // 提示词行固定：类型 text、默认值空、暴露。
              if (row.role === 'prompt') { row2.type = 'text'; row2.default = ''; }
            }
            // 行级锁只存 true（不写 = 未锁），和 config-store 的 sanitize 一致。
            if (row.locked === true) row2.locked = true;
            if (Array.isArray(row.options) && row.options.length) row2.options = row.options.slice();
            out.push(row2);
          }
          if (out.length) next.params = out;
          else delete next.params;
        };
        /** 写整张表；内置行改名 / 删行时顺带改字段模板（清空 = 删掉覆盖）。 */
        const commitRows = (nextRows, fieldEdit) => updateModelEntry(id, (next) => {
          applyRows(next, nextRows);
          if (!fieldEdit || !fieldEdit.role) return;
          const fields = { ...(next.fields || {}) };
          const name = String(fieldEdit.name || '').trim();
          if (!name) delete fields[fieldEdit.role];
          else {
            const previous = fields[fieldEdit.role];
            const kind = fieldKindOf(previous);
            const asValue = previous && typeof previous === 'object' && typeof previous.as === 'string'
              ? previous.as
              : pendingFieldAsOf(next, fieldEdit.role);
            fields[fieldEdit.role] = fieldTemplateOf(kind, name, asValue);
          }
          if (Object.keys(fields).length) next.fields = fields;
          else delete next.fields;
        });
        const patchRow = (index, patch, fieldEdit) => {
          const nextRows = rows.map((row, at) => (at === index ? { ...row, ...patch } : { ...row }));
          commitRows(nextRows, fieldEdit);
        };
        const setExpose = (index, checked) => {
          patchRow(index, { expose: checked });
          // 老配置的 expose 开关表里同名的键一起清掉，否则取消勾选会被它重新打开。
          setExposed(id, rows[index].name, checked);
        };
        const onChange = (index, field) => (event) => {
          const value = String((event && event.target && event.target.value) || '');
          // 内置行改名要同步字段模板；清空名字 = 去掉覆盖。
          const fieldEdit = field === 'name' && rows[index].role
            ? { role: rows[index].role, name: value }
            : null;
          patchRow(index, { [field]: value }, fieldEdit);
        };
        const onType = (index) => (event) => patchRow(index, {
          type: String((event && event.target && event.target.value) || 'text')
        });
        /** enum 选项：一格改一位；选项名就是发出去的值（options 仍是字符串数组）。 */
        const setOptionText = (index, at) => (event) => {
          const options = rows[index].options.slice();
          options[at] = String((event && event.target && event.target.value) || '');
          patchRow(index, { options });
        };
        const addOption = (index) => () => patchRow(index, { options: rows[index].options.concat('') });
        const removeOptionAt = (index, at) => () => {
          const options = rows[index].options.filter((_value, position) => position !== at);
          const patch = { options };
          // 默认值不能指向已经不存在的选项：删掉默认那条就清空，退回「没有默认」。
          if (rows[index].default && !options.includes(rows[index].default)) patch.default = '';
          patchRow(index, patch);
        };
        const setDefaultOptionAt = (index, at) => () => patchRow(index, { default: rows[index].options[at] || '' });
        /** 行级锁：只挡一键配置/自动检测，手动编辑照旧。 */
        const toggleRowLock = (index) => () => patchRow(index, { locked: rows[index].locked !== true });
        const removeRow = (index) => () => {
          const row = rows[index];
          // 提示词与模型是固定行：没有删除按钮，这里再兜一道（调用方不该拿到它们的行号）。
          if (!row || row.role === 'prompt' || row.role === 'model') return;
          commitRows(rows.filter((_item, at) => at !== index),
            row.role ? { role: row.role, name: '' } : null);
        };
        /**
         * 删除按钮的二次确认：第一次只把按钮换成「确认删除？」，3 秒内再点才真删；
         * 换到别的行或超时都自动复原。状态只在这一屏，不落盘。
         */
        const requestRemove = (index) => () => confirmParamRemove(id + '::' + index, removeRow(index));
        const addRow = () => commitRows(rows.concat({
          role: '', workflow: false, name: '', type: 'text', default: '', description: '',
          expose: false, options: [], locked: false
        }));

        const tableRows = [];
        const enumRows = [];
        let modelRow = null;
        for (const [index, row] of rows.entries()) {
          const key = row.role || 'params:row:' + index;
          const fixed = row.role === 'prompt';
          const confirming = pendingParamRemove === id + '::' + index;
          // 模型行不在这张表里：它有自己的方框（参数名 / 暴露 / 行级锁，不可删）。
          if (row.role === 'model') {
            modelRow = { index, row };
            continue;
          }
          // enum 行不在这张表里：每个 enum 参数一个方框（见下面的 enumRows）。
          if (row.type === 'enum') {
            enumRows.push({ index, row });
            continue;
          }

          // ① 参数名：一格一个输入框（工作流的落点只留在数据里，不再渲染第二行小字）。
          const nameCell = h('div', {
            'data-param-cell': 'name',
            style: COMMON_PARAM_CELL
          },
            h(ParamCellInput, {
              value: row.name,
              disabled: locked,
              onChange: onChange(index, 'name'),
              className: MC.input,
              style: COMMON_PARAM_CONTROL,
              attributes: {
                'data-param-key': key,
                'data-param-field': 'name',
                'aria-label': t('form.paramName') + ' ' + (index + 1),
                'aria-description': row.workflow ? t('form.paramNameHintWorkflow') : t('form.paramNameHint'),
                placeholder: row.role ? COMMON_PARAM_NAMES[row.role] : (row.workflow ? row.input : 'seed')
              }
            })
          );

          // ② 类型。
          const typeCell = h('div', { 'data-param-cell': 'type', style: COMMON_PARAM_CELL },
            h(ParamCellSelect, {
              value: row.type,
              disabled: locked || fixed,
              onChange: onType(index),
              className: MC.input + ' ' + MC.selectInput,
              style: Object.assign({}, COMMON_PARAM_CONTROL, { paddingRight: 18 }),
              attributes: {
                'data-param-key': key + '.type',
                'data-param-field': 'type',
                'aria-label': t('form.paramType') + ' ' + (index + 1)
              },
              children: COMMON_PARAM_TYPES.filter((type) => type !== 'json' || (!row.workflow && !row.role))
                .map((type) => h('option', { key: type, value: type }, type))
            })
          );

          // ③ 默认值。
          const defaultCell = h('div', { 'data-param-cell': 'default', style: COMMON_PARAM_CELL },
            h(ParamCellInput, {
              value: row.default,
              disabled: locked || fixed,
              onChange: onChange(index, 'default'),
              className: MC.input,
              style: COMMON_PARAM_CONTROL,
              attributes: {
                'data-param-key': key + '.default',
                'data-param-field': 'default',
                'aria-label': t('form.paramDefault') + ' ' + (index + 1),
                placeholder: '—'
              }
            })
          );

          // ④ 描述：给对话模型看的说明（enum 的选项不在这里，见 enum 方框）。
          const descriptionCell = h('div', { 'data-param-cell': 'description', style: COMMON_PARAM_CELL },
            h(ParamCellInput, {
              value: row.description,
              disabled: locked,
              onChange: onChange(index, 'description'),
              className: MC.input,
              style: COMMON_PARAM_CONTROL,
              attributes: {
                'data-param-key': key + '.description',
                'data-param-field': 'description',
                'aria-label': t('form.paramDescription') + ' ' + (index + 1),
                'aria-description': t('form.paramDescriptionHint')
              }
            })
          );

          // ⑤ 操作：暴露 / 行级锁 / 删除（第 1 次点击只换成警告图标，不换文字）。
          const exposeButton = h(ParamActionButton, {
            className: MC.iconButton,
            style: Object.assign({}, COMMON_PARAM_ACTION, { opacity: row.expose ? 1 : 0.35 }),
            disabled: locked || fixed,
            tip: t('form.paramExposeHint'),
            onClick: () => setExpose(index, !row.expose),
            attributes: {
              'data-param-key': key + '.expose',
              'data-param-field': 'expose',
              'aria-pressed': row.expose ? 'true' : 'false',
              'aria-label': t('form.paramExpose') + ' ' + (index + 1)
            }
          }, h(ParamActionGlyph, { name: row.expose ? 'eye' : 'eye-off' }));
          const lockRowButton = h(ParamActionButton, {
            className: MC.iconButton,
            style: COMMON_PARAM_ACTION,
            disabled: locked,
            tip: row.locked ? t('form.lockOn') : t('form.paramRowLockHint'),
            onClick: toggleRowLock(index),
            attributes: {
              'data-param-key': key + '.lock',
              'data-param-field': 'lock',
              'aria-pressed': row.locked ? 'true' : 'false',
              'aria-label': t('form.paramLock') + ' ' + (index + 1)
            }
          }, h(ParamActionGlyph, { name: row.locked ? 'lock' : 'unlock' }));
          const removeButton = h(RowDeleteButton, {
            style: COMMON_PARAM_ACTION,
            disabled: locked,
            confirming: confirming,
            tip: confirming ? t('form.paramConfirmRemove') : t('form.paramRemove'),
            onClick: requestRemove(index),
            attributes: {
              'data-param-key': key + '.remove',
              'data-param-field': 'remove',
              'aria-label': (confirming ? t('form.paramConfirmRemove') : t('form.paramRemove')) + ' ' + (index + 1)
            }
          });
          const actionsCell = h('div', {
            'data-param-cell': 'actions',
            style: {
              display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 2,
              minWidth: 0, overflow: 'hidden', whiteSpace: 'nowrap'
            }
          },
            exposeButton,
            lockRowButton,
            fixed ? h('span', { key: 'remove', style: { flex: 'none', width: 24, height: 24 } }) : removeButton
          );

          tableRows.push(h('div', {
            key: 'param-' + index,
            'data-param-grid': 'params:row',
            'data-param-role': row.role || undefined,
            'data-param-bind': row.workflow ? 'workflow' : 'http',
            'data-param-index': String(index),
            style: Object.assign({}, COMMON_PARAM_GRID, {
              minHeight: COMMON_PARAM_ROW_HEIGHT,
              padding: '0 8px',
              borderTop: index === 0 ? undefined : '.5px solid var(--dsw-alias-border-l3)'
            })
          }, nameCell, typeCell, defaultCell, descriptionCell, actionsCell));
        }
        /**
         * enum 参数一个方框（和「质量」方框同构）：标题是参数名，框内是参数名 / 描述两条线，
         * 加一张「选项名 / 值 / 是否默认」的选项表（和参数表同一套 grid），末尾「+ 添加选项」。
         *
         * 数据仍是 params 里的一行（`type:'enum'` + `options` 字符串数组）：选项名就是发出去
         * 的值，所以「值」列显示的是同一份字符串（只读，截断规则与参数表一致）；「是否默认」
         * 直接落在行上的 `default`（默认值命中哪一项就勾哪一项）。
         *
         * 行级的暴露 / 行锁 / 删除跟着搬进标题行：enum 行已经不在这张表里了，留在这里
         * 才不会丢掉「能不能给对话模型用」和「这一行删不删得掉」。
         */
        const enumBox = (index, row) => {
          const key = row.role || 'params:row:' + index;
          const boxKey = 'enum:' + index;
          const title = String(row.name || '').trim()
            || (row.role && PARAM_LABELS[row.role] ? t(PARAM_LABELS[row.role]) : '')
            || t('form.paramOptions');
          const confirming = pendingParamRemove === id + '::' + index;
          const defaultAt = row.options.indexOf(row.default);
          const headExtra = [
            h(ParamActionButton, {
              key: 'expose',
              className: MC.iconButton,
              style: Object.assign({}, COMMON_PARAM_ACTION, { opacity: row.expose ? 1 : 0.35 }),
              disabled: locked,
              tip: t('form.paramExposeHint'),
              onClick: () => setExpose(index, !row.expose),
              attributes: {
                'data-param-key': boxKey + '.expose',
                'data-param-field': 'expose',
                'aria-pressed': row.expose ? 'true' : 'false',
                'aria-label': t('form.paramExpose') + ': ' + title
              }
            }, h(ParamActionGlyph, { name: row.expose ? 'eye' : 'eye-off' })),
            h(RowDeleteButton, {
              key: 'remove',
              style: COMMON_PARAM_ACTION,
              disabled: locked,
              confirming: confirming,
              tip: confirming ? t('form.paramConfirmRemove') : t('form.paramRemove'),
              onClick: requestRemove(index),
              attributes: {
                'data-param-key': boxKey + '.remove',
                'data-param-field': 'remove',
                'aria-label': (confirming ? t('form.paramConfirmRemove') : t('form.paramRemove')) + ': ' + title
              }
            }),
            // 行级锁：只挡一键配置与自动检测，手动编辑照旧（和参数行上的锁同一套语义）。
            h(BoxLockButton, {
              key: 'lock',
              className: MC.iconButton,
              locked: row.locked,
              disabled: locked,
              tip: row.locked ? t('form.lockOn') : t('form.lockOff'),
              onClick: (event) => {
                if (event && typeof event.preventDefault === 'function') event.preventDefault();
                toggleRowLock(index)();
              },
              attributes: {
                'data-lock-key': boxKey,
                'data-locked': row.locked ? 'true' : 'false',
                'aria-pressed': row.locked ? 'true' : 'false',
                'aria-label': t('form.paramLock') + ': ' + title
              }
            })
          ];
          const nameLine = paramLine(t('form.paramName'), h('input', {
            className: MC.input, type: 'text', spellCheck: false,
            style: PARAM_INPUT_STYLE,
            'data-param-key': key,
            'data-param-field': 'name',
            'aria-label': t('form.paramName') + ': ' + title,
            'aria-description': row.workflow ? t('form.paramNameHintWorkflow') : t('form.paramNameHint'),
            disabled: locked,
            value: row.name,
            placeholder: row.role ? COMMON_PARAM_NAMES[row.role] : (row.workflow ? row.input : 'seed'),
            onChange: onChange(index, 'name')
          }), null, boxKey + ':name');
          const descriptionLine = paramLine(t('form.paramDescription'), h('input', {
            className: MC.input, type: 'text', spellCheck: false,
            style: PARAM_INPUT_STYLE,
            'data-param-key': key + '.description',
            'data-param-field': 'description',
            'aria-label': t('form.paramDescription') + ': ' + title,
            'aria-description': t('form.paramDescriptionHint'),
            disabled: locked,
            value: row.description,
            onChange: onChange(index, 'description')
          }), null, boxKey + ':description');
          const optionRows = row.options.map((option, at) => h('div', {
            key: 'option-' + at,
            'data-param-grid': boxKey + ':option',
            'data-param-index': String(at),
            style: subtableRow(at === 0)
          },
            h(ParamCellInput, {
              value: option,
              disabled: locked,
              onChange: setOptionText(index, at),
              className: MC.input,
              style: COMMON_PARAM_CONTROL,
              attributes: {
                'data-param-key': boxKey + '.option.label',
                'aria-label': t('form.paramOptionLabel') + ' ' + (at + 1),
                placeholder: t('form.paramOptionLabel')
              }
            }),
            h(ParamLabel, {
              style: SUBTABLE_VALUE,
              text: option,
              extra: {
                'data-param-key': boxKey + '.option.value',
                'data-param-cell': 'value',
                'aria-label': t('form.paramOptionValue') + ' ' + (at + 1)
              }
            }),
            h('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'center', minWidth: 0 } },
              h('input', {
                type: 'radio',
                style: CHOICE_INPUT_STYLE,
                name: 'enum-default-' + id + '-' + index,
                'data-param-key': boxKey + '.option.default',
                'aria-label': t('form.paramOptionDefault') + ' ' + (at + 1),
                disabled: locked,
                checked: defaultAt === at,
                onChange: setDefaultOptionAt(index, at)
              })),
            h('div', { style: { display: 'flex', justifyContent: 'flex-end', minWidth: 0 } },
              h(RowDeleteButton, {
                style: COMMON_PARAM_ACTION,
                disabled: locked,
                tip: t('form.paramRemoveOption'),
                onClick: removeOptionAt(index, at),
                attributes: {
                  'data-param-key': boxKey + '.option.remove',
                  'aria-label': t('form.paramRemoveOption') + ' ' + (at + 1)
                }
              }))
          ));
          return paramBox(id, boxKey, locks, title, [
            nameLine,
            descriptionLine,
            h('div', {
              'data-param-table': 'enum',
              role: 'region', 'aria-label': title, tabIndex: 0,
              style: SUBTABLE_FRAME
            },
              h('div', { 'data-param-grid': boxKey + ':head', style: SUBTABLE_HEAD },
                commonHeadCell(t('form.paramOptionLabel'), 'label'),
                commonHeadCell(t('form.paramOptionValue'), 'value'),
                commonHeadCell(t('form.paramOptionDefault'), 'default'),
                commonHeadCell(t('form.paramActions'), 'actions')
              ),
              ...optionRows
            ),
            h('div', { style: ADD_ROW_STYLE },
              h('button', {
                type: 'button', className: MC.linkButton,
                'data-param-key': boxKey + '.option.add',
                disabled: locked,
                onClick: addOption(index)
              }, IconPlus ? h(IconPlus, { size: 14 }) : null, t('form.paramAddOption'))
            )
          ], { lockInHead: false, headExtra });
        };
        /** 参数名为空时输入框用的红边框（只标红，不拦保存）。 */
        const INVALID_INPUT_STYLE = {
          borderColor: 'var(--dsw-alias-state-error-primary)',
          boxShadow: '0 0 0 1px var(--dsw-alias-state-error-primary)'
        };
        /** 框内提示文字：和「输入设置」里那些说明同一档字号，颜色换成错误色。 */
        const INVALID_HINT_STYLE = {
          gridColumn: '1 / -1', margin: 0, fontSize: 12, lineHeight: '16px',
          color: 'var(--dsw-alias-state-error-primary)'
        };
        /**
         * 「模型」方框：「常规」表里唯一的特殊行，搬出来单独一个框（和 enum 方框同构）。
         *
         * 框里只有两样东西：参数名输入、行级锁（🔒）；**没有删除按钮**——每个请求都要带
         * 模型名，删掉这一行只会让请求悄悄少一个字段。**也没有暴露开关**：模型是特殊值，
         * 是否暴露只由「选择器是不是停在自动」推导（宿主 config-store 的 modelRowExposed），
         * 用户不需要也不应该手动设，行上也不落 expose。
         *
         * 参数名是这一行唯一的必填项（默认值可以是空——「自动」时模型名由对话模型填）：
         * 留空只把该行标红并在框里给一句提示，保存照常放行。
         */
        const modelBox = (index, row) => {
          const boxKey = 'model';
          const title = t('form.paramModel');
          const blank = !String(row.name || '').trim();
          // 行级锁：只挡一键配置与自动检测，手动编辑照旧（和 enum 方框同一套语义）。
          const lockButton = h(BoxLockButton, {
            key: 'lock',
            className: MC.iconButton,
            locked: row.locked,
            disabled: locked,
            tip: row.locked ? t('form.lockOn') : t('form.lockOff'),
            onClick: (event) => {
              if (event && typeof event.preventDefault === 'function') event.preventDefault();
              toggleRowLock(index)();
            },
            attributes: {
              'data-lock-key': boxKey,
              'data-param-key': 'model.lock',
              'data-param-field': 'lock',
              'data-locked': row.locked ? 'true' : 'false',
              'aria-pressed': row.locked ? 'true' : 'false',
              'aria-label': t('form.paramLock') + ': ' + title
            }
          });
          const nameLine = paramLine(t('form.paramName'), h('input', {
            className: MC.input, type: 'text', spellCheck: false,
            style: blank ? Object.assign({}, PARAM_INPUT_STYLE, INVALID_INPUT_STYLE) : PARAM_INPUT_STYLE,
            'data-param-key': boxKey,
            'data-param-field': 'name',
            'aria-label': t('form.paramName') + ': ' + title,
            'aria-description': t('form.paramNameHint'),
            'aria-invalid': blank ? 'true' : undefined,
            disabled: locked,
            value: row.name,
            placeholder: COMMON_PARAM_NAMES.model,
            onChange: onChange(index, 'name')
          }), null, boxKey + ':name');
          // 必填只针对参数名：值为空是合法的（「自动」时由对话模型填）。只提示，不拦保存。
          const blankHint = blank ? h('p', {
            'data-param-hint': boxKey,
            role: 'alert',
            style: INVALID_HINT_STYLE
          }, t('form.paramNameRequired')) : null;
          return paramBox(id, boxKey, locks, title, [nameLine, blankHint], {
            lockInHead: false,
            headExtra: [lockButton],
            invalid: blank
          });
        };
        /**
         * 「自定义工作流」：搬进「常规」方框，作为参数表前面的第一块。
         * textarea 高度减半（4 行 / 80px）——粘 JSON 够用，又不把参数表挤出屏幕。
         * label 行右侧是「插入示例模板」；「留空则自动选内置工作流」这句并进 placeholder，
         * 不再单独占一行。
         */
        const workflowLocked = presetSourced && locked;
        const workflowEditor = settings.workflow ? [
          h('div', {
            'data-param-workflow': 'label',
            'data-mo-image-wrap-row': '',
            style: { display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, width: '100%' }
          },
            h('span', {
              className: MC.modelFieldLabel,
              title: t('form.modelWorkflow'),
              style: {
                margin: 0, minWidth: 0, flex: '0 1 auto',
                overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap'
              }
            }, t('form.modelWorkflow')),
            h('button', {
              // 无边框小字按钮：它只是「给你一份能跑的样例」，不是这里的主操作。
              type: 'button', className: MC.linkButton,
              'data-param-workflow-action': 'sample', disabled: workflowLocked,
              style: { marginLeft: 'auto', flex: 'none', whiteSpace: 'nowrap' },
              onClick: () => setModelWorkflow(id, modelWorkflowTemplate())
            }, t('form.modelWorkflowSample'))
          ),
          h('textarea', {
            'data-param-workflow': 'input',
            className: MC.input,
            rows: 4,
            spellCheck: false,
            'aria-label': t('form.modelWorkflow'),
            disabled: workflowLocked,
            style: {
              fontFamily: 'var(--ds-font-family-code, ui-monospace, monospace)',
              fontSize: 13,
              minHeight: 80,
              resize: 'vertical'
            },
            value: modelWorkflowOf(id),
            placeholder: t('form.modelWorkflowPlaceholder'),
            onChange: (event) => setModelWorkflow(id, event.target.value)
          }),
          h('div', {
            'data-param-workflow': 'actions',
            className: MC.rowActions,
            style: { gridColumn: '1 / -1', justifyContent: 'flex-start' }
          },
            modelWorkflowOf(id) ? h('button', {
              // 有边框按钮（与「添加模型」同一套）：这是工作流那边的主操作。
              type: 'button', className: MC.addModelButton,
              disabled: workflowLocked || workflows.loading(id),
              onClick: () => analyzeModelWorkflow(id)
            }, workflows.loading(id)
              ? t('form.modelMappingParsing')
              : t('form.modelMappingParse')) : null
          ),
          workflowAnalysisResult(id),
          h('p', { className: MC.advancedHint, style: FLUSH_TEXT_STYLE },
            t('form.paramWorkflowTableHint'))
        ] : [];
        // 空表不只留一个表头：ComfyUI / A1111 各给一句下一步该做什么。
        const emptyHint = tableRows.length === 0 ? h('div', {
          'data-param-empty': settings.workflow ? 'workflow' : 'generic',
          style: {
            padding: '12px 8px', fontSize: 12, lineHeight: '18px',
            color: 'var(--dsw-alias-label-tertiary)', textAlign: 'left'
          }
        }, settings.workflow ? t('form.paramsEmptyWorkflow') : t('form.paramsEmpty')) : null;
        const commonTable = paramBox(id, 'common', locks, t('form.paramsCommon'), [
          ...workflowEditor,
          h('div', {
            'data-param-table': 'common',
            role: 'region', 'aria-label': t('form.paramsCommon'), tabIndex: 0,
            style: SUBTABLE_FRAME
          },
            h('div', {
              'data-param-grid': 'params:head',
              style: COMMON_PARAM_HEAD
            },
              commonHeadCell(t('form.paramName'), 'name'),
              commonHeadCell(t('form.paramType'), 'type'),
              commonHeadCell(t('form.paramDefault'), 'default'),
              commonHeadCell(t('form.paramDescription'), 'description'),
              commonHeadCell(t('form.paramActions'), 'actions')
            ),
            emptyHint,
            ...tableRows
          ),
          settings.allowAdd === false ? null : h('div', { style: ADD_ROW_STYLE },
            h('button', {
              type: 'button', className: MC.linkButton,
              'data-param-key': 'params:add',
              disabled: locked,
              onClick: addRow
            }, IconPlus ? h(IconPlus, { size: 14 }) : null, t('form.paramAdd'))
          )
        ], { lockLabel: t('form.paramsCommon'), lockKey: 'prompt' });
        // 方框顺序：常规 → 模型 → 各 enum 方框（按表里的顺序）→ 调用方接的尺寸 / 质量 / 参考图。
        return h(React.Fragment, null,
          commonTable,
          modelRow ? modelBox(modelRow.index, modelRow.row) : null,
          ...enumRows.map((item) => enumBox(item.index, item.row)));
      };
      /**
       * 「参考图」方框：收不收 + 字段名 + 传法 + 多图策略。
       *
       *   ① 勾「支持参考图」= 这个模型收参考图。不勾时框内其余行**整块不渲染**，
       *      字段模板写 `image: null`（显式不发：合并时后面两层不许盖掉，写 body 时跳过）。
       *   ② 勾上时若三层都没有模板（既没覆盖、宿主也没声明）就补一条
       *      `{ path: 'image', as: 'dataUrl' }`——否则勾了照样发不出去。宿主声明了模板时
       *      不写覆盖：继承比复制一份更稳（预设升级后还能跟着变，取消勾选也回得去）。
       *   ③ 字段名 / 传法：沿用「先选传法、后填字段名」的那套（fieldsAs 暂存），
       *      清空字段名就删掉覆盖。
       *   ④ 多图策略：模板形状的另一种呈现，不额外存一个字段——single 是 { path }、
       *      array 是 { path: 'image[]' }、numbered 是 { numbered }。multipart 端点
       *      保留 multipart 挂法（只换字段名），换成 JSON 路径会让表单端点静默丢图。
       */
      const specialInputs = (id, ...items) => h('details', {
        className: MC.customized, 'data-mo-special-inputs': id, style: MODEL_ROW_SECTION_STYLE
      }, settingsSummary(t('form.specialInputs')),
        h('div', { className: MC.customizedBody, style: { display: 'grid', gap: 8, gridTemplateColumns: 'minmax(0, 1fr)' } }, ...items));

      function maskSelect(t, { label, value, choices, disabled, onChange }) {
        return paramLine(t(label), h('select', { className: MC.input + ' ' + MC.selectInput, style: PARAM_INPUT_STYLE,
          'aria-label': t(label), value, disabled, onChange: (event) => onChange(event.target.value) },
          Object.entries(choices).map(([key, label]) => h('option', { key, value: key }, t(label)))));
      }

      const editorSettingsFor = id => {
        const entry = draft.modelOptions[id] || {};
        const protocol = draft.adapter || draft.protocol;
        const saved = normalizeCanvasCapabilities('image', entry.canvasCapabilities);
        const manual = saved?.mode === 'manual';
        const match = matchCanvasCapabilities('image', id, draft.names?.[id], protocol, draft.baseUrl);
        const legacy = !saved && entry.mask?.enabled;
        const reported = imageCatalog.capabilities.find(group => group.providerId === draft.id)
          ?.models?.find(item => item.model === id)?.editor;
        const values = manual ? saved : {
          ...match, ...(legacy && { mask: true, outpaint: true }),
          images: reported?.maxRefs ?? (match?.images || (protocol === 'comfyui' ? 2 : canvasMaxValues.image.images))
        };
        const edit = patch => updateModelEntry(id, next => {
          next.canvasCapabilities = normalizeCanvasCapabilities('image', { ...values, ...patch, mode: 'manual' });
        });
        return { manual, values, edit };
      };
      const supportToggle = (label, attributes) => h('label', {
        style: { ...FIELD_LABEL_ROW_STYLE, marginInlineStart: 'auto', fontSize: 12 }
      }, h('input', { type: 'checkbox', style: CHOICE_INPUT_STYLE, 'aria-label': label, ...attributes }), t('canvas.support'));
      const maskOptions = (id, locks, canvas) => {
        const protocol = draft.adapter || draft.protocol;
        const mapped = ['custom', 'openai-images'].includes(protocol);
        if (!mapped && !['comfyui', 'a1111', 'ideogram'].includes(protocol)) return null;
        const model = draft.modelOptions[id] || {};
        const edit = operationConfigOf(id).edit || {};
        const custom = protocol === 'custom';
        const transport = custom ? edit.transport || providerOperations?.edit?.transport || 'multipart'
          : draft.protocolOptions?.edit === 'same' ? 'json' : 'multipart';
        const reference = model.fields?.image === undefined ? imageSpecFor(draft.id, id) : model.fields.image;
        const available = !mapped || (!!reference && !(canvas.manual && canvas.values.images === 0) &&
          (custom ? !!(edit.path || customPathOf('edit')) && ['multipart', 'json'].includes(transport) : draft.protocolOptions?.edit !== 'none'));
        const { values } = canvas;
        const native = !custom && transport === 'multipart';
        const mask = model.mask || {};
        const enabled = available && (mask.enabled ?? native);
        const inpaint = !!(enabled && values?.mask);
        const outpaint = !!(enabled && values?.outpaint);
        const disabled = !!(props.busy || (mapped ? locks.image : locks.prompt));
        const update = patch => updateModelEntry(id, entry => {
          const next = { enabled: true, ...entry.mask, ...patch };
          if (!next.name) delete next.name;
          entry.mask = next;
        });
        const toggle = (key, on) => updateModelEntry(id, entry => {
          const modes = { mask: inpaint, outpaint, [key]: on };
          // A single transport carries both tools. Keep its settings when one tool is turned off.
          if (!disabled) entry.mask = { ...entry.mask, enabled: modes.mask || modes.outpaint };
          entry.canvasCapabilities = normalizeCanvasCapabilities('image', { ...values, ...modes, mode: 'manual',
            images: Math.max(values?.images || 0, protocol === 'comfyui' ? 2 : 1) });
        });
        const select = (key, value, choices) => maskSelect(t, {
          label: 'form.mask.' + key, value, choices, disabled, onChange: choice => update({ [key]: choice })
        });
        const format = mapped ? mask.format || 'alpha' : protocol === 'ideogram' ? 'black' : 'white';
        const controls = h(React.Fragment, null,
          protocol === 'comfyui' ? h('p', { className: MC.advancedHint, style: FLUSH_TEXT_STYLE }, t('form.mask.help')) : null,
          mapped ? paramLine(t('form.mask.name'), h('input', { className: MC.input,
            style: PARAM_INPUT_STYLE, 'aria-label': t('form.mask.name'), placeholder: 'mask', maxLength: 256,
            value: mask.name ?? '', spellCheck: false, disabled, onChange: event => update({ name: event.target.value.trim() })
          })) : null,
          mapped && transport === 'json' ? select('as', mask.as || 'dataUrl',
            { dataUrl: 'form.mask.dataUrl', base64: 'form.mask.base64', url: 'form.mask.url' }) : null,
          mapped ? select('format', format, { alpha: 'form.mask.alpha', white: 'form.mask.white', black: 'form.mask.black' })
            : paramLine(t('form.mask.format'), t(`form.mask.${format}`)));
        const box = (key, title, checked, details) => paramBox(id, key, locks, title, checked && details ? [controls] : [], {
          lockInHead: false, headExtra: [supportToggle(title, {
            [key === 'mask' ? 'data-mo-mask-input' : 'data-mo-outpaint-input']: id,
            checked, disabled: !!props.busy || !available || (disabled && !enabled),
            onChange: event => toggle(key, event.target.checked)
          })]
        });
        return h(React.Fragment, null, box('mask', t('viewer.inpaint'), inpaint, true),
          box('outpaint', t('viewer.outpaint'), outpaint, !inpaint),
          !available && h('p', { className: MC.advancedHint, style: FLUSH_TEXT_STYLE }, t('form.mask.unavailable')));
      };

      const imageOptionsPanel = (id, locks, canvas) => {
        const locked = !!locks.image;
        const entry = draft.modelOptions[id] || {};
        const fieldEntry = entry.fields && typeof entry.fields === 'object' ? entry.fields : {};
        const stored = fieldEntry.image;
        const capability = imageSpecFor(draft.id, id);
        // 没配过的时候摆的是宿主声明的形状；配过就只看覆盖（null / false = 显式不发）。
        const supported = (stored === undefined ? Boolean(capability) : Boolean(stored))
          && !(canvas.manual && canvas.values.images === 0);
        const declared = stored === undefined
          ? capability
          : (stored && typeof stored === 'object' && !Array.isArray(stored) ? stored : null);
        const strategy = imageStrategyOf(declared);
        // 预设的首次改名也沿用其编码形态，避免 multipart 或编号字段变成普通 JSON 字段。
        const override = stored && typeof stored === 'object' && !Array.isArray(stored) ? stored : null;
        const editableTemplate = override || (presetSourced ? declared : null);
        const edit = operationConfigOf(id).edit;
        const customTransport = draft.adapter === 'custom' && (edit?.transport || providerOperations?.edit?.transport
          || ((edit?.path || customPathOf('edit')) && 'multipart'));
        const upload = customTransport === 'multipart';
        const kind = upload ? 'multipart' : customTransport === 'json' ? 'path' : imageKindOf(editableTemplate);
        const editStrategy = imageStrategyOf(editableTemplate);
        const shapeKind = customTransport ? kind : imageKindOf(override || declared);
        const name = override ? imageNameOf(override) : '';
        const asValue = declared && typeof declared.as === 'string' ? declared.as : pendingFieldAsOf(entry, 'image');

        /** 改 fields：一条都不剩就把这个键也去掉（空的 fields 不算配置）。 */
        const writeFields = (mutate) => updateModelEntry(id, (next) => {
          const fields = { ...(next.fields || {}) };
          mutate(fields);
          if (Object.keys(fields).length) next.fields = fields;
          else delete next.fields;
        });
        /** 字段名还没填时的传法暂存（见 pendingFieldAsOf）。 */
        const setPendingFieldAs = (value) => updateModelEntry(id, (next) => {
          const merged = { ...(next.fieldsAs && typeof next.fieldsAs === 'object' ? next.fieldsAs : {}) };
          if (value) merged.image = value;
          else delete merged.image;
          if (Object.keys(merged).length) next.fieldsAs = merged;
          else delete next.fieldsAs;
        });
        const writeTemplate = (template) => writeFields((fields) => {
          if (template) fields.image = template;
          else delete fields.image;
        });
        /** ① 总闸。勾上时按「有没有宿主声明」决定是继承还是补默认模板。 */
        const setSupported = (on) => {
          writeFields((fields) => {
            if (!on) { fields.image = null; return; }
            const current = fields.image;
            if (current && typeof current === 'object' && !Array.isArray(current)) return;
            if (capability) delete fields.image;
            else fields.image = upload ? { multipart: 'image' } : { path: 'image', as: 'dataUrl' };
          });
          if (canvas.manual && !on && canvas.values.generate === false) canvas.edit({ generate: true });
          if (on && canvas.values?.images === 0) canvas.edit({ images: 1 });
        };
        /** ③ 字段名：按当前策略与传法合成模板；清空就删掉覆盖（传法留下来）。 */
        const setName = (text) => {
          if (!text) {
            writeTemplate(null);
            setPendingFieldAs(asValue);
            return;
          }
          writeTemplate(imageTemplateOf(kind, editStrategy, text, asValue));
          setPendingFieldAs('');
        };
        const setAs = (picked) => {
          const template = imageTemplateOf(kind, editStrategy, name, picked);
          if (template) {
            writeTemplate(template);
            setPendingFieldAs('');
            return;
          }
          // 字段名还没填也别拦着：模板造不出来（空 path 是坏配置），先把传法记进暂存，
          // 等字段名填上时由 setName 合成 { path: name, as: picked }。
          setPendingFieldAs(picked);
        };
        /** ④ 多图策略：字段名取底座（继承时用宿主声明的那个），其余原样保留。 */
        const setStrategy = (picked) => writeTemplate(
          imageTemplateOf(shapeKind, picked, name || imageNameOf(declared) || 'image', asValue)
        );

        const rows = [];
        // ① 收不收：整块的总闸，永远在。
        rows.push(paramLine(t('form.imageSupported'), h('input', {
          type: 'checkbox',
          style: CHOICE_INPUT_STYLE,
          'data-param-key': 'image',
          'aria-label': t('form.imageSupported'),
          disabled: locked,
          checked: supported,
          onChange: (event) => setSupported(!!event.target.checked)
        }), null, 'image:supported'));
        if (supported) {
          // ② 字段名：留空跟随规则/预设。
          rows.push(paramLine(t('form.imageField'), h('input', {
            className: MC.input, type: 'text', spellCheck: false,
            style: PARAM_INPUT_STYLE,
            'data-param-key': 'image',
            'aria-label': t('form.imageField'),
            disabled: locked,
            value: name,
            placeholder: 'image',
            onChange: (event) => setName(event.target.value.trim())
          }), null, 'image:field'));
          // ③ 传法：编码形态（multipart 的形状不认 as，select 照样摆，写进模板时会被忽略）。
          rows.push(paramLine(t('form.imageAs'), h('select', {
            className: MC.input + ' ' + MC.selectInput,
            style: PARAM_INPUT_STYLE,
            'data-param-key': 'image.as',
            'aria-label': t('form.imageAs'),
            disabled: locked || upload,
            value: upload ? 'multipart' : asValue,
            onChange: (event) => setAs(String(event.target.value))
          }, [
            ...(upload ? [{ value: 'multipart', label: t('form.fileUpload') }] : []),
            { value: '', label: t('form.sizeModeDefault') },
            { value: 'dataUrl', label: 'dataUrl' },
            { value: 'base64', label: 'base64' },
            { value: 'url', label: 'url' }
          ].map((option) => h('option', { key: option.value, value: option.value }, option.label))), null, 'image:as'));
          // ④ 多图策略：三种形状，字段名当底座。
          rows.push(h(TipFieldRow, {
            rowKey: 'image:mode',
            label: t('form.imageMode'),
            labelStyle: PARAM_LABEL_STYLE,
            tip: t('form.imageModeHint'),
            control: 'select',
            controlClassName: MC.input + ' ' + MC.selectInput,
            controlStyle: PARAM_INPUT_STYLE,
            attributes: { 'data-param-key': 'image.mode', 'aria-label': t('form.imageMode') },
            disabled: locked,
            value: strategy,
            onChange: (event) => setStrategy(String(event.target.value)),
            options: [
              { value: 'single', label: t('form.imageModeSingle') },
              { value: 'array', label: t('form.imageModeArray') },
              // 按序号写的是 JSON body 里的平行键（image / image_2 …），表单端点没有这个位置：
              // 选了它参考图会被静默丢掉（multipartFields 只认 multipart），所以不给选。
              { value: 'numbered', label: t('form.imageModeNumbered'), disabled: shapeKind === 'multipart' }
            ].map((option) => h('option', {
              key: option.value, value: option.value, disabled: option.disabled
            }, option.label))
          }));
          rows.push(paramLine(t('canvas.images'), h(ReferenceLimit, {
            t, value: canvas.values.images, disabled: locked || !!props.busy, onChange: images => canvas.edit({ images })
          })));
        }
        return paramBox(id, 'image', locks, t(PARAM_LABELS.image), rows);
      };
      /* ── 两块折叠区的标题行（输入设置 / 输出设置） ─────────────────────
       *
       * 两行是同一样东西：左边标题、右边操作区。像素级对齐靠三件事，少一件就错位：
       *   ① 同一个容器（MC.customizedSummary 给内边距）——两行都只经 settingsSummary 产出；
       *   ② 同一份两端对齐布局（space-between）——标题一条左基线、操作区一条右基线；
       *   ③ 同一个操作区盒子（rowActions + 内部居中）——右边放按钮还是放锁图标都不动布局。
       * display / alignItems 写死在行上，不靠宿主样式：锁图标只有 18px 行高，按钮自带内边距，
       * 容器不显式居中就会一个贴顶、一个居中（上一版「自动检测 + 全部解锁」对一把锁就是这么歪的）。
       * 操作区也只放一个控件：右边多一个带边框的按钮会把行高撑高、把右基线挪走。
       */
      const SETTINGS_ROW_STYLE = {
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        gap: 8, width: '100%', minWidth: 0
      };
      /** 标题格：长文案（德语 / 俄语）在格子里截断，不许把操作区挤出面板。 */
      const SETTINGS_ROW_TITLE_STYLE = {
        minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap'
      };
      /** 操作区：不参与伸缩，内部也居中；里面的控件自己决定宽度。 */
      const SETTINGS_ROW_ACTIONS_STYLE = { display: 'flex', alignItems: 'center', gap: 6, flex: 'none' };
      /** 内容区第一行的工具条：说明在左、动作在右，和标题行同一套排版。 */
      const SETTINGS_BODY_TOOLBAR_STYLE = {
        display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, minWidth: 0
      };
      /**
       * 一块折叠区的标题行：左边是标题（宿主样式带 ▸），右边是操作区。
       * 两行都只经这里渲染，所以「结构一致」不是长得像，而是同一个函数产出的。
       */
      const settingsSummary = (label, ...actions) => h('summary', {
        className: MC.customizedSummary,
        'data-mo-image-settings-row': '',
        style: SETTINGS_ROW_STYLE
      },
        h('span', { style: SETTINGS_ROW_TITLE_STYLE, title: label }, label),
        h('span', { className: MC.rowActions, style: SETTINGS_ROW_ACTIONS_STYLE }, ...actions)
      );
      /**
       * 模型选项的第 1 块折叠区「输入设置」：一个占满宽度的折叠区，展开后是
       * 「常规 → 各 enum 方框 → 尺寸 → 质量 → 参考图」一串全宽方框（都是这个模型吃进去的东西）。
       * 右端只挂一个「自动检测」；「全部解锁」收进展开后的内容里（见下）。
       *
       * 锁按方框各自管（每个方框标题行右侧一个锁）：预设来源默认全锁，展开后看到的是锁，
       * 而不是一堆待填的空格；锁住时框里控件全部禁用，点锁才放开。
       *
       * 第 2 块「输出设置」见 outputSettingsPanel：两块默认都收起、输入在前。
       * 参数归部署端的那两条（ComfyUI / A1111）不走这里：它们的输入是一张参数表
       * （外加工作流），见 workflowInputPanel。
       *
       * 结构：这个 details 就是模型行的直接子项（和「输出设置」同一层、同一份内联样式）。
       * 以前它外面还套着 div.modelAdvanced（带一点内边距），于是两行的左右边缘差 2/4px、
       * 右端的锁一个偏左一个偏右——别再给它套任何容器。
       */
      const modelParamsPanel = (id, configureButton) => {
        const canvas = editorSettingsFor(id);
        const locks = lockedMapOf(draft.modelOptions[id], draft);
        const inputLocked = INPUT_LOCK_KEYS.every((key) => locks[key]);
        // 「常规」+ 模型 + 各 enum 方框：一个 Fragment，方框们仍是面板网格的直接子项。
        const paramBoxes = paramFieldsPanel(id, locks);
        // summary 里的按钮别把折叠区一起开合。
        const keepOpen = (event) => {
          if (event && typeof event.preventDefault === 'function') event.preventDefault();
          if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
        };
        return h('details', {
          className: MC.customized,
          // 没写 open = 浏览器默认收起；写死 open:false 反而会把用户点开的状态打回去。
          'data-mo-image-input-settings': '',
          style: MODEL_ROW_SECTION_STYLE
        },
          // 右端两个控件：一键配置（小字链接，和模型目录的「获取可用模型」同一套）+ 整块锁。
          // 锁与「输出设置」右端那把同构（同一个 BoxLockButton、同一个 iconButton 类）。
          settingsSummary(t('form.inputSettings'),
            configureButton,
            h(BoxLockButton, {
              className: MC.iconButton,
              locked: inputLocked,
              tip: inputLocked ? t('form.unlockAll') : t('form.lockAll'),
              onClick: (event) => { keepOpen(event); toggleParamsLock(id); },
              attributes: {
                'data-mo-image-params-lock': '',
                'data-locked': inputLocked ? 'true' : 'false',
                'aria-pressed': inputLocked ? 'true' : 'false',
                'aria-label': t('form.inputSettings') + ': ' + (inputLocked ? t('form.unlockAll') : t('form.lockAll'))
              }
            })),
          h('div', {
            className: MC.customizedBody,
            style: { display: 'grid', gap: 8, gridTemplateColumns: 'minmax(0, 1fr)' }
          },
            paramBoxes,
            sizeOptionsPanel(id, locks),
            qualityOptionsPanel(id, locks),
            specialInputs(id, imageOptionsPanel(id, locks, canvas), maskOptions(id, locks, canvas))
          )
        );
      };
      /**
       * 参数归部署端的协议（ComfyUI / A1111）的第 1 块折叠区「输入设置」。
       *
       * 内容与别的协议不同——它们的输入全在一张「常规」参数表里：A1111 是 sdapi 默认参数行，
       * ComfyUI 前面还有自定义工作流、解析出来的参数行也落进同一张表——但**标题行必须一样**：
       * 同一个 settingsSummary（左标题 + 右操作区），和上面 modelParamsPanel 派出的那行逐字段对齐。
       *
       * 右端只挂锁、不挂「自动检测」：这两条协议的参数不来自规则表（见 WORKFLOW_PARAM_ADAPTERS），
       * 自动检测对它们没有可写的东西。锁复用「常规」参数表那个键（`prompt`，见 toggleCommonLock），
       * 预设来源默认上锁，解锁后才能修改参数表和工作流。
       *
       * 默认收起（不写 open，和「输出设置」一致）；「输出设置」不在这一块里，仍由
       * outputSettingsPanel 排在模型行上这一块的后面。
       *
       * 结构同样对等：details 直接挂在模型行上（`MODEL_ROW_SECTION_STYLE`），外面没有容器——
       * 与 modelParamsPanel 派出的那一块、以及「输出设置」逐层一致。
       */
      const workflowInputPanel = (id) => {
        const locks = lockedMapOf(draft.modelOptions[id], draft);
        // A1111 的 sdapi 默认参数是预置行；ComfyUI 的输入来自工作流，编辑器和解析结果都在
        // 同一张表里（保持原来的顺序：工作流编辑器在前、解析出的参数在后面）。
        const content = String(draft.adapter || '') === 'a1111'
          ? [
              h('p', { className: MC.advancedHint, style: { gridColumn: '1 / -1', margin: 0 } },
                t('form.a1111ParamRowsHint')),
              paramFieldsPanel(id, locks, { roles: false, seed: 'a1111' })
            ]
          : [paramFieldsPanel(id, locks, { roles: false, workflow: true, allowAdd: false })];
        return h('details', {
          className: MC.customized,
          'data-mo-image-input-settings': '',
          style: MODEL_ROW_SECTION_STYLE
        },
          settingsSummary(t('form.inputSettings'),
            lockButton(id, 'prompt', !!locks.prompt, t('form.inputSettings'), { stopPropagation: true })),
          h('div', {
            className: MC.customizedBody,
            style: { display: 'grid', gap: 8, gridTemplateColumns: 'minmax(0, 1fr)' }
          }, ...content, specialInputs(id, maskOptions(id, locks, editorSettingsFor(id))))
        );
      };
      /**
       * 模型选项的第 2 块折叠区「输出设置」：这个模型返回什么格式（预设下拉 / 手写 JSON）。
       *
       * 默认收起，排在「输入设置」后面；标题行与输入那行同一个 settingsSummary（见上）。
       *
       * 锁：和「输入设置」里的方框同一套语义（标题行右侧的锁图标，`data-lock-key="operations"`）。
       * 预设来源默认上锁，解锁后可按模型覆盖返回格式。锁态保存在 entry.locked.operations。

       * 锁只影响 UI：`operations` 里的值不因为锁着就被改写或丢掉。
       *
       * 结构：details 直接挂在模型行上（`MODEL_ROW_SECTION_STYLE`），「输入设置」那一块也是——
       * 两块同一层、同一份内联样式，中间不夹容器，右端的控件才在同一条竖线上。
       */
      const outputSettingsPanel = (model) => {
        const locked = !!lockedMapOf(draft.modelOptions[model], draft).operations;
        const fields = outputPresetPanel(model, locked);
        if (!fields) return null;
        return h('details', {
          className: MC.customized,
          'data-mo-image-output-settings': model,
          style: MODEL_ROW_SECTION_STYLE
        },
          settingsSummary(t('form.outputSettings'),
            lockButton(model, 'operations', locked, t('form.outputSettings'), { stopPropagation: true })),
          h('div', { className: MC.customizedBody }, fields)
        );
      };

      /**
       * 预设来源的提供商：`provider.presetId` 在 = 从预设 / 目录建的。
       *
       * 这类提供商的协议、鉴权、返回格式预设里已经写好了，用户零配置就该能用——所以整块
       * 「协议设置」不渲染，别让人去改一个已经正确的配置。自己填地址的（自定义 API、中转站、
       * 老配置）没有 presetId，形状未知，这一块照样给。
       *
       * 判据**只看来源**，不看地址像谁：手改 API 地址不动 presetId（见 urlField），改完仍是
       * 预设来源。本地部署预设（ComfyUI / A1111 / SwarmUI / sd-server …）与云厂商预设
       * 一视同仁——要配 `?token=`、自定义鉴权头或反向代理的人，本身就走「自定义模型 API」
       * 那条路。
       *
       * 同一份判据也用在「锁的默认值」与「一键配置」上（writeLock / canBulkConfigure），
       * 三处不能各说各话。
       */
      /**
       * 「认不出是哪家」的提醒：没有预设来源、又不是用户自己配的那一类 —— 这才是
       * 「本该是某个已知提供商，但说不出是哪家」的那一档（地址是预设的、协议却不是
       * 预设里的那一条）。
       *
       * 不提醒的几处，它们本来就没有预设来源，是设计如此：
       *   - 自定义 API / 自定义协议：判据与列表里的「自定义」标签是同一份
       *     （isCustomProvider），别另写一套条件；
       *   - 新建表单里的「自定义模型 API」入口（mode === 'custom'）：用户已经明确选了
       *     「我自己配」，再红字告诉他「没认出预设」纯属噪音。
       */
      const isCustomMode = isNew && mode === 'custom';
      const customProvider = isCustomMode || isCustomProvider(draft);
      const unrecognizedProvider = !presetSourced && !customProvider;
      const presetNotice = unrecognizedProvider
        ? h('p', {
            className: MC.advancedHint,
            // 红字用现有的错误色变量，与表单里其它报错同一个颜色。
            style: { margin: 0, color: 'var(--dsw-alias-state-error-primary)' },
            'data-mo-image-provider-notice': ''
          }, t('form.providerUnrecognized'))
        : null;
      // 批量配置使用模型规则。本地工作流和部署参数由各自的编辑器配置。
      const models = useProviderModelCatalog({
        ...form.catalog,
        canFetchModels, connection: connectionDraft(), connectionBase, builtIn: presetModels, scopeKey: ruleScope,
        configure: deploymentOwned ? null : { apply: configureModels, locked: paramsAllLocked, loading: ruleState.loading },
        expandOnNameFocus: draft.adapter === 'comfyui',
        renderOptions: (model, configureButton) => [
          ['comfyui', 'a1111'].includes(draft.adapter) ? workflowInputPanel(model) : modelParamsPanel(model, configureButton),
          outputSettingsPanel(model)
        ],
        feedback: { text: ruleState.error || ruleState.notice, error: !!ruleState.error }
      });
      const operationsForSave = (scope) => {
        const draftJson = jsonOutputDraftOf(scope);
        const operations = operationsOf(scope);
        if (!draftJson) return operations;
        const next = { ...operations };
        for (const [kind, value] of Object.entries(draftJson)) {
          let output;
          try { output = value.length <= 64 * 1024 ? JSON.parse(value) : null; } catch (_error) { /* invalid JSON */ }
          if (!output || typeof output !== 'object' || (Array.isArray(output) && !output.length)) {
            const operationLabel = 'form.route.' + kind;
            throw new Error(t('form.outputPreset.invalidJson', { operation: t(operationLabel) }));
          }
          next[kind] = { ...next[kind], output };
        }
        return next;
      };
      const serialize = () => {
        const next = { ...draft, baseUrl: draft.baseUrl.trim() || connectionBase,
          key: draft.auth?.mode === 'none' ? '' : draft.key.trim() };
        // 「跟随协议」= 不显式设置鉴权，落盘上等于没有 provider.auth：空 mode 不是一个
        // 能落盘的鉴权形态，别把 {mode: ''} 这种假值写进配置（宿主那边同样会丢掉它）。
        const authMode = String(draft.auth?.mode || '').trim();
        if (authMode) next.auth = { ...draft.auth, mode: authMode };
        else delete next.auth;
        if (hasOwn(operationOverrides, '') || jsonOutputDraftOf('') || draft.operations) {
          next.operations = operationsForSave('');
        }
        if (!presetSourced && isCustomProtocol(next.adapter)) {
          for (const kind of ['generate', 'edit']) {
            const output = next.operations?.[kind]?.output;
            if (customPathOf(kind) && (!output || output === 'auto')) {
              const operationLabel = 'form.route.' + kind;
              throw new Error(t('form.outputPreset.required', { operation: t(operationLabel) }));
            }
          }
        }
        next.modelOptions = { ...draft.modelOptions };
        for (const model of draft.models.filter(Boolean)) {
          if (!hasOwn(operationOverrides, model) && !jsonOutputDraftOf(model)) continue;
          const value = operationsForSave(model);
          const entry = { ...next.modelOptions[model] };
          // 选「继承提供商设置」= 这个模型没有自己的返回格式：删掉覆盖，别留一个空对象。
          if (value && Object.keys(value).length) entry.operations = value;
          else delete entry.operations;
          next.modelOptions[model] = entry;
        }
        return next;
      };
      /**
       * 两组字段的内容：新建（自定义模型 API）与编辑传的是同一组，顺序也一样。
       * 自定义端点紧跟协议；接入细节那一组里模型目录在调度模型之前。
       * 删掉或挪动这里的任意一项，新建与编辑会同时变——这正是要的效果。区别只在壳：
       * 新建那条入口平铺（flat），编辑页把它们全收进一个「自定义设置」（compact）。
       *
       * 协议确定后由协议决定返回格式。A1111 可选择部署端使用的鉴权方式。
       */
      const protocolSettingsFields = [
        ...protocolFields,
        !protocolLocked || a1111AuthConfigurable ? authField : null,
        protocolOptionsField,
        ...customTransports,
        !protocolLocked || draft.presetId === '' || (isNew && mode === 'custom') ? operationEditor() : null
      ];
      const presetAuth = a1111AuthConfigurable ? authField : null;
      return form.render({
        protocol: draft.adapter, baseUrl: connectionBase, serialize, models,
        presetName: (item) => item.name, notice: presetNotice,
        connection: {
          keyName: 'key', optionalKeyHint: draft.optionalKey && 'form.keyLocalOptional',
          keySaved: !isNew && (props.provider.hasKey || props.provider.key)
            && (props.provider.keySource === 'env' ? 'form.keyEnvSaved' : 'form.keySaved'),
          urlPlaceholder: mode === 'local' && activePreset?.baseUrl
        },
        protocolFields: protocolSettingsFields, presetFields: mode === 'local' ? [presetAuth] : [],
        beforeModels: presetSourced ? [presetAuth] : [], afterModels: [hostModelField]
      });
    }

    // 配置助手禁止 run_code，需要能直接调用 web_search 和 web_fetch 的会话。
    async function setupAgentPreset(ctx) {
      try {
        const result = await ctx.get('remote.agentPresets')?.list();
        if (!result?.ok) return;
        const roster = result.value;
        // DSH 0.4.1 隐藏旧版模式时，仍允许新会话按 ID 指定已安装的 standard。
        const standard = roster.presets.find(row => row.id === 'standard')
          ?? (roster.legacyIds?.includes('standard') && roster.unavailable?.standard);
        if (standard && !standard.broken) return 'standard';
      } catch { /* 没有模式列表的宿主沿用默认会话，仍可依据预设提供指导。 */ }
    }

    // startSession 可能复用有草稿的空白页，且只预填文本。这里始终创建独立会话，
    // 在该会话的作用域内发送，用户中途切换会话也不会把请求发到别处。
    async function startSetupChat(ctx, t, kind, provider, close) {
      const sessions = ctx.get('sessions');
      const navigation = ctx.get('uiWorkspace');
      if (!sessions?.using || !navigation?.openSession) throw new Error('Session navigation unavailable');
      const current = Object.values(sessions.list.getSnapshot().byId).find(row => row.retainedBy?.mainView);
      const workspace = current && ctx.get('workspaces')?.list.getSnapshot().items
        .find(item => item.sessionIds.includes(current.id));
      const prompt = '/mo-model-setup ' + t('setup.prompt', {
        section: t(MODEL_SETTINGS[kind].title), provider: JSON.stringify(provider)
      });
      const options = workspace ? { workspaceId: workspace.workspaceId } : {};
      const agentPreset = await setupAgentPreset(ctx);
      if (agentPreset) options.agentPreset = agentPreset;
      const id = await sessions.create(options);
      await sessions.using(id, { source: 'moModelSetup' }, async ({ binding }) => {
        const conversation = binding.ctx.get('conversation');
        if (!conversation?.send) throw new Error('Conversation unavailable');
        navigation.openSession(id);
        close?.();
        try {
          await conversation.send(prompt);
        } catch {
          // 发送失败时在新对话留下可重发的草稿，不能覆盖用户刚写的内容。
          const result = conversation.input?.requestDraftInitialization(binding, { prompt, whenDraftExists: 'keep' });
          pushToast(t(result === 'applied' ? 'setup.retrySend' : 'setup.failed'), 'error');
        }
      });
    }

    function ModelSetupDialog({ t, onClose, onStart }) {
      const [value, setValue] = React.useState('');
      const [busy, setBusy] = React.useState(false);
      const [failed, setFailed] = React.useState(false);
      const pending = React.useRef(false);
      const provider = value.trim();
      // DSH 会执行消息里由空白分隔的 /技能名。输入只能是提供商名称或公开网址。
      const invalid = /(?:^|\s)\/[a-z0-9-]+(?=\s|$)/i.test(provider)
        || /(?:^|\s)(?:sk-|AIza|Bearer\s)\S+|(?:api[_ -]?key|token|secret|password)\s*[:=]|[?&#]key=|:\/\/[^/]*@/i.test(provider);
      const cancel = () => { if (!pending.current) onClose(); };
      const submit = async () => {
        if (pending.current || !provider || invalid) return;
        pending.current = true;
        setBusy(true);
        setFailed(false);
        try {
          await onStart(provider);
          onClose();
        } catch {
          pending.current = false;
          setBusy(false);
          setFailed(true);
        }
      };
      const title = t('setup.title');
      const body = h('div', { style: { display: 'grid', gap: 8 } },
        h('label', { className: MC.field, style: { display: 'grid', gap: 6 } },
          h('span', { className: MC.fieldLabel }, t('setup.provider')),
          h('input', {
            type: 'text', className: MC.input, autoFocus: true, 'data-modal-autofocus': '',
            autoComplete: 'off', spellCheck: false, value, disabled: busy,
            placeholder: t('setup.example'), 'aria-invalid': invalid || undefined,
            onChange: event => { setValue(event.target.value); setFailed(false); },
            onKeyDown: event => {
              if (event.key === 'Enter' && !event.nativeEvent?.isComposing) {
                event.preventDefault();
                submit();
              }
            }
          })),
        h('p', { className: invalid ? MC.error : MC.advancedHint, style: FLUSH_TEXT_STYLE,
          role: invalid ? 'alert' : undefined }, t('setup.hint')),
        failed ? h('p', { className: MC.error, role: 'alert' }, t('setup.failed')) : null);
      const footer = h(React.Fragment, null,
        h('button', { type: 'button', className: MC.secondaryButton, disabled: busy, onClick: cancel }, t('form.cancel')),
        h('button', { type: 'button', className: MC.primaryButton, disabled: busy || !provider || invalid,
          onClick: submit }, t(busy ? 'setup.opening' : 'setup.confirm')));
      if (DshModal) return h(DshModal, { open: true, title, closeLabel: t('picker.close'), onClose: cancel, footer }, body);
      return h(PresetDialog, { title, onClose: cancel },
        h('h3', { style: { margin: '0 0 16px' } }, title), body,
        h('div', { style: { display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 16 } }, footer));
    }

    function ModelSetupAssistant({ t, onStart }) {
      const [open, setOpen] = React.useState(false);
      return h('span', { className: MC.rowActions, style: { marginLeft: 0, gap: 6 } },
        h('button', { type: 'button', className: MC.secondaryButton, 'aria-haspopup': 'dialog',
          onClick: () => setOpen(true) },
          h('svg', { width: 14, height: 14, viewBox: '0 0 16 16', fill: 'currentColor', 'aria-hidden': true },
            h('path', { d: 'M8 0C9.3 6 10 6.7 16 8C10 9.3 9.3 10 8 16C6.7 10 6 9.3 0 8C6 6.7 6.7 6 8 0Z' })),
          t('setup.title')),
        h(HelpTip, { label: t('setup.title') + ' ?', text: t('setup.help') }),
        open ? h(ModelSetupDialog, { t, onStart, onClose: () => setOpen(false) }) : null);
    }

    /** 有新版时，入口显示在设置页标题旁。 */
    function UpdateHeader(props) {
      const t = props.t || fallbackTranslate;
      const status = props.status || {};
      const busy = status.state === 'updating';
      return h(React.Fragment, null,
        h('div', {
          'data-mo-image-wrap-row': '',
          'data-mo-image-update-header': '',
          style: { display: 'flex', alignItems: 'center', justifyContent: 'flex-start', gap: 8 }
        },
          h('h2', { className: MC.title }, t('section.title')),
          ...(props.onSetup ? [h(ModelSetupAssistant, { t, onStart: props.onSetup })] : []),
          busy || status.state === 'available'
            ? h('button', {
                type: 'button',
                className: MC.linkButton,
                'data-mo-image-update': '',
                disabled: busy,
                onClick: props.onOpen,
                style: {
                  flex: 'none',
                  padding: '3px 0',
                  border: 0,
                  background: 'transparent',
                  color: 'var(--dsw-alias-state-business-primary, #4d6bfe)',
                  fontSize: 12,
                  lineHeight: '18px',
                  fontWeight: 500,
                  cursor: busy ? 'default' : 'pointer',
                  opacity: busy ? 0.6 : 1,
                  whiteSpace: 'nowrap'
                }
              }, busy ? t('update.starting') : t('update.available'))
            : null
        ),
        h('p', { className: MC.intro }, t('section.intro'))
      );
    }

    /** 更新对话框：标题、版本号、固定高度可滚动的说明、取消 / 更新。 */
    function UpdateDialog(props) {
      const t = props.t || fallbackTranslate;
      const status = props.status || {};
      const blocks = renderUpdateNotes(status.notes);
      React.useEffect(() => {
        const onKey = (event) => {
          if (event && event.key === 'Escape' && typeof props.onClose === 'function') props.onClose();
        };
        if (typeof window !== 'undefined' && window && typeof window.addEventListener === 'function') {
          window.addEventListener('keydown', onKey);
          return () => {
            if (typeof window.removeEventListener === 'function') window.removeEventListener('keydown', onKey);
          };
        }
        return undefined;
      }, []);
      return h('div', {
        role: 'presentation',
        tabIndex: -1,
        style: {
          position: 'fixed', inset: 0, zIndex: 2000, display: 'flex',
          alignItems: 'center', justifyContent: 'center', background: 'rgba(0, 0, 0, 0.45)'
        },
        onKeyDown: (event) => {
          if (event && event.key === 'Escape' && typeof props.onClose === 'function') props.onClose();
        },
        onClick: (event) => {
          if (event && event.target === event.currentTarget && typeof props.onClose === 'function') props.onClose();
        }
      },
        h('div', {
          role: 'dialog', 'aria-modal': 'true', 'aria-label': t('update.title'),
          'data-mo-image-dialog': '',
          style: {
            width: 'min(560px, calc(100vw - 48px))',
            display: 'flex', flexDirection: 'column',
            background: 'var(--dsw-alias-bg-layer-2, #ffffff)',
            color: 'var(--dsw-alias-label-primary, #1f2329)',
            borderRadius: 12, padding: 20,
            boxShadow: '0 12px 40px rgba(0, 0, 0, 0.28)'
          }
        },
          h('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 } },
            h('h3', { style: { margin: 0, fontSize: 16, fontWeight: 600 } }, t('update.title')),
            h('button', {
              type: 'button',
              'aria-label': t('update.close'),
              onClick: props.onClose,
              style: {
                border: 0, background: 'transparent', cursor: 'pointer',
                fontSize: 18, lineHeight: 1, color: 'var(--dsw-alias-label-secondary, #646a73)'
              }
            }, '×')
          ),
          h('p', {
            style: { margin: '8px 0 0', fontSize: 13, color: 'var(--dsw-alias-label-secondary, #646a73)' }
          }, t('update.version', { from: status.current || '', to: status.latest || '' })),
          h('div', {
            style: {
              marginTop: 12, maxHeight: 320, overflowY: 'auto', overflowWrap: 'anywhere',
              fontSize: 13, lineHeight: 1.6, whiteSpace: 'pre-wrap'
            }
          },
            blocks.length
              ? blocks.map((block, index) => {
                  if (block.kind === 'h') return h('div', { key: index, style: { fontWeight: 600, marginTop: 8 } }, block.text);
                  if (block.kind === 'li') return h('div', { key: index, style: { display: 'flex', gap: 6 } }, h('span', null, '•'), h('span', null, block.text));
                  return h('div', { key: index, style: { marginTop: 6 } }, block.text);
                })
              : h('div', null,
                  h('p', { style: FLUSH_TEXT_STYLE }, t('update.noNotes')),
                  status.url
                    ? h('a', { href: status.url, target: '_blank', rel: 'noreferrer' }, t('update.viewRelease'))
                    : null
                )
          ),
          h('div', { 'data-mo-image-wrap-row': '', style: { display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 16 } },
            h('button', { type: 'button', className: MC.secondaryButton, onClick: props.onClose }, t('update.cancel')),
            h('button', { type: 'button', className: MC.primaryButton, onClick: props.onApply }, t('update.apply'))
          )
        )
      );
    }

    /** 页面底部的气泡宿主：显示队列里的最新一条，并在更新落定后负责收尾。 */
    function UpdateToastHost(props) {
      const t = props.t || fallbackTranslate;
      const [toast, setToast] = React.useState(null);
      React.useEffect(() => {
        let alive = true;
        setToast(toastQueue.current());
        const unsubscribe = toastQueue.subscribe((next) => setToast(next));
        const started = Date.now();
        const tick = async () => {
          if (!alive) return;
          // 插件正在被换掉时这条路由会短 404/断连；拿不到就当「再等等」。
    const status = await fetchUpdateStatus();
          if (!alive) return;
          if (status) {
            const text = updateToastFor(status, t);
            if (text && (status.state === 'done' || status.state === 'failed')) {
              toastQueue.push(text, status.state === 'failed' ? 'warning' : 'success');
              postUpdateAction({ action: 'ack' });
              return;
            }
          }
          const watching = Date.now() < updateWatchUntil || (status && status.state === 'updating');
          if (watching && Date.now() - started < 180_000) {
            setTimeout(() => { if (alive) tick(); }, 2000);
          }
        };
        tick();
        return () => { alive = false; unsubscribe(); };
      }, []);
      if (!toast) return null;
      if (DshToast) {
        return h(DshToast, {
          text: toast.text,
          tone: toast.tone === 'info' ? undefined : toast.tone,
          onDone: () => toastQueue.clear()
        });
      }
      return h('div', {
        role: 'status',
        style: {
          position: 'fixed', left: '50%', bottom: 48, transform: 'translateX(-50%)',
          zIndex: 2100, maxWidth: 'min(560px, calc(100vw - 48px))',
          padding: '8px 14px', borderRadius: 8, fontSize: 13,
          background: 'var(--dsw-alias-bg-layer-3, #2b2f36)',
          color: 'var(--dsw-alias-label-primary-inverse, #ffffff)',
          boxShadow: '0 6px 24px rgba(0, 0, 0, 0.24)'
        }
      }, toast.text);
    }

    /**
     * 按「显示宽度」截断：中日韩字符算 2 列，其余按 1 列，超了补省略号。
     *
     * 删除确认里要嵌入提供商显示名，而名字是用户自己起的、可以很长。标题与按钮都是单行，
     * 不截断会把它们撑出弹窗（按钮尤其明显）。截断只影响标题和按钮；说明那一段仍用全名，
     * 那里会正常折行，用户一眼能确认删的是哪一个。
     */
    function truncateDisplay(text, maxColumns) {
      const value = String(text == null ? '' : text);
      const limit = Math.max(4, Number(maxColumns) || 0);
      const wide = /[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe4f\uff00-\uff60\uffe0-\uffe6]/u;
      let columns = 0;
      let out = '';
      for (const char of value) {
        const width = wide.test(char) ? 2 : 1;
        if (columns + width > limit) return out + '…';
        columns += width;
        out += char;
      }
      return out;
    }

    /**
     * 删除提供商的确认弹窗：和「设置 → 对话模型」那张同一个原语（`Modal`）与同一套按钮层级
     * （取消在左、红色的删除在右），文案形状也一样——标题「删除 X?」、说明「会移除其配置和
     * 存储的 API 密钥」。
     *
     * 原语拿不到时（老宿主 / 单测）退到本地那张同构的弹窗，不做第二套交互。
     */
    function ConfirmDeleteProvider(props) {
      const t = props.t || fallbackTranslate;
      const name = String(props.name || '');
      // 标题和按钮各留一份短名；说明用全名。
      const short = truncateDisplay(name, 26);
      const cancelButton = DshButton
        ? h(DshButton, { variant: 'outline', 'data-modal-autofocus': '', onClick: props.onCancel }, t('form.cancel'))
        : h('button', { type: 'button', className: MC.secondaryButton, onClick: props.onCancel }, t('form.cancel'));
      const confirmButton = DshButton
        ? h(DshButton, { variant: 'outline', className: MC.dangerButton, onClick: props.onConfirm },
            t('delete.confirm', { name: short }))
        : h('button', { type: 'button', className: MC.dangerButton, onClick: props.onConfirm },
            t('delete.confirm', { name: short }));
      const title = t('delete.title', { name: short });
      const description = t('delete.description', { name: name });
      if (DshModal) {
        return h(DshModal, {
          open: true,
          onClose: props.onCancel,
          title: title,
          closeLabel: t('form.cancel'),
          description: description,
          className: MC.fetchDialog,
          footer: h(React.Fragment, null, cancelButton, confirmButton)
        }, null);
      }
      return createPortal(h('div', {
        style: {
          position: 'fixed', inset: 0, zIndex: 10000, padding: 16,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          background: 'rgba(0, 0, 0, 0.45)'
        },
        onMouseDown: (event) => { if (event.target === event.currentTarget) props.onCancel(); }
      }, h('div', {
        role: 'dialog', 'aria-modal': 'true', 'aria-label': title, tabIndex: -1,
        'data-mo-image-dialog': '', 'data-mo-image-delete-dialog': '',
        onKeyDown: (event) => {
          if (event.key === 'Escape') { event.stopPropagation(); props.onCancel(); }
        },
        style: {
          width: 'min(420px, 100%)', display: 'flex', flexDirection: 'column', gap: 12,
          padding: '16px 18px', border: '0.5px solid var(--dsw-alias-border-l3)',
          borderRadius: 'var(--dsw-radius-xl)',
          background: 'var(--dsw-alias-bg-module-platform)', color: 'var(--dsw-alias-label-primary)',
          boxShadow: '0 18px 48px rgba(0, 0, 0, 0.28)'
        }
      },
        h('strong', { style: { fontSize: 15 } }, title),
        h('p', { className: MC.advancedHint, style: FLUSH_TEXT_STYLE }, description),
        h('div', { style: { display: 'flex', justifyContent: 'flex-end', gap: 8 } }, cancelButton, confirmButton)
      )), document.body);
    }

    function providerSettingsRows({ t, store, edit, busy, canAdd = true, onEdit, onDelete, onAdd, renderForm, statusOf }) {
      return h(React.Fragment, null,
        h('ul', { className: MC.rows },
          store.providers.map((provider) => {
            const { ready, optionalKey, tag } = statusOf(provider);
            const status = ready ? t('status.ready')
              : t(optionalKey ? 'status.missingLocal' : 'status.missingCloud');
            const editing = edit && !edit.isNew && edit.provider.id === provider.id;
            return h('li', { className: MC.rowCard, key: provider.id },
              h('div', { className: MC.rowHead },
                h('span', { className: MC.rowIdentity },
                  h('span', { className: MC.rowName, 'data-mo-image-provider-name': '' }, provider.name || t('section.unnamedProvider')),
                  tag ? h('span', { className: MC.rowTag }, tag) : null,
                  h(TipSpan, {
                    className: MC.credentialDot + ' ' + (ready ? MC.credentialDotConfigured : MC.credentialDotMissing),
                    tip: status,
                    attributes: { 'aria-label': ready ? status : t('status.missingConfig') }
                  })
                ),
                h('span', { className: MC.rowActions },
                  // 开合切换：再点一次收起（展开的是这一行的详情表单，不是新页面）。
                  h('button', {
                    type: 'button',
                    className: MC.secondaryButton,
                    'aria-expanded': !!editing, disabled: busy || undefined,
                    onClick: () => onEdit(editing ? null : { provider, isNew: false })
                  }, t('action.edit')),
                  h('button', {
                    type: 'button', className: MC.dangerButton, disabled: busy || undefined,
                    'data-mo-image-delete-provider': provider.id,
                    onClick: () => onDelete(provider)
                  }, t('action.delete'))
                )
              ),
              editing ? renderForm(edit.provider, false) : null
            );
          })
        ),
        h('div', { className: MC.addBlock },
          edit && edit.isNew
            ? h('div', { className: MC.addCard }, renderForm(edit.provider, true))
            : h('div', { className: MC.addActions },
              h('button', { type: 'button', className: MC.addButton, disabled: busy || !canAdd,
                onClick: onAdd }, '+ ' + t('action.addProvider'))
              )
        )
      );
    }

    function ModelSettingsHeader({ t, titleKey, introKey, onSetup }) {
      const [update, setUpdate] = React.useState(null);
      const [updateOpen, setUpdateOpen] = React.useState(false);
      React.useEffect(() => {
        let alive = true;
        const load = async (attempt) => {
          const status = await fetchUpdateStatus();
          if (!alive || !status) return;
          setUpdate(status);
          // 首次检查可能要跑十几秒（API 超时后还要试降级地址），多等几轮。
          if ((status.state === 'checking' || !status.checkedAt) && attempt < 10) {
            setTimeout(() => { if (alive) load(attempt + 1); }, 2000);
          }
        };
        load(0);
        return () => { alive = false; };
      }, []);
      const applyUpdate = () => {
        setUpdateOpen(false);
        const status = update || {};
        if (!status.installable) {
          if (/^(link|file):/i.test(String(status.source || ''))) {
            pushToast(t('update.localDev'), 'warning');
          } else {
            pushToast(t('update.unsupported', { command: t('update.command', { tag: String(status.latest || '') }) }), 'warning');
          }
          return;
        }
        watchUpdate();
        setUpdate({ ...status, state: 'updating' });
        pushToast(t('update.starting'), 'info');
        postUpdateAction({ action: 'apply' }).then((code) => {
          if (!code) return;
          pushToast(
            code === 'update.localDev'
              ? t('update.localDev')
              : t('update.unsupported', { command: t('update.command', { tag: String(status.latest || '') }) }),
            'warning'
          );
        });
      };
      return h(React.Fragment, null,
        h(UpdateHeader, { t, titleKey, introKey, onSetup, status: update || {}, onOpen: () => setUpdateOpen(true) }),
        updateOpen ? h(UpdateDialog, {
          t: t,
          status: update || {},
          onClose: () => setUpdateOpen(false),
          onApply: applyUpdate
        }) : null
      );
    }

    function ModelSettingsPage({ kind, t, store, loaded, error: loadError, onReload, update, Form, statusOf, onSetup }) {
      useThemeClassRevision();
      const { edit, busy, error: deleteError, onEdit, remove, form } = useProviderEditor(update, t);
      const [deleteTarget, setDeleteTarget] = React.useState(null);
      const section = MODEL_SETTINGS[kind];
      const error = loadError || deleteError;
      const renderForm = (provider, isNew) => h(Form, {
        key: provider.id, provider, isNew, kind, t, ...form
      });
      return h('div', { className: MC.section, 'data-mo-image-settings': '' },
        h(ModelSettingsHeader, { t, titleKey: section.title, introKey: section.intro, onSetup }),
        error ? h('p', { className: MC.error, role: 'alert' }, error) : null,
        !loaded && error ? h('button', { type: 'button', className: MC.secondaryButton, onClick: onReload }, t('action.retry'))
          : (!loaded ? h('p', { className: MC.intro, role: 'status' }, t('section.loading')) : null),
        providerSettingsRows({ t, store, edit, busy, canAdd: loaded, onEdit, onDelete: setDeleteTarget, renderForm, statusOf,
          onAdd: () => onEdit({ provider: { id: makeId() }, isNew: true }) }),
        deleteTarget ? h(ConfirmDeleteProvider, {
          t, name: deleteTarget.name || t('section.unnamedProvider'), onCancel: () => setDeleteTarget(null),
          onConfirm: () => { setDeleteTarget(null); remove(deleteTarget); }
        }) : null);
    }

    function useProviderEditor(update, t) {
      const [edit, setEdit] = React.useState(null);
      const [busy, setBusy] = React.useState(false);
      const [failure, setFailure] = React.useState(null);
      const pending = React.useRef(false);
      const onEdit = (next) => {
        if (pending.current) return;
        setFailure(null);
        setEdit(next);
      };
      const commit = async (provider, deleting) => {
        if (pending.current) return;
        pending.current = true;
        setBusy(true);
        setFailure(null);
        try {
          await update((current) => {
            const providers = deleting ? current.providers.filter((item) => item.id !== provider.id)
              : edit.isNew ? [...current.providers, provider]
                : current.providers.map((item) => item.id === provider.id ? provider : item);
            return { ...current, providers, active: activeAfterProviderEdit(providers, current.active) };
          });
          if (!deleting || edit?.provider.id === provider.id) setEdit(null);
        } catch (error) {
          setFailure({ deleting, message: serverErrorText(t, error) });
        } finally {
          pending.current = false;
          setBusy(false);
        }
      };
      return {
        edit, busy, onEdit, remove: (provider) => commit(provider, true),
        error: failure?.deleting ? failure.message : '',
        form: { busy, error: failure && !failure.deleting ? failure.message : '',
          onClose: () => onEdit(null), onSave: (provider) => commit(providerForSave(provider), false) }
      };
    }

    function ImageModelSettings(props) {
      const t = props.t || fallbackTranslate;
      const imageStore = useImageStore({ saved: true, t });
      React.useEffect(() => {
        // The host can resolve a pending format while the settings page is closed.
        const pending = item => ['generate', 'edit'].some(kind => item?.operations?.[kind]?.output === 'detect');
        if (imageStore.loaded && imageStore.store.providers.some(provider =>
          pending(provider) || Object.values(provider.modelOptions || {}).some(pending))) {
          configWriteChain.then(() => loadImageStore(t));
        }
      }, []);
      return h(ModelSettingsPage, {
        kind: 'image', t, store: imageStore.store, loaded: imageStore.loaded, error: imageStore.error,
        onSetup: props.setupChat && (provider => props.setupChat(provider, props.close)),
        onReload: () => { imageStore.setError(''); loadImageStore(t); },
        update: async (change) => {
          imageStore.setError('');
          const saved = await writeImageStore(change(readImageStore()), t, true);
          imageStore.setStore(saved);
        },
        Form: ImageProviderForm,
        statusOf: (provider) => {
          const local = isLocalDeployment(provider);
          const custom = isCustomProvider(provider);
          // 内置提供商有名字有官网，只在自定义端点时才需要「自定义」标签。
          const tag = custom ? t('tag.custom') : (local ? t('tag.local') : '');
          const optionalKey = provider.optionalKey || provider.auth?.mode === 'none';
          const ready = !!(provider.baseUrl && (provider.hasKey || provider.key || optionalKey)
            && provider.models.some((id) => id && id !== 'auto'));
          return { ready, optionalKey, tag };
        }
      });
    }

    /**
     * 即时提示气泡：悬停/键盘聚焦立刻弹出 —— 原生 title 有约 1 秒延迟，这类提示不能用它。
     * 走 portal + fixed 定位，不被设置面板的滚动/裁剪容器切掉；下面放不下就翻到上面。
     * 不注入 CSS：整套气泡就是这段内联样式，跟着组件走。
     * @param {string} text 气泡正文（`\n` 分行，行首行尾的空白由 pre-line 保留）
     * @param {{ width?: number|null, onlyWhenClipped?: boolean, clipped?: (el: any) => boolean }} [options]
     *   width 只当上限用（数字 = 该宽度，null / 缺省 = 260）；气泡本身按内容收缩，
     *   到上限再换行。旧调用点传的数字不再意味着固定宽度——短说明不该被拉成一长条。
     *   onlyWhenClipped 时只在内容被截断才弹；clipped 可提供自定义的截断判断
     *   （输入框的 scrollWidth 不可靠，用等宽镜像量）。
     * @returns {{ ref: object, handlers: object, node: any }} ref/handlers 挂到触发器上，node 是气泡。
     */
    function useInstantTip(text, options) {
      const opts = options || {};
      const content = String(text || '');
      // 宽度跟随内容：width:max-content + maxWidth 上限，超过才折行。
      const cap = typeof opts.width === 'number' ? opts.width : 260;
      const topOnly = opts.side === 'top';
      const [pos, setPos] = React.useState(null);
      const ref = React.useRef(null);
      const show = () => {
        const el = ref.current;
        if (!content || !el || typeof window === 'undefined') return;
        // 没被截断就不用弹：完整文案本来就在眼前。
        // 输入框自己不上报文字溢出（scrollWidth 常等于 clientWidth），
        // 调用方可以用 clipped 提供一个等宽镜像的量法。
        if (opts.onlyWhenClipped) {
          const clipped = typeof opts.clipped === 'function'
            ? opts.clipped(el)
            : el.scrollWidth > el.clientWidth + 1;
          if (!clipped) return;
        }
        const box = typeof el.getBoundingClientRect === 'function' ? el.getBoundingClientRect() : null;
        if (!box) return;
        const viewportWidth = Number(window.innerWidth) || (cap + 16);
        const viewportHeight = Number(window.innerHeight) || 0;
        // 生图席在输入框上方，气泡往下弹会被视口切掉；下面放不下就翻到上面。
        const above = topOnly || viewportHeight - box.bottom < 96;
        setPos({
          left: topOnly ? box.left + box.width / 2 : Math.max(8, Math.min(box.left, viewportWidth - cap - 8)),
          top: above ? box.top - 6 : box.bottom + 6,
          above: above
        });
      };
      const hide = () => setPos(null);
      const node = pos && typeof document !== 'undefined'
        ? createPortal(h('div', {
            role: 'tooltip',
            'data-instant-tip': '',
            // 顶部按钮按气泡实际宽度居中，贴近窗口边缘时只做平移。
            ref: topOnly ? tip => {
              if (!tip) return;
              const x = pos.left - tip.offsetWidth / 2;
              tip.style.left = Math.max(8, Math.min(x, window.innerWidth - tip.offsetWidth - 8)) + 'px';
              tip.style.top = Math.max(tip.offsetHeight + 4, pos.top) + 'px';
            } : undefined,
            style: {
              pointerEvents: topOnly ? 'none' : undefined,
              // 席菜单/弹层都在 2000 以上（Codex 弹层是 2147482000），气泡必须压过它们。
              position: 'fixed', left: pos.left, top: pos.top, zIndex: 2147483000,
              transform: pos.above ? 'translateY(-100%)' : undefined,
              width: 'max-content',
              maxWidth: cap,
              boxSizing: 'border-box',
              padding: topOnly ? '5px 15px' : '6px 8px', borderRadius: topOnly ? 16 : 8,
              border: '.5px solid var(--dsw-alias-border-l2)',
              background: 'var(--dsw-alias-bg-layer-2, #2b2b2d)',
              color: 'var(--dsw-alias-label-primary)',
              fontSize: topOnly ? 13 : 12, lineHeight: topOnly ? '18px' : 1.45, textAlign: 'left', fontWeight: topOnly ? 500 : 400,
              // 一行一条：地址里没有可折的地方，按词断不开时允许断在任意处。
              whiteSpace: content.includes('\n') ? 'pre-line' : 'normal',
              wordBreak: 'break-word',
              boxShadow: '0 8px 24px rgba(0, 0, 0, .24)'
            }
          }, content), document.body)
        : null;
      return {
        ref: ref,
        handlers: {
          onPointerEnter: show, onPointerLeave: hide, onBlur: hide,
          onFocus: topOnly ? event => { if (event.currentTarget.matches(':focus-visible')) show(); } : show,
          ...(topOnly ? { onPointerDown: hide } : {})
        },
        node: node
      };
    }

    /**
     * 参数 label / 方框标题：超宽截断（ellipsis），悬停立刻给全名。
     * 原生 title 那约 1 秒的延迟对「差一个字就认错键名」的场景不可接受，所以走自绘气泡。
     */
    function ParamLabel(props) {
      const text = String((props && props.text) || '');
      const tip = useInstantTip(text, { width: null, onlyWhenClipped: true });
      return h('span', Object.assign({
        ref: tip.ref,
        className: props && props.className,
        style: props && props.style
      }, props && props.extra, tip.handlers), text, tip.node);
    }

    /**
     * 参数表单元格里的文本输入：内容超宽时截断，悬停用即时气泡给全文。
     * input 是 void 元素，气泡节点不能塞进去，所以外面包一层 span 当网格格子的内容。
     */
    function ParamCellInput(props) {
      const raw = props ? props.value : '';
      const value = String(raw === undefined || raw === null ? '' : raw);
      const mirrorRef = React.useRef(null);
      const tip = useInstantTip(value, {
        width: 280,
        onlyWhenClipped: true,
        clipped: () => {
          const input = tip.ref.current;
          const mirror = mirrorRef.current;
          if (!mirror) return Boolean(input) && input.scrollWidth > input.clientWidth + 1;
          if (!input) return false;
          // 镜像跟着输入框的实际字体量，避免 host 的 input 字体和正文不同导致误判。
          if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
            const style = window.getComputedStyle(input);
            if (style) {
              mirror.style.font = style.font;
              mirror.style.letterSpacing = style.letterSpacing;
            }
          }
          return mirror.scrollWidth > Math.max(0, input.clientWidth - 12);
        }
      });
      return h('span', { style: { display: 'block', minWidth: 0, maxWidth: '100%', position: 'relative' } },
        h('input', Object.assign({}, props && props.attributes, {
          ref: tip.ref,
          className: props && props.className,
          type: 'text',
          spellCheck: false,
          style: props && props.style,
          value: props && props.value,
          disabled: props && props.disabled,
          onChange: props && props.onChange
        }, tip.handlers)),
        h('span', {
          ref: mirrorRef,
          'aria-hidden': 'true',
          style: {
            position: 'absolute', left: 0, top: 0, visibility: 'hidden',
            whiteSpace: 'nowrap', fontSize: 12, pointerEvents: 'none'
          }
        }, value),
        tip.node
      );
    }

    /** 参数表单元格里的下拉：与文本输入同一套截断 + 气泡。 */
    function ParamCellSelect(props) {
      const tip = useInstantTip(String((props && props.value) || ''), { width: 220, onlyWhenClipped: true });
      const children = props && props.children;
      return h('span', { style: { display: 'block', minWidth: 0, maxWidth: '100%' } },
        h('select', Object.assign({}, props && props.attributes, {
          ref: tip.ref,
          className: props && props.className,
          style: props && props.style,
          value: props && props.value,
          disabled: props && props.disabled,
          onChange: props && props.onChange
        }, tip.handlers), Array.isArray(children) ? children : (children === undefined ? null : children)),
        tip.node
      );
    }

    /**
     * 操作列的图标字形：暴露 / 锁定 / 删除确认共用一个包装，尺寸、描边、
     * 基线才对得齐（之前是 👁 🔒 🗑 三个 emoji，字号和基线都不一致）。
     * 删除本身复用模型列表的垃圾桶图标（IconTrash），不在这里再画一份。
     */
    const PARAM_GLYPHS = {
      // 已暴露：正常睁开的眼睛。
      eye: [
        ['path', 'M1.5 8c1.55-2.85 3.9-4.4 6.5-4.4s4.95 1.55 6.5 4.4c-1.55 2.85-3.9 4.4-6.5 4.4S3.05 10.85 1.5 8Z'],
        ['circle', { cx: 8, cy: 8, r: 2.1 }]
      ],
      // 未暴露：同一只眼睛压一道斜线（eye-off）——不靠颜色，形状本身就能分辨。
      'eye-off': [
        ['path', 'M1.5 8c1.55-2.85 3.9-4.4 6.5-4.4s4.95 1.55 6.5 4.4c-1.55 2.85-3.9 4.4-6.5 4.4S3.05 10.85 1.5 8Z'],
        ['circle', { cx: 8, cy: 8, r: 2.1 }],
        ['path', 'M2.3 2.3 13.7 13.7']
      ],
      // 上锁：闭合的锁——锁梁两端都落回锁体，锁体上方是完整的「∩」。
      lock: [
        ['rect', { x: 3.3, y: 7.1, width: 9.4, height: 6.3, rx: 1.3 }],
        ['path', 'M5.4 7.1V4.6a2.6 2.6 0 0 1 5.2 0v2.5'],
        ['path', 'M8 9.5v1.6']
      ],
      // 未锁：开锁——锁梁整体抬起、右端悬空在锁体上方，缺口和高度差都看得见。
      unlock: [
        ['rect', { x: 3.3, y: 7.1, width: 9.4, height: 6.3, rx: 1.3 }],
        ['path', 'M5.4 7.1V4.2a2.6 2.6 0 0 1 4.9-1.4'],
        ['path', 'M8 9.5v1.6']
      ],
      // 删除的二次确认：三角感叹号（同一个按钮换图标，不换文字）。
      warning: [
        ['path', 'M8 2.3 14.4 13.2H1.6Z'],
        ['path', 'M8 6.1v3.2'],
        ['path', 'M8 11.6v.01']
      ]
    };

    function ParamActionGlyph(props) {
      const name = String((props && props.name) || '');
      const shapes = PARAM_GLYPHS[name] || [];
      return h('svg', {
        viewBox: '0 0 16 16',
        width: 14,
        height: 14,
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.6,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': 'true',
        focusable: 'false',
        'data-param-glyph': name || undefined,
        style: { display: 'block', flex: 'none' }
      }, shapes.map(([tag, spec], at) => (tag === 'circle'
        ? h('circle', { key: at, cx: spec.cx, cy: spec.cy, r: spec.r })
        : tag === 'rect'
          ? h('rect', { key: at, x: spec.x, y: spec.y, width: spec.width, height: spec.height, rx: spec.rx })
          : h('path', { key: at, d: spec }))));
    }

    /** 操作列里的图标按钮：悬停立刻出说明（原生 title 有延迟，不用）。 */
    function ParamActionButton(props) {
      const tip = useInstantTip(String((props && props.tip) || ''), { width: 260 });
      return h(React.Fragment, null,
        h('button', Object.assign({}, props && props.attributes, {
          ref: tip.ref,
          type: 'button',
          className: props && props.className,
          style: props && props.style,
          disabled: props && props.disabled,
          onClick: props && props.onClick
        }, tip.handlers), props && props.children),
        tip.node
      );
    }

    /** 方框标题旁的锁按钮样式：锁紧贴标题，占位与标题行其它操作一致。 */
    const LOCK_BUTTON_STYLE = { flex: 'none', padding: 0, fontSize: 12, lineHeight: '18px' };

    /**
     * 方框标题旁的锁：闭锁 / 开锁两套形状（形状差异，不靠颜色），
     * 说明走即时气泡 —— 原生 title 有约 1 秒延迟，和别的按钮不一致。
     */
    function BoxLockButton(props) {
      const p = props || {};
      const tip = useInstantTip(String(p.tip || ''), { width: 260 });
      const button = h('button', Object.assign({}, p.attributes, {
        ref: tip.ref,
        type: 'button',
        className: p.className || MC.iconButton,
        style: p.style || LOCK_BUTTON_STYLE,
        disabled: p.disabled,
        onClick: p.onClick
      }, tip.handlers), h(ParamActionGlyph, { name: p.locked ? 'lock' : 'unlock' }));
      // 没弹气泡时直接返回按钮：标题行的最后一个子元素仍是 <button>（结构断言不用改）。
      return tip.node ? h(React.Fragment, null, button, tip.node) : button;
    }

    /**
     * 模型行那个「删除」图标按钮：常规参数表 / enum 选项表 / 质量挡位表的删除按钮
     * 全部复用它 —— 同一个组件、同一套样式（iconButtonDanger + 垃圾桶图标）。
     * 二次确认不换文字：confirming 时同一个按钮换成警告图标，再点才真删。
     */
    function RowDeleteButton(props) {
      const p = props || {};
      const tip = useInstantTip(String(p.tip || ''), { width: 260 });
      const button = h('button', Object.assign({}, p.attributes, {
        ref: tip.ref,
        type: 'button',
        className: p.className || (MC.iconButton + ' ' + MC.iconButtonDanger),
        style: p.style,
        disabled: p.disabled,
        onClick: p.onClick
      }, tip.handlers), p.confirming
        ? h(ParamActionGlyph, { name: 'warning' })
        : (IconTrash ? h(IconTrash, { size: 14 }) : '\u00d7'));
      return tip.node ? h(React.Fragment, null, button, tip.node) : button;
    }

    /** 行内文本元素 + 即时气泡（元素本身不变，气泡节点跟在后面）。 */
    function TipSpan(props) {
      const p = props || {};
      const tip = useInstantTip(String(p.tip || ''), p.tipOptions || { width: 260 });
      const node = h('span', Object.assign({}, p.attributes, {
        ref: tip.ref,
        className: p.className,
        style: p.style
      }, tip.handlers), p.children);
      return tip.node ? h(React.Fragment, null, node, tip.node) : node;
    }

    /** 普通按钮 + 即时气泡（seat 皮肤里的图标按钮用，原生 title 不再出现）。 */
    function TipButton(props) {
      const p = props || {};
      const tip = useInstantTip(String(p.tip || ''), p.tipOptions || { width: 260 });
      const node = h('button', Object.assign({}, p.attributes, {
        ref: tip.ref,
        type: 'button',
        className: p.className,
        style: p.style,
        disabled: p.disabled,
        onClick: p.onClick
      }, tip.handlers), p.children);
      return tip.node ? h(React.Fragment, null, node, tip.node) : node;
    }

    /**
     * 带即时气泡的一行参数（label + 一个控件）。
     * 控件仍是这一行的第二个子元素（和 paramLine 的结构一致），气泡节点挂在行尾、不占位。
     */
    function TipFieldRow(props) {
      const p = props || {};
      const tip = useInstantTip(String(p.tip || ''), p.tipOptions || { width: 300 });
      const control = p.control === 'select'
        ? h('select', Object.assign({}, p.attributes, {
          ref: tip.ref,
          className: p.controlClassName,
          style: p.controlStyle,
          disabled: p.disabled,
          value: p.value,
          onChange: p.onChange
        }, tip.handlers), p.options)
        : h('input', Object.assign({}, p.attributes, {
          ref: tip.ref,
          className: p.controlClassName,
          type: p.type || 'text',
          spellCheck: false,
          style: p.controlStyle,
          disabled: p.disabled,
          value: p.value,
          placeholder: p.placeholder,
          onChange: p.onChange
        }, tip.handlers));
      return h('div', {
        'data-param-row': p.rowKey || undefined,
        style: PARAM_ROW_STYLE
      }, h(ParamLabel, { className: MC.modelFieldLabel, style: p.labelStyle, text: p.label }), control, tip.node);
    }

    /** 「比例 / 档位另写一个字段」行：输入框 + 可选来源下拉，气泡挂在输入框上。 */
    function TipSecondRow(props) {
      const p = props || {};
      const tip = useInstantTip(String(p.tip || ''), p.tipOptions || { width: 300 });
      const input = h('input', Object.assign({}, p.attributes, {
        ref: tip.ref,
        className: p.controlClassName,
        type: 'text',
        spellCheck: false,
        style: p.controlStyle,
        disabled: p.disabled,
        value: p.value,
        placeholder: p.placeholder,
        onChange: p.onChange
      }, tip.handlers));
      return h('div', {
        'data-param-row': p.rowKey || undefined,
        style: PARAM_ROW_STYLE
      }, h(ParamLabel, { className: MC.modelFieldLabel, style: p.labelStyle, text: p.label }), input, p.secondary || null, tip.node);
    }

    /**
     * 「?」帮助按钮的通用外壳：圆形 helpButton + 即时气泡。
     * 协议地址与鉴权方式共用同一套样式，但各自持有自己的 hover 处理器——
     * 悬停相邻按钮不会把问号带进 hover 态。
     */
    function HelpTip(props) {
      const text = String((props && props.text) || '');
      const label = String((props && props.label) || '');
      const tip = useInstantTip(text, { width: 300 });
      return h('button', Object.assign({
        ref: tip.ref,
        type: 'button',
        className: (props && props.className) || MC.helpButton,
        'aria-label': label,
        // 读屏器同样能拿到完整说明，不必靠悬停。
        'aria-description': text,
        onClick: (event) => { if (event && typeof event.preventDefault === 'function') event.preventDefault(); }
      }, props && props.attributes, tip.handlers), '?', tip.node);
    }

    /**
     * 协议 label 右侧的问号：三条真实地址收进即时气泡，一行一条，不再各占一行版面。
     * 与 label 全名同一套自绘气泡（原生 title 有约 1 秒延迟）。
     */
    function RouteHelp(props) {
      return h(HelpTip, {
        text: String((props && props.text) || ''),
        label: String((props && props.label) || ''),
        className: (props && props.className) || MC.helpButton,
        attributes: { 'data-route-help': '' }
      });
    }

    function MoHelp({ text }) {
      if (!text) return null;
      const glyph = IconInfo ? h(IconInfo, { size: 14, 'aria-hidden': true })
        : h('svg', { width: 14, height: 14, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true },
          h('circle', { cx: 8, cy: 8, r: 6.4, stroke: 'currentColor', strokeWidth: 1.2 }),
          h('circle', { cx: 8, cy: 5, r: 0.85, fill: 'currentColor' }),
          h('path', { d: 'M8 7.4v3.5', stroke: 'currentColor', strokeWidth: 1.3, strokeLinecap: 'round' }));
      const style = { width: 20, height: 20, minWidth: 0, padding: 0, flex: 'none',
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center', color: 'var(--dsw-alias-label-caption)' };
      if (DshTooltip) {
        return h(DshTooltip, { label: text, side: 'top', gap: 4, maxWidth: 300, portal: true, openOnClick: true },
          h(DshButton || 'button', { type: 'button', ...(DshButton && { variant: 'ghost', size: 'sm' }),
            style, 'aria-label': text }, glyph));
      }
      return h(TipSpan, { tip: text, style, attributes: { role: 'img', tabIndex: 0, 'aria-label': text }, children: glyph });
    }

    /**
     * Codex skin for the image seat. It reuses the global cmes-* classes and the
     * DOM shape already injected by dsh-codex-model-effort-selector, so both
     * seats read as one skin. The star opens prompt settings and the gear
     * opens size and other preferences.
     */
    function imagePreferences({ t, defaults, saveDefaults, codex }) {
      return [
        h(ImagePreferenceRow, {
          key: 'outputLimit', codex, label: t('seat.outputLimit'), help: t('seat.outputLimitHelp'),
          checked: defaults.outputLimit !== false, onChange: (outputLimit) => saveDefaults({ outputLimit })
        }),
        h(ImagePreferenceRow, {
          key: 'generationProtection', codex, label: t('seat.generationProtection'), help: t('seat.generationProtectionHelp'),
          checked: defaults.generationProtection !== false, onChange: (generationProtection) => saveDefaults({ generationProtection })
        }),
        h(ImagePreferenceRow, {
          key: 'proactiveRead', codex, label: t('seat.proactiveRead'), help: t('seat.proactiveReadHelp'),
          checked: defaults.proactiveRead === true, onChange: (proactiveRead) => saveDefaults({ proactiveRead })
        })
      ];
    }

    function ImagePreferenceRow({ label, help, checked, disabled, onChange, codex }) {
      return h('div', { className: codex ? 'cmes-row' : MS.option + ' ' + MS.modelOption,
        style: codex ? STATIC_ROW_STYLE : undefined },
        h('span', { className: codex ? 'cmes-rowName' : MS.optionCopy,
          style: { display: 'inline-flex', alignItems: 'center', gap: 4 } },
          h('span', { className: codex ? undefined : MS.modelName }, label), h(MoHelp, { text: help })),
        h('input', { type: 'checkbox', checked, disabled,
          'aria-label': label, 'aria-description': help,
          style: { accentColor: 'var(--dsw-alias-state-business-primary, #3989f6)', width: 16, height: 16 },
          onChange: (event) => onChange(event.target.checked) }));
    }

    /** 表格列宽：参数名 / 类型 / 默认值 / 描述 / 操作。表头与表体共用这一份。 */
    const COMMON_PARAM_COLUMNS = 'minmax(0, 1.35fr) 92px minmax(0, .9fr) minmax(0, 1.6fr) 88px';
    /** 行最小高度：参数行与子表的一行（挡位 / 选项）都按这个高度走，一行一行等高。 */
    const COMMON_PARAM_ROW_HEIGHT = 48;
    /** 表头与表体共用的网格：同一套列宽 + 同一个列间距。 */
    const COMMON_PARAM_GRID = {
      display: 'grid', gridTemplateColumns: COMMON_PARAM_COLUMNS, columnGap: 8,
      alignItems: 'center', minWidth: 0
    };
    const COMMON_PARAM_HEAD = Object.assign({}, COMMON_PARAM_GRID, {
      padding: '4px 8px',
      borderBottom: '.5px solid var(--dsw-alias-border-l3)'
    });
    /** 单元格：超宽一律截断（悬停气泡给全文）。 */
    const COMMON_PARAM_CELL = {
      minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap'
    };
    const COMMON_PARAM_CONTROL = {
      width: '100%', minWidth: 0, boxSizing: 'border-box',
      height: 28, padding: '2px 6px', fontSize: 12,
      overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap'
    };
    const COMMON_PARAM_ACTION = {
      flex: 'none', width: 24, height: 24, padding: 0,
      display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
      fontSize: 13, lineHeight: 1
    };
    const commonHeadCell = (text, key) => h('span', {
      key,
      className: MC.modelFieldLabel,
      style: {
        fontSize: 11, lineHeight: '16px', opacity: 0.72, minWidth: 0,
        overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
        // 只有表头居中；表体保持左对齐（操作列是图标按钮，不算文字对齐）。
        textAlign: 'center'
      }
    }, text);
    /**
     * 子表（质量挡位 / enum 选项）与「常规」参数表同一套 grid：
     * 同一个 grid 容器（列宽固定 + 列间距固定）、同样的表头居中、
     * 同样的行高与单元格截断，末尾一列留给删除。
     */
    const SUBTABLE_COLUMNS = 'minmax(0, 1.4fr) minmax(0, 1.1fr) 84px 88px';
    const SUBTABLE_GRID = {
      display: 'grid', gridTemplateColumns: SUBTABLE_COLUMNS, columnGap: 8,
      alignItems: 'center', minWidth: 0
    };
    const SUBTABLE_HEAD = Object.assign({}, SUBTABLE_GRID, {
      padding: '4px 8px',
      borderBottom: '.5px solid var(--dsw-alias-border-l3)'
    });
    /** 表体行：与参数行同高，行间一条细线（首行不画，靠表头的下边线分隔）。 */
    const subtableRow = (first) => Object.assign({}, SUBTABLE_GRID, {
      minHeight: COMMON_PARAM_ROW_HEIGHT,
      padding: '0 8px',
      borderTop: first ? undefined : '.5px solid var(--dsw-alias-border-l3)'
    });
    /** 子表外框：与「常规」参数表同一个边框 + 圆角 + 裁切。 */
    const SUBTABLE_FRAME = {
      display: 'grid', gap: 0, minWidth: 0,
      border: '.5px solid var(--dsw-alias-border-l3)',
      borderRadius: 'var(--dsw-radius-md, 8px)',
      overflow: 'hidden'
    };
    /** 只读的值格（enum 的「值」= 真正发出去的字符串）：与表体其它格子同一套截断。 */
    const SUBTABLE_VALUE = Object.assign({}, COMMON_PARAM_CELL, {
      fontSize: 12, lineHeight: '16px', color: 'var(--dsw-alias-label-secondary)',
      fontFamily: 'var(--ds-font-family-code, ui-monospace, monospace)'
    });

    function PromptPresetMenu({ title, t, codex, presets, value, busy, onChoose, onEdit, checkMark }) {
      const labelText = (label, icon) => {
        const text = h('span', { style: { ...COMMON_PARAM_CELL,
          font: 'var(--dsw-font-xxs-12, 12px/1.5 sans-serif)', color: 'var(--dsw-alias-label-primary)' } }, label);
        return icon ? h('span', { style: { display: 'inline-flex', alignItems: 'center', gap: 6, minWidth: 0 } },
          mediaGlyph({ size: 14 }, icon, { viewBox: '0 0 24 24', strokeWidth: 1.7, style: { flex: 'none' } }), text) : text;
      };
      const gear = [
        h('path', { d: 'm10 3-.7 2.5-1.8 1L5 5.8l-2 3.4 1.8 1.8v2L3 14.8l2 3.4 2.5-.7 1.8 1 .7 2.5h4l.7-2.5 1.8-1 2.5.7 2-3.4-1.8-1.8v-2L21 9.2l-2-3.4-2.5.7-1.8-1L14 3Z' }),
        h('circle', { cx: 12, cy: 12, r: 3 })
      ];
      const row = ({ id, name }) => h('button', {
        key: id, type: 'button', role: 'menuitemradio', 'aria-checked': value === id, disabled: busy,
        className: codex ? 'cmes-model' + (value === id ? ' sel' : '')
          : MS.option + (value === id ? ' ' + MS.selected : ''), onClick: () => onChoose(id)
      }, labelText(name), checkMark(value === id));
      return h('div', { role: 'menu', 'aria-label': title },
        h('div', { style: { maxHeight: 'min(200px, 32vh)', overflowY: 'auto', overscrollBehavior: 'contain' } },
          presets.map(row)),
        h('button', { type: 'button', role: 'menuitem', className: codex ? 'cmes-model' : MS.option,
          disabled: busy, onClick: onEdit }, labelText(t('seat.editPromptPresets'), gear)));
    }

    function PresetDialog({ title, onClose, children }) {
      const ref = React.useRef(null);
      React.useLayoutEffect(() => {
        const dialog = ref.current;
        dialog.showModal();
        return () => dialog.close();
      }, []);
      return createPortal(h('dialog', { ref, 'aria-label': title, onCancel: (event) => {
        event.stopPropagation();
        event.preventDefault();
        onClose();
      }, style: { margin: 'auto', width: 'min(560px, 90vw)', maxHeight: '80vh', overflowY: 'auto',
        boxSizing: 'border-box', padding: 20, borderRadius: 12, border: '1px solid var(--dsw-alias-border-l3)',
        background: 'var(--dsw-alias-bg-module-platform)', color: 'var(--dsw-alias-label-primary)' } }, children), document.body);
    }

    function PromptPresetEditor({ presets, t, onSave, onClose }) {
      const [draft, setDraft] = React.useState(null);
      const [removing, setRemoving] = React.useState(null);
      const [saving, setSaving] = React.useState(false);
      const [error, setError] = React.useState('');
      const dismiss = () => {
        if (saving) return;
        setDraft(null);
        setRemoving(null);
        setError('');
      };
      const persist = async (change) => {
        setSaving(true);
        setError('');
        try {
          await onSave(change);
          setDraft(null);
          setRemoving(null);
        } catch (cause) {
          setError(serverErrorText(t, cause));
        } finally {
          setSaving(false);
        }
      };
      const failure = error && h('div', { role: 'alert', className: MC.error }, error);
      const icon = (label, glyph, action) => h('button', { type: 'button', title: label, 'aria-label': label,
        className: MC.iconButton, style: COMMON_PARAM_ACTION, onClick: action }, mediaGlyph({}, [h('path', { d: glyph })]));
      const action = (key, fn, disabled) => h('button', { type: 'button', className: MC.secondaryButton,
        onClick: fn, disabled: disabled || saving }, t(key));
      const bar = { display: 'flex', alignItems: 'center', gap: 8 };
      const columns = { gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 2fr) 60px' };
      const valueCell = (value) => h('td', { style: { minWidth: 0, padding: 0 } },
        h('span', { className: MC.input, title: value,
          style: { ...COMMON_PARAM_CONTROL, display: 'block', alignContent: 'center' } }, value));
      const footer = { ...bar, justifyContent: 'flex-end', marginTop: 16 };
      const save = () => {
        const entry = { ...draft, name: draft.name.trim() };
        return persist((items) => items.some((p) => p.id === entry.id)
          ? items.map((p) => p.id === entry.id ? entry : p) : [...items, entry]);
      };
      return h(PresetDialog, { title: t('seat.editPromptPresets'), onClose },
        h('div', { style: { ...bar, justifyContent: 'space-between' } }, h('strong', null, t('seat.menuPromptPresets')),
          icon(t('seat.addPromptPreset'), 'M8 3v10M3 8h10', () => setDraft({ id: makeId(), name: '', content: '' }))),
        h('div', { className: 'scrollable', style: { ...SUBTABLE_FRAME, display: 'block', boxSizing: 'border-box',
          height: 'min(280px, 50vh)', overflowY: 'auto', overscrollBehavior: 'contain', marginTop: 12 } },
          h('table', { 'aria-label': t('seat.menuPromptPresets'), style: { display: 'block', width: '100%', borderSpacing: 0 } },
            h('thead', { style: { display: 'block', position: 'sticky', top: 0, zIndex: 1,
              background: 'var(--dsw-alias-bg-module-platform)' } },
              h('tr', { style: { ...COMMON_PARAM_HEAD, ...columns } },
                ['seat.presetName', 'seat.presetContent', 'form.paramActions'].map((key) =>
                  h('th', { key, scope: 'col', style: { minWidth: 0, padding: 0, fontWeight: 'inherit' } },
                    commonHeadCell(t(key), key))))),
            h('tbody', { style: { display: 'block' } }, presets.map((item, index) =>
              h('tr', { key: item.id, style: { ...subtableRow(index === 0), ...columns } },
                valueCell(item.name), valueCell(item.content),
                h('td', { style: { ...bar, gap: 4, justifyContent: 'center', padding: 0 } },
                  icon(t('action.edit'), 'M3 10.5 10.5 3l2.5 2.5L5.5 13H3zM9 4.5 11.5 7', () => setDraft({ ...item })),
                  icon(t('action.delete'), 'M2 4h12M6 4V2h4v2M4 4l.7 10h6.6L12 4M7 7v4M9 7v4', () => setRemoving(item)))))))),
        h('div', { style: footer }, action('picker.close', onClose)),
        draft && h(PresetDialog, { title: t('seat.editPromptPresets'), onClose: dismiss },
          h('label', { style: { display: 'grid', gap: 4 } }, t('seat.presetName'),
            h('input', { className: MC.input, autoFocus: true, value: draft.name,
              onChange: (e) => setDraft({ ...draft, name: Array.from(e.target.value).slice(0, 20).join('') }) })),
          h('label', { style: { display: 'grid', gap: 4, marginTop: 12 } }, t('seat.presetContent'),
            h('textarea', { className: MC.input, rows: 6, style: { height: 'auto', resize: 'vertical' }, value: draft.content,
              onChange: (e) => setDraft({ ...draft, content: e.target.value }) })),
          h('small', { className: MC.advancedHint }, t('seat.presetPlaceholderHelp', { slot: '{prompt}' })),
          failure, h('div', { style: footer }, action('form.cancel', dismiss),
            action('form.save', save, !draft.name.trim() || !draft.content.trim()))),
        removing && h(PresetDialog, { title: t('form.paramConfirmRemove'), onClose: dismiss },
          h('strong', null, t('delete.title', { name: removing.name })),
          failure, h('div', { style: footer }, action('form.cancel', dismiss), action('action.delete', () =>
            persist((items) => items.filter((p) => p.id !== removing.id))))));
    }

    function mediaGlyph(props, children, attributes = {}) {
      const size = Number(props?.size) || 16;
      return h('svg', {
        width: size, height: size, viewBox: '0 0 16 16', fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.3,
        strokeLinecap: 'round', strokeLinejoin: 'round',
        'aria-hidden': 'true', focusable: 'false', className: props?.className,
        ...attributes
      }, ...children);
    }


    function useImagePromptPresets(defaults, t, saveDefaults, closeMenu) {
      const [editing, setEditing] = React.useState(false);
      const presets = defaults.promptPresets?.image || [];
      const active = presets.find((item) => item.id === defaults.promptPresetId);
      // A fixed preset temporarily masks the preference without overwriting it.
      const fixed = Boolean(active && !active.content.includes('{prompt}'));
      const optimized = !fixed && defaults.promptOptimization !== false;
      const title = t('seat.menuPromptPresets');
      const onChoose = (id) => saveDefaults({ promptPresetId: id === active?.id ? '' : id });
      const onSave = async (change) => {
        if (!imageStoreLoaded) await loadImageStore(t);
        if (!imageStoreLoaded) throw new Error(t('errors.saveFailed'));
        const current = readImageStore();
        const libraries = current.defaults.promptPresets || {};
        const image = change(libraries.image || []);
        const next = { ...current.defaults, promptPresets: { ...libraries, image } };
        if (!image.some((item) => item.id === next.promptPresetId)) delete next.promptPresetId;
        await writeImageStore({ ...current, defaults: next }, t, true);
      };
      return {
        enabled: Boolean(active || optimized),
        caption: active?.name || t(optimized ? 'seat.aiOptimize' : 'seat.off'),
        presetName: active?.name || t('seat.notSelected'),
        optimizationRow: (codex) => h(ImagePreferenceRow, {
          key: 'optimize', codex, label: t('seat.aiOptimize'), help: t('seat.promptOptimizationHelp', { slot: '{prompt}' }),
          checked: optimized, disabled: fixed, onChange: (promptOptimization) => saveDefaults({ promptOptimization })
        }),
        menu: (codex, checkMark) => h(PromptPresetMenu, { t, codex, title, checkMark, presets, value: active?.id, onChoose,
          onEdit: () => { closeMenu(); setEditing(true); } }),
        editor: editing && h(PromptPresetEditor, { t, presets, onSave, onClose: () => setEditing(false) })
      };
    }

    function CodexImageSeat(props) {
      const t = props.t || fallbackTranslate;
      const store = props.store || { providers: [], active: { providerId: '', model: '' }, defaults: normalizeDefaults(null) };
      const setStore = typeof props.setStore === 'function' ? props.setStore : () => {};
      const seatView = deriveSeatView(store, t, props.qualitySpec);
      const defaults = seatView.defaults;
      const active = seatView.active;
      const activeProvider = seatView.activeProvider;
      const activeModelName = seatView.activeModelName;
      const triggerLabel = seatView.triggerLabel;
      const activeSpec = seatView.qualitySpec;
      const levels = qualityRailLevels(activeSpec);
      const hasQuality = levels.length > 0;
      // The locked Ultra rail is purely visual. It does not add a quality level.
      const lockedUltra = !hasQuality && Boolean(activeModelName);
      const showRail = hasQuality || lockedUltra;

      // The visual peak is always "Ultra", whatever the backend calls its top
      // stop (high/max/xhigh/...). The stored value and request are untouched.
      const topLevelValue = levels.length > 1 ? levels[levels.length - 1].value : null;
      const topLevelLabel = levels.length ? (levels[levels.length - 1].label || levels[levels.length - 1].value) : '';
      const lowerHasUltra = levels.slice(0, -1).some((level) => (
        String(level.value || '').trim().toLowerCase() === 'ultra'
        || String(level.label || '').trim().toLowerCase() === 'ultra'
      ));
      const codexQualityLabel = (value) => (
        topLevelValue !== null && qualityValueFor(value, activeSpec) === topLevelValue
          ? (lowerHasUltra ? topLevelLabel : 'Ultra')
          : qualityLabelFor(value, activeSpec, t)
      );
      // Ultra is a frontend skin: whatever id the backend uses for its top
      // stop, the label and its violet ink both use the codex peak bucket.
      const codexVisualValue = (value) => (
        lockedUltra || (topLevelValue !== null && qualityValueFor(value, activeSpec) === topLevelValue)
          ? 'max'
          : value
      );

      function isDarkNow() {
        try {
          return typeof document !== 'undefined' && document.body != null
            && typeof document.body.hasAttribute === 'function'
            && document.body.hasAttribute('data-ds-dark-theme');
        } catch (_error) { return false; }
      }
      const [dark, setDark] = React.useState(isDarkNow());
      React.useEffect(() => {
        if (typeof MutationObserver === 'undefined' || typeof document === 'undefined' || !document.body) return undefined;
        const observer = new MutationObserver(() => setDark(isDarkNow()));
        observer.observe(document.body, { attributes: true, attributeFilter: ['data-ds-dark-theme'] });
        return () => observer.disconnect();
      }, []);
      const [open, setOpen] = React.useState(false);
      const [pane, setPane] = React.useState('quality');
      const [view, setView] = React.useState(1);
      const [subProvider, setSubProvider] = React.useState(null);
      const [query, setQuery] = React.useState('');
      const [highlight, setHighlight] = React.useState(0);
      const [preview, setPreview] = React.useState(null);
      const [message, setMessage] = React.useState(false);
      const [bloom, setBloom] = React.useState(0);
      const [widthDraft, setWidthDraft] = React.useState('');
      const [heightDraft, setHeightDraft] = React.useState('');
      const [menuPos, setMenuPos] = React.useState(null);
      const [hoveredDot, setHoveredDot] = React.useState(-1);
      const [present, setPresent] = React.useState(false);
      const [pressed, setPressed] = React.useState(false);
      const triggerRef = React.useRef(null);
      const popoverRef = React.useRef(null);
      const railRef = React.useRef(null);
      const dustMotionRef = React.useRef(null);
      const searchRef = React.useRef(null);
      const messageTimer = React.useRef(0);
      const dragRef = React.useRef(null);
      const seenIndexRef = React.useRef(null);

      const value = qualityValueFor(defaults.quality, activeSpec);
      const levelIndex = Math.max(0, levels.findIndex((level) => level.value === value));
      const displayed = preview !== null ? preview : value;
      const displayIndex = Math.max(0, levels.findIndex((level) => level.value === displayed));
      const fraction = lockedUltra ? 1
        : (levels.length > 1 ? displayIndex / (levels.length - 1) : 0);
      const peak = lockedUltra || (levels.length > 1 && displayIndex === levels.length - 1);
      const qualityLabel = lockedUltra ? 'Ultra' : codexQualityLabel(value);
      const displayLabel = lockedUltra ? qualityLabel : codexQualityLabel(displayed);
      const sparkles = React.useMemo(() => buildCodexSparkles(22), []);
      const bloomMotes = React.useMemo(() => buildCodexBloom(18), []);
      const hasAnyModel = seatView.hasAnyModel;
      const selectedAuto = active.model === 'auto';
      const showAutoRow = hasAnyModel;
      const activeProviderForPage = subProvider && String(subProvider).charAt(0) !== '_'
        ? store.providers.find((provider) => provider.id === subProvider) || null
        : null;
      const isPromptPage = subProvider === '__prompt';
      const isPresetPage = subProvider === '__presets';
      const isSettingsPage = subProvider === '__settings';
      const isSizePage = subProvider === '__size';
      const isMorePage = subProvider === '__more';
      const sizeSubPage = typeof subProvider === 'string' && subProvider.indexOf('__size-') === 0
        ? subProvider.slice('__size-'.length)
        : '';

      const closeMenu = () => {
        setOpen(false);
      };

      React.useLayoutEffect(() => {
        if (open) { setPresent(true); return undefined; }
        /* Keep the visible page intact during the close animation; reset it
         * underneath the hidden popover so reopening starts on quality. */
        const timer = setTimeout(() => {
          setPresent(false);
          setPane('quality');
          setView(1);
          setSubProvider(null);
          setQuery('');
          setMessage(false);
        }, 180);
        return () => clearTimeout(timer);
      }, [open]);

      const saveDefaults = (patch) => commitSeatDefaults(store, defaults, setStore, patch, t);
      const promptPresets = useImagePromptPresets(defaults, t, saveDefaults, closeMenu);
      const isTopQuality = (value) => levels.length > 1
        && levels.findIndex((level) => level.value === value) === levels.length - 1;
      const flashPeakWarning = (nextValue, previousValue) => {
        const wasTop = isTopQuality(previousValue);
        const nowTop = isTopQuality(nextValue);
        if (messageTimer.current) { clearTimeout(messageTimer.current); messageTimer.current = 0; }
        if (nowTop && !wasTop) {
          setMessage(true);
          messageTimer.current = setTimeout(() => { messageTimer.current = 0; setMessage(false); }, 1800);
        } else if (!nowTop) {
          setMessage(false);
        }
      };
      const chooseQuality = (nextValue) => {
        const wanted = activeSpec ? qualityValueFor(nextValue, activeSpec) : nextValue;
        flashPeakWarning(wanted, value);
        saveDefaults({ quality: wanted });
        setPreview(null);
      };
      const chooseModel = (providerId, model) => {
        commitSeatModel(store, defaults, setStore, providerId, model, t);
        setPane('quality');
        setView(1);
        setSubProvider(null);
        setQuery('');
        setPreview(null);
      };
      const chooseAuto = () => {
        chooseModel(activeProvider ? activeProvider.id : '', 'auto');
      };
      const openProvider = (providerId) => {
        setSubProvider(providerId);
        setView(2);
        setQuery('');
        setHighlight(0);
      };
      const openOptions = (target) => {
        setPane('models');
        setSubProvider(target);
        setView(2);
        setQuery('');
      };
      const goBack = () => {
        if (isPresetPage) { setSubProvider('__prompt'); return; }
        if (sizeSubPage) { setSubProvider('__size'); return; }
        if (isSizePage || isMorePage) { setSubProvider('__settings'); return; }
        if (isSettingsPage || isPromptPage) setPane('quality');
        setView(1);
        setSubProvider(null);
        setQuery('');
        setHighlight(0);
      };

      // 弹层定位：贴住触发器右缘向上展开（生图席在输入区最右侧）。
  React.useLayoutEffect(() => {
        // 关闭时保留最后一次位置给退场动画用；清空会 .closed 的过渡在
        // left:0/bottom:40 的兜底位置播放，看起来就是左下角闪一下。
  if (!open) return undefined;
        const place = () => {
          const trigger = triggerRef.current;
          if (!trigger || typeof trigger.getBoundingClientRect !== 'function') return;
          setMenuPos(codexPlacement(
            trigger.getBoundingClientRect(),
            { width: window.innerWidth, height: window.innerHeight },
            CODEX_POPOVER_WIDTH,
            CODEX_MARGIN
          ));
        };
        place();
        window.addEventListener('scroll', place, true);
        window.addEventListener('resize', place);
        const observer = typeof ResizeObserver !== 'undefined'
          ? new ResizeObserver(() => place())
          : null;
        if (observer && triggerRef.current) observer.observe(triggerRef.current);
        return () => {
          window.removeEventListener('scroll', place, true);
          window.removeEventListener('resize', place);
          if (observer) observer.disconnect();
        };
      }, [open, pane]);

      // 外部点击 / Escape 逐层退避。
  React.useEffect(() => {
        if (!open) return undefined;
        const onPointerDown = (event) => {
          const trigger = triggerRef.current;
          const popover = popoverRef.current;
          if (trigger && trigger.contains(event.target)) return;
          if (popover && popover.contains(event.target)) return;
          closeMenu();
        };
        const onKey = (event) => {
          if (event.key !== 'Escape') return;
          event.stopPropagation();
          event.preventDefault();
          if (pane === 'models' && view === 2) goBack();
          else if (pane === 'models') setPane('quality');
          else closeMenu();
        };
        document.addEventListener('mousedown', onPointerDown);
        document.addEventListener('keydown', onKey, true);
        return () => {
          document.removeEventListener('mousedown', onPointerDown);
          document.removeEventListener('keydown', onKey, true);
        };
      }, [open, pane, view, subProvider]);

      // Codex does not move focus when entering a provider's model page.
      // Focusing the search box 40ms into the slide scrolled the incoming page
      // and made the transition look faster and jittery; leave focus alone.

      // 抵达峰值档时触发一次绽开；打开时本来就停在峰值不炸。
  React.useEffect(() => {
        if (!open || !levels.length) { seenIndexRef.current = null; return; }
        const previous = seenIndexRef.current;
        seenIndexRef.current = displayIndex;
        if (previous === null) return;
        if (displayIndex === levels.length - 1 && previous !== displayIndex) {
          setBloom((count) => count + 1);
        }
      }, [open, displayIndex, levels.length, displayed]);

      React.useEffect(() => () => {
        if (messageTimer.current) clearTimeout(messageTimer.current);
      }, []);

      // Match dsh-codex-selector: closing pauses the same dust field, so
      // reopening resumes at its existing phase and speed.
      React.useLayoutEffect(() => {
        if (!showRail || !railRef.current) return undefined;
        const motion = createCodexDustMotion(railRef.current, sparkles);
        dustMotionRef.current = motion;
        return () => {
          motion.destroy();
          dustMotionRef.current = null;
        };
      }, [showRail, sparkles, props.sessionId]);

      React.useLayoutEffect(() => {
        dustMotionRef.current?.setState({
          active: open && pane === 'quality',
          fast: promptPresets.enabled,
          peak
        });
      }, [open, showRail, pane, promptPresets.enabled, peak, props.sessionId]);

      React.useLayoutEffect(() => {
        if (!hasQuality || !open || pane !== 'quality') dragRef.current?.cancel();
        return () => dragRef.current?.cancel();
      }, [hasQuality, open, pane, props.sessionId]);

      const commitSide = (side, text) => {
        const digits = String(text || '').replace(/[^0-9]/g, '');
        const number = Number(digits);
        if (!Number.isFinite(number) || number < IMAGE_MIN_SIDE || number > IMAGE_MAX_SIDE) return;
        saveDefaults(side === 'width' ? { width: number } : { height: number });
      };
      const fractionAt = (clientX, box = railRef.current?.getBoundingClientRect()) => {
        if (!box || box.width <= 30) return 0;
        return Math.max(0, Math.min(1, (clientX - box.left - 15) / (box.width - 30)));
      };
      const pointerDown = (event) => {
        if (!levels.length || dragRef.current) return;
        if (event && event.button !== undefined && event.button !== 0) return;
        if (event && typeof event.preventDefault === 'function') event.preventDefault();
        try { if (railRef.current && railRef.current.focus) railRef.current.focus({ preventScroll: true }); } catch (_error) { /* ignore */ }
        const pointerId = event && event.pointerId !== undefined ? event.pointerId : 0;
        setHoveredDot(-1);
        setPressed(true);
        dragRef.current = { pointerId: pointerId, startX: event ? event.clientX : 0, moved: false };
        const owns = (e) => dragRef.current && (e?.pointerId === undefined || e.pointerId === pointerId);
        const move = (e) => {
          if (!owns(e) || !Number.isFinite(e.clientX)) return;
          const drag = dragRef.current;
          if (!drag.moved) {
            if (Math.abs(e.clientX - drag.startX) < 3) return;
            drag.moved = true;
            railRef.current?.classList.add('dragging');
          }
          const ratio = fractionAt(e.clientX);
          railRef.current?.style.setProperty('--cmes-live', String(ratio));
          setPreview(levels[Math.round(ratio * (levels.length - 1))].value);
        };
        const endPress = () => {
          dragRef.current = null;
          document.removeEventListener('pointermove', move, true);
          document.removeEventListener('pointerup', finish, true);
          document.removeEventListener('pointercancel', cancel, true);
          window.removeEventListener('blur', cancel);
          railRef.current?.classList.remove('dragging');
          railRef.current?.style.removeProperty('--cmes-live');
          setPressed(false);
        };
        const finish = (e) => {
          if (!owns(e)) return;
          if (!Number.isFinite(e.clientX)) return cancel(e);
          const index = Math.round(fractionAt(e.clientX) * (levels.length - 1));
          endPress();
          chooseQuality(levels[index].value);
        };
        const cancel = (e) => {
          if (!owns(e)) return;
          endPress();
          setPreview(null);
        };
        dragRef.current.cancel = cancel;
        window.addEventListener('blur', cancel);
        document.addEventListener('pointermove', move, true);
        document.addEventListener('pointerup', finish, true);
        document.addEventListener('pointercancel', cancel, true);
      };
      const railKeyDown = (event) => {
        if (!levels.length) return;
        let next = displayIndex;
        if (event.key === 'ArrowRight' || event.key === 'ArrowUp') next += 1;
        else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') next -= 1;
        else if (event.key === 'Home') next = 0;
        else if (event.key === 'End') next = levels.length - 1;
        else return;
        event.preventDefault();
        chooseQuality(levels[Math.max(0, Math.min(levels.length - 1, next))].value);
      };

      const providerModels = activeProviderForPage
        ? activeProviderForPage.models.filter((model) => {
          const needle = query.trim().toLowerCase();
          if (!needle) return true;
          const display = modelDisplayName(activeProviderForPage, model).toLowerCase();
          if (model.toLowerCase().includes(needle) || display.includes(needle)) return true;
          let at = 0;
          for (const char of display) if (char === needle[at]) at += 1;
          return at === needle.length;
        })
        : [];
      const page2Rows = providerModels.length;
      const page1Rows = (showAutoRow ? 1 : 0) + store.providers.length;

      const checkIcon = (on) => h('span', { className: 'cmes-ck' },
        on ? h('svg', {
          viewBox: '0 0 24 24', 'aria-hidden': true,
          fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round'
        }, h('path', { d: 'm20 6-11 11-5-5' })) : null);
      const chevron = (cls) => h('svg', {
        className: cls, viewBox: '0 0 24 24', 'aria-hidden': true,
        fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round'
      }, h('path', { d: 'm9 18 6-6-6-6' }));
      const backChevron = h('svg', {
        className: 'cmes-iconSmall', viewBox: '0 0 24 24', 'aria-hidden': true,
        fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round'
      }, h('path', { d: 'm15 18-6-6 6-6' }));
      const downChevron = h('svg', {
        className: 'cmes-chev', viewBox: '0 0 24 24', 'aria-hidden': true,
        fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round'
      }, h('path', { d: 'm6 9 6 6 6-6' }));
      const starIcon = (cls, on) => h('svg', {
        className: (cls ? cls + ' ' : '') + 'cmes-star', viewBox: '0 0 24 24', 'aria-hidden': true,
        fill: on ? 'currentColor' : 'none', stroke: 'currentColor',
        strokeWidth: on ? 0.7 : 1.4, strokeLinejoin: 'round', strokeLinecap: 'round',
        style: { width: 16, height: 16, display: 'block', flex: 'none', margin: '0 auto' }
      },
        // Big centre sparkle plus the two small ones — the familiar AI mark.
        h('path', {
          d: 'M12 3.5c.85 5.1 2.45 6.7 7.55 7.55-5.1.85-6.7 2.45-7.55 7.55-.85-5.1-2.45-6.7-7.55-7.55 5.1-.85 6.7-2.45 7.55-7.55Z'
        }),
        h('path', {
          d: 'M19 1.5c.35 2.1 1.05 2.8 3.15 3.15-2.1.35-2.8 1.05-3.15 3.15-.35-2.1-1.05-2.8-3.15-3.15 2.1-.35 2.8-1.05 3.15-3.15Z'
        }),
        h('path', {
          d: 'M5 15.5c.35 2.1 1.05 2.8 3.15 3.15-2.1.35-2.8 1.05-3.15 3.15-.35-2.1-1.05-2.8-3.15-3.15 2.1-.35 2.8-1.05 3.15-3.15Z'
        }));
      // 其他设置工具用齿轮，避免和尺寸/全屏混淆。
    const sizeIcon = h('svg', {
        className: 'cmes-iconSmall', viewBox: '0 0 24 24', 'aria-hidden': true,
        fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round'
      },
        h('circle', { cx: 12, cy: 12, r: 3 }),
        h('path', {
          d: 'M19.4 15a1.7 1.7 0 0 0 .34 1.88l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06A1.7 1.7 0 0 0 15 19.4a1.7 1.7 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.7 1.7 0 0 0 9 19.4a1.7 1.7 0 0 0-1.88.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.7 1.7 0 0 0 4.6 9a1.7 1.7 0 0 0-.34-1.88l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.7 1.7 0 0 0 9 4.6a1.7 1.7 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1 1.51 1.7 1.7 0 0 0 1.88-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.7 1.7 0 0 0 19.4 9a1.7 1.7 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.51 1z'
        }));
      const imageIcon = h('svg', {
        viewBox: '0 0 24 24', 'aria-hidden': true,
        fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round',
        style: { width: 15, height: 15 }
      },
        h('rect', { x: 3, y: 4, width: 18, height: 16, rx: 2 }),
        h('circle', { cx: 8.2, cy: 9.2, r: 1.4 }),
        h('path', { d: 'M4 17l5-4.6 3.2 3 3.8-4.2L20 17' }));

      const visualDisplay = codexVisualValue(displayed);
      const fill = codexFillFor(visualDisplay, dark, displayIndex, levels.length);
      const ink = codexInkFor(visualDisplay, dark, displayIndex, levels.length);
      const railColors = {
        '--cmes-fill': fill,
        '--cmes-track': codexTrackFor(fill, dark),
        '--cmes-ink': ink,
        '--cmes-dot': 'var(--dsw-alias-label-caption,#b6b6b8)',
        '--cmes-mote': codexMixHex(fill, '#ffffff', dark ? 0.30 : 0.42),
        '--cmes-pos': String(fraction)
      };
      const triggerStyle = { '--cmes-ink': codexInkFor(codexVisualValue(value), dark, levelIndex, levels.length) };

      const autoRow = h(TipButton, {
        className: 'cmes-row',
        tip: t('seat.modelAutoHint'),
        onClick: chooseAuto,
        attributes: { 'aria-pressed': selectedAuto },
        children: [
          h('span', { className: 'cmes-rowName' }, t('seat.auto')),
          selectedAuto ? h('span', { className: 'cmes-rowDot', 'aria-hidden': true }) : null,
          null
        ]
      });
      const providerRows = store.providers.map((provider) => h('button', {
        key: provider.id, type: 'button', className: 'cmes-row',
        'aria-expanded': view === 2 && subProvider === provider.id,
        onClick: () => openProvider(provider.id)
      },
        h('span', { className: 'cmes-rowName' }, provider.name || t('section.unnamedProvider')),
        !selectedAuto && store.active.providerId === provider.id
          ? h('span', { className: 'cmes-rowDot', 'aria-hidden': true })
          : null,
        chevron('cmes-rowChev')
      ));
      const menuListRef = React.useRef(null);
      const measuredHeight = useCodexListHeight(menuListRef, view === 2 ? subProvider : null, open && pane === 'models');
      const page1RowsNode = h('div', {
        className: 'cmes-rows', style: CODEX_LIST_STYLE, ref: view === 2 ? undefined : menuListRef
      }, codexListContent(
        showAutoRow ? autoRow : null,
        providerRows,
        store.providers.length ? null : h('div', { className: 'cmes-empty' }, t('seat.empty'))
      ));
      const modelRows = providerModels.map((model) => {
        const modelSpec = qualitySpecFor(activeProviderForPage.id, model);
        const count = qualityRailLevels(modelSpec).length;
        const selected = store.active.providerId === activeProviderForPage.id && store.active.model === model;
        return h('button', {
          key: model, type: 'button', role: 'menuitemradio', 'aria-checked': selected,
          className: 'cmes-model' + (selected ? ' sel' : ''),
          onClick: () => chooseModel(activeProviderForPage.id, model)
        },
          h('span', { className: 'cmes-modelName' },
            h('span', null, modelDisplayName(activeProviderForPage, model)),
            count ? h('span', { className: 'cmes-cnt' }, t('seat.levelsCount', { count: count })) : null
          ),
          checkIcon(selected)
        );
      });
      // Codex 皮肤的这一页也按模型形态渲染：宽高 / 比例+档位 / 预设（档位）/ 写进提示词。
      // 设置页（subProvider === '__size'）没有 provider 上下文，要退回当前生效的提供商；
      // 模型是 Auto、或者是能力表里没有的模型时，取该提供商的第一张模型。
      const pageProvider = activeProviderForPage
        || store.providers.find((provider) => provider.id === store.active.providerId)
        || null;
      const pageProviderId = pageProvider ? pageProvider.id : '';
      const activeModelId = store.active.model && store.active.model !== 'auto' ? store.active.model : '';
      let pageSizeSpec = activeModelId ? sizeSpecFor(pageProviderId, activeModelId) : null;
      let pageModel = activeModelId;
      if (!pageSizeSpec) {
        pageModel = String((pageProvider && pageProvider.models[0]) || '');
        pageSizeSpec = pageModel ? sizeSpecFor(pageProviderId, pageModel) : null;
      }
      const pageControl = sizeControlOf(pageSizeSpec);
      const pageAspects = pageSizeSpec && Array.isArray(pageSizeSpec.aspects) ? pageSizeSpec.aspects : [];
      const pageTiers = pageSizeSpec && Array.isArray(pageSizeSpec.tiers) ? pageSizeSpec.tiers.map((tier) => String(tier.value)) : [];
      const pageCustom = !!(pageSizeSpec && pageSizeSpec.custom);
      const pagePreset = pageTiers.includes(String(defaults.preset))
        ? String(defaults.preset)
        : (pageCustom ? '__custom' : String(pageTiers[0] || ''));
      const pageCustomMode = pageControl === 'preset' && pageCustom && pagePreset === '__custom';
      const inputStyle = { width: 92, height: 26, borderRadius: 8, border: '.5px solid var(--dsw-alias-border-l2)', background: 'var(--dsw-alias-bg-layer-1)', color: 'var(--dsw-alias-label-primary)', fontFamily: 'inherit', fontSize: 12, textAlign: 'right', padding: '0 8px', outline: 'none' };
      /**
       * 比例有十几档，原生下拉在弹层里会拉成一长条；这里自己画一个限高可滚动的列表。
       * 选项少（档位通常 3-4 个）时仍然用原生 select，交互更顺。
       */
      // 和模型列表一样用 N 级菜单：点行进入下一页，选完回到尺寸设置页，没有 select。
      const codexLink = (label, value, target, disabled = false) => h('button', {
        type: 'button', role: 'menuitem', className: 'cmes-row', disabled,
        style: disabled ? DISABLED_SIZE_LINK_STYLE : undefined,
        'aria-label': value ? label + ' ' + value : label,
        onClick: disabled ? undefined : typeof target === 'function' ? target : () => setSubProvider(target)
      }, h('span', { className: 'cmes-rowName' }, label),
        value ? h('span', { className: 'cmes-rowValue', title: value }, value) : null, chevron('cmes-rowChev'));
      const sizeLink = (label, value, target) => codexLink(label, value, target, defaults.auto);
      const sizeSubLabel = (which) => (which === 'aspect' ? t('seat.sizeAspect')
        : which === 'tier' ? t('seat.sizeTier')
        : t('seat.sizePreset'));
      // 档位是字符串，预设末尾还要追加一条「自定义」；两者不能混成一个数组再统一
      // String()，否则那条对象会被拼成 [object Object]，标签和取值一起坏掉。
      const sizeSubItems = (which) => {
        if (which === 'aspect') return pageAspects.map((value) => ({ value: String(value), label: String(value) }));
        const values = pageTiers.slice();
        if (which === 'preset' && pageCustom) values.push('__custom');
        return values.map((value) => ({
          value: value,
          label: value === '__custom' ? t('seat.sizeCustom') : value
        }));
      };
      const sizeSubCurrent = (which) => (which === 'aspect'
        ? (String(defaults.aspect || '') || String(pageAspects[0] || ''))
        : which === 'tier'
          ? (String(defaults.tier || '') || String(pageTiers[0] || ''))
          : pagePreset);
      const sizeSubPick = (which, value) => {
        if (which === 'aspect') saveDefaults({ aspect: value });
        else if (which === 'tier') saveDefaults({ tier: value });
        else saveDefaults({ preset: value });
        setSubProvider('__size');
      };
      // 严格模式紧跟自动尺寸：它管的是请求里的尺寸算不算数，与自动/固定无关。
      const codexRows = [h('div', { className: 'cmes-row', style: STATIC_ROW_STYLE },
        h('span', { className: 'cmes-rowName', style: { display: 'inline-flex', alignItems: 'center', gap: 4 } },
          t('seat.sizeStrict'), h(MoHelp, { text: t('seat.sizeStrictHelp') })),
        h('input', {
          type: 'checkbox', checked: !!defaults.strict, 'aria-label': t('seat.sizeStrict'),
          // 说明给读屏器；视觉上的解释由旁边的问号气泡负责（原生 title 有延迟，不再用）。
          'aria-description': t('seat.sizeStrictHint'),
          style: { accentColor: 'var(--dsw-alias-state-business-primary, #3989f6)', width: 16, height: 16 },
          onChange: (event) => saveDefaults({ strict: event.target.checked })
        })
      )];
      if (pageControl === 'aspect' && pageAspects.length) {
        codexRows.push(sizeLink(t('seat.sizeAspect'), sizeSubCurrent('aspect'), '__size-aspect'));
        if (pageTiers.length) {
          codexRows.push(sizeLink(t('seat.sizeTier'), sizeSubCurrent('tier'), '__size-tier'));
        }
      } else if (pageControl === 'preset') {
        codexRows.push(sizeLink(t('seat.sizePreset'),
          pagePreset === '__custom' ? t('seat.sizeCustom') : pagePreset,
          '__size-preset'));
      }
      // 档位就是最终尺寸，宽高这两行只在「自定义」下才有意义。
      if (pageControl === 'wh' || pageControl === 'prompt' || (pageControl === 'preset' && pageCustomMode)) {
        codexRows.push(h('div', { className: 'cmes-row', style: STATIC_ROW_STYLE },
          h('span', { className: 'cmes-rowName' }, t('seat.width')),
          h('input', {
            type: 'text', inputMode: 'numeric', disabled: defaults.auto, 'aria-label': t('seat.width'),
            value: widthDraft || String(defaults.width),
            style: inputStyle,
            onBlur: () => setWidthDraft(''),
            onChange: (event) => {
              const text = String(event.target.value).replace(/[^0-9]/g, '');
              setWidthDraft(text);
              commitSide('width', text);
            }
          })
        ));
        codexRows.push(h('div', { className: 'cmes-row', style: STATIC_ROW_STYLE },
          h('span', { className: 'cmes-rowName' }, t('seat.height')),
          h('input', {
            type: 'text', inputMode: 'numeric', disabled: defaults.auto, 'aria-label': t('seat.height'),
            value: heightDraft || String(defaults.height),
            style: inputStyle,
            onBlur: () => setHeightDraft(''),
            onChange: (event) => {
              const text = String(event.target.value).replace(/[^0-9]/g, '');
              setHeightDraft(text);
              commitSide('height', text);
            }
          })
        ));
      }
      if (pageControl === 'prompt') {
        codexRows.push(h('div', { className: 'cmes-row', style: STATIC_ROW_STYLE },
          h('span', { className: 'cmes-rowName', style: { opacity: 0.7 } }, t('seat.sizePromptHint'))));
      }
      if (pageSizeSpec && pageSizeSpec.hint) {
        const pageHintKey = 'seat.sizeHint.' + String(pageSizeSpec.hint);
        codexRows.push(h('div', { className: 'cmes-row', style: STATIC_ROW_STYLE },
          h('span', { className: 'cmes-rowName', style: { opacity: 0.7 } }, t(pageHintKey))));
      }
      const optionsList = (...rows) => h('div', {
        className: 'cmes-rows', style: { maxHeight: 'none' }, ref: menuListRef
      }, codexListContent(...rows));
      const sizeSettings = optionsList(
        h('div', { className: 'cmes-row', style: STATIC_ROW_STYLE },
          h('span', { className: 'cmes-rowName', style: { display: 'inline-flex', alignItems: 'center', gap: 4 } },
            t('seat.sizeAutoValue'), h(MoHelp, { text: t('seat.sizeAutoHelp') })),
          h('input', {
            type: 'checkbox', checked: !!defaults.auto, 'aria-label': t('seat.sizeAutoAria'),
            style: { accentColor: 'var(--dsw-alias-state-business-primary, #3989f6)', width: 16, height: 16 },
            onChange: (event) => saveDefaults({ auto: event.target.checked })
          })
        ),
        ...codexRows
      );
      let desiredHeight = showRail ? CODEX_QUALITY_HEIGHT : CODEX_MODEL_HEIGHT;
      if (pane === 'models') {
        const M = CODEX_METRICS;
        desiredHeight = isPresetPage ? M.pad + M.head + M.model + M.listPad + Math.min(200, (defaults.promptPresets?.image?.length || 0) * M.model)
          : sizeSubPage
          ? M.pad + M.head + Math.min(sizeSubItems(sizeSubPage).length * M.model + M.listPad, M.listMax)
          : isSettingsPage || isMorePage || isPromptPage
          ? M.pad + M.head + (isSettingsPage && props.onLayout ? 3 : 2) * M.row + M.listPad
          : isSizePage
          ? M.pad + M.head + (1 + codexRows.length) * M.row + M.listPad
          : view === 2
          ? M.pad + M.head + M.search + Math.min((page2Rows ? page2Rows * M.model : M.empty) + M.listPad, M.listMax)
          : M.pad + M.section + Math.min(page1Rows ? page1Rows * M.row + M.listPad : M.empty, M.listMax);
        desiredHeight = measuredHeight ?? desiredHeight;
      }
      const sizeSubList = sizeSubPage
        ? h('div', { key: 'size-pick', className: 'cmes-list', style: CODEX_LIST_STYLE, ref: menuListRef },
          codexListContent(sizeSubItems(sizeSubPage).map((item) => {
            const selected = item.value === sizeSubCurrent(sizeSubPage);
            return h('button', {
              key: item.value, type: 'button', role: 'menuitemradio', 'aria-checked': selected,
              className: 'cmes-model' + (selected ? ' sel' : ''),
              onClick: () => sizeSubPick(sizeSubPage, item.value)
            },
              h('span', { className: 'cmes-modelName' }, h('span', null, item.label)),
              checkIcon(selected)
            );
          })))
        : null;
      const page2Body = isPresetPage
        ? optionsList(promptPresets.menu(true, checkIcon))
        : isPromptPage ? optionsList(promptPresets.optimizationRow(true),
            codexLink(t('seat.menuPromptPresets'), promptPresets.presetName, '__presets'))
        : sizeSubPage ? sizeSubList
        : isSizePage ? sizeSettings
        : isMorePage ? optionsList(...imagePreferences({ t, defaults, saveDefaults, codex: true }))
        : isSettingsPage ? optionsList(
            codexLink(t('seat.sizeTitle'), sizeValueLabel(pageSizeSpec, defaults, t), '__size'),
            props.onLayout && codexLink(t('viewer.layout'), '', () => { closeMenu(); props.onLayout(); }),
            codexLink(t('seat.moreSettings'), '', '__more'))
        : [
            h('label', { key: 'search', className: 'cmes-search' },
              h('svg', { viewBox: '0 0 24 24', 'aria-hidden': true, fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round', style: { width: 13, height: 13, flex: 'none' } },
                h('path', { d: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14ZM20 20l-4-4' })),
              h('input', {
                ref: searchRef, type: 'text', value: query,
                placeholder: t('seat.searchPlaceholder'), 'aria-label': t('seat.searchAria'),
                spellCheck: false,
                onChange: (event) => { setQuery(event.target.value); setHighlight(0); },
                onKeyDown: (event) => {
                  if (!providerModels.length) return;
                  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                    event.preventDefault();
                    const delta = event.key === 'ArrowDown' ? 1 : -1;
                    setHighlight((current) => (current + delta + providerModels.length) % providerModels.length);
                  } else if (event.key === 'Enter') {
                    event.preventDefault();
                    const model = providerModels[Math.max(0, Math.min(highlight, providerModels.length - 1))];
                    if (model) chooseModel(activeProviderForPage.id, model);
                  }
                }
              })
            ),
            h('div', {
              key: 'list', className: 'cmes-list', style: CODEX_LIST_STYLE, ref: view === 2 ? menuListRef : undefined,
              onKeyDown: (event) => {
                if (!providerModels.length) return;
                if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                  event.preventDefault();
                  const delta = event.key === 'ArrowDown' ? 1 : -1;
                  setHighlight((current) => (current + delta + providerModels.length) % providerModels.length);
                } else if (event.key === 'Enter') {
                  event.preventDefault();
                  const model = providerModels[Math.max(0, Math.min(highlight, providerModels.length - 1))];
                  if (model) chooseModel(activeProviderForPage.id, model);
                }
              }
            },
              codexListContent(modelRows,
                modelRows.length ? null : h('div', { className: 'cmes-empty' }, t('seat.noMatches')))
            )
          ];
      const pageTitle = sizeSubPage ? sizeSubLabel(sizeSubPage)
        : isPromptPage ? t('seat.promptSettings')
        : isPresetPage ? t('seat.menuPromptPresets')
        : isSettingsPage ? t('seat.settings') : isSizePage ? t('seat.sizeTitle') : isMorePage ? t('seat.moreSettings')
        : activeProviderForPage?.name || t('seat.menuModel');
      const codexPageStyle = (slot) => Object.assign({}, CODEX_PAGE_BASE, {
        transform: view === 2
          ? (slot === 1 ? 'translateX(-100%)' : 'translateX(0)')
          : (slot === 1 ? 'translateX(0)' : 'translateX(100%)')
      });
      const modelsPane = h('div', {
        className: 'cmes-pane cmes-models' + (pane === 'models' ? '' : ' hidden'),
        role: 'menu', 'aria-label': t('seat.menuModel'),
        inert: pane !== 'models' ? '' : undefined
      },
        h('div', {
          className: 'cmes-viewport' + (view === 2 ? ' view2' : ''),
          style: {
            position: 'relative', overflow: 'hidden', flex: '1 1 auto', minHeight: 0,
            transition: CODEX_VIEWPORT_TRANSITION
          }
        },
          // Keep these exact values in sync with codex's `.cmes-page` /
          // `.cmes-viewport` CSS. Inline avoids depending on the external style
          // tag having loaded before the first provider click.
          h('div', {
            className: 'cmes-page slot1',
            style: codexPageStyle(1),
            inert: view === 2 ? '' : undefined
          },
            h('div', { className: 'cmes-sec' }, t('seat.chooseModel')),
            page1RowsNode
          ),
          h('div', {
            className: 'cmes-page slot2',
            style: codexPageStyle(2),
            inert: view === 2 ? undefined : ''
          },
            h('div', { className: 'cmes-head' },
              h(TipButton, {
                className: 'cmes-back',
                tip: t('seat.back'),
                onClick: goBack,
                attributes: { 'aria-label': t('seat.back'), 'data-mo-image-back': '' },
                children: backChevron
              }),
              h('span', { className: 'cmes-title', title: pageTitle }, pageTitle)
            ),
            page2Body
          )
        )
      );

      const modelNameLabel = h('span', { className: 'cmes-modelName' },
        h('span', null, activeModelName || t('seat.fallback')), chevron('cmes-iconSmall'));
      const qualityPane = h('div', {
        className: 'cmes-pane cmes-main' + (pane === 'quality' ? '' : ' hidden'),
        style: showRail ? undefined : { height: CODEX_MODEL_HEIGHT },
        inert: pane !== 'quality' ? '' : undefined
      },
        open && pane === 'quality' ? h(TipButton, {
          className: 'cmes-tool cmes-fast' + (promptPresets.enabled ? ' active' : ''),
          tip: t('seat.promptSettings'), tipOptions: { side: 'top' }, onClick: () => openOptions('__prompt'),
          attributes: { 'aria-label': t('seat.promptSettings'), 'aria-haspopup': 'menu' },
          children: starIcon('', promptPresets.enabled)
        }) : null,
        h('button', {
          className: 'cmes-modelLink', type: 'button',
          onClick: () => setPane('models'),
          'aria-label': t('seat.choose')
        },
          h('span', { className: 'cmes-heading' }, showRail ? displayLabel : modelNameLabel),
          showRail ? modelNameLabel : null
        ),
        hasQuality ? h('div', { className: 'cmes-warning' }, h('span', null, t('seat.qualityWarning'))) : null,
        h(TipButton, {
          className: 'cmes-tool cmes-reset',
          tip: t('seat.settings'), tipOptions: { side: 'top' },
          onClick: () => openOptions('__settings'),
          attributes: { 'aria-label': t('seat.settings'), 'aria-haspopup': 'menu' },
          children: sizeIcon
        }),
        showRail ? h('div', {
          className: 'cmes-rail',
          'data-pressed': hasQuality && pressed ? '' : undefined,
          ref: railRef,
          // Lock position only. The shared skin still fades the fill and heading together.
          style: lockedUltra ? { ...railColors, '--cmes-slide': '0s', cursor: 'default', touchAction: 'auto' } : railColors,
          role: 'slider',
          'aria-label': t('seat.menuQuality'),
          'aria-valuemin': 0, 'aria-valuemax': lockedUltra ? 1 : levels.length - 1,
          'aria-valuenow': lockedUltra ? 1 : displayIndex, 'aria-valuetext': displayLabel,
          ...(lockedUltra ? {
            'aria-disabled': true,
            'aria-description': t('seat.qualityUnsupported')
          } : {
            tabIndex: 0,
            onPointerDown: pointerDown,
            onPointerMove: (event) => {
              if (dragRef.current) return;
              const rail = railRef.current;
              if (!rail || typeof rail.getBoundingClientRect !== 'function') return;
              const box = rail.getBoundingClientRect();
              if (!box || box.width <= 30) return;
              const ratio = fractionAt(event.clientX, box);
              const nearest = Math.round(ratio * (levels.length - 1));
              const tickX = box.left + 15 + nearest / Math.max(1, levels.length - 1) * (box.width - 30);
              const distance = Math.hypot(event.clientX - tickX, event.clientY - box.top - box.height / 2);
              const visible = nearest >= displayIndex || (!promptPresets.enabled && !peak);
              setHoveredDot(visible && distance <= (nearest === displayIndex ? 15 : 7) ? nearest : -1);
            },
            onPointerLeave: () => setHoveredDot(-1),
            onKeyDown: railKeyDown
          })
        },
          h('div', { className: 'cmes-dots' },
            levels.map((level, index) => h('i', {
              key: level.value,
              className: 'cmes-dot' + (hoveredDot === index && index > displayIndex ? ' hovered' : ''),
              style: { '--cmes-tick': levels.length > 1 ? index / (levels.length - 1) : 0 }
            }))),
          h('div', { className: 'cmes-fill' }),
          h('div', { className: 'cmes-dots cmes-tickOverlay', 'aria-hidden': true },
            h('div', { className: 'cmes-tickMotion' },
              levels.map((level, index) => h('i', {
                key: level.value,
                className: 'cmes-dot' + (index <= displayIndex ? ' passed' : '') + (index < displayIndex ? ' left-of-knob' : '')
                  + (hoveredDot === index && index < displayIndex && !promptPresets.enabled && !peak ? ' hovered' : ''),
                style: { '--cmes-tick': levels.length > 1 ? index / (levels.length - 1) : 0 }
              })))),
          h('div', { className: 'cmes-sparks', 'aria-hidden': true },
            sparkles.map((sparkle) => h('div', {
              key: sparkle.key,
              className: 'cmes-sp-path',
              style: { '--phase': sparkle.phase }
            }, h('i', {
              className: 'cmes-sp',
              style: {
                '--sp-top': sparkle.top,
                '--b': sparkle.b,
                '--dur': sparkle.dur,
                '--delay': sparkle.delay
              }
            })))) ,
          hasQuality && bloom
            ? h('div', { key: 'bloom-' + bloom, className: 'cmes-bloom', 'aria-hidden': true },
              h('i', { className: 'cmes-halo' }),
              bloomMotes.map((mote) => h('i', {
                key: mote.key, className: 'cmes-bp',
                style: {
                  '--x0': mote.x0, '--y0': mote.y0, '--x1': mote.x1, '--y1': mote.y1,
                  '--sz': mote.sz, '--bmax': mote.bmax, '--bd': mote.bd, '--bdel': mote.bdel
                }
              })))
            : null,
          h('div', { className: 'cmes-knob' + (!lockedUltra && hoveredDot === displayIndex ? ' hovered' : '') })
        ) : null
      );

      const popoverClasses = [
        'cmes-popover',
        open ? '' : ' closed',
        present ? ' present' : '',
        peak ? ' peak' : '',
        promptPresets.enabled ? ' fast-mode' : '',
        hasQuality && message ? ' message' : ''
      ].filter(Boolean).join(' ');
      const popoverStyle = {
        '--cmes-height': desiredHeight + 'px',
        '--cmes-left': (menuPos ? menuPos.left : 0) + 'px',
        '--cmes-bottom': (menuPos ? menuPos.bottom : 40) + 'px',
        // Heading and trigger share the same ink; at the top stop that is the
        // codex violet even when the backend calls the stop high/max/xhigh.
        '--cmes-ink': ink,
        // codex 样式没到位（ CSP/加载时序挡住）时也要保证它脱离文档流。
        // 否则整块弹层会把输入区顶上去、页面底部多出一大片空白。
    position: 'fixed',
        zIndex: 1100,
        left: (menuPos ? menuPos.left : 0) + 'px',
        bottom: (menuPos ? menuPos.bottom : 40) + 'px',
        width: CODEX_POPOVER_WIDTH + 'px',
        maxWidth: 'calc(100vw - 24px)',
        overflow: 'hidden',
        background: 'var(--dsw-specific-menu, var(--dsw-alias-bg-layer-2, #fff))',
        borderRadius: 14,
        boxShadow: 'var(--dsw-elevation-panel, 0 18px 48px rgba(0,0,0,.18))',
        pointerEvents: open ? 'auto' : 'none',
        // 生图席在输入区最右侧，弹层贴右缘展开；Codex 默认 transform-origin
        //  bottom left，这里改 bottom right，缩放才从贴边的一侧起。
    transformOrigin: 'bottom right',
        visibility: menuPos || !open ? undefined : 'hidden'
      };
      const portalNode = (node) => {
        if (!node) return null;
        if (typeof document === 'undefined' || !document.body) return node;
        // Match the codex selector's portal layer exactly: display:contents
        // keeps the cmes-root variables but produces no layout/containing box.
        // A fixed 0x0 wrapper changes how the fixed popover is contained and
        // makes the page/height transitions behave differently from codex.
        return createPortal(h('div', {
          className: 'cmes-root',
          style: { display: 'contents' }
        }, node), document.body);
      };

      return h('div', { className: 'cmes-root', 'data-mo-image-seat': '' },
        promptPresets.editor,
        h('button', {
          type: 'button', ref: triggerRef,
          className: 'cmes-trigger' + (promptPresets.enabled ? ' fast' : ''),
          style: triggerStyle,
          'aria-label': hasQuality ? t('seat.triggerAriaQuality', { model: triggerLabel, quality: qualityLabel }) : t('seat.triggerAria', { model: triggerLabel }),
          'aria-haspopup': 'dialog', 'aria-expanded': open,
          'aria-controls': open ? 'mo-image-codex-popover' : undefined,
          onClick: () => {
            if (open) { closeMenu(); return; }
            // 先清掉旧位置，让 useLayoutEffect 在绘制前重新定位；关闭时。
            // 保留位置，避免退场动画跑到左下角。
    setMenuPos(null);
            setPane('quality');
            setOpen(true);
          }
        },
          promptPresets.enabled ? starIcon('cmes-bolt', true) : null,
          h('span', { className: 'cmes-compact' }, imageIcon),
          h('span', { className: 'cmes-caption' }, triggerLabel),
          qualityLabel ? h('span', { className: 'cmes-triggerEffort' }, qualityLabel) : null,
          downChevron
        ),
        // 弹层必须挂到 body：输入区里任何 transform/filter/backdrop-filter 都会
        // 把 position:fixed 变成相对包含块，位置和裁剪都会错。
        portalNode(h('section', {
          ref: popoverRef, id: 'mo-image-codex-popover', className: popoverClasses, role: 'dialog',
          'data-mo-image-codex-popover': '',
          'aria-label': pane === 'quality' && hasQuality ? t('seat.menuQuality') : view === 2 ? pageTitle : t('seat.menuModel'),
          'aria-hidden': !open,
          inert: !open ? '' : undefined,
          style: popoverStyle
        }, modelsPane, qualityPane))
      );
    }

    function ImageModelSeat(props) {
      // 子代理没有自己的对话模型选择器；生图选择器也沿用主对话配置。
      // 这里 session.origin 判断，子代理里不渲染右下角的生图模型 seat。
  if (!props || typeof props.useSessions !== 'function') return h(ImageModelSeatInner, props);
      return h(ImageModelSeatScoped, props);
    }

    // DSH only exposes a replacement slot for tool views. Annotate the native
    // running title so its disclosure, argument summary and inspect action stay intact.
    function watchMediaRetries(source, sessionId, t) {
      if (!source || !sessionId) return;
      const active = new Map();
      function watch(callId) {
        const controller = new AbortController();
        const { signal } = controller;
        const key = encodeURIComponent(JSON.stringify([sessionId, callId]));
        let timer, title;
        async function refresh() {
          let progress;
          try {
            const response = await fetch('/api/mo-image/poll-retry/' + key, { signal });
            if (response.ok) progress = await response.json();
          } catch { /* Progress is optional. */ }
          if (signal.aborted) return;
          if (progress) {
            const row = document.querySelector('[data-chat-call-id="' + CSS.escape(callId) + '"]');
            title = row?.querySelector(':scope > [data-state="running"][data-tool] [class*="_title"]');
            const label = t('media.retryImage');
            title?.setAttribute('data-mo-retry', label + ' (' + progress.attempt + '/' + progress.limit + ')');
          } else {
            title?.removeAttribute('data-mo-retry');
          }
          timer = setTimeout(refresh, 1000);
        }
        refresh();
        return () => {
          controller.abort();
          clearTimeout(timer);
          title?.removeAttribute('data-mo-retry');
        };
      }
      function sync() {
        const running = new Set();
        function collect(call) {
          const image = /^mo_image_(?:generate|edit)$/.test(call.name);
          if (image && call.phase === 'start' && call.callId) {
            running.add(call.callId);
            if (!active.has(call.callId)) active.set(call.callId, watch(call.callId));
          }
          for (const child of call.subCalls || []) collect(child);
        }
        for (const { root } of source.getSnapshot()) collect(root);
        for (const [id, stop] of active) {
          if (!running.has(id)) { stop(); active.delete(id); }
        }
      }
      const unsubscribe = source.subscribe(sync);
      sync();
      return () => {
        unsubscribe();
        for (const stop of active.values()) stop();
      };
    }

    function ImageModelSeatScoped(props) {
      const source = props.useChat?.(chat => {
        const turn = chat.timeline?.turnOrder?.at(-1);
        return turn === undefined ? null : chat.nodes.turnDataSource?.(turn, 'tool-call');
      });
      React.useEffect(() => watchMediaRetries(source, props.sessionId, props.t), [source, props.sessionId, props.t]);
      const isSubagent = props.useSessions((state) => {
        const session = state && state.byId ? state.byId[props.sessionId] : undefined;
        return !!(session && session.origin === 'subagent');
      });
      return isSubagent ? null : h(ImageModelSeatInner, props);
    }

    function ImageModelSeatInner(props) {
      useThemeClassRevision();
      const t = (props && props.t) || fallbackTranslate;
      const imageStore = useImageStore({ t: t });
      // DSH Go sizes the chat panel to its in-flow content.
      const inline = document.documentElement?.getAttribute?.('data-dsh-go-island-form') === 'panel';
      const [composition, setComposition] = React.useState(null);
      const layout = editorAction(imageStore.store, 'layout');
      const common = { t, store: imageStore.store, setStore: imageStore.setStore,
        onLayout: layout ? () => setComposition(layout) : undefined };
      const picker = !inline && seatSkinNow() === SEAT_SKIN.CODEX
        ? h(CodexImageSeat, { ...common, sessionId: props?.sessionId })
        : h(OfficialImageSeat, { ...common, inline, error: imageStore.error, setError: imageStore.setError });
      if (!props?.sessionId && !composition) return picker;
      return h(React.Fragment, null, picker,
        props?.sessionId && h(ChatImageViewer, { key: props.sessionId, t, store: imageStore.store, sessionId: props.sessionId,
          input: props.inputActions, conversation: props.conversationService }),
        composition && h(ImageEditor, { t, request: composition, onClose: () => setComposition(null) }));
    }

    function OfficialImageSeat(props) {
      const t = props.t || fallbackTranslate;
      const store = props.store;
      const setStore = props.setStore;
      const { inline, error, setError } = props;
      const {
        defaults, active, activeProvider, hasAnyModel,
        activeModelName, triggerLabel, qualitySpec, qualityValue, qualityLabel
      } = deriveSeatView(store, t);
      const [open, setOpen] = React.useState(false);
      const [requestedPanel, setPanel] = React.useState('home');
      const panel = requestedPanel === 'quality' && !qualitySpec ? 'home' : requestedPanel;
      const [query, setQuery] = React.useState('');
      const [activeIndex, setActiveIndex] = React.useState(-1);
      const [menuPos, setMenuPos] = React.useState(null);
      const [widthDraft, setWidthDraft] = React.useState('');
      const [heightDraft, setHeightDraft] = React.useState('');
      const [refreshing, setRefreshing] = React.useState(false);
      const searchRef = React.useRef(null);
      const triggerRef = React.useRef(null);
      const menuRef = React.useRef(null);
      const groupsRef = React.useRef(null);
      const closeMenu = React.useCallback(() => {
        setOpen(false);
        setPanel('home');
        setQuery('');
      }, []);
      const refresh = () => {
        if (refreshing) return;
        setError('');
        setRefreshing(true);
        // The settings and chat panels can use separate WebViews.
        configWriteChain.then(() => loadImageStore(t)).finally(() => setRefreshing(false));
      };
      const openMenu = () => {
        setPanel('home');
        setQuery('');
        setOpen(true);
        if (inline) refresh();
      };
      const onMenuKeyDown = (event) => {
        if (event.key === 'Escape') { event.preventDefault(); closeMenu(); return; }
        if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
        const root = menuRef.current;
        if (!root) return;
        const items = Array.from(root.querySelectorAll('[role="menuitem"], [role="menuitemradio"]')).filter((item) => !item.disabled);
        if (!items.length) return;
        event.preventDefault();
        const current = items.indexOf(document.activeElement);
        let next = 0;
        if (event.key === 'End') next = items.length - 1;
        else if (event.key === 'ArrowDown') next = current < 0 ? 0 : (current + 1) % items.length;
        else if (event.key === 'ArrowUp') next = current <= 0 ? items.length - 1 : current - 1;
        try { items[next].focus(); } catch (_error) { /* ignore */ }
        const index = items[next].getAttribute('data-option-index');
        if (index !== null && index !== '') setActiveIndex(Number(index));
      };
      React.useEffect(() => {
        if (!open) return undefined;
        const onPointerDown = (event) => {
          if (triggerRef.current && triggerRef.current.contains(event.target)) return;
          if (menuRef.current && menuRef.current.contains(event.target)) return;
          closeMenu();
        };
        const onKey = (event) => { if (event.key === 'Escape') closeMenu(); };
        document.addEventListener('mousedown', onPointerDown);
        window.addEventListener('keydown', onKey);
        return () => {
          document.removeEventListener('mousedown', onPointerDown);
          window.removeEventListener('keydown', onKey);
        };
      }, [open, closeMenu]);
      React.useEffect(() => {
        if (!open) return undefined;
        const el = menuRef.current;
        if (!el) return undefined;
        el.addEventListener('keydown', onMenuKeyDown);
        return () => el.removeEventListener('keydown', onMenuKeyDown);
      }, [open, panel]);
      React.useEffect(() => {
        if (!open || panel !== 'model') return undefined;
        const timer = setTimeout(() => { try { searchRef.current && searchRef.current.focus({ preventScroll: true }); } catch (_error) { /* ignore */ } }, 30);
        return () => clearTimeout(timer);
      }, [open, panel]);
      React.useEffect(() => {
        if (!open || panel === 'model') return undefined;
        const timer = setTimeout(() => {
          try {
            const root = menuRef.current;
            if (!root) return;
            const first = root.querySelector('[role="menuitem"]:not([data-mo-image-back]), [role="menuitemradio"], input');
            if (first) first.focus();
          } catch (_error) { /* ignore */ }
        }, 30);
        return () => clearTimeout(timer);
      }, [open, panel]);
      React.useLayoutEffect(() => {
        if (inline) return undefined;
        if (!open) { setMenuPos(null); return undefined; }
        const el = menuRef.current;
        const trigger = triggerRef.current;
        if (!el || !trigger) return undefined;
        const place = () => {
          const rect = trigger.getBoundingClientRect();
          const margin = 12;
          const gap = 8;
          const width = el.offsetWidth;
          const left = Math.max(margin, Math.min(rect.right - width, window.innerWidth - width - margin));
          // DSH 0.4 anchors its own menu with CSS. This portal uses viewport coordinates instead.
          setMenuPos({
            position: 'fixed', positionArea: 'none', positionTryFallbacks: 'none', margin: 0,
            left, top: 'auto', right: 'auto', bottom: window.innerHeight - rect.top + gap,
            maxHeight: 'min(360px, ' + Math.max(0, rect.top - gap - margin) + 'px)', overflowY: 'auto'
          });
        };
        place();
        window.addEventListener('scroll', place, true);
        window.addEventListener('resize', place);
        const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(place) : null;
        if (observer) observer.observe(el);
        return () => {
          if (observer) observer.disconnect();
          window.removeEventListener('scroll', place, true);
          window.removeEventListener('resize', place);
        };
      }, [inline, open, panel]);
      React.useEffect(() => {
        if (!open || panel !== 'model' || !groupsRef.current || !observeStickyMenuGroups) return undefined;
        return observeStickyMenuGroups(groupsRef.current);
      }, [open, panel, query]);
      React.useEffect(() => {
        if (!open || panel !== 'model') { setActiveIndex(-1); return; }
        const q = query.trim().toLowerCase();
        const flat = [];
        const hasModels = store.providers.some((provider) => Array.isArray(provider.models) && provider.models.length > 0);
        if (hasModels && (!q || 'auto'.includes(q))) flat.push({ providerId: store.active.providerId, model: 'auto' });
        for (const provider of store.providers) {
          for (const model of provider.models) {
            const display = modelDisplayName(provider, model);
            if (!q || model.toLowerCase().includes(q) || display.toLowerCase().includes(q)) {
              flat.push({ providerId: provider.id, model });
            }
          }
        }
        const selected = flat.findIndex((item) => item.providerId === store.active.providerId && item.model === store.active.model);
        setActiveIndex(selected >= 0 ? selected : (flat.length ? 0 : -1));
      }, [open, panel, query, store]);
      const saveDefaults = (patch) => commitSeatDefaults(store, defaults, setStore, patch, t);
      const promptPresets = useImagePromptPresets(defaults, t, saveDefaults, closeMenu);
      const choose = (providerId, model) => {
        commitSeatModel(store, defaults, setStore, providerId, model, t);
        closeMenu();
      };
      const visible = React.useMemo(() => {
        const needle = query.trim().toLowerCase();
        return store.providers.map((provider) => ({
          ...provider,
          models: provider.models.filter((model) => !needle
            || model.toLowerCase().includes(needle)
            || modelDisplayName(provider, model).toLowerCase().includes(needle))
        })).filter((provider) => provider.models.length > 0);
      }, [store, query]);
      const needle = query.trim().toLowerCase();
      const emptyModelHint = hasAnyModel && needle ? t('seat.noMatches') : t('seat.empty');
      const autoVisible = hasAnyModel && (!needle || 'auto'.includes(needle));
      let optionIndex = autoVisible ? 0 : -1;
      const Menu = inline ? 'div' : (DshMenuSurface || 'div');
      const Group = DshMenuGroup || 'div';
      const Search = DshInput || 'input';
      const chevronRight = IconChevronRight
        ? h(IconChevronRight, { className: MS.cellChevron })
        : h('span', { className: MS.cellChevron }, '\u203a');
      const checkMark = (on) => (on ? h('span', { className: MS.check },
        IconCheck ? h(IconCheck, { size: 14 }) : h('svg', { viewBox: '0 0 16 16', width: 14, height: 14, fill: 'none', 'aria-hidden': 'true' },
          h('path', { d: 'M3.5 8.5L6.5 11.5L12.5 4.5', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round' }))) : null);
      const cellRow = (key, label, value, onOpen, disabled = false) => h('button', {
        key: key, type: 'button', role: 'menuitem', className: MS.cell, onClick: onOpen,
        disabled, style: disabled ? DISABLED_SIZE_LINK_STYLE : undefined
      },
        h('span', { className: MS.cellLabel }, label),
        h('span', { className: MS.cellValue }, value),
        chevronRight
      );
      const homePanel = [
        cellRow('model', t('seat.menuModel'), activeModelName || t('seat.notSelected'), () => setPanel('model'))
      ];
      if (qualitySpec) homePanel.push(cellRow('quality', t('seat.menuQuality'), qualityLabel, () => setPanel('quality')));
      homePanel.push(
        cellRow('size', t('seat.menuSize'), sizeValueLabel(sizeSpecFor(active.providerId, active.model), defaults, t), () => setPanel('size')),
        ...(props.onLayout ? [cellRow('layout', t('viewer.layout'), '', () => { closeMenu(); props.onLayout(); })] : []),
        cellRow('promptSettings', t('seat.promptSettings'), promptPresets.caption, () => setPanel('promptSettings')),
        cellRow('more', t('seat.moreSettings'), '', () => setPanel('more'))
      );
      // 尺寸面板里的行是静态表单，不要 cell 的悬停高光；
      // option + modelOption 这一组合在样式表里被排除 hover 规则之外。
    const plainRow = MS.option + ' ' + MS.modelOption;
      // 行内文字用二级菜单那套 optionCopy > modelName，字号才不会和列表项对不上。
      const plainLabel = (label, style) => h('span', {
        className: MS.optionCopy,
        style: { flex: '0 0 auto', whiteSpace: 'nowrap' }
      },
        h('span', Object.assign({ className: MS.modelName }, style || {}), label));

      const sideInput = (key, label, value, display, min, max, onCommit, draft, setDraft, placeholder, locked) => h('div', { key: key, className: plainRow },
        plainLabel(label),
        h('input', {
          className: MC.input + ' ' + MC.modelReasoningValueInput, type: 'text', inputMode: 'numeric',
          style: { flex: '1 1 auto', minWidth: 0, width: 'auto' },
          value: draft || String(display), disabled: defaults.auto || locked === true,
          'aria-label': label, placeholder: placeholder,
          onBlur: () => setDraft(''),
          onChange: (event) => {
            const text = String(event.target.value).replace(/[^0-9]/g, '');
            setDraft(text);
            const number = Number(text);
            if (number >= min && number <= max) onCommit(number);
          }
        })
      );
      // 尺寸面板按所选模型的形态渲染：宽高 / 比例+档位 / 档位下拉 / 写进提示词。
      const seatSizeSpec = sizeSpecFor(active.providerId, active.model);
      const seatControl = sizeControlOf(seatSizeSpec);
      const seatAspects = seatSizeSpec && Array.isArray(seatSizeSpec.aspects) ? seatSizeSpec.aspects : [];
      const seatTiers = seatSizeSpec && Array.isArray(seatSizeSpec.tiers) ? seatSizeSpec.tiers : [];
      const seatPresets = seatTiers.map((tier) => String(tier.value));
      const seatCustom = !!(seatSizeSpec && seatSizeSpec.custom);
      // 和选模型一样：这几种取值都改成点开一页、选完回来，不再用原生 select。
      const optionPage = (key, label, items, current, onPick) => [
        h('div', { key: key, className: MS.groups + ' scrollable', role: 'menu', 'aria-label': label },
          items.map((item) => h('button', {
            key: item.value, type: 'button', role: 'menuitemradio',
            'aria-checked': item.value === current,
            className: MS.option + (item.value === current ? ' ' + MS.selected : ''),
            onClick: () => { onPick(item.value); setPanel('size'); }
          },
            h('span', { className: MS.optionCopy }, h('span', { className: MS.modelName }, item.label)),
            checkMark(item.value === current))))
      ];
      const aspectCurrent = String(defaults.aspect || '') || String(seatAspects[0] || '');
      const tierCurrent = String(defaults.tier || '') || String(seatPresets[0] || '');
      const presetInList = seatPresets.includes(String(defaults.preset || ''));
      const presetCurrent = presetInList
        ? String(defaults.preset)
        : (seatCustom ? '__custom' : String(seatPresets[0] || ''));
      const customMode = seatControl === 'preset' && presetCurrent === '__custom';
      const sizeRows = [];
      if (seatControl === 'aspect' && seatAspects.length) {
        sizeRows.push(cellRow('aspect', t('seat.sizeAspect'), aspectCurrent, () => setPanel('size-aspect'), defaults.auto));
        if (seatTiers.length) {
          sizeRows.push(cellRow('tier', t('seat.sizeTier'), tierCurrent, () => setPanel('size-tier'), defaults.auto));
        }
      } else if (seatControl === 'preset') {
        sizeRows.push(cellRow('preset', t('seat.sizePreset'),
          presetCurrent === '__custom' ? t('seat.sizeCustom') : presetCurrent,
          () => setPanel('size-preset'), defaults.auto));
        // 档位就是最终尺寸，宽高这两行只在「自定义」下才有意义。
        if (customMode) {
          sizeRows.push(sideInput('width', t('seat.width'), defaults.width, defaults.width, IMAGE_MIN_SIDE, IMAGE_MAX_SIDE,
            (value) => saveDefaults({ width: value, preset: value + 'x' + defaults.height }), widthDraft, setWidthDraft, t('seat.width')));
          sizeRows.push(sideInput('height', t('seat.height'), defaults.height, defaults.height, IMAGE_MIN_SIDE, IMAGE_MAX_SIDE,
            (value) => saveDefaults({ height: value, preset: defaults.width + 'x' + value }), heightDraft, setHeightDraft, t('seat.height')));
        }
      } else {
        // wh / prompt：两个宽高输入框；prompt 另加一句说明。
        sizeRows.push(sideInput('width', t('seat.width'), defaults.width, defaults.width, IMAGE_MIN_SIDE, IMAGE_MAX_SIDE,
          (value) => saveDefaults({ width: value }), widthDraft, setWidthDraft, t('seat.width')));
        sizeRows.push(sideInput('height', t('seat.height'), defaults.height, defaults.height, IMAGE_MIN_SIDE, IMAGE_MAX_SIDE,
          (value) => saveDefaults({ height: value }), heightDraft, setHeightDraft, t('seat.height')));
        if (seatControl === 'prompt') {
          sizeRows.push(h('div', { key: 'promptHint', className: plainRow },
            plainLabel(t('seat.sizePromptHint'), { opacity: 0.7 })));
        }
      }
      const sizeHintKey = seatSizeSpec && seatSizeSpec.hint ? 'seat.sizeHint.' + String(seatSizeSpec.hint) : '';
      if (sizeHintKey) {
        sizeRows.push(h('div', { key: 'sizeHint', className: plainRow },
          plainLabel(t(sizeHintKey), { opacity: 0.7 })));
      }
      const sizePanel = [
        h('div', { key: 'size', className: MS.groups + ' scrollable', role: 'menu', 'aria-label': t('seat.menuSize') },
          h('div', { key: 'auto', className: plainRow },
            h('span', { style: { display: 'inline-flex', alignItems: 'center', gap: 4, flex: '0 0 auto' } },
              plainLabel(t('seat.sizeAutoValue')),
              h(MoHelp, { text: t('seat.sizeAutoHelp') })),
            h('label', { className: MS.cellValue },
              h('input', {
                type: 'checkbox', checked: !!defaults.auto,
                'aria-label': t('seat.sizeAutoAria'),
                'aria-description': t('seat.sizeAutoHint'),
                onChange: (event) => saveDefaults({ auto: event.target.checked })
              })
            )
          ),
          // 严格模式紧跟自动尺寸：它管的是请求里的尺寸算不算数，与自动/固定无关。
          h('div', { key: 'strict', className: plainRow },
            h('span', { style: { display: 'inline-flex', alignItems: 'center', gap: 4, flex: '0 0 auto' } },
              plainLabel(t('seat.sizeStrict')),
              h(MoHelp, { text: t('seat.sizeStrictHelp') })),
            h('label', { className: MS.cellValue },
              h('input', {
                type: 'checkbox', checked: !!defaults.strict, 'aria-label': t('seat.sizeStrict'),
                'aria-description': t('seat.sizeStrictHint'),
                onChange: (event) => saveDefaults({ strict: event.target.checked })
              })
            )
          ),
          ...sizeRows
        )
      ];
      // Auto 行固定在第一行（搜索框下面）：只有它被选中时，对话模型才能挑模型。
    const autoSelected = hasAnyModel && store.active.model === 'auto';
      const autoRow = autoVisible ? h('button', {
        key: '__auto', type: 'button', role: 'menuitemradio', 'aria-checked': autoSelected,
        className: MS.option + ' ' + MS.modelOption + (autoSelected ? ' ' + MS.selected : '') + (activeIndex === 0 ? ' ' + MS.optionActive : ''),
        'data-highlighted': activeIndex === 0 ? '' : undefined,
        'data-option-index': 0,
        onMouseMove: () => setActiveIndex(0),
        onMouseEnter: () => setActiveIndex(0),
        onFocus: () => setActiveIndex(0),
        onClick: () => choose(activeProvider ? activeProvider.id : '', 'auto')
      },
        h('span', { className: MS.optionCopy },
          h('span', { className: MS.modelName }, t('seat.auto'))
        ),
        checkMark(autoSelected)
      ) : null;
      const modelPanel = [
        h('div', { key: 'search', className: MS.searchRow },
          h(Search, {
            ref: searchRef,
            className: MS.search + (query ? ' ' + MS.searchWithQuery : ''),
            type: 'text', role: 'searchbox', 'aria-label': t('seat.searchAria'),
            placeholder: t('seat.searchPlaceholder'), value: query,
            onChange: (event) => setQuery(event.target.value)
          }),
          query ? h('button', {
            type: 'button', className: MS.searchClear, 'aria-label': t('seat.clearSearch'),
            onClick: () => { setQuery(''); try { searchRef.current && searchRef.current.focus({ preventScroll: true }); } catch (_error) { /* ignore */ } }
          }, IconCloseFill ? h(IconCloseFill, {}) : h('svg', { viewBox: '0 0 16 16', width: 14, height: 14, fill: 'none', 'aria-hidden': 'true' },
            h('path', { d: 'M4.5 4.5L11.5 11.5M11.5 4.5L4.5 11.5', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round' }))) : null
        ),
        h('div', { key: 'groups', ref: groupsRef, className: MS.groups + ' scrollable', role: 'menu', 'aria-label': t('seat.menuAria') },
          autoRow,
          visible.length ? visible.map((provider) => h(Group, { key: provider.id, label: provider.name || t('section.unnamedProvider') },
            provider.models.map((model) => {
              const index = ++optionIndex;
              const selected = store.active.providerId === provider.id && store.active.model === model;
              const highlighted = index === activeIndex;
              const display = modelDisplayName(provider, model);
              return h('button', {
                key: model, type: 'button', role: 'menuitemradio', 'aria-checked': selected,
                className: MS.option + ' ' + MS.modelOption + (selected ? ' ' + MS.selected : '') + (highlighted ? ' ' + MS.optionActive : ''),
                'data-highlighted': highlighted ? '' : undefined,
                'data-option-index': index,
                onMouseMove: () => setActiveIndex(index),
                onMouseEnter: () => setActiveIndex(index),
                onFocus: () => setActiveIndex(index),
                onClick: () => choose(provider.id, model)
              },
                h('span', { className: MS.optionCopy },
                  h('span', { className: MS.modelName }, display)
                ),
                checkMark(selected)
              );
            })
          )) : (autoVisible ? null : h('div', { className: MS.empty }, emptyModelHint))
        )
      ];
      const qualityPanel = qualitySpec ? [
        h('div', { key: 'quality', className: MS.groups + ' scrollable', role: 'menu', 'aria-label': t('seat.menuQuality') },
          qualityRailLevels(qualitySpec).map((level) => h('button', {
            key: level.value, type: 'button', role: 'menuitemradio',
            'aria-checked': qualityValue === level.value,
            className: MS.option + (qualityValue === level.value ? ' ' + MS.selected : ''),
            onClick: () => { saveDefaults({ quality: level.value }); closeMenu(); }
          },
            h('span', { className: MS.optionCopy },
              h('span', { className: MS.modelName }, qualityLabelFor(level.value, qualitySpec, t))
            ),
            checkMark(qualityValue === level.value)
          ))
        )
      ] : null;
      const promptSettingsPanel = [
        promptPresets.optimizationRow(false),
        cellRow('promptPresets', t('seat.menuPromptPresets'), promptPresets.presetName, () => setPanel('promptPresets'))
      ];
      const sizeAspectPanel = optionPage('size-aspect', t('seat.sizeAspect'),
        seatAspects.map((value) => ({ value: value, label: value })), aspectCurrent, (value) => saveDefaults({ aspect: value }));
      const sizeTierPanel = optionPage('size-tier', t('seat.sizeTier'),
        seatPresets.map((value) => ({ value: value, label: value })), tierCurrent, (value) => saveDefaults({ tier: value }));
      const sizePresetPanel = optionPage('size-preset', t('seat.sizePreset'),
        seatPresets.map((value) => ({ value: value, label: value }))
          .concat(seatCustom ? [{ value: '__custom', label: t('seat.sizeCustom') }] : []),
        presetCurrent, (value) => saveDefaults({ preset: value }));
      const panelBody = panel === 'model' ? modelPanel
        : panel === 'quality' ? qualityPanel
        : panel === 'size' ? sizePanel
        : panel === 'size-aspect' ? sizeAspectPanel
        : panel === 'size-tier' ? sizeTierPanel
        : panel === 'size-preset' ? sizePresetPanel
        : panel === 'promptSettings' ? promptSettingsPanel
        : panel === 'promptPresets' ? promptPresets.menu(false, checkMark)
        : panel === 'more' ? imagePreferences({ t, defaults, saveDefaults })
        : homePanel;
      const back = panel === 'home' ? null : h('button', {
        key: 'back', type: 'button', role: 'menuitem', className: MS.cell, style: { flexShrink: 0 },
        'aria-label': t('seat.back'), 'data-mo-image-back': '',
        onClick: () => { setPanel(panel === 'promptPresets' ? 'promptSettings' : panel.startsWith('size-') ? 'size' : 'home'); setQuery(''); }
      }, h('span', { 'aria-hidden': true }, '\u2039'), h('span', { className: MS.cellLabel }, t('seat.back')));
      const genericTriggerStyle = !inline && seatSkinNow() === SEAT_SKIN.GENERIC ? genericChatTriggerStyle() : null;
      const menu = open ? h(Menu, {
        ref: menuRef,
        id: 'mo-image-model-menu',
        className: MS.menu,
        'data-mo-image-inline-menu': inline ? '' : undefined,
        style: inline ? undefined : (menuPos || { left: 0, top: 0, visibility: 'hidden' }),
        role: 'group',
        'aria-label': t('seat.settingsAria')
      }, refreshing ? h('div', { className: MS.empty, role: 'status' }, t('section.loading'))
        : inline && error ? h('div', { className: MS.empty },
          h('p', { role: 'alert' }, error),
          h('button', { type: 'button', className: MS.cell, onClick: refresh }, t('action.retry')))
        : h(React.Fragment, null, back, panelBody)) : null;
      return h('div', { className: MS.root, 'data-mo-image-seat': '' },
        promptPresets.editor,
        h('button', {
          type: 'button', ref: triggerRef, className: MS.trigger,
          style: genericTriggerStyle || undefined,
          onClick: () => {
            if (open) { closeMenu(); return; }
            openMenu();
          },
          onKeyDown: (event) => {
            if (open || (event.key !== 'ArrowDown' && event.key !== 'ArrowUp')) return;
            event.preventDefault();
            openMenu();
          },
          'aria-label': active.model
            ? (qualitySpec ? t('seat.triggerAriaQuality', { model: activeModelName, quality: qualityLabel }) : t('seat.triggerAria', { model: activeModelName }))
            : t('seat.choose'),
          'aria-haspopup': 'menu', 'aria-expanded': open,
          'aria-controls': open ? 'mo-image-model-menu' : undefined
        },
          h('svg', { className: MS.triggerIcon, viewBox: '0 0 16 16', width: 16, height: 16, fill: 'none', 'aria-hidden': 'true' },
            h('rect', { x: 2.2, y: 2.75, width: 11.6, height: 10.5, rx: 1.5, stroke: 'currentColor', strokeWidth: 1.25 }),
            h('circle', { cx: 5.7, cy: 6.2, r: 1, stroke: 'currentColor', strokeWidth: 1.25 }),
            h('path', { d: 'M2.8 11.6l3.2-3.1 2.1 2.1 2.5-2.8 2.6 3.2', stroke: 'currentColor', strokeWidth: 1.25, strokeLinecap: 'round', strokeLinejoin: 'round' })),
          h('span', { className: MS.triggerLabel }, triggerLabel),
          qualitySpec ? h('span', { className: MS.triggerEffort }, qualityLabel) : null,
          IconChevronDown
            ? h(IconChevronDown, { className: MS.chevron + (open ? ' ' + MS.chevronOpen : ''), size: 14 })
            : h('svg', { className: MS.chevron + (open ? ' ' + MS.chevronOpen : ''), viewBox: '0 0 16 16', width: 14, height: 14, fill: 'none', 'aria-hidden': 'true' },
                h('path', { d: 'M4 6.25L8 10.25L12 6.25', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round' }))
        ),
        menu && !inline ? createPortal(menu, document.body) : menu
      );
    }

    function ImageSectionIcon(props) {
      const size = Number(props && props.size) || 16;
      return h('svg', {
        width: size, height: size, viewBox: '0 0 16 16', fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.3,
        strokeLinecap: 'round', strokeLinejoin: 'round',
        'aria-hidden': 'true', focusable: 'false'
      },
        h('rect', { x: 2.2, y: 3.2, width: 11.6, height: 9.6, rx: 1.6 }),
        h('circle', { cx: 5.6, cy: 6.8, r: 1.1 }),
        h('path', { d: 'M2.8 11.4l3.4-3 2 2 2.4-2.6 2 3.4' })
      );
    }

    // BEGIN GENERATED LOCALES — source: locale/messages.csv; regenerate with `npm run build:locales`.
    const MESSAGES = {
      "zh": {
        "form.outputPreset.detect": "自动识别",
        "form.outputPreset.detectHint": "首次生成成功后，自动保存匹配的预设或自定义字段。无需额外生成，无法确定时保留自动识别。",
        "form.transport": "请求编码",
        "form.fileUpload": "上传文件",
        "form.mask.unavailable": "请先启用参考图和编辑接口。",
        "viewer.actions": "图片操作",
        "viewer.image": "生成图片",
        "viewer.copy": "复制图片",
        "viewer.download": "下载图片",
        "viewer.quote": "引用图片",
        "viewer.inpaint": "蒙版重绘",
        "viewer.outpaint": "扩图",
        "viewer.layout": "区域构图",
        "viewer.layoutAdd": "添加区域",
        "viewer.layoutArea": "区域",
        "viewer.layoutDraw": "在画布上拖动来画框",
        "viewer.layoutHelp": "每个区域可以写一段描述、添加一张参考图，或两者都用。",
        "viewer.layoutBackground": "背景参考图（可选）",
        "viewer.layoutScene": "描述整体画面与风格（可选）",
        "viewer.layoutRef": "区域参考图（可选）",
        "viewer.layoutText": "这个区域里要画什么？",
        "viewer.layoutUsage": "参考图 {used} / {limit}",
        "viewer.layoutHint": "拖动画框，选中后可移动或缩放。背景和区域共用参考图名额。",
        "viewer.layoutRequired": "请给每个区域写描述或添加参考图。",
        "viewer.layoutFull": "参考图已满，仍可继续画框和填写描述。",
        "viewer.layoutLong": "构图提示词过长，请精简描述。",
        "viewer.layoutSize": "参考图过大，请缩小图片或减少配图。",
        "viewer.layoutFixed": "请关闭固定提示词预设，或改用含 {prompt} 的预设。",
        "viewer.camera": "多角度",
        "viewer.cameraHint": "右键拖动图片调整视角，A/D 左右转动，W/S 推近或拉远。",
        "viewer.cameraDiagram": "视角预览",
        "viewer.cameraPosition": "水平 {yaw}°　俯仰 {pitch}°　距离 {distance}×",
        "viewer.cameraExtra": "补充要求（选填）",
        "viewer.cameraFixed": "固定提示词无法加入机位描述，请切换到可填写的提示词预设或关闭预设。",
        "viewer.front": "正面",
        "viewer.frontLeft": "左前方",
        "viewer.frontRight": "右前方",
        "viewer.backRight": "右后方",
        "viewer.backLeft": "左后方",
        "viewer.leftSide": "左侧",
        "viewer.rightSide": "右侧",
        "viewer.back": "背面",
        "viewer.high": "俯拍",
        "viewer.low": "仰拍",
        "viewer.copied": "图片已复制",
        "viewer.quoted": "已添加到输入框",
        "viewer.failed": "操作失败，请检查图片和模型设置。",
        "viewer.open": "打开{mode}编辑器",
        "viewer.file": "选择原图",
        "viewer.prompt": "描述想要生成的内容",
        "viewer.brush": "画笔",
        "viewer.erase": "橡皮擦",
        "viewer.undo": "撤销",
        "viewer.top": "上",
        "viewer.right": "右",
        "viewer.bottom": "下",
        "viewer.left": "左",
        "viewer.rect": "框选",
        "viewer.move": "移动",
        "viewer.redo": "重做",
        "viewer.expandHint": "拖动边框或输入像素，蓝色区域将被补全。",
        "viewer.paintHint": "涂抹或框选重绘区域，每一笔都可以单独移动。",
        "viewer.submit": "确认生成",
        "viewer.busy": "正在生成…",
        "viewer.pending": "任务已提交，请先核对结果，避免重复生成。",
        "viewer.changed": "模型或输入设置已变更，请重新打开编辑器。",
        "viewer.size": "图片或蒙版过大，请缩小图片或扩展范围。",
        "viewer.empty": "请选中部分区域，并保留一部分原图。",
        "viewer.source": "无法读取原图，请重新选择图片。",
        "viewer.moveHint": "拖动选区移动，拖动矩形边角调整大小。",
        "viewer.eraseHint": "橡皮擦只擦除画笔笔迹，保留矩形选区。",
        "canvas.support": "支持",
        "canvas.images": "参考图上限",
        "setup.title": "AI配置助手",
        "setup.help": "AI配置助手可以指导小白快速配置模型，但需要消耗对话模型的额度",
        "setup.provider": "提供商名称或网址",
        "setup.example": "例如 MiniMax 或 https://platform.minimax.io",
        "setup.hint": "确认后将发送到新对话。请勿输入 API 密钥。",
        "setup.confirm": "确认",
        "setup.opening": "正在打开新对话…",
        "setup.failed": "未能启动配置助手，请刷新页面后重试。",
        "setup.retrySend": "消息未发出，请在新对话中点击发送。",
        "setup.prompt": "请一步步教我在「{section}」里添加提供商 {provider}。只告诉我点哪里、每项填什么。请勿替我跳转、读取或修改设置。",
        "form.mask.name": "参数名",
        "form.mask.as": "蒙版编码",
        "form.mask.format": "重绘区域",
        "form.mask.alpha": "透明区域（Alpha）",
        "form.mask.white": "白色区域",
        "form.mask.black": "黑色区域",
        "form.specialInputs": "特殊输入与能力",
        "form.outputPreset.relay-images": "中转图片（JSON / 对话 / SSE）",
        "form.outputPreset.task-images": "图片任务（/v1/images/tasks）",
        "form.outputPreset.task-kie": "图片任务（recordInfo / resultJson）",
        "form.mask.help": "蒙版需要可用的编辑接口。ComfyUI 需依次绑定原图和名为 Mask 的蒙版。",
        "form.mask.url": "HTTP(S) URL",
        "form.mask.base64": "Base64（无前缀）",
        "form.mask.dataUrl": "Data URL（含 MIME 类型）",
        "media.retryImage": "正在重试图片查询",
        "nav": "生图模型",
        "section.title": "生图模型",
        "section.intro": "填入云平台密钥，或连接本机、局域网里的生图服务。",
        "section.unnamedProvider": "未命名提供商",
        "section.loading": "正在加载模型…",
        "tag.local": "本地",
        "tag.custom": "自定义",
        "status.ready": "可用",
        "status.missingLocal": "缺少 API 地址或模型",
        "status.missingCloud": "缺少 API 地址、密钥或模型",
        "status.missingConfig": "缺少配置",
        "action.edit": "编辑",
        "action.delete": "删除",
        "action.retry": "重试",
        "action.addProvider": "添加模型提供商",
        "delete.title": "删除 {name}？",
        "delete.description": "删除 {name} 会移除它在这份配置里的提供商信息与模型，并清掉已保存的 API 密钥。",
        "delete.confirm": "删除 {name}",
        "form.displayName": "显示名称",
        "form.baseUrlRequired": "请填写 API 地址。",
        "form.baseUrl": "API 地址",
        "form.protocol": "API 协议",
        "form.protocolUnset": "未选择",
        "form.protocolRequired": "还没有选择 API 协议：先选一条，或用「识别协议」自动识别。",
        "form.convertToCustom": "切换为自定义API",
        "form.convertToCustomHint": "切换后可编辑提供商的协议、鉴权和默认返回格式。预设中的地址、字段模板和模型会保留。",
        "form.convertToCustomConfirm": "确认切换",
        "form.convertToCustomWarning": "注意：切换为自定义API为单向操作，要回到预设需要重新从目录添加。",
        "form.convertedHint": "已切换为自定义 API，保存后生效",
        "form.protocolRoutes": "协议地址说明",
        "form.protocolSettings": "协议设置",
        "form.protocolOption.edit": "图生图端点",
        "form.protocolOption.edit.edits": "单独的 /images/edits",
        "form.protocolOption.edit.same": "同一个 /images/generations",
        "form.protocolOption.edit.none": "不支持图生图",
        "form.protocolOption.editHint": "编辑请求发到哪个地址：上游只有 /images/generations 时选「同一个」，完全不支持图生图时选「不支持」。",
        "form.auth": "鉴权方式",
        "form.auth.bearer": "Authorization: Bearer <key>",
        "form.auth.api-key": "api-key: <key>",
        "form.auth.x-key": "x-key: <key>",
        "form.auth.fal-key": "Authorization: Key <key>",
        "form.auth.custom": "自定义请求头",
        "form.auth.none": "无鉴权",
        "form.auth.basic": "HTTP Basic",
        "form.auth.query": "查询参数",
        "form.authQueryName": "查询参数名",
        "form.authBasicCredential": "用户名与密码（username:password）",
        "form.operationOutput": "{operation}返回格式",
        "form.outputPreset.inherit": "继承提供商设置",
        "form.outputPreset.protocol": "跟随协议（{format}）",
        "form.outputPreset.customJson": "自定义 JSON",
        "form.outputPreset.jsonExample": "以 OpenAI Images 为例。请按接口实际响应填写图片字段的路径（path）和类型（as）。",
        "form.outputPreset.required": "请选择{operation}返回格式。",
        "form.outputPreset.invalidJson": "{operation}的返回配置需要一个有效的 JSON 对象或非空数组。",
        "form.outputPreset.openai": "OpenAI Images (data[0])",
        "form.outputPreset.dashscope-wanx-multimodal": "百炼 通义万相（多模态）",
        "form.outputPreset.binary": "二进制图片",
        "form.outputPreset.image-url": "图片 URL",
        "form.outputPreset.image-base64": "Base64 图片",
        "form.outputPreset.task-location": "异步任务（Location）",
        "form.outputPreset.task-json": "异步任务（JSON ID）",
        "form.outputPreset.customLegacy": "自定义（来自旧配置）",
        "form.outputPreset.customLegacyHint": "当前值是以前手写的返回配置，原样保留；上面的预设选一个即可覆盖它。",
        "form.saving": "正在保存…",
        "serverError.provider.invalidAuth": "请检查鉴权方式及其字段。",
        "serverError.provider.invalidOperations": "请检查操作配置。{message}",
        "form.authHint": "密钥放在哪个请求头里：多数服务用 Authorization: Bearer，Azure 一类用 api-key；自定义可以填任意头名与前缀。",
        "form.authHeader": "请求头名称",
        "form.authPrefix": "前缀",
        "form.route.generate": "文生图",
        "form.route.edit": "图生图",
        "form.route.models": "获取模型列表",
        "form.routeUnsupported": "不支持",
        "form.customProtocol": "自定义",
        "form.hostModel": "调度模型",
        "form.hostModelHint": "Responses API 需要一个能调用生图工具的主模型。",
        "form.apiKey": "API 密钥",
        "form.keyLocalOptional": "本地无鉴权可留空",
        "form.keyEnter": "输入 API 密钥",
        "form.keyEnvSaved": "使用环境变量中的已保存密钥",
        "form.keySaved": "留空使用已保存凭证",
        "form.modelDirectory": "模型目录",
        "form.modelDirectoryCustom": "已自定义模型目录",
        "form.modelDirectoryDefault": "正在使用适配器默认模型",
        "form.fetchNeedsBaseUrl": "先填写 API 地址",
        "form.fetching": "获取中…",
        "form.fetchPresetModels": "获取预设模型",
        "form.choosePresetModels": "选择预设模型",
        "form.fetchModels": "获取可用模型",
        "form.modelId": "模型 ID",
        "form.reorderModel": "调整模型顺序",
        "form.reorderModelHelp": "拖动排序，或使用上下方向键调整顺序。",
        "form.deleteModel": "删除模型",
        "form.modelOptions": "模型选项",
        "form.modelOptionsUnsupported": "自定义工作流仅在 ComfyUI 部署器下可用",
        "form.modelWorkflow": "自定义工作流（ComfyUI API 格式）",
        "form.modelWorkflowPlaceholder": "在 ComfyUI 里用「导出（API）」保存，把 JSON 粘到这里 · 留空则按模型类型自动选择内置工作流",
        "form.modelOptionsDone": "收起",
        "form.modelWorkflowSample": "插入示例模板",
        "form.modelEmpty": "模型选择器中将不显示任何模型；请先在模型目录里添加模型 ID。",
        "form.addModel": "添加模型",
        "form.advanced": "自定义设置",
        "form.addMode": "添加方式",
        "form.modeCatalog": "第三方模型提供商",
        "form.modeCustom": "自定义模型 API",
        "form.modeLocal": "本地模型",
        "form.modeCatalogHint": "从内置目录中选择 OpenAI、火山方舟、阿里云百炼等官方或大型平台，填入 API 密钥即可使用。",
        "form.modeCustomHint": "接入第三方或本地 HTTP 生图服务，可自定义请求地址、鉴权、参数和返回格式。",
        "form.modeLocalHint": "连接本机或局域网里的生图服务；无鉴权的本地服务可以留空 API 密钥。",
        "form.provider": "提供商",
        "form.providerWebsite": "前往提供商官网",
        "form.providerDocs": "部署文档",
        "form.localDeployer": "本地部署器",
        "form.emptyPresets": "暂无第三方提供商预设。",
        "form.localPresetsMissing": "宿主没有下发本地部署器列表，请刷新页面后重试。",
        "form.providerUnrecognized": "未识别出提供商预设：请确认 API 协议，或从「第三方模型提供商」里选一个，零配置即用。",
        "form.save": "保存",
        "form.cancel": "取消",
        "picker.title": "选择模型",
        "picker.close": "关闭",
        "picker.description": "以下是模型提供商的可用模型，勾选的模型即为模型列表。",
        "picker.search": "搜索模型",
        "picker.selectAll": "全选",
        "picker.deselectAll": "取消全选",
        "picker.showAll": "显示全部模型",
        "picker.filtered": "已过滤 {count} 个可能非生图的模型",
        "picker.noMatches": "没有匹配的模型",
        "picker.adopt": "更新列表",
        "picker.keepOne": "至少保留一个模型。",
        "seat.noMatches": "没有匹配的模型",
        "seat.empty": "还没有模型，去“设置 → 生图模型”添加",
        "seat.auto": "自动",
        "seat.fallback": "生图模型",
        "seat.menuModel": "模型",
        "seat.chooseModel": "切换模型",
        "seat.menuQuality": "质量",
        "seat.menuSize": "尺寸",
        "seat.promptSettings": "提示词设置",
        "seat.menuPromptPresets": "提示词预设",
        "seat.aiOptimize": "AI 提示词优化",
        "seat.promptOptimizationHelp": "AI 会根据当前模型优化提示词。使用预设时只优化 {slot} 的填入内容。没有占位符的预设会原样使用，优化暂时关闭。",
        "seat.editPromptPresets": "编辑提示词预设",
        "seat.addPromptPreset": "新增预设",
        "seat.presetName": "预设名",
        "seat.presetPlaceholderHelp": "用 {slot} 标记需要模型填写的位置。不含占位符时直接使用预设全文。",
        "seat.presetContent": "预设内容",
        "seat.promptOptimizationUsage": "用量更多",
        "seat.notSelected": "未选择",
        "seat.on": "开",
        "seat.off": "关",
        "seat.sizeAutoValue": "自动",
        "seat.sizeAutoHint": "自动尺寸，交给模型决定",
        "seat.sizeAutoAria": "自动尺寸",
        "seat.width": "宽",
        "seat.height": "高",
        "seat.searchAria": "搜索生图模型",
        "seat.searchPlaceholder": "搜索模型",
        "seat.clearSearch": "清除搜索",
        "seat.menuAria": "生图模型",
        "seat.choose": "选择生图模型",
        "seat.triggerAria": "生图模型：{model}",
        "seat.triggerAriaQuality": "生图模型：{model}，质量 {quality}",
        "seat.settingsAria": "生图设置",
        "seat.settings": "设置",
        "seat.moreSettings": "其他设置",
        "seat.outputLimit": "限制生成数量",
        "seat.outputLimitHelp": "按用户要求的份数生成或编辑。每份明确失败后可调整输入，最多重试 3 次。",
        "seat.generationProtection": "生成结果保护",
        "seat.generationProtectionHelp": "生成中断时，尝试从已缓存的数据还原图片，不保证成功。请勿用于生成不合适的内容，否则可能导致 DeepSeek 账号被封禁。",
        "seat.proactiveRead": "主动读取",
        "seat.proactiveReadHelp": "允许模型按需读取你上传的素材。",
        "seat.qualityUnsupported": "此模型未提供质量档位",
        "seat.qualityWarning": "更快消耗使用额度",
        "seat.levelsCount": "{count} 档",
        "seat.sizeTitle": "尺寸设置",
        "seat.back": "返回",
        "seat.modelAutoHint": "让模型自己挑一个",
        "errors.loadConfig": "读取生图配置失败：HTTP {status}",
        "errors.loadConfigDetail": "读取生图配置失败：{message}",
        "errors.saveConfig": "保存生图配置失败：HTTP {status}",
        "errors.saveConfigDetail": "保存生图配置失败：{message}",
        "errors.saveFailed": "生图配置保存失败",
        "errors.fetchModels": "获取模型列表失败：HTTP {status}",
        "errors.fetchModelsDetail": "获取模型列表失败：{message}",
        "errors.noModels": "服务没有返回模型，请手动填写模型 ID。",
        "errors.localUnreachable": "无法连接插件的本地服务，请确认 DSH 宿主仍在运行。",
        "errors.localTimeout": "本地服务响应超时，请稍后重试。",
        "serverError.network.format": "网络请求失败：{host} {cause}，{via}。{hint}",
        "serverError.network.viaDirect": "直连",
        "serverError.network.viaIndirect": "经系统网络配置",
        "serverError.network.hint.timeout": "TCP 连接超时。",
        "serverError.network.hint.dns": "DNS 解析失败：域名可能拼写错误，或当前 DNS 不可用。",
        "serverError.network.hint.connection": "连接被拒绝或重置：目标端口可能未监听，或服务已断开。",
        "serverError.network.hint.tls": "TLS 证书校验失败：证书可能过期或自签名。",
        "serverError.network.timeout": "请求 {host} 超时。",
        "serverError.network.routeInvalid": "网络连接配置无效，请检查宿主或系统的网络设置。",
        "serverError.upstream.http": "生图服务返回 HTTP {status}：{detail}",
        "serverError.upstream.httpNoDetail": "生图服务返回 HTTP {status}",
        "serverError.upstream.invalidJson": "生图服务返回的不是 JSON",
        "serverError.upstream.invalidResponse": "{service} 的响应缺少 {field}",
        "serverError.upstream.tooLarge": "生图服务的响应体超过大小限制",
        "serverError.provider.notFound": "找不到指定的生图提供商",
        "serverError.provider.missingBaseUrl": "请先填写 API 地址",
        "serverError.provider.missingKey": "生图提供商「{provider}」缺少 API Key",
        "serverError.provider.missingKeyWithRef": "生图提供商「{provider}」缺少 API Key（凭据 {ref}）",
        "serverError.provider.invalidProbe": "识别请求里的探测路径不在这个地址的计划里",
        "serverError.models.unsupported": "该部署方式不支持获取模型列表",
        "serverError.models.notFound": "该地址没有模型列表接口（HTTP 404），请手动填写模型 ID",
        "serverError.adapter.unknownProtocol": "暂不支持该生图协议：{protocol}（可用：{available}）",
        "serverError.adapter.notFound": "找不到生图适配器：{adapter}（可用：{available}）",
        "serverError.adapter.noProtocol": "提供商 {provider} 还没有选择 API 协议：请到设置 → 生图模型里选一条，或点「识别协议」。",
        "serverError.config.credentialsUnavailable": "凭据服务未挂载，无法安全保存 API Key",
        "serverError.config.credentialSaveFailed": "保存 API Key 失败：{message}",
        "serverError.config.legacyKeyMigrationFailed": "旧 API Key 迁移失败：{message}",
        "serverError.config.writeFailed": "保存生图配置失败：{message}",
        "serverError.request.methodNotAllowed": "请求方法不被允许",
        "serverError.request.bodyTooLarge": "请求体过大",
        "serverError.request.invalidJson": "请求体不是有效的 JSON",
        "quality.off": "关闭",
        "quality.low": "低",
        "quality.medium": "中",
        "quality.high": "高",
        "quality.xhigh": "极高",
        "quality.max": "最高",
        "quality.auto": "自动",
        "quality.standard": "标准",
        "quality.hd": "高清",
        "quality.default": "默认",
        "quality.quality": "高质量",
        "quality.turbo": "极速",
        "update.available": "有可用更新",
        "update.title": "有可用更新",
        "update.version": "{from} → {to}",
        "update.cancel": "取消",
        "update.apply": "更新",
        "update.close": "关闭",
        "update.starting": "正在更新 dsh-mo-image…",
        "update.doneRestart": "更新已完成，重启 DSH 后生效",
        "update.done": "已更新到 {version}",
        "update.failed": "更新未完成，请重试",
        "update.failedRestored": "更新安装失败，已装回原来的版本",
        "update.failedBroken": "更新安装失败，原版本也没能装回，请在插件管理里重新安装",
        "update.unsupported": "当前环境不支持自助更新，请运行 {command}",
        "update.localDev": "本地开发安装，请自行 git pull",
        "update.command": "dsh plugin --profile web add dsh-mo-image@{tag} --registry=https://registry.npmmirror.com",
        "update.viewRelease": "在 npm 查看",
        "update.noNotes": "暂无更新说明",
        "form.modelMappingParse": "解析工作流",
        "form.modelMappingParsing": "解析中…",
        "form.modelMappingFailed": "解析失败",
        "form.modelMappingFormatApi": "API 格式",
        "form.modelMappingFormatUi": "UI 格式",
        "form.modelMappingSampler": "采样器",
        "form.modelMappingAmbiguousImage": "检测到多个图像输入。用 {{image}} 标记一张参考图，或用 {{image_1}}、{{image_2}} 连续编号。",
        "form.modelAutoInjectHint": "提示词自动写入工作流。尺寸和支持的质量档位在模型选择器里调整。",
        "param.steps": "步数",
        "param.cfg": "提示词强度",
        "param.sampler_name": "采样器",
        "param.scheduler": "调度器",
        "param.denoise": "重绘幅度",
        "param.batch_size": "批量张数",
        "param.guidance": "引导强度",
        "param.cfg.desc": "提示词对画面的约束强度；过高画面僵硬，过低容易跑题",
        "param.sampler_name.desc": "采样算法，决定收敛方式和画面质感",
        "param.scheduler.desc": "噪声调度曲线，和采样器配合决定去噪节奏",
        "param.denoise.desc": "图生图时保留原图的程度；1 表示完全重绘",
        "param.batch_size.desc": "一次生成的图片数量，越大越占显存",
        "param.guidance.desc": "蒸馏模型的引导系数，通常固定在 1 附近",
        "param.steps.desc": "采样步数；越高细节越多，耗时也越长",
        "param.seed.desc": "随机种子；同一个种子加同样的参数会得到同一张图",
        "seat.sizeAspect": "比例",
        "seat.sizeTier": "档位",
        "seat.sizePreset": "预设",
        "seat.sizeCustom": "自定义",
        "seat.sizeStrict": "严格",
        "seat.sizeStrictHint": "成品尺寸一定等于设置值；会话里没指定尺寸时不生效",
        "seat.sizePromptHint": "该模型不接收尺寸参数；尺寸会写进提示词",
        "seat.sizeHint.ratioOnly": "分辨率由模型按比例决定",
        "seat.sizeHint.fixedPixels": "分辨率由平台固定：core 1.5MP，sd3/ultra 1MP",
        "seat.sizeHint.noSizeField": "该模型不接收尺寸参数",
        "seat.sizeHint.modelDecides": "不传尺寸时由模型自选",
        "form.sizeParamsHint": "该模型的尺寸参数怎么发由适配器决定；这里可以覆盖，留空即跟随默认。",
        "form.sizeMode": "编码方式",
        "form.sizeModeDefault": "跟随默认",
        "form.sizeModeWhString": "size = 宽x高",
        "form.sizeModeWhFields": "width + height 两个字段",
        "form.sizeModeAspect": "宽高比（aspect_ratio）",
        "form.sizeModeTier": "档位名（1K / 2K）",
        "form.sizeModePrompt": "写进提示词",
        "form.sizeField": "参数名",
        "form.sizeFieldHint": "留空用默认；支持 a.b.c 这种嵌套路径。",
        "form.sizeSeparator": "分隔符",
        "form.sizeSeparatorCustom": "自定义",
        "form.sizeSecond": "第二个字段",
        "form.sizeSecondHint": "可选：把比例或档位另写一个字段，留空表示不发。",
        "form.sizeFieldWidth": "参数名：宽",
        "form.sizeFieldHeight": "参数名：高",
        "form.sizeFieldAspect": "参数名：比例",
        "form.sizeFieldResolution": "参数名：分辨率",
        "seat.sizeAutoHelp": "启用后模型根据用户要求自行调整尺寸",
        "seat.sizeStrictHelp": "启用后强制将图片缩放至设置大小（原图会保留）",
        "form.paramSize": "尺寸",
        "form.paramQuality": "质量",
        "form.paramPrompt": "提示词",
        "form.paramNegative": "负面词",
        "form.paramModel": "模型",
        "form.paramN": "张数",
        "form.paramImage": "参考图",
        "form.paramLock": "锁定该键",
        "form.lockOn": "已上锁：一键配置会跳过",
        "form.lockOff": "未上锁：会被一键配置覆盖",
        "form.inputSettings": "输入设置",
        "form.outputSettings": "输出设置",
        "form.paramsCommon": "常规",
        "form.paramName": "参数名",
        "form.paramType": "类型",
        "form.paramDefault": "默认值",
        "form.paramDescription": "描述",
        "form.paramExpose": "暴露",
        "form.paramOptions": "选项",
        "form.paramNameHint": "发到请求体里的字段名；提示词行只能改名",
        "form.paramDescriptionHint": "给对话模型看的说明",
        "form.paramExposeHint": "勾上后对话模型才能用 params 改这个值",
        "form.paramOptionLabel": "选项名",
        "form.paramOptionValue": "值",
        "form.paramOptionDefault": "是否默认",
        "form.paramAddOption": "添加选项",
        "form.paramRemoveOption": "删除该选项",
        "form.paramActions": "操作",
        "form.paramRowLockHint": "锁定后不会被一键配置改掉",
        "form.paramAdd": "添加参数",
        "form.paramRemove": "删除参数",
        "form.paramConfirmRemove": "确认删除？",
        "form.paramDescPrompt": "生图提示词",
        "form.paramDescNegative": "不想出现的内容",
        "form.paramDescModel": "请求里发送的模型名",
        "form.paramDescN": "一次生成的张数",
        "form.paramNameHintWorkflow": "工作流参数的名字只是给对话模型看的键",
        "form.paramNameRequired": "参数名不能为空；留空的话请求里没有模型名，这个模型就发不出去",
        "form.paramWorkflowTableHint": "开启「暴露」后，对话模型可以调整对应的工作流参数。",
        "form.paramsEmptyWorkflow": "还没解析出参数。先粘贴工作流，再点「解析工作流」。",
        "form.paramsEmpty": "这个模型还没有可调参数，点「添加参数」自己加。",
        "form.a1111ParamRowsHint": "默认值会随请求发送；清空某一行的默认值就沿用 WebUI 里的设置",
        "form.qualitySupported": "支持质量参数",
        "form.qualityField": "参数名",
        "form.qualityOptionLabel": "挡位名",
        "form.qualityOptionValue": "值",
        "form.qualityOptionDefault": "是否默认",
        "form.qualityAddOption": "添加挡位",
        "form.qualityRemoveOption": "删除该挡位",
        "form.imageAs": "传法",
        "form.imageField": "字段名",
        "form.imageSupported": "支持参考图",
        "form.imageMode": "多图策略",
        "form.imageModeSingle": "单张",
        "form.imageModeArray": "数组",
        "form.imageModeNumbered": "按序号",
        "form.imageModeHint": "单张写同一个字段；数组把所有图塞进这个字段；按序号展开成 name / name_2 / name_3 …",
        "form.detectNeedsModels": "先添加模型",
        "form.bulkConfigureAll": "一键配置所有模型",
        "form.bulkConfiguring": "配置中…",
        "form.configureOne": "一键配置",
        "form.lockAll": "全部上锁：锁住这些输入，一键配置不会改它们",
        "form.unlockAll": "全部解锁：可以手改这些输入",
        "form.bulkConfigDone": "已配置 {count} 个模型；{unmatched} 个没有专门规则，按协议默认发送（未写入、未上锁）",
        "form.bulkConfigNone": "这些模型没有专门规则：按协议默认发送，没有写入也没有上锁",
        "form.bulkConfigSkipped": "这些键都上锁了，一键配置没有写入任何值",
        "errors.detectRule": "规则检测失败",
        "form.protocolMore": "更多协议…",
        "form.detectProtocol": "识别协议",
        "form.detectProtocolBusy": "识别中…",
        "form.detectProtocolTrying": "正在尝试访问 {path}…",
        "form.detectProtocolLastTried": "；最后尝试 {path}",
        "form.detectProtocolMatched": "已识别为 {protocol}",
        "form.detectProtocolCompatible": "地址可用，已设为 {protocol}",
        "form.detectProtocolCustom": "没认出协议，已切到自定义并预填地址",
        "form.detectProtocolProbe": "已识别为 {protocol}（{probe} 返回 {shape}）",
        "form.detectProtocolVerified": "地址匹配 {protocol} 预设",
        "form.detectProtocolVerifiedProbe": "模型列表可访问（{probe} 返回 {shape}）",
        "form.detectProtocolMismatch": "地址不像 {protocol}，未改动当前选择",
        "form.detectProtocolMismatchSuggested": "地址不像 {protocol}；看起来像 {suggested}，未改动当前选择",
        "form.detectProtocolNoKey": "没有可用的 API Key（未填写或凭据解析失败），{probe} 无法鉴权",
        "form.detectProtocolAuthFailed": "鉴权失败（{probe} 返回 {status}）：Key 无效、未填写或没有权限",
        "form.detectProtocolNoEndpoint": "这个地址没有该接口（{probe} 返回 {status}）",
        "form.detectProtocolUnreachable": "无法连接到 {url}，请确保服务已经启动后再重试。",
        "form.detectProtocolTimeout": "连接 {url} 超时，请检查网络或代理后重试。",
        "form.detectProtocolHttpError": "服务端返回 {status}（{probe}）",
        "form.detectProtocolIssueSuffix": "；{issue}",
        "form.detectProtocolSwitchedToCustom": "；已切到自定义并预填地址",
        "form.probeShape.openai-data": "data 列表",
        "form.probeShape.gemini-models": "models 列表",
        "form.probeShape.array": "数组",
        "form.probeShape.object": "JSON 对象",
        "errors.detectProtocol": "识别协议失败",
        "protocolGroup.general": "通用",
        "protocolGroup.gateway": "兼容网关",
        "protocolGroup.native": "各家原生",
        "protocolGroup.local": "本地部署",
        "protocolGroup.async": "异步任务",
        "protocol.openai-images": "OpenAI Images",
        "protocol.openai-responses": "OpenAI Responses",
        "protocol.openai-chat": "OpenAI Chat Completions",
        "protocol.openrouter-images": "OpenRouter Images",
        "protocol.google-gemini": "Google Gemini",
        "protocol.recraft": "Recraft",
        "protocol.ideogram": "Ideogram",
        "protocol.stability": "Stability AI",
        "protocol.dashscope-qwen-image": "百炼 Qwen-Image",
        "protocol.dashscope-wanx": "百炼 通义万相",
        "protocol.tokenhub-hy-image": "腾讯云 混元生图",
        "protocol.a1111": "AUTOMATIC1111",
        "protocol.comfyui": "ComfyUI",
        "protocol.swarmui": "SwarmUI",
        "protocol.bfl": "Black Forest Labs",
        "protocol.fal": "fal.ai",
        "protocol.replicate": "Replicate",
        "protocol.modelscope": "魔搭 ModelScope",
      },
      "en": {
        "form.outputPreset.detect": "Auto-detect",
        "form.outputPreset.detectHint": "The first successful generation saves the matching preset or custom fields. No extra generation is needed. Uncertain results leave auto-detection on.",
        "form.transport": "Request encoding",
        "form.fileUpload": "File upload",
        "form.mask.unavailable": "Enable reference images and editing first.",
        "viewer.actions": "Image actions",
        "viewer.image": "Generated image",
        "viewer.copy": "Copy image",
        "viewer.download": "Download image",
        "viewer.quote": "Add to chat",
        "viewer.inpaint": "Inpaint",
        "viewer.outpaint": "Outpaint",
        "viewer.layout": "Region layout",
        "viewer.layoutAdd": "Add region",
        "viewer.layoutArea": "Regions",
        "viewer.layoutDraw": "Drag on the canvas to draw a box",
        "viewer.layoutHelp": "Add a description, one reference image, or both to each region.",
        "viewer.layoutBackground": "Background image (optional)",
        "viewer.layoutScene": "Describe the scene and style (optional)",
        "viewer.layoutRef": "Region reference (optional)",
        "viewer.layoutText": "What should appear here?",
        "viewer.layoutUsage": "References {used} / {limit}",
        "viewer.layoutHint": "Drag to draw, move or resize. Background and region images share the limit.",
        "viewer.layoutRequired": "Add text or an image to every region.",
        "viewer.layoutFull": "Image limit reached. You can still add boxes and descriptions.",
        "viewer.layoutLong": "The layout prompt is too long. Shorten the descriptions.",
        "viewer.layoutSize": "Reduce the size or number of reference images.",
        "viewer.layoutFixed": "Disable the fixed preset or choose one with {prompt}.",
        "viewer.camera": "Multi-angle",
        "viewer.cameraHint": "Right-drag the image to change the view. A/D turns left or right, W/S moves closer or farther.",
        "viewer.cameraDiagram": "View preview",
        "viewer.cameraPosition": "Yaw {yaw}° · Pitch {pitch}° · Distance {distance}×",
        "viewer.cameraExtra": "Additional instructions (optional)",
        "viewer.cameraFixed": "A fixed prompt cannot include camera instructions. Switch to an editable preset or disable the preset.",
        "viewer.front": "Front",
        "viewer.frontLeft": "Front left",
        "viewer.frontRight": "Front right",
        "viewer.backRight": "Back right",
        "viewer.backLeft": "Back left",
        "viewer.leftSide": "Left",
        "viewer.rightSide": "Right",
        "viewer.back": "Back",
        "viewer.high": "High angle",
        "viewer.low": "Low angle",
        "viewer.copied": "Image copied",
        "viewer.quoted": "Added to draft",
        "viewer.failed": "Could not complete this action. Check the image and model settings.",
        "viewer.open": "Open editor · {mode}",
        "viewer.file": "Choose source image",
        "viewer.prompt": "Describe what to generate",
        "viewer.brush": "Brush",
        "viewer.erase": "Eraser",
        "viewer.undo": "Undo",
        "viewer.top": "Top",
        "viewer.right": "Right",
        "viewer.bottom": "Bottom",
        "viewer.left": "Left",
        "viewer.rect": "Rectangle",
        "viewer.move": "Move",
        "viewer.redo": "Redo",
        "viewer.expandHint": "Drag the border or enter pixels. Blue areas will be filled.",
        "viewer.paintHint": "Paint or draw a rectangle. Move each stroke separately.",
        "viewer.submit": "Generate",
        "viewer.busy": "Generating…",
        "viewer.pending": "Already submitted. Check the result before trying again.",
        "viewer.changed": "Settings changed. Reopen the editor.",
        "viewer.size": "Image or mask too large. Reduce the image or margins.",
        "viewer.empty": "Select part of the image and keep some of the original.",
        "viewer.source": "Could not load the original. Choose an image.",
        "viewer.moveHint": "Drag a selection to move it. Drag rectangle handles to resize.",
        "viewer.eraseHint": "The eraser removes brush strokes and keeps rectangles intact.",
        "canvas.support": "Enable",
        "canvas.images": "Max reference images",
        "setup.title": "AI setup assistant",
        "setup.help": "The AI assistant helps beginners set up models quickly. It uses your chat model quota.",
        "setup.provider": "Provider name or website",
        "setup.example": "e.g. MiniMax or https://platform.minimax.io",
        "setup.hint": "Confirm to send the name or public URL in a new chat. Do not enter your API key.",
        "setup.confirm": "Confirm",
        "setup.opening": "Opening a new chat…",
        "setup.failed": "Could not start the setup assistant. Reload the page and try again.",
        "setup.retrySend": "Message not sent. Click Send in the new chat.",
        "setup.prompt": "Walk me through adding {provider} in {section}. Tell me what to click and enter. Do not navigate for me, read my settings or change them.",
        "form.mask.name": "Parameter name",
        "form.mask.as": "Mask encoding",
        "form.mask.format": "Edit area",
        "form.mask.alpha": "Transparent (alpha)",
        "form.mask.white": "White area",
        "form.mask.black": "Black area",
        "form.specialInputs": "Special inputs and capabilities",
        "form.outputPreset.relay-images": "Relay image (JSON / Chat / SSE)",
        "form.outputPreset.task-images": "Image task (/v1/images/tasks)",
        "form.outputPreset.task-kie": "Image task (recordInfo / resultJson)",
        "form.mask.help": "Masks require an edit endpoint. ComfyUI needs the original first and a second slot named Mask.",
        "form.mask.url": "HTTP(S) URL",
        "form.mask.base64": "Base64 (no prefix)",
        "form.mask.dataUrl": "Data URL (with MIME type)",
        "media.retryImage": "Retrying image status check",
        "nav": "Image models",
        "section.title": "Image models",
        "section.intro": "Add a cloud API key, or connect to an image service on this machine or your local network.",
        "section.unnamedProvider": "Unnamed provider",
        "section.loading": "Loading models…",
        "tag.local": "Local",
        "tag.custom": "Custom",
        "status.ready": "Ready",
        "status.missingLocal": "Missing API URL or model",
        "status.missingCloud": "Missing API URL, key, or model",
        "status.missingConfig": "Not configured",
        "action.edit": "Edit",
        "action.delete": "Delete",
        "action.retry": "Retry",
        "action.addProvider": "Add provider",
        "delete.title": "Delete {name}?",
        "delete.description": "Deleting {name} removes this provider and its models from the configuration, and clears the stored API key.",
        "delete.confirm": "Delete {name}",
        "form.displayName": "Display name",
        "form.baseUrlRequired": "Enter the API address.",
        "form.baseUrl": "API URL",
        "form.protocol": "API protocol",
        "form.protocolUnset": "Not selected",
        "form.protocolRequired": "No API protocol selected yet — pick one, or use “Detect protocol”.",
        "form.convertToCustom": "Switch to Custom API",
        "form.convertToCustomHint": "Switch to edit the provider’s protocol, authentication, and default response formats. The preset’s address, field templates, and models are kept.",
        "form.convertToCustomConfirm": "Switch anyway",
        "form.convertToCustomWarning": "Note: switching to a Custom API is one-way — to return to the preset, re-add it from the catalog.",
        "form.convertedHint": "Switched to a custom API — save to apply",
        "form.protocolRoutes": "Protocol endpoints",
        "form.protocolSettings": "Protocol settings",
        "form.protocolOption.edit": "Image-to-image endpoint",
        "form.protocolOption.edit.edits": "Separate /images/edits",
        "form.protocolOption.edit.same": "Same /images/generations",
        "form.protocolOption.edit.none": "No image editing",
        "form.protocolOption.editHint": "Where edit requests go: pick Same if the provider only exposes /images/generations, or No image editing if it has none.",
        "form.auth": "Authentication",
        "form.auth.bearer": "Authorization: Bearer <key>",
        "form.auth.api-key": "api-key: <key>",
        "form.auth.x-key": "x-key: <key>",
        "form.auth.fal-key": "Authorization: Key <key>",
        "form.auth.custom": "Custom header",
        "form.auth.none": "No authentication",
        "form.auth.basic": "HTTP Basic",
        "form.auth.query": "Query parameter",
        "form.authQueryName": "Query parameter name",
        "form.authBasicCredential": "Credentials (username:password)",
        "form.operationOutput": "Response format for {operation}",
        "form.outputPreset.inherit": "Inherit provider setting",
        "form.outputPreset.protocol": "Protocol default ({format})",
        "form.outputPreset.customJson": "Custom JSON",
        "form.outputPreset.jsonExample": "The example uses OpenAI Images. Set path and as to match the image field and its type in your API response.",
        "form.outputPreset.required": "Choose a response format for {operation}.",
        "form.outputPreset.invalidJson": "Enter a valid JSON object or nonempty array for the {operation} response.",
        "form.outputPreset.openai": "OpenAI Images (data[0])",
        "form.outputPreset.dashscope-wanx-multimodal": "DashScope Wan (Multimodal)",
        "form.outputPreset.binary": "Binary image",
        "form.outputPreset.image-url": "Image URL",
        "form.outputPreset.image-base64": "Base64 image",
        "form.outputPreset.task-location": "Async job (Location)",
        "form.outputPreset.task-json": "Async job (JSON ID)",
        "form.outputPreset.customLegacy": "Custom (from legacy config)",
        "form.outputPreset.customLegacyHint": "This value was hand-written earlier and is kept as is. Pick a preset above to override it.",
        "form.saving": "Saving…",
        "serverError.provider.invalidAuth": "Check the authentication method and its fields.",
        "serverError.provider.invalidOperations": "Check the operation configuration. {message}",
        "form.authHint": "Which header carries the key: most services use Authorization: Bearer, Azure-style ones use api-key; Custom takes any header name and prefix.",
        "form.authHeader": "Header name",
        "form.authPrefix": "Prefix",
        "form.route.generate": "Text-to-image",
        "form.route.edit": "Image-to-image",
        "form.route.models": "List models",
        "form.routeUnsupported": "Not supported",
        "form.customProtocol": "Custom",
        "form.hostModel": "Host model",
        "form.hostModelHint": "The Responses API needs a main model that can call the image tool.",
        "form.apiKey": "API key",
        "form.keyLocalOptional": "Optional for local services without auth",
        "form.keyEnter": "Enter API key",
        "form.keyEnvSaved": "Using the saved key from the environment",
        "form.keySaved": "Leave blank to use the saved credential",
        "form.modelDirectory": "Model catalog",
        "form.modelDirectoryCustom": "Custom model catalog",
        "form.modelDirectoryDefault": "Using the adapter's default models",
        "form.fetchNeedsBaseUrl": "Enter the API URL first",
        "form.fetching": "Fetching…",
        "form.fetchPresetModels": "Get preset models",
        "form.choosePresetModels": "Choose preset models",
        "form.fetchModels": "Fetch available models",
        "form.modelId": "Model ID",
        "form.reorderModel": "Reorder model",
        "form.reorderModelHelp": "Drag to reorder, or use the up and down arrow keys.",
        "form.deleteModel": "Remove model",
        "form.modelOptions": "Model options",
        "form.modelOptionsUnsupported": "Custom workflows are only available with the ComfyUI deployment",
        "form.modelWorkflow": "Custom workflow (ComfyUI API format)",
        "form.modelWorkflowPlaceholder": "In ComfyUI use Export (API), then paste the JSON here · Leave blank to use the builtin workflow picked from the model type.",
        "form.modelOptionsDone": "Done",
        "form.modelWorkflowSample": "Insert sample template",
        "form.modelEmpty": "The model picker will be empty. Add at least one model ID to the catalog first.",
        "form.addModel": "Add model",
        "form.advanced": "Advanced settings",
        "form.addMode": "Add method",
        "form.modeCatalog": "Model provider",
        "form.modeCustom": "Custom API",
        "form.modeLocal": "Local model",
        "form.modeCatalogHint": "Pick an official or major platform from the built-in list—OpenAI, Volcengine Ark, Alibaba Cloud Bailian, and others—then add its API key.",
        "form.modeCustomHint": "Connect a third-party or local image API with configurable endpoints, authentication, parameters, and response formats.",
        "form.modeLocalHint": "Connect to an image service on this machine or your local network. Local services without auth can leave the API key blank.",
        "form.provider": "Provider",
        "form.providerWebsite": "Provider website",
        "form.providerDocs": "Setup docs",
        "form.localDeployer": "Local deployment",
        "form.emptyPresets": "No provider presets available.",
        "form.localPresetsMissing": "The host did not provide the local deployment list. Refresh the page and try again.",
        "form.providerUnrecognized": "No provider preset recognized: check the API protocol, or pick one under “Model provider” for a zero-config setup.",
        "form.save": "Save",
        "form.cancel": "Cancel",
        "picker.title": "Choose models",
        "picker.close": "Close",
        "picker.description": "These are the models this provider has available. Checked models make up the list.",
        "picker.search": "Search models",
        "picker.selectAll": "Select all",
        "picker.deselectAll": "Deselect all",
        "picker.showAll": "Show all models",
        "picker.filtered": "Filtered as likely non-image: {count}",
        "picker.noMatches": "No matching models",
        "picker.adopt": "Update list",
        "picker.keepOne": "Keep at least one model checked.",
        "seat.noMatches": "No matching models",
        "seat.empty": "No models yet. Add one in Settings → Image models.",
        "seat.auto": "Auto",
        "seat.fallback": "Image model",
        "seat.menuModel": "Model",
        "seat.chooseModel": "Switch model",
        "seat.menuQuality": "Quality",
        "seat.menuSize": "Size",
        "seat.promptSettings": "Prompt settings",
        "seat.menuPromptPresets": "Prompt presets",
        "seat.aiOptimize": "AI prompt optimization",
        "seat.promptOptimizationHelp": "AI optimizes the prompt for the current model. With a preset it optimizes only the text inserted at {slot}. Presets without this placeholder temporarily disable optimization.",
        "seat.editPromptPresets": "Edit prompt presets",
        "seat.addPromptPreset": "Add preset",
        "seat.presetName": "Preset name",
        "seat.presetPlaceholderHelp": "Use {slot} where the model should add text. Without it the preset is used as written.",
        "seat.presetContent": "Preset content",
        "seat.promptOptimizationUsage": "Uses more quota",
        "seat.notSelected": "Not selected",
        "seat.on": "On",
        "seat.off": "Off",
        "seat.sizeAutoValue": "Auto",
        "seat.sizeAutoHint": "Let the model choose the size",
        "seat.sizeAutoAria": "Automatic size",
        "seat.width": "Width",
        "seat.height": "Height",
        "seat.searchAria": "Search image models",
        "seat.searchPlaceholder": "Search models",
        "seat.clearSearch": "Clear search",
        "seat.menuAria": "Image models",
        "seat.choose": "Choose an image model",
        "seat.triggerAria": "Image model: {model}",
        "seat.triggerAriaQuality": "Image model: {model}, quality {quality}",
        "seat.settingsAria": "Image settings",
        "seat.settings": "Settings",
        "seat.moreSettings": "More settings",
        "seat.outputLimit": "Limit output count",
        "seat.outputLimitHelp": "Limit outputs to the requested count. After a confirmed failure, the model can adjust inputs and retry up to 3 times per output.",
        "seat.generationProtection": "Generation result protection",
        "seat.generationProtectionHelp": "Tries to recover images from cached data after an interruption. Recovery may fail. Do not generate inappropriate content or your DeepSeek account may be banned.",
        "seat.proactiveRead": "Proactive reading",
        "seat.proactiveReadHelp": "Allow the model to inspect your uploads when needed.",
        "seat.qualityUnsupported": "This model has no quality levels",
        "seat.qualityWarning": "Consumes usage quota faster",
        "seat.levelsCount": "{count} levels",
        "seat.sizeTitle": "Size settings",
        "seat.back": "Back",
        "seat.modelAutoHint": "Let the model pick one",
        "errors.loadConfig": "Could not load image settings: HTTP {status}",
        "errors.loadConfigDetail": "Could not load image settings: {message}",
        "errors.saveConfig": "Could not save image settings: HTTP {status}",
        "errors.saveConfigDetail": "Could not save image settings: {message}",
        "errors.saveFailed": "Could not save image settings",
        "errors.fetchModels": "Could not fetch the model list: HTTP {status}",
        "errors.fetchModelsDetail": "Could not fetch the model list: {message}",
        "errors.noModels": "The service returned no models. Enter a model ID manually.",
        "errors.localUnreachable": "Could not reach the plugin's local service. Check that the DSH host is running.",
        "errors.localTimeout": "The local service timed out. Try again.",
        "serverError.network.format": "Network request failed: {host} {cause} ({via}). {hint}",
        "serverError.network.viaDirect": "direct",
        "serverError.network.viaIndirect": "via the system network configuration",
        "serverError.network.hint.timeout": "TCP connection timed out.",
        "serverError.network.hint.dns": "DNS lookup failed. Check the domain spelling or your DNS.",
        "serverError.network.hint.connection": "Connection refused or reset. The port may be closed, or the service dropped the connection.",
        "serverError.network.hint.tls": "TLS certificate verification failed. The certificate may be expired or self-signed.",
        "serverError.network.timeout": "The request to {host} timed out.",
        "serverError.network.routeInvalid": "The network connection configuration is invalid. Check the network settings of the host or system.",
        "serverError.upstream.http": "The image service returned HTTP {status}: {detail}",
        "serverError.upstream.httpNoDetail": "The image service returned HTTP {status}.",
        "serverError.upstream.invalidJson": "The image service returned a non-JSON response.",
        "serverError.upstream.invalidResponse": "The {service} response is missing {field}.",
        "serverError.upstream.tooLarge": "The image service response exceeded the size limit.",
        "serverError.provider.notFound": "The selected image provider was not found.",
        "serverError.provider.missingBaseUrl": "Enter the API URL first.",
        "serverError.provider.missingKey": "The image provider “{provider}” has no API key.",
        "serverError.provider.missingKeyWithRef": "The image provider “{provider}” has no API key (credential {ref}).",
        "serverError.provider.invalidProbe": "That probe path is not part of this address's detection plan.",
        "serverError.models.unsupported": "This provider does not expose a model list.",
        "serverError.models.notFound": "This address has no model list endpoint (HTTP 404). Type the model ID manually.",
        "serverError.adapter.unknownProtocol": "Unsupported image protocol: {protocol}. Available: {available}.",
        "serverError.adapter.notFound": "Image adapter not found: {adapter}. Available: {available}.",
        "serverError.adapter.noProtocol": "Provider {provider} has no API protocol selected yet: pick one in Settings → Image models, or use “Detect protocol”.",
        "serverError.config.credentialsUnavailable": "The credentials service is unavailable, so the API key cannot be stored securely.",
        "serverError.config.credentialSaveFailed": "Could not save the API key: {message}",
        "serverError.config.legacyKeyMigrationFailed": "Could not migrate the old API key: {message}",
        "serverError.config.writeFailed": "Could not save image settings: {message}",
        "serverError.request.methodNotAllowed": "That request method is not allowed.",
        "serverError.request.bodyTooLarge": "The request body is too large.",
        "serverError.request.invalidJson": "The request body is not valid JSON.",
        "quality.off": "Off",
        "quality.low": "Low",
        "quality.medium": "Medium",
        "quality.high": "High",
        "quality.xhigh": "XHigh",
        "quality.max": "Max",
        "quality.auto": "Auto",
        "quality.standard": "Standard",
        "quality.hd": "HD",
        "quality.default": "Default",
        "quality.quality": "Quality",
        "quality.turbo": "Turbo",
        "update.available": "Update available",
        "update.title": "Update available",
        "update.version": "{from} → {to}",
        "update.cancel": "Cancel",
        "update.apply": "Update",
        "update.close": "Close",
        "update.starting": "Updating dsh-mo-image…",
        "update.doneRestart": "Update installed — restart DSH to apply",
        "update.done": "Updated to {version}",
        "update.failed": "Update did not finish — try again",
        "update.failedRestored": "The update failed — the previous version was restored",
        "update.failedBroken": "The update failed and the previous version was not restored — reinstall it from plugin management",
        "update.unsupported": "This environment cannot self-update; run {command}",
        "update.localDev": "Local development install — run git pull yourself",
        "update.command": "dsh plugin --profile web add dsh-mo-image@{tag} --registry=https://registry.npmmirror.com",
        "update.viewRelease": "View on npm",
        "update.noNotes": "This release has no notes.",
        "form.modelMappingParse": "Parse workflow",
        "form.modelMappingParsing": "Parsing…",
        "form.modelMappingFailed": "Parsing failed",
        "form.modelMappingFormatApi": "API format",
        "form.modelMappingFormatUi": "UI format",
        "form.modelMappingSampler": "Sampler",
        "form.modelMappingAmbiguousImage": "Multiple image inputs found. Use {{image}} for one reference or number them with {{image_1}}, {{image_2}}, and so on.",
        "form.modelAutoInjectHint": "Prompts are inserted automatically. Adjust size and supported quality levels in the model picker.",
        "param.steps": "Steps",
        "param.cfg": "CFG scale",
        "param.sampler_name": "Sampler",
        "param.scheduler": "Scheduler",
        "param.denoise": "Denoise",
        "param.batch_size": "Batch size",
        "param.guidance": "Guidance",
        "param.cfg.desc": "How strongly the prompt constrains the image; too high looks stiff, too low drifts off topic",
        "param.sampler_name.desc": "Sampling algorithm that decides convergence and texture",
        "param.scheduler.desc": "Noise schedule; with the sampler it sets the denoising rhythm",
        "param.denoise.desc": "How much of the source image is kept in image-to-image; 1 redraws it completely",
        "param.batch_size.desc": "Images generated per run; larger values use more VRAM",
        "param.guidance.desc": "Guidance scale for distilled models, usually close to 1",
        "param.steps.desc": "Sampling steps; more steps add detail and cost time",
        "param.seed.desc": "Random seed; the same seed with the same settings reproduces the image",
        "seat.sizeAspect": "Ratio",
        "seat.sizeTier": "Tier",
        "seat.sizePreset": "Preset",
        "seat.sizeCustom": "Custom",
        "seat.sizeStrict": "Strict",
        "seat.sizeStrictHint": "The result is forced to the configured size; no effect when the request carries no size",
        "seat.sizePromptHint": "This model takes no size field; the size is written into the prompt",
        "seat.sizeHint.ratioOnly": "Resolution follows the ratio",
        "seat.sizeHint.fixedPixels": "Resolution is fixed by the platform: core 1.5MP, sd3/ultra 1MP",
        "seat.sizeHint.noSizeField": "This model takes no size field",
        "seat.sizeHint.modelDecides": "The model picks when no size is sent",
        "form.sizeParamsHint": "The adapter decides how this model takes its size; override it here, leave blank to keep the default.",
        "form.sizeMode": "Encoding",
        "form.sizeModeDefault": "Follow default",
        "form.sizeModeWhString": "size = WxH",
        "form.sizeModeWhFields": "width + height fields",
        "form.sizeModeAspect": "Aspect ratio",
        "form.sizeModeTier": "Tier name",
        "form.sizeModePrompt": "Append to prompt",
        "form.sizeField": "Parameter name",
        "form.sizeFieldHint": "Leave blank for the default; dotted paths like a.b.c are supported.",
        "form.sizeSeparator": "Separator",
        "form.sizeSeparatorCustom": "Custom",
        "form.sizeSecond": "Second field",
        "form.sizeSecondHint": "Optional: send the ratio or tier to another field; leave blank to skip.",
        "form.sizeFieldWidth": "Parameter name: width",
        "form.sizeFieldHeight": "Parameter name: height",
        "form.sizeFieldAspect": "Parameter name: ratio",
        "form.sizeFieldResolution": "Parameter name: resolution",
        "seat.sizeAutoHelp": "When enabled the model picks the size from the user's request.",
        "seat.sizeStrictHelp": "Forces the output to the configured size (the original is kept).",
        "form.paramSize": "Size",
        "form.paramQuality": "Quality",
        "form.paramPrompt": "Prompt",
        "form.paramNegative": "Negative prompt",
        "form.paramModel": "Model",
        "form.paramN": "Count",
        "form.paramImage": "Reference image",
        "form.paramLock": "Lock this key",
        "form.lockOn": "Locked: bulk configure skips it",
        "form.lockOff": "Unlocked: bulk configure overwrites it",
        "form.inputSettings": "Input settings",
        "form.outputSettings": "Output settings",
        "form.paramsCommon": "General",
        "form.paramName": "Parameter name",
        "form.paramType": "Type",
        "form.paramDefault": "Default",
        "form.paramDescription": "Description",
        "form.paramExpose": "Expose",
        "form.paramOptions": "Options",
        "form.paramNameHint": "Field name sent in the request body; the prompt row can only be renamed",
        "form.paramDescriptionHint": "Shown to the chat model",
        "form.paramExposeHint": "Only exposed rows can be tuned through params",
        "form.paramOptionLabel": "Option name",
        "form.paramOptionValue": "Value",
        "form.paramOptionDefault": "Default",
        "form.paramAddOption": "Add option",
        "form.paramRemoveOption": "Remove option",
        "form.paramActions": "Actions",
        "form.paramRowLockHint": "Locked keys are not overwritten by bulk configure",
        "form.paramAdd": "Add parameter",
        "form.paramRemove": "Remove parameter",
        "form.paramConfirmRemove": "Confirm delete?",
        "form.paramDescPrompt": "Image prompt",
        "form.paramDescNegative": "What to avoid",
        "form.paramDescModel": "Model name sent in the request",
        "form.paramDescN": "Images per request",
        "form.paramNameHintWorkflow": "A workflow parameter name is only the key the chat model sees",
        "form.paramNameRequired": "Parameter name cannot be empty; without it the request carries no model name and this model cannot be sent",
        "form.paramWorkflowTableHint": "Expose a workflow parameter to let the chat model adjust it.",
        "form.paramsEmptyWorkflow": "No parameters parsed yet. Paste a workflow, then click “Parse workflow”.",
        "form.paramsEmpty": "This model has no tunable parameters yet. Click “Add parameter” to add one.",
        "form.a1111ParamRowsHint": "Defaults are sent with the request; clear a default to fall back to the WebUI setting",
        "form.qualitySupported": "Supports quality",
        "form.qualityField": "Parameter name",
        "form.qualityOptionLabel": "Level name",
        "form.qualityOptionValue": "Value",
        "form.qualityOptionDefault": "Default",
        "form.qualityAddOption": "Add level",
        "form.qualityRemoveOption": "Remove level",
        "form.imageAs": "Encoding",
        "form.imageField": "Field name",
        "form.imageSupported": "Supports reference image",
        "form.imageMode": "Multiple images",
        "form.imageModeSingle": "Single",
        "form.imageModeArray": "Array",
        "form.imageModeNumbered": "Numbered",
        "form.imageModeHint": "Single uses one field; array puts every image in that field; numbered expands to name / name_2 / name_3 …",
        "form.detectNeedsModels": "Add a model first",
        "form.bulkConfigureAll": "Configure every model",
        "form.bulkConfiguring": "Configuring…",
        "form.configureOne": "Configure",
        "form.lockAll": "Lock all inputs",
        "form.unlockAll": "Unlock all inputs",
        "form.bulkConfigDone": "Configured {count} model(s); {unmatched} have no specific rule and use protocol defaults (not written, not locked)",
        "form.bulkConfigNone": "No specific rule for these models — protocol defaults apply, nothing written or locked",
        "form.bulkConfigSkipped": "Every key is locked — bulk configuration wrote nothing",
        "errors.detectRule": "Rule detection failed",
        "form.protocolMore": "More protocols…",
        "form.detectProtocol": "Detect protocol",
        "form.detectProtocolBusy": "Detecting…",
        "form.detectProtocolTrying": "Trying {path}…",
        "form.detectProtocolLastTried": "; last tried {path}",
        "form.detectProtocolMatched": "Detected {protocol}",
        "form.detectProtocolCompatible": "Endpoint works — set to {protocol}",
        "form.detectProtocolCustom": "Protocol not recognized — switched to Custom with prefilled URLs",
        "form.detectProtocolProbe": "Detected {protocol} ({probe} returned {shape})",
        "form.detectProtocolVerified": "URL matches the {protocol} preset",
        "form.detectProtocolVerifiedProbe": "Model list reachable ({probe} returned {shape})",
        "form.detectProtocolMismatch": "This address does not look like {protocol} — selection unchanged",
        "form.detectProtocolMismatchSuggested": "This address does not look like {protocol} — it looks like {suggested}. Selection unchanged.",
        "form.detectProtocolNoKey": "No usable API key (not filled in or could not be resolved) — {probe} cannot authenticate",
        "form.detectProtocolAuthFailed": "Authentication failed ({probe} returned {status}): the key is invalid, missing, or lacks permission",
        "form.detectProtocolNoEndpoint": "This address has no such endpoint ({probe} returned {status})",
        "form.detectProtocolUnreachable": "Cannot connect to {url}. Make sure the service is running, then try again.",
        "form.detectProtocolTimeout": "Timed out connecting to {url}. Check your network or proxy, then try again.",
        "form.detectProtocolHttpError": "Server returned {status} ({probe})",
        "form.detectProtocolIssueSuffix": "; {issue}",
        "form.detectProtocolSwitchedToCustom": "; switched to Custom with URLs prefilled",
        "form.probeShape.openai-data": "a data list",
        "form.probeShape.gemini-models": "a models list",
        "form.probeShape.array": "an array",
        "form.probeShape.object": "a JSON object",
        "errors.detectProtocol": "Protocol detection failed",
        "protocolGroup.general": "General",
        "protocolGroup.gateway": "Gateways",
        "protocolGroup.native": "Vendor APIs",
        "protocolGroup.local": "Local",
        "protocolGroup.async": "Async",
        "protocol.openai-images": "OpenAI Images",
        "protocol.openai-responses": "OpenAI Responses",
        "protocol.openai-chat": "OpenAI Chat Completions",
        "protocol.openrouter-images": "OpenRouter Images",
        "protocol.google-gemini": "Google Gemini",
        "protocol.recraft": "Recraft",
        "protocol.ideogram": "Ideogram",
        "protocol.stability": "Stability AI",
        "protocol.dashscope-qwen-image": "Alibaba Qwen-Image",
        "protocol.dashscope-wanx": "Alibaba Wanx",
        "protocol.tokenhub-hy-image": "TokenHub Hy-Image",
        "protocol.a1111": "AUTOMATIC1111",
        "protocol.comfyui": "ComfyUI",
        "protocol.swarmui": "SwarmUI",
        "protocol.bfl": "Black Forest Labs",
        "protocol.fal": "fal.ai",
        "protocol.replicate": "Replicate",
        "protocol.modelscope": "ModelScope",
      },
      "ja": {
        "form.outputPreset.detect": "自動識別",
        "form.outputPreset.detectHint": "初回の生成成功時に、一致したプリセットまたはカスタム項目を保存します。追加の生成は行いません。判定できない場合は自動識別を維持します。",
        "form.transport": "リクエストの形式",
        "form.fileUpload": "ファイル送信",
        "form.mask.unavailable": "参照画像と編集 API を有効にしてください。",
        "viewer.actions": "画像の操作",
        "viewer.image": "生成画像",
        "viewer.copy": "画像をコピー",
        "viewer.download": "画像を保存",
        "viewer.quote": "入力欄に追加",
        "viewer.inpaint": "部分再描画",
        "viewer.outpaint": "画像を拡張",
        "viewer.layout": "領域構図",
        "viewer.layoutAdd": "領域を追加",
        "viewer.layoutArea": "領域",
        "viewer.layoutDraw": "ドラッグして枠を描画",
        "viewer.layoutHelp": "各領域に説明や参考画像1枚を追加できます。",
        "viewer.layoutBackground": "背景画像（任意）",
        "viewer.layoutScene": "画面全体とスタイル（任意）",
        "viewer.layoutRef": "領域の参考画像（任意）",
        "viewer.layoutText": "ここに何を描きますか？",
        "viewer.layoutUsage": "参考画像 {used} / {limit}",
        "viewer.layoutHint": "ドラッグして枠を作成、移動、拡縮。背景と領域で参考画像の上限を共有します。",
        "viewer.layoutRequired": "各領域に説明か参考画像を追加してください。",
        "viewer.layoutFull": "画像は上限ですが、枠や説明は追加できます。",
        "viewer.layoutLong": "構図の指示が長すぎます。説明を短くしてください。",
        "viewer.layoutSize": "参考画像のサイズや枚数を減らしてください。",
        "viewer.layoutFixed": "固定プリセットを無効にするか、{prompt} を含むものを選択してください。",
        "viewer.camera": "マルチアングル",
        "viewer.cameraHint": "画像を右ドラッグして視点を変更。A/D で左右に回転し、W/S で前後に移動します。",
        "viewer.cameraDiagram": "視点プレビュー",
        "viewer.cameraPosition": "水平 {yaw}°　仰角 {pitch}°　距離 {distance}×",
        "viewer.cameraExtra": "追加の指定（任意）",
        "viewer.cameraFixed": "固定プロンプトにカメラの指示を追加できません。編集可能なプリセットに変更するか無効にしてください。",
        "viewer.front": "正面",
        "viewer.frontLeft": "左斜め前",
        "viewer.frontRight": "右斜め前",
        "viewer.backRight": "右斜め後ろ",
        "viewer.backLeft": "左斜め後ろ",
        "viewer.leftSide": "左側",
        "viewer.rightSide": "右側",
        "viewer.back": "背面",
        "viewer.high": "俯瞰",
        "viewer.low": "あおり",
        "viewer.copied": "コピーしました",
        "viewer.quoted": "入力欄に追加しました",
        "viewer.failed": "画像とモデルの設定を確認してください。",
        "viewer.open": "エディターを開く · {mode}",
        "viewer.file": "元画像を選択",
        "viewer.prompt": "生成する内容を入力",
        "viewer.brush": "ブラシ",
        "viewer.erase": "消しゴム",
        "viewer.undo": "元に戻す",
        "viewer.top": "上",
        "viewer.right": "右",
        "viewer.bottom": "下",
        "viewer.left": "左",
        "viewer.rect": "矩形選択",
        "viewer.move": "移動",
        "viewer.redo": "やり直す",
        "viewer.expandHint": "枠をドラッグするかピクセル数を入力します。青い部分が生成されます。",
        "viewer.paintHint": "塗るか矩形で選択します。各ストロークは個別に移動できます。",
        "viewer.submit": "生成する",
        "viewer.busy": "生成中…",
        "viewer.pending": "送信済みです。結果を確認してください。",
        "viewer.changed": "設定が変わりました。開き直してください。",
        "viewer.size": "画像またはマスクが大きすぎます。",
        "viewer.empty": "画像の一部分を選択してください。",
        "viewer.source": "元画像を選び直してください。",
        "viewer.moveHint": "選択範囲をドラッグして移動し、矩形のハンドルでサイズを変更します。",
        "viewer.eraseHint": "消しゴムはブラシの線だけを消し、矩形は残します。",
        "canvas.support": "有効",
        "canvas.images": "参照画像の上限",
        "setup.title": "AI 設定アシスタント",
        "setup.help": "AI アシスタントが初心者向けにモデルの設定手順を案内します。チャットモデルの利用枠を消費します。",
        "setup.provider": "プロバイダー名または URL",
        "setup.example": "例：MiniMax または https://platform.minimax.io",
        "setup.hint": "確認すると名前または公開 URL が新しいチャットに送信されます。API キーは入力しないでください。",
        "setup.confirm": "確認",
        "setup.opening": "新しいチャットを開いています…",
        "setup.failed": "設定アシスタントを起動できませんでした。再読み込みしてお試しください。",
        "setup.retrySend": "送信できませんでした。新しいチャットで送信を押してください。",
        "setup.prompt": "「{section}」に {provider} を追加する手順を、クリックする場所と入力内容だけに絞って教えてください。画面の移動や設定の読み取り・変更はしないでください。",
        "form.mask.name": "パラメータ名",
        "form.mask.as": "マスクの符号化",
        "form.mask.format": "編集範囲",
        "form.mask.alpha": "透明部分（アルファ）",
        "form.mask.white": "白い部分",
        "form.mask.black": "黒い部分",
        "form.specialInputs": "特殊入力と機能",
        "form.outputPreset.relay-images": "中継画像（JSON / チャット / SSE）",
        "form.outputPreset.task-images": "画像タスク（/v1/images/tasks）",
        "form.outputPreset.task-kie": "画像タスク（recordInfo / resultJson）",
        "form.mask.help": "マスクには編集 API が必要です。ComfyUI の最初の入力は元画像、2 番目は Mask にします。",
        "form.mask.url": "HTTP(S) URL",
        "form.mask.base64": "Base64（接頭辞なし）",
        "form.mask.dataUrl": "データ URL（MIME タイプ付き）",
        "media.retryImage": "画像の状態を再確認中",
        "nav": "画像生成モデル",
        "section.title": "画像生成モデル",
        "section.intro": "クラウドの API キーを入力するか、この PC または LAN 上の画像生成サービスに接続します。",
        "section.unnamedProvider": "名称未設定のプロバイダー",
        "section.loading": "モデルを読み込み中…",
        "tag.local": "ローカル",
        "tag.custom": "カスタム",
        "status.ready": "使用可能",
        "status.missingLocal": "API URL またはモデルが未設定",
        "status.missingCloud": "API URL、キー、モデルが未設定",
        "status.missingConfig": "設定が不足しています",
        "action.edit": "編集",
        "action.delete": "削除",
        "action.retry": "再試行",
        "action.addProvider": "モデルプロバイダーを追加",
        "delete.title": "{name} を削除しますか？",
        "delete.description": "{name} を削除すると、この設定からプロバイダーとモデルが削除され、保存済みの API キーも消去されます。",
        "delete.confirm": "{name} を削除",
        "form.displayName": "表示名",
        "form.baseUrlRequired": "API アドレスを入力してください。",
        "form.baseUrl": "API URL",
        "form.protocol": "API プロトコル",
        "form.protocolUnset": "未選択",
        "form.protocolRequired": "API プロトコルが未選択です。1 つ選ぶか「プロトコルを識別」で自動判別してください。",
        "form.convertToCustom": "カスタム API に切り替え",
        "form.convertToCustomHint": "切り替えると、プロバイダーのプロトコル、認証、既定のレスポンス形式を編集できます。プリセットのアドレス、フィールドテンプレート、モデルは保持されます。",
        "form.convertToCustomConfirm": "切り替える",
        "form.convertToCustomWarning": "注意：カスタム API への切り替えは一方通行です。プリセットに戻すにはカタログから追加し直してください。",
        "form.convertedHint": "カスタム API に切り替えました。保存すると反映されます",
        "form.protocolRoutes": "プロトコルの接続先",
        "form.protocolSettings": "プロトコル設定",
        "form.protocolOption.edit": "画像から画像のエンドポイント",
        "form.protocolOption.edit.edits": "別の /images/edits",
        "form.protocolOption.edit.same": "同じ /images/generations",
        "form.protocolOption.edit.none": "画像編集なし",
        "form.protocolOption.editHint": "編集リクエストの送信先です。提供側が /images/generations しか持たない場合は「同じ」、画像編集が一切ない場合は「画像編集なし」を選びます。",
        "form.auth": "認証方式",
        "form.auth.bearer": "Authorization: Bearer <key>",
        "form.auth.api-key": "api-key: <key>",
        "form.auth.x-key": "x-key: <key>",
        "form.auth.fal-key": "Authorization: Key <key>",
        "form.auth.custom": "カスタムヘッダー",
        "form.auth.none": "認証なし",
        "form.auth.basic": "HTTP Basic",
        "form.auth.query": "クエリパラメータ",
        "form.authQueryName": "クエリパラメータ名",
        "form.authBasicCredential": "認証情報（username:password）",
        "form.operationOutput": "{operation}のレスポンス形式",
        "form.outputPreset.inherit": "プロバイダー設定を継承",
        "form.outputPreset.protocol": "プロトコルの既定値（{format}）",
        "form.outputPreset.customJson": "カスタム JSON",
        "form.outputPreset.jsonExample": "OpenAI Images の例です。API レスポンスの画像フィールドのパス（path）と種類（as）に合わせてください。",
        "form.outputPreset.required": "{operation}のレスポンス形式を選択してください。",
        "form.outputPreset.invalidJson": "{operation}のレスポンスに有効な JSON オブジェクトか空でない配列を入力してください。",
        "form.outputPreset.openai": "OpenAI Images (data[0])",
        "form.outputPreset.dashscope-wanx-multimodal": "DashScope Wan（マルチモーダル）",
        "form.outputPreset.binary": "バイナリ画像",
        "form.outputPreset.image-url": "画像 URL",
        "form.outputPreset.image-base64": "Base64 画像",
        "form.outputPreset.task-location": "非同期ジョブ（Location）",
        "form.outputPreset.task-json": "非同期ジョブ（JSON ID）",
        "form.outputPreset.customLegacy": "カスタム（旧設定から）",
        "form.outputPreset.customLegacyHint": "この値は以前手書きされた設定で、そのまま保持されます。上でプリセットを選ぶと上書きされます。",
        "form.saving": "保存中…",
        "serverError.provider.invalidAuth": "認証方式と入力欄を確認してください。",
        "serverError.provider.invalidOperations": "操作設定を確認してください。{message}",
        "form.authHint": "キーをどのヘッダーで送るか：多くのサービスは Authorization: Bearer、Azure 系は api-key。カスタムでは任意のヘッダー名と接頭辞を指定できます。",
        "form.authHeader": "ヘッダー名",
        "form.authPrefix": "接頭辞",
        "form.route.generate": "テキストから生成",
        "form.route.edit": "画像から生成",
        "form.route.models": "モデル一覧",
        "form.routeUnsupported": "非対応",
        "form.customProtocol": "カスタム",
        "form.hostModel": "ホストモデル",
        "form.hostModelHint": "Responses API では画像ツールを呼び出せるメインモデルが必要です。",
        "form.apiKey": "API キー",
        "form.keyLocalOptional": "認証なしのローカルサービスでは空欄可",
        "form.keyEnter": "API キーを入力",
        "form.keyEnvSaved": "環境変数の保存済みキーを使用中",
        "form.keySaved": "空欄のままにすると保存済みの認証情報を使用",
        "form.modelDirectory": "モデルカタログ",
        "form.modelDirectoryCustom": "カスタムモデルカタログ",
        "form.modelDirectoryDefault": "アダプターのデフォルトモデルを使用中",
        "form.fetchNeedsBaseUrl": "先に API URL を入力してください",
        "form.fetching": "取得中…",
        "form.fetchPresetModels": "プリセットモデルを取得",
        "form.choosePresetModels": "プリセットのモデルを選択",
        "form.fetchModels": "利用可能なモデルを取得",
        "form.modelId": "モデル ID",
        "form.reorderModel": "モデルの順序を変更",
        "form.reorderModelHelp": "ドラッグ、または上下の矢印キーで順序を変更できます。",
        "form.deleteModel": "モデルを削除",
        "form.modelOptions": "モデルオプション",
        "form.modelOptionsUnsupported": "カスタムワークフローは ComfyUI デプロイ時のみ利用できます",
        "form.modelWorkflow": "カスタムワークフロー（ComfyUI API 形式）",
        "form.modelWorkflowPlaceholder": "ComfyUI で「エクスポート（API）」して JSON をここに貼り付け · 空欄ならモデル種別に応じた組み込みワークフローを使います。",
        "form.modelOptionsDone": "閉じる",
        "form.modelWorkflowSample": "サンプルを挿入",
        "form.modelEmpty": "モデル選択には何も表示されません。先にモデルカタログへモデル ID を追加してください。",
        "form.addModel": "モデルを追加",
        "form.advanced": "詳細設定",
        "form.addMode": "追加方法",
        "form.modeCatalog": "モデルプロバイダー",
        "form.modeCustom": "カスタム API",
        "form.modeLocal": "ローカルモデル",
        "form.modeCatalogHint": "組み込みリストから OpenAI、Volcengine Ark、Alibaba Cloud Bailian などの公式・大手プラットフォームを選び、API キーを入力します。",
        "form.modeCustomHint": "外部またはローカルの画像生成 API に接続し、エンドポイント、認証、パラメーター、レスポンス形式を設定できます。",
        "form.modeLocalHint": "この PC または LAN 上の画像生成サービスに接続します。認証なしのローカルサービスなら API キーは空欄で構いません。",
        "form.provider": "プロバイダー",
        "form.providerWebsite": "プロバイダーのサイト",
        "form.providerDocs": "セットアップ手順",
        "form.localDeployer": "ローカルデプロイ",
        "form.emptyPresets": "プロバイダーのプリセットはありません。",
        "form.localPresetsMissing": "ホストからローカルデプロイの一覧が届いていません。ページを再読み込みしてください。",
        "form.providerUnrecognized": "プロバイダーのプリセットを認識できませんでした。API プロトコルを確認するか、ゼロ設定で使いたい場合は「モデルプロバイダー」から選択してください。",
        "form.save": "保存",
        "form.cancel": "キャンセル",
        "picker.title": "モデルを選択",
        "picker.close": "閉じる",
        "picker.description": "プロバイダーが利用可能なモデルです。チェックしたモデルがリストになります。",
        "picker.search": "モデルを検索",
        "picker.selectAll": "すべて選択",
        "picker.deselectAll": "選択を解除",
        "picker.showAll": "すべてのモデルを表示",
        "picker.filtered": "画像生成向けではない可能性があるモデルを {count} 件除外しました",
        "picker.noMatches": "一致するモデルがありません",
        "picker.adopt": "リストを更新",
        "picker.keepOne": "少なくとも 1 つのモデルをチェックしたままにしてください。",
        "seat.noMatches": "一致するモデルがありません",
        "seat.empty": "モデルがまだありません。「設定 → 画像生成モデル」で追加してください。",
        "seat.auto": "自動",
        "seat.fallback": "画像生成モデル",
        "seat.menuModel": "モデル",
        "seat.chooseModel": "モデルを切り替え",
        "seat.menuQuality": "画質",
        "seat.menuSize": "サイズ",
        "seat.promptSettings": "プロンプト設定",
        "seat.menuPromptPresets": "プロンプトプリセット",
        "seat.aiOptimize": "AIプロンプト最適化",
        "seat.promptOptimizationHelp": "現在のモデルに合わせて AI がプロンプトを最適化します。プリセットでは {slot} に入る内容だけが対象です。プレースホルダーがない場合は一時的に無効になります。",
        "seat.editPromptPresets": "プリセットを編集",
        "seat.addPromptPreset": "プリセットを追加",
        "seat.presetName": "プリセット名",
        "seat.presetPlaceholderHelp": "モデルが記入する位置に {slot} を入れてください。省略するとプリセットをそのまま使います。",
        "seat.presetContent": "プリセット内容",
        "seat.promptOptimizationUsage": "使用量が増えます",
        "seat.notSelected": "未選択",
        "seat.on": "オン",
        "seat.off": "オフ",
        "seat.sizeAutoValue": "自動",
        "seat.sizeAutoHint": "サイズはモデルに任せます",
        "seat.sizeAutoAria": "自動サイズ",
        "seat.width": "幅",
        "seat.height": "高さ",
        "seat.searchAria": "画像生成モデルを検索",
        "seat.searchPlaceholder": "モデルを検索",
        "seat.clearSearch": "検索をクリア",
        "seat.menuAria": "画像生成モデル",
        "seat.choose": "画像生成モデルを選択",
        "seat.triggerAria": "画像生成モデル：{model}",
        "seat.triggerAriaQuality": "画像生成モデル：{model}、画質 {quality}",
        "seat.settingsAria": "画像生成設定",
        "seat.settings": "設定",
        "seat.moreSettings": "その他の設定",
        "seat.outputLimit": "生成数を制限",
        "seat.outputLimitHelp": "生成・編集は指定された点数に制限します。失敗が確定した場合は入力を調整し、1 点につき最大 3 回再試行できます。",
        "seat.generationProtection": "生成結果の保護",
        "seat.generationProtectionHelp": "中断時にキャッシュから画像の復元を試みます。成功は保証されません。不適切な内容を生成すると DeepSeek アカウントが停止される場合があります。",
        "seat.proactiveRead": "必要に応じて読み取る",
        "seat.proactiveReadHelp": "ユーザーがアップロードした素材を、モデルが必要に応じて読み取れるようにします。",
        "seat.qualityUnsupported": "このモデルには画質レベルがありません",
        "seat.qualityWarning": "使用量を早く消費します",
        "seat.levelsCount": "{count} 段階",
        "seat.sizeTitle": "サイズ設定",
        "seat.back": "戻る",
        "seat.modelAutoHint": "モデルに任せる",
        "errors.loadConfig": "画像設定を読み込めませんでした：HTTP {status}",
        "errors.loadConfigDetail": "画像設定を読み込めませんでした：{message}",
        "errors.saveConfig": "画像設定を保存できませんでした：HTTP {status}",
        "errors.saveConfigDetail": "画像設定を保存できませんでした：{message}",
        "errors.saveFailed": "画像設定を保存できませんでした",
        "errors.fetchModels": "モデル一覧を取得できませんでした：HTTP {status}",
        "errors.fetchModelsDetail": "モデル一覧を取得できませんでした：{message}",
        "errors.noModels": "サービスがモデルを返しませんでした。モデル ID を手動で入力してください。",
        "errors.localUnreachable": "プラグインのローカルサービスに接続できません。DSH ホストが実行中か確認してください。",
        "errors.localTimeout": "ローカルサービスの応答がタイムアウトしました。しばらくしてから再試行してください。",
        "serverError.network.format": "ネットワークリクエストに失敗しました：{host} {cause}（{via}）。{hint}",
        "serverError.network.viaDirect": "直接接続",
        "serverError.network.viaIndirect": "システムのネットワーク設定経由",
        "serverError.network.hint.timeout": "TCP 接続がタイムアウトしました。",
        "serverError.network.hint.dns": "DNS 解決に失敗しました。ドメイン名の誤り、または DNS の不調が考えられます。",
        "serverError.network.hint.connection": "接続が拒否またはリセットされました。ポートが閉じているか、サービスが切断した可能性があります。",
        "serverError.network.hint.tls": "TLS 証明書の検証に失敗しました。証明書が期限切れか自己署名の可能性があります。",
        "serverError.network.timeout": "{host} へのリクエストがタイムアウトしました。",
        "serverError.network.routeInvalid": "ネットワーク接続の設定が無効です。ホストまたはシステムのネットワーク設定を確認してください。",
        "serverError.upstream.http": "画像サービスが HTTP {status} を返しました：{detail}",
        "serverError.upstream.httpNoDetail": "画像サービスが HTTP {status} を返しました。",
        "serverError.upstream.invalidJson": "画像サービスが JSON 以外の応答を返しました。",
        "serverError.upstream.invalidResponse": "{service} の応答に {field} がありません。",
        "serverError.upstream.tooLarge": "画像サービスの応答がサイズ上限を超えました。",
        "serverError.provider.notFound": "指定された画像プロバイダーが見つかりません。",
        "serverError.provider.missingBaseUrl": "先に API URL を入力してください。",
        "serverError.provider.missingKey": "画像プロバイダー「{provider}」に API キーがありません。",
        "serverError.provider.missingKeyWithRef": "画像プロバイダー「{provider}」に API キーがありません（認証情報 {ref}）。",
        "serverError.provider.invalidProbe": "このアドレスの検出計画にないプローブパスです。",
        "serverError.models.unsupported": "このデプロイ方法ではモデル一覧を取得できません。",
        "serverError.models.notFound": "このアドレスにはモデル一覧の API がありません（HTTP 404）。モデル ID を手動で入力してください。",
        "serverError.adapter.unknownProtocol": "未対応の画像プロトコルです：{protocol}（利用可能：{available}）",
        "serverError.adapter.notFound": "画像アダプターが見つかりません：{adapter}（利用可能：{available}）",
        "serverError.adapter.noProtocol": "プロバイダー {provider} は API プロトコルが未選択です。設定 → 画像モデルで 1 つ選ぶか、「プロトコルを識別」を押してください。",
        "serverError.config.credentialsUnavailable": "認証情報サービスが利用できないため、API キーを安全に保存できません。",
        "serverError.config.credentialSaveFailed": "API キーを保存できませんでした：{message}",
        "serverError.config.legacyKeyMigrationFailed": "古い API キーの移行に失敗しました：{message}",
        "serverError.config.writeFailed": "画像設定を保存できませんでした：{message}",
        "serverError.request.methodNotAllowed": "そのリクエストメソッドは許可されていません。",
        "serverError.request.bodyTooLarge": "リクエスト本文が大きすぎます。",
        "serverError.request.invalidJson": "リクエスト本文が有効な JSON ではありません。",
        "quality.off": "オフ",
        "quality.low": "低",
        "quality.medium": "中",
        "quality.high": "高",
        "quality.xhigh": "極高",
        "quality.max": "最大",
        "quality.auto": "自動",
        "quality.standard": "標準",
        "quality.hd": "HD",
        "quality.default": "デフォルト",
        "quality.quality": "高品質",
        "quality.turbo": "ターボ",
        "update.available": "アップデートがあります",
        "update.title": "アップデートがあります",
        "update.version": "{from} → {to}",
        "update.cancel": "キャンセル",
        "update.apply": "更新",
        "update.close": "閉じる",
        "update.starting": "dsh-mo-image を更新中…",
        "update.doneRestart": "更新が完了しました。DSH を再起動すると有効になります",
        "update.done": "{version} に更新しました",
        "update.failed": "更新が完了しませんでした。もう一度お試しください",
        "update.failedRestored": "更新のインストールに失敗しました。元のバージョンに戻しました",
        "update.failedBroken": "更新のインストールに失敗し、元のバージョンにも戻せませんでした。プラグイン管理から再インストールしてください",
        "update.unsupported": "この環境では自動更新できません。{command} を実行してください",
        "update.localDev": "ローカル開発用のインストールです。git pull を実行してください",
        "update.command": "dsh plugin --profile web add dsh-mo-image@{tag} --registry=https://registry.npmmirror.com",
        "update.viewRelease": "npm で見る",
        "update.noNotes": "このリリースには説明がありません。",
        "form.modelMappingParse": "ワークフローを解析",
        "form.modelMappingParsing": "解析中…",
        "form.modelMappingFailed": "解析に失敗しました",
        "form.modelMappingFormatApi": "API 形式",
        "form.modelMappingFormatUi": "UI 形式",
        "form.modelMappingSampler": "サンプラー",
        "form.modelMappingAmbiguousImage": "画像入力が複数見つかりました。参照画像が1枚なら {{image}}、複数なら {{image_1}}、{{image_2}} のように指定してください。",
        "form.modelAutoInjectHint": "プロンプトは自動で入力されます。サイズと対応する品質レベルはモデル選択メニューで調整できます。",
        "param.steps": "ステップ数",
        "param.cfg": "プロンプト強度",
        "param.sampler_name": "サンプラー",
        "param.scheduler": "スケジューラー",
        "param.denoise": "再描画量",
        "param.batch_size": "バッチ数",
        "param.guidance": "ガイダンス強度",
        "param.cfg.desc": "プロンプトが画像を拘束する強さ。高すぎると硬く、低すぎると意図から外れる",
        "param.sampler_name.desc": "収束の仕方と質感を決めるサンプリングアルゴリズム",
        "param.scheduler.desc": "ノイズのスケジュール。サンプラーと組で除去のリズムを決める",
        "param.denoise.desc": "画像から画像で元画像を残す度合い。1 は完全な再描画",
        "param.batch_size.desc": "一度に生成する枚数。大きいほど VRAM を使う",
        "param.guidance.desc": "蒸留モデルのガイダンス係数。通常は 1 付近",
        "param.steps.desc": "サンプリング回数。増やすと細部が増え、時間もかかります",
        "param.seed.desc": "乱数シード。同じシードと同じ設定なら同じ画像になります",
        "seat.sizeAspect": "比率",
        "seat.sizeTier": "解像度",
        "seat.sizePreset": "プリセット",
        "seat.sizeCustom": "カスタム",
        "seat.sizeStrict": "厳密",
        "seat.sizeStrictHint": "出力サイズを設定値に揃えます。指定がない場合は無効です",
        "seat.sizePromptHint": "このモデルはサイズ指定を受け取らないためプロンプトに書き込みます",
        "seat.sizeHint.ratioOnly": "解像度は比率に応じて決まります",
        "seat.sizeHint.fixedPixels": "解像度は固定です：core 1.5MP、sd3/ultra 1MP",
        "seat.sizeHint.noSizeField": "このモデルはサイズ指定を受け取りません",
        "seat.sizeHint.modelDecides": "未指定ならモデルが選びます",
        "form.sizeParamsHint": "サイズの渡し方はアダプタが決めます。ここで上書きでき、空欄なら既定のままです。",
        "form.sizeMode": "エンコード方式",
        "form.sizeModeDefault": "既定に従う",
        "form.sizeModeWhString": "size = 幅x高さ",
        "form.sizeModeWhFields": "width + height の2項目",
        "form.sizeModeAspect": "アスペクト比",
        "form.sizeModeTier": "段階名（1K / 2K）",
        "form.sizeModePrompt": "プロンプトに追記",
        "form.sizeField": "パラメータ名",
        "form.sizeFieldHint": "空欄で既定値。a.b.c のような入れ子パスも可。",
        "form.sizeSeparator": "区切り文字",
        "form.sizeSeparatorCustom": "カスタム",
        "form.sizeSecond": "2つ目の項目",
        "form.sizeSecondHint": "任意：比率や段階を別の項目にも送れます。空欄なら送りません。",
        "form.sizeFieldWidth": "パラメータ名：幅",
        "form.sizeFieldHeight": "パラメータ名：高さ",
        "form.sizeFieldAspect": "パラメータ名：比率",
        "form.sizeFieldResolution": "パラメータ名：解像度",
        "seat.sizeAutoHelp": "有効にすると、モデルがユーザーの要望に応じてサイズを調整します。",
        "seat.sizeStrictHelp": "有効にすると出力を設定サイズに縮小・拡大します（元画像は保存されます）。",
        "form.paramSize": "サイズ",
        "form.paramQuality": "品質",
        "form.paramPrompt": "プロンプト",
        "form.paramNegative": "ネガティブプロンプト",
        "form.paramModel": "モデル",
        "form.paramN": "枚数",
        "form.paramImage": "参照画像",
        "form.paramLock": "この項目をロック",
        "form.lockOn": "ロック中：一括設定では変更されません",
        "form.lockOff": "未ロック：一括設定で上書きされます",
        "form.inputSettings": "入力設定",
        "form.outputSettings": "出力設定",
        "form.paramsCommon": "一般",
        "form.paramName": "パラメータ名",
        "form.paramType": "型",
        "form.paramDefault": "既定値",
        "form.paramDescription": "説明",
        "form.paramExpose": "公開",
        "form.paramOptions": "選択肢",
        "form.paramNameHint": "リクエスト本文に送る項目名。プロンプト行は名前だけ変更できます",
        "form.paramDescriptionHint": "対話モデルに表示される説明",
        "form.paramExposeHint": "オンにすると対話モデルが params でこの値を変更できます",
        "form.paramOptionLabel": "選択肢名",
        "form.paramOptionValue": "値",
        "form.paramOptionDefault": "既定",
        "form.paramAddOption": "選択肢を追加",
        "form.paramRemoveOption": "この選択肢を削除",
        "form.paramActions": "操作",
        "form.paramRowLockHint": "ロックすると一括設定で変更されません",
        "form.paramAdd": "パラメータを追加",
        "form.paramRemove": "パラメータを削除",
        "form.paramConfirmRemove": "削除しますか？",
        "form.paramDescPrompt": "画像生成プロンプト",
        "form.paramDescNegative": "避けたい内容",
        "form.paramDescModel": "リクエストで送るモデル名",
        "form.paramDescN": "1回に生成する枚数",
        "form.paramNameHintWorkflow": "ワークフローパラメータの名前は対話モデルが見るキーです",
        "form.paramNameRequired": "パラメータ名は必須です。空欄だとリクエストにモデル名が入らず、このモデルは送信できません",
        "form.paramWorkflowTableHint": "ワークフローのパラメータを公開するとチャットモデルが調整できます。",
        "form.paramsEmptyWorkflow": "まだパラメータを解析していません。先にワークフローを貼り付け、「ワークフローを解析」をクリックしてください。",
        "form.paramsEmpty": "このモデルにはまだ調整できるパラメータがありません。「パラメータを追加」から追加してください。",
        "form.a1111ParamRowsHint": "既定値はリクエストと一緒に送信されます。空にすると WebUI の設定に従います",
        "form.qualitySupported": "品質パラメータ対応",
        "form.qualityField": "パラメータ名",
        "form.qualityOptionLabel": "段階名",
        "form.qualityOptionValue": "値",
        "form.qualityOptionDefault": "既定",
        "form.qualityAddOption": "段階を追加",
        "form.qualityRemoveOption": "この段階を削除",
        "form.imageAs": "送信形式",
        "form.imageField": "フィールド名",
        "form.imageSupported": "参照画像対応",
        "form.imageMode": "複数画像の扱い",
        "form.imageModeSingle": "単枚",
        "form.imageModeArray": "配列",
        "form.imageModeNumbered": "連番",
        "form.imageModeHint": "単枚は同じ項目に 1 つ、配列はすべての画像をその項目に入れ、連番は name / name_2 / name_3 … に展開します",
        "form.detectNeedsModels": "先にモデルを追加してください",
        "form.bulkConfigureAll": "すべてのモデルを一括設定",
        "form.bulkConfiguring": "設定中…",
        "form.configureOne": "一括設定",
        "form.lockAll": "すべてロック",
        "form.unlockAll": "すべてロック解除",
        "form.bulkConfigDone": "モデル {count} 件を設定しました。{unmatched} 件は専用ルールがなく、プロトコルの既定値で送信します（書き込み・ロックなし）",
        "form.bulkConfigNone": "これらのモデルには専用ルールがありません。プロトコルの既定値で送信し、書き込みもロックもしません",
        "form.bulkConfigSkipped": "すべての項目がロックされているため一括設定は何も書きませんでした",
        "errors.detectRule": "ルール検出に失敗しました",
        "form.protocolMore": "その他のプロトコル…",
        "form.detectProtocol": "プロトコル識別",
        "form.detectProtocolBusy": "識別中…",
        "form.detectProtocolTrying": "{path} を試しています…",
        "form.detectProtocolLastTried": "（最後に試したのは {path}）",
        "form.detectProtocolMatched": "{protocol} として識別しました",
        "form.detectProtocolCompatible": "接続を確認し、{protocol} に設定しました",
        "form.detectProtocolCustom": "プロトコルを識別できません。「カスタム」に切り替えて URL を埋めました",
        "form.detectProtocolProbe": "{protocol} として識別しました（{probe} が {shape} を返しました）",
        "form.detectProtocolVerified": "URL が {protocol} のプリセットに一致しました",
        "form.detectProtocolVerifiedProbe": "モデル一覧に接続できました（{probe} が {shape} を返しました）",
        "form.detectProtocolMismatch": "このアドレスは {protocol} ではないようです（選択は変更していません）",
        "form.detectProtocolMismatchSuggested": "このアドレスは {protocol} ではなく {suggested} のようです（選択は変更していません）",
        "form.detectProtocolNoKey": "使用できる API キーがありません（未入力または認証情報を解決できません）。{probe} は認証できません",
        "form.detectProtocolAuthFailed": "認証に失敗しました（{probe} が {status} を返しました）：キーが無効・未入力、または権限がありません",
        "form.detectProtocolNoEndpoint": "このアドレスにそのエンドポイントはありません（{probe} が {status} を返しました）",
        "form.detectProtocolUnreachable": "{url} に接続できません。サービスが起動しているか確認してから再試行してください。",
        "form.detectProtocolTimeout": "{url} への接続がタイムアウトしました。ネットワークまたはプロキシを確認してから再試行してください。",
        "form.detectProtocolHttpError": "サーバーが {status} を返しました（{probe}）",
        "form.detectProtocolIssueSuffix": "；{issue}",
        "form.detectProtocolSwitchedToCustom": "；カスタムに切り替えて URL を埋めました",
        "form.probeShape.openai-data": "data リスト",
        "form.probeShape.gemini-models": "models リスト",
        "form.probeShape.array": "配列",
        "form.probeShape.object": "JSON オブジェクト",
        "errors.detectProtocol": "プロトコル識別に失敗しました",
        "protocolGroup.general": "汎用",
        "protocolGroup.gateway": "互換ゲートウェイ",
        "protocolGroup.native": "各社ネイティブ",
        "protocolGroup.local": "ローカル",
        "protocolGroup.async": "非同期",
        "protocol.openai-images": "OpenAI Images",
        "protocol.openai-responses": "OpenAI Responses",
        "protocol.openai-chat": "OpenAI Chat Completions",
        "protocol.openrouter-images": "OpenRouter Images",
        "protocol.google-gemini": "Google Gemini",
        "protocol.recraft": "Recraft",
        "protocol.ideogram": "Ideogram",
        "protocol.stability": "Stability AI",
        "protocol.dashscope-qwen-image": "Alibaba Qwen-Image",
        "protocol.dashscope-wanx": "Alibaba Wanx",
        "protocol.tokenhub-hy-image": "TokenHub Hy-Image",
        "protocol.a1111": "AUTOMATIC1111",
        "protocol.comfyui": "ComfyUI",
        "protocol.swarmui": "SwarmUI",
        "protocol.bfl": "Black Forest Labs",
        "protocol.fal": "fal.ai",
        "protocol.replicate": "Replicate",
        "protocol.modelscope": "ModelScope",
      },
      "es": {
        "form.outputPreset.detect": "Detección automática",
        "form.outputPreset.detectHint": "La primera generación correcta guarda el formato o los campos personalizados. No se genera nada adicional. Si hay dudas, la detección sigue activa.",
        "form.transport": "Codificación de solicitud",
        "form.fileUpload": "Subir archivo",
        "form.mask.unavailable": "Activa la imagen de referencia y la edición.",
        "viewer.actions": "Acciones de imagen",
        "viewer.image": "Imagen generada",
        "viewer.copy": "Copiar imagen",
        "viewer.download": "Descargar imagen",
        "viewer.quote": "Añadir al chat",
        "viewer.inpaint": "Retoque con máscara",
        "viewer.outpaint": "Ampliar imagen",
        "viewer.layout": "Composición por zonas",
        "viewer.layoutAdd": "Añadir zona",
        "viewer.layoutArea": "Zonas",
        "viewer.layoutDraw": "Arrastra para dibujar un cuadro",
        "viewer.layoutHelp": "Cada zona admite una descripción, una imagen o ambas.",
        "viewer.layoutBackground": "Fondo (opcional)",
        "viewer.layoutScene": "Escena y estilo (opcional)",
        "viewer.layoutRef": "Referencia de zona (opcional)",
        "viewer.layoutText": "¿Qué debe aparecer aquí?",
        "viewer.layoutUsage": "Referencias {used} / {limit}",
        "viewer.layoutHint": "Arrastra para dibujar, mover o ajustar. El límite de imágenes incluye el fondo.",
        "viewer.layoutRequired": "Añade texto o una imagen en cada zona.",
        "viewer.layoutFull": "Límite de imágenes alcanzado. Puedes añadir más zonas y descripciones.",
        "viewer.layoutLong": "La instrucción es demasiado larga. Acorta las descripciones.",
        "viewer.layoutSize": "Reduce el tamaño o la cantidad de imágenes.",
        "viewer.layoutFixed": "Desactiva el ajuste fijo o elige uno con {prompt}.",
        "viewer.camera": "Multiángulo",
        "viewer.cameraHint": "Arrastra la imagen con el botón derecho. A/D gira y W/S acerca o aleja.",
        "viewer.cameraDiagram": "Vista previa del ángulo",
        "viewer.cameraPosition": "Giro {yaw}° · Incl. {pitch}° · Dist. {distance}×",
        "viewer.cameraExtra": "Instrucciones adicionales (opcional)",
        "viewer.cameraFixed": "El texto fijo no admite instrucciones de cámara. Usa un ajuste editable o desactívalo.",
        "viewer.front": "Frente",
        "viewer.frontLeft": "Frente izq.",
        "viewer.frontRight": "Frente der.",
        "viewer.backRight": "Atrás der.",
        "viewer.backLeft": "Atrás izq.",
        "viewer.leftSide": "Izquierda",
        "viewer.rightSide": "Derecha",
        "viewer.back": "Detrás",
        "viewer.high": "Picado",
        "viewer.low": "Contrapicado",
        "viewer.copied": "Imagen copiada",
        "viewer.quoted": "Añadida al borrador",
        "viewer.failed": "Comprueba la imagen y el modelo.",
        "viewer.open": "Abrir editor · {mode}",
        "viewer.file": "Elegir imagen",
        "viewer.prompt": "Describe qué generar",
        "viewer.brush": "Pincel",
        "viewer.erase": "Borrador",
        "viewer.undo": "Deshacer",
        "viewer.top": "Arriba",
        "viewer.right": "Derecha",
        "viewer.bottom": "Abajo",
        "viewer.left": "Izquierda",
        "viewer.rect": "Rectángulo",
        "viewer.move": "Mover",
        "viewer.redo": "Rehacer",
        "viewer.expandHint": "Arrastra el borde o indica píxeles. Se rellenará el azul.",
        "viewer.paintHint": "Pinta o traza un rectángulo. Cada trazo se mueve por separado.",
        "viewer.submit": "Generar",
        "viewer.busy": "Generando…",
        "viewer.pending": "Ya se envió. Comprueba el resultado.",
        "viewer.changed": "La configuración cambió. Abre de nuevo el editor.",
        "viewer.size": "Reduce el tamaño o los márgenes.",
        "viewer.empty": "Selecciona solo parte de la imagen.",
        "viewer.source": "Vuelve a elegir la imagen original.",
        "viewer.moveHint": "Arrastra para mover. Ajusta el rectángulo con los tiradores.",
        "viewer.eraseHint": "El borrador elimina trazos y conserva los rectángulos.",
        "canvas.support": "Activar",
        "canvas.images": "Máx. imágenes de referencia",
        "setup.title": "Asistente de configuración con IA",
        "setup.help": "El asistente de IA guía a principiantes en la configuración rápida de modelos. Consume cuota del modelo de chat.",
        "setup.provider": "Nombre o sitio web del proveedor",
        "setup.example": "Por ejemplo, MiniMax o https://platform.minimax.io",
        "setup.hint": "Al confirmar, se enviará el nombre o la URL pública en un chat nuevo. No introduzcas tu clave de API.",
        "setup.confirm": "Confirmar",
        "setup.opening": "Abriendo un chat nuevo…",
        "setup.failed": "No se pudo iniciar el asistente. Recarga la página y vuelve a intentarlo.",
        "setup.retrySend": "No se envió el mensaje. Pulsa Enviar en el chat nuevo.",
        "setup.prompt": "Guíame paso a paso para añadir {provider} en «{section}». Indica dónde hacer clic y qué escribir. No navegues por mí ni consultes o cambies mis ajustes.",
        "form.mask.name": "Nombre del parámetro",
        "form.mask.as": "Codificación",
        "form.mask.format": "Área de edición",
        "form.mask.alpha": "Transparente (alfa)",
        "form.mask.white": "Zona blanca",
        "form.mask.black": "Zona negra",
        "form.specialInputs": "Entradas y funciones especiales",
        "form.outputPreset.relay-images": "Imagen de pasarela (JSON / Chat / SSE)",
        "form.outputPreset.task-images": "Tarea de imagen (/v1/images/tasks)",
        "form.outputPreset.task-kie": "Tarea de imagen (recordInfo / resultJson)",
        "form.mask.help": "Se necesita edición. En ComfyUI usa primero la imagen y luego una entrada llamada Mask.",
        "form.mask.url": "URL HTTP(S)",
        "form.mask.base64": "Base64 (sin prefijo)",
        "form.mask.dataUrl": "URL de datos (con tipo MIME)",
        "media.retryImage": "Reintentando consulta de imagen",
        "nav": "Modelos de imagen",
        "section.title": "Modelos de imagen",
        "section.intro": "Añade una clave de API en la nube o conéctate a un servicio de imágenes en este equipo o en tu red local.",
        "section.unnamedProvider": "Proveedor sin nombre",
        "section.loading": "Cargando modelos…",
        "tag.local": "Local",
        "tag.custom": "Personalizado",
        "status.ready": "Listo",
        "status.missingLocal": "Falta la URL de la API o el modelo",
        "status.missingCloud": "Falta la URL de la API, la clave o el modelo",
        "status.missingConfig": "Sin configurar",
        "action.edit": "Editar",
        "action.delete": "Eliminar",
        "action.retry": "Reintentar",
        "action.addProvider": "Añadir proveedor",
        "delete.title": "¿Eliminar {name}?",
        "delete.description": "Eliminar {name} quita este proveedor y sus modelos de la configuración, y borra la clave de API guardada.",
        "delete.confirm": "Eliminar {name}",
        "form.displayName": "Nombre visible",
        "form.baseUrlRequired": "Introduce la dirección de la API.",
        "form.baseUrl": "URL de la API",
        "form.protocol": "Protocolo de API",
        "form.protocolUnset": "Sin seleccionar",
        "form.protocolRequired": "Aún no hay protocolo de API seleccionado: elige uno o usa «Detectar protocolo».",
        "form.convertToCustom": "Cambiar a API personalizada",
        "form.convertToCustomHint": "Cambia para editar el protocolo, la autenticación y los formatos de respuesta predeterminados del proveedor. Se conservan la dirección, las plantillas de campos y los modelos del preset.",
        "form.convertToCustomConfirm": "Cambiar igualmente",
        "form.convertToCustomWarning": "Atención: cambiar a API personalizada es irreversible; para volver al preset, vuelve a añadirlo desde el catálogo.",
        "form.convertedHint": "Cambiado a API personalizada: guarda para aplicar",
        "form.protocolRoutes": "Direcciones del protocolo",
        "form.protocolSettings": "Ajustes del protocolo",
        "form.protocolOption.edit": "Endpoint de imagen a imagen",
        "form.protocolOption.edit.edits": "/images/edits aparte",
        "form.protocolOption.edit.same": "El mismo /images/generations",
        "form.protocolOption.edit.none": "Sin edición de imágenes",
        "form.protocolOption.editHint": "A dónde van las peticiones de edición: elige El mismo si el proveedor solo expone /images/generations o Sin edición de imágenes si no admite edición.",
        "form.auth": "Autenticación",
        "form.auth.bearer": "Authorization: Bearer <key>",
        "form.auth.api-key": "api-key: <key>",
        "form.auth.x-key": "x-key: <key>",
        "form.auth.fal-key": "Authorization: Key <key>",
        "form.auth.custom": "Cabecera personalizada",
        "form.auth.none": "Sin autenticación",
        "form.auth.basic": "HTTP Basic",
        "form.auth.query": "Parámetro de consulta",
        "form.authQueryName": "Nombre del parámetro",
        "form.authBasicCredential": "Credenciales (username:password)",
        "form.operationOutput": "Formato de respuesta de {operation}",
        "form.outputPreset.inherit": "Heredar del proveedor",
        "form.outputPreset.protocol": "Predeterminado del protocolo ({format})",
        "form.outputPreset.customJson": "JSON personalizado",
        "form.outputPreset.jsonExample": "El ejemplo usa OpenAI Images. Ajusta path y as al campo de imagen y a su tipo en la respuesta de tu API.",
        "form.outputPreset.required": "Elige un formato de respuesta para {operation}.",
        "form.outputPreset.invalidJson": "Introduce un objeto JSON válido o una lista no vacía para la respuesta de {operation}.",
        "form.outputPreset.openai": "OpenAI Images (data[0])",
        "form.outputPreset.dashscope-wanx-multimodal": "DashScope Wan (multimodal)",
        "form.outputPreset.binary": "Imagen binaria",
        "form.outputPreset.image-url": "URL de imagen",
        "form.outputPreset.image-base64": "Imagen Base64",
        "form.outputPreset.task-location": "Tarea asíncrona (Location)",
        "form.outputPreset.task-json": "Tarea asíncrona (ID JSON)",
        "form.outputPreset.customLegacy": "Personalizado (de configuración antigua)",
        "form.outputPreset.customLegacyHint": "Este valor se escribió a mano anteriormente y se conserva tal cual. Elige un ajuste arriba para sobrescribirlo.",
        "form.saving": "Guardando…",
        "serverError.provider.invalidAuth": "Revisa el método de autenticación y sus campos.",
        "serverError.provider.invalidOperations": "Revisa la configuración de la operación. {message}",
        "form.authHint": "Qué cabecera lleva la clave: la mayoría de los servicios usan Authorization: Bearer, los de estilo Azure usan api-key; Personalizado acepta cualquier nombre de cabecera y prefijo.",
        "form.authHeader": "Nombre de la cabecera",
        "form.authPrefix": "Prefijo",
        "form.route.generate": "Texto a imagen",
        "form.route.edit": "Imagen a imagen",
        "form.route.models": "Listar modelos",
        "form.routeUnsupported": "No compatible",
        "form.customProtocol": "Personalizado",
        "form.hostModel": "Modelo anfitrión",
        "form.hostModelHint": "La API Responses necesita un modelo principal que pueda llamar a la herramienta de imagen.",
        "form.apiKey": "Clave de API",
        "form.keyLocalOptional": "Opcional para servicios locales sin autenticación",
        "form.keyEnter": "Introduce la clave de API",
        "form.keyEnvSaved": "Usando la clave guardada en el entorno",
        "form.keySaved": "Déjalo vacío para usar la credencial guardada",
        "form.modelDirectory": "Catálogo de modelos",
        "form.modelDirectoryCustom": "Catálogo de modelos personalizado",
        "form.modelDirectoryDefault": "Usando los modelos predeterminados del adaptador",
        "form.fetchNeedsBaseUrl": "Introduce primero la URL de la API",
        "form.fetching": "Obteniendo…",
        "form.fetchPresetModels": "Obtener modelos predefinidos",
        "form.choosePresetModels": "Elegir modelos predefinidos",
        "form.fetchModels": "Obtener modelos disponibles",
        "form.modelId": "ID del modelo",
        "form.reorderModel": "Reordenar modelo",
        "form.reorderModelHelp": "Arrastre para reordenar o use las teclas de flecha hacia arriba y hacia abajo.",
        "form.deleteModel": "Eliminar modelo",
        "form.modelOptions": "Opciones del modelo",
        "form.modelOptionsUnsupported": "Los flujos personalizados solo están disponibles con el despliegue ComfyUI",
        "form.modelWorkflow": "Flujo de trabajo personalizado (formato API de ComfyUI)",
        "form.modelWorkflowPlaceholder": "En ComfyUI usa Exportar (API) y pega el JSON aquí · Déjalo vacío para usar el flujo integrado según el tipo de modelo.",
        "form.modelOptionsDone": "Listo",
        "form.modelWorkflowSample": "Insertar plantilla de ejemplo",
        "form.modelEmpty": "El selector de modelos estará vacío. Añade primero al menos un ID de modelo al catálogo.",
        "form.addModel": "Añadir modelo",
        "form.advanced": "Ajustes avanzados",
        "form.addMode": "Forma de añadir",
        "form.modeCatalog": "Proveedor de modelos",
        "form.modeCustom": "API personalizada",
        "form.modeLocal": "Modelo local",
        "form.modeCatalogHint": "Elige una plataforma oficial o importante de la lista integrada (OpenAI, Volcengine Ark, Alibaba Cloud Bailian y otras) y añade su clave de API.",
        "form.modeCustomHint": "Conecta una API de imágenes externa o local y configura sus endpoints, autenticación, parámetros y formatos de respuesta.",
        "form.modeLocalHint": "Conecta un servicio de imágenes en este equipo o en tu red local. Los servicios locales sin autenticación pueden dejar la clave de API vacía.",
        "form.provider": "Proveedor",
        "form.providerWebsite": "Web del proveedor",
        "form.providerDocs": "Guía de instalación",
        "form.localDeployer": "Despliegue local",
        "form.emptyPresets": "No hay preajustes de proveedores.",
        "form.localPresetsMissing": "El host no envió la lista de despliegues locales. Recarga la página e inténtalo de nuevo.",
        "form.providerUnrecognized": "No se reconoció ningún preset de proveedor: comprueba el protocolo de API o elige uno en «Proveedor de modelos» para una experiencia sin configuración.",
        "form.save": "Guardar",
        "form.cancel": "Cancelar",
        "picker.title": "Elegir modelos",
        "picker.close": "Cerrar",
        "picker.description": "Estos son los modelos que tiene disponibles este proveedor. Los modelos marcados componen la lista.",
        "picker.search": "Buscar modelos",
        "picker.selectAll": "Seleccionar todo",
        "picker.deselectAll": "Anular selección",
        "picker.showAll": "Mostrar todos los modelos",
        "picker.filtered": "Se han filtrado {count} modelos que probablemente no generan imágenes",
        "picker.noMatches": "No hay modelos coincidentes",
        "picker.adopt": "Actualizar lista",
        "picker.keepOne": "Mantén al menos un modelo marcado.",
        "seat.noMatches": "No hay modelos coincidentes",
        "seat.empty": "Aún no hay modelos. Añade uno en Ajustes → Modelos de imagen.",
        "seat.auto": "Automático",
        "seat.fallback": "Modelo de imagen",
        "seat.menuModel": "Modelo",
        "seat.chooseModel": "Cambiar modelo",
        "seat.menuQuality": "Calidad",
        "seat.menuSize": "Tamaño",
        "seat.promptSettings": "Ajustes del prompt",
        "seat.menuPromptPresets": "Preajustes de prompt",
        "seat.aiOptimize": "Optimizar con IA",
        "seat.promptOptimizationHelp": "La IA adapta el prompt al modelo actual. En un preajuste solo optimiza el texto de {slot}. Sin este marcador se desactiva temporalmente.",
        "seat.editPromptPresets": "Editar preajustes",
        "seat.addPromptPreset": "Añadir preajuste",
        "seat.presetName": "Nombre del preajuste",
        "seat.presetPlaceholderHelp": "Usa {slot} donde el modelo deba añadir texto. Sin él se usa el preajuste tal cual.",
        "seat.presetContent": "Contenido del preajuste",
        "seat.promptOptimizationUsage": "Usa más cuota",
        "seat.notSelected": "Sin seleccionar",
        "seat.on": "Activado",
        "seat.off": "Desactivado",
        "seat.sizeAutoValue": "Automático",
        "seat.sizeAutoHint": "Deja que el modelo elija el tamaño",
        "seat.sizeAutoAria": "Tamaño automático",
        "seat.width": "Ancho",
        "seat.height": "Alto",
        "seat.searchAria": "Buscar modelos de imagen",
        "seat.searchPlaceholder": "Buscar modelos",
        "seat.clearSearch": "Borrar búsqueda",
        "seat.menuAria": "Modelos de imagen",
        "seat.choose": "Elegir un modelo de imagen",
        "seat.triggerAria": "Modelo de imagen: {model}",
        "seat.triggerAriaQuality": "Modelo de imagen: {model}, calidad {quality}",
        "seat.settingsAria": "Ajustes de imagen",
        "seat.settings": "Ajustes",
        "seat.moreSettings": "Más ajustes",
        "seat.outputLimit": "Limitar la cantidad de resultados",
        "seat.outputLimitHelp": "Limita los resultados a la cantidad solicitada. Si se confirma un fallo, el modelo puede ajustar los datos y reintentar hasta 3 veces por resultado.",
        "seat.generationProtection": "Protección del resultado",
        "seat.generationProtectionHelp": "Intenta recuperar imágenes de la caché tras una interrupción. Puede fallar. No generes contenido inapropiado o podrían bloquear tu cuenta de DeepSeek.",
        "seat.proactiveRead": "Lectura proactiva",
        "seat.proactiveReadHelp": "Permite que el modelo lea tus archivos subidos cuando sea necesario.",
        "seat.qualityUnsupported": "Este modelo no ofrece niveles de calidad",
        "seat.qualityWarning": "Consume la cuota más rápido",
        "seat.levelsCount": "{count} niveles",
        "seat.sizeTitle": "Ajustes de tamaño",
        "seat.back": "Volver",
        "seat.modelAutoHint": "Deja que el modelo elija",
        "errors.loadConfig": "No se pudo cargar la configuración de imagen: HTTP {status}",
        "errors.loadConfigDetail": "No se pudo cargar la configuración de imagen: {message}",
        "errors.saveConfig": "No se pudo guardar la configuración de imagen: HTTP {status}",
        "errors.saveConfigDetail": "No se pudo guardar la configuración de imagen: {message}",
        "errors.saveFailed": "No se pudo guardar la configuración de imagen",
        "errors.fetchModels": "No se pudo obtener la lista de modelos: HTTP {status}",
        "errors.fetchModelsDetail": "No se pudo obtener la lista de modelos: {message}",
        "errors.noModels": "El servicio no devolvió modelos. Introduce un ID de modelo manualmente.",
        "errors.localUnreachable": "No se pudo conectar con el servicio local del plugin. Comprueba que el host de DSH esté en ejecución.",
        "errors.localTimeout": "El servicio local agotó el tiempo de espera. Inténtalo de nuevo.",
        "serverError.network.format": "No se pudo conectar con {host}: {cause} ({via}). {hint}",
        "serverError.network.viaDirect": "conexión directa",
        "serverError.network.viaIndirect": "mediante la configuración de red del sistema",
        "serverError.network.hint.timeout": "Se agotó el tiempo de conexión TCP.",
        "serverError.network.hint.dns": "No se pudo resolver el DNS. Revisa el dominio o tu DNS.",
        "serverError.network.hint.connection": "Conexión rechazada o restablecida. El puerto puede estar cerrado o el servicio cortó la conexión.",
        "serverError.network.hint.tls": "No se pudo verificar el certificado TLS. Puede estar caducado o ser autofirmado.",
        "serverError.network.timeout": "La solicitud a {host} agotó el tiempo de espera.",
        "serverError.network.routeInvalid": "La configuración de conexión de red no es válida. Revisa la configuración de red del host o del sistema.",
        "serverError.upstream.http": "El servicio de imágenes devolvió HTTP {status}: {detail}",
        "serverError.upstream.httpNoDetail": "El servicio de imágenes devolvió HTTP {status}.",
        "serverError.upstream.invalidJson": "El servicio de imágenes devolvió una respuesta que no es JSON.",
        "serverError.upstream.invalidResponse": "La respuesta de {service} no incluye {field}.",
        "serverError.upstream.tooLarge": "La respuesta del servicio de imágenes superó el límite de tamaño.",
        "serverError.provider.notFound": "No se encontró el proveedor de imágenes seleccionado.",
        "serverError.provider.missingBaseUrl": "Introduce primero la URL de la API.",
        "serverError.provider.missingKey": "El proveedor de imágenes «{provider}» no tiene clave de API.",
        "serverError.provider.missingKeyWithRef": "El proveedor de imágenes «{provider}» no tiene clave de API (credencial {ref}).",
        "serverError.provider.invalidProbe": "Esa ruta de sondeo no forma parte del plan de detección de esta dirección.",
        "serverError.models.unsupported": "Este proveedor no ofrece una lista de modelos.",
        "serverError.models.notFound": "Esta dirección no tiene un endpoint de lista de modelos (HTTP 404). Escribe el ID del modelo manualmente.",
        "serverError.adapter.unknownProtocol": "Protocolo de imagen no compatible: {protocol}. Disponibles: {available}.",
        "serverError.adapter.notFound": "No se encontró el adaptador de imágenes: {adapter}. Disponibles: {available}.",
        "serverError.adapter.noProtocol": "El proveedor {provider} aún no tiene protocolo de API: elígelo en Ajustes → Modelos de imagen o usa «Detectar protocolo».",
        "serverError.config.credentialsUnavailable": "El servicio de credenciales no está disponible, así que la clave de API no se puede guardar de forma segura.",
        "serverError.config.credentialSaveFailed": "No se pudo guardar la clave de API: {message}",
        "serverError.config.legacyKeyMigrationFailed": "No se pudo migrar la clave de API anterior: {message}",
        "serverError.config.writeFailed": "No se pudo guardar la configuración de imagen: {message}",
        "serverError.request.methodNotAllowed": "Ese método de solicitud no está permitido.",
        "serverError.request.bodyTooLarge": "El cuerpo de la solicitud es demasiado grande.",
        "serverError.request.invalidJson": "El cuerpo de la solicitud no es JSON válido.",
        "quality.off": "Desactivado",
        "quality.low": "Baja",
        "quality.medium": "Media",
        "quality.high": "Alta",
        "quality.xhigh": "Muy alta",
        "quality.max": "Máxima",
        "quality.auto": "Automática",
        "quality.standard": "Estándar",
        "quality.hd": "HD",
        "quality.default": "Predeterminada",
        "quality.quality": "Alta calidad",
        "quality.turbo": "Turbo",
        "update.available": "Actualización disponible",
        "update.title": "Actualización disponible",
        "update.version": "{from} → {to}",
        "update.cancel": "Cancelar",
        "update.apply": "Actualizar",
        "update.close": "Cerrar",
        "update.starting": "Actualizando dsh-mo-image…",
        "update.doneRestart": "Actualización instalada. Reinicia DSH para aplicarla",
        "update.done": "Actualizado a {version}",
        "update.failed": "La actualización no terminó. Inténtalo de nuevo",
        "update.failedRestored": "La actualización falló; se restauró la versión anterior",
        "update.failedBroken": "La actualización falló y no se restauró la versión anterior; reinstálala desde la gestión de complementos",
        "update.unsupported": "Este entorno no admite la actualización automática; ejecuta {command}",
        "update.localDev": "Instalación de desarrollo local: ejecuta git pull",
        "update.command": "dsh plugin --profile web add dsh-mo-image@{tag} --registry=https://registry.npmmirror.com",
        "update.viewRelease": "Ver en npm",
        "update.noNotes": "Esta versión no tiene notas.",
        "form.modelMappingParse": "Analizar flujo de trabajo",
        "form.modelMappingParsing": "Analizando…",
        "form.modelMappingFailed": "No se pudo analizar",
        "form.modelMappingFormatApi": "Formato API",
        "form.modelMappingFormatUi": "Formato UI",
        "form.modelMappingSampler": "Muestreador",
        "form.modelMappingAmbiguousImage": "Hay varias entradas de imagen. Usa {{image}} para una referencia o numéralas con {{image_1}}, {{image_2}}, etc.",
        "form.modelAutoInjectHint": "Los prompts se insertan automáticamente. Ajusta el tamaño y los niveles de calidad admitidos en el selector de modelos.",
        "param.steps": "Pasos",
        "param.cfg": "Intensidad del prompt",
        "param.sampler_name": "Muestreador",
        "param.scheduler": "Planificador",
        "param.denoise": "Redibujado",
        "param.batch_size": "Tamaño de lote",
        "param.guidance": "Intensidad de guía",
        "param.cfg.desc": "Cuánto constriñe el prompt la imagen; demasiado alto la vuelve rígida, demasiado bajo se desvía",
        "param.sampler_name.desc": "Algoritmo de muestreo que decide la convergencia y la textura",
        "param.scheduler.desc": "Curva de ruido; junto al muestreador marca el ritmo de eliminación de ruido",
        "param.denoise.desc": "Cuánto de la imagen original se conserva; 1 la redibuja por completo",
        "param.batch_size.desc": "Imágenes por ejecución; valores mayores usan más VRAM",
        "param.guidance.desc": "Escala de guía para modelos destilados, normalmente cerca de 1",
        "param.steps.desc": "Pasos de muestreo; más pasos añaden detalle y tiempo",
        "param.seed.desc": "Semilla aleatoria; la misma semilla y ajustes producen la misma imagen",
        "seat.sizeAspect": "Proporción",
        "seat.sizeTier": "Nivel",
        "seat.sizePreset": "Preajuste",
        "seat.sizeCustom": "Personalizado",
        "seat.sizeStrict": "Estricto",
        "seat.sizeStrictHint": "El resultado se ajusta al tamaño configurado; sin tamaño no aplica",
        "seat.sizePromptHint": "Este modelo no acepta tamaño; se escribe en el prompt",
        "seat.sizeHint.ratioOnly": "La resolución depende de la proporción",
        "seat.sizeHint.fixedPixels": "La resolución la fija la plataforma: core 1.5MP, sd3/ultra 1MP",
        "seat.sizeHint.noSizeField": "Este modelo no acepta tamaño",
        "seat.sizeHint.modelDecides": "Si no se envía tamaño, lo elige el modelo",
        "form.sizeParamsHint": "El adaptador decide cómo recibe el tamaño este modelo; puedes cambiarlo aquí y dejarlo vacío para usar el valor por defecto.",
        "form.sizeMode": "Codificación",
        "form.sizeModeDefault": "Seguir el valor por defecto",
        "form.sizeModeWhString": "size = AnxAl",
        "form.sizeModeWhFields": "campos width + height",
        "form.sizeModeAspect": "Relación de aspecto",
        "form.sizeModeTier": "Nombre de nivel",
        "form.sizeModePrompt": "Añadir al prompt",
        "form.sizeField": "Nombre del parámetro",
        "form.sizeFieldHint": "Vacío para el valor por defecto; admite rutas como a.b.c.",
        "form.sizeSeparator": "Separador",
        "form.sizeSeparatorCustom": "Personalizado",
        "form.sizeSecond": "Segundo campo",
        "form.sizeSecondHint": "Opcional: envía la proporción o el nivel en otro campo; vacío para no enviarlo.",
        "form.sizeFieldWidth": "Nombre del parámetro: ancho",
        "form.sizeFieldHeight": "Nombre del parámetro: alto",
        "form.sizeFieldAspect": "Nombre del parámetro: proporción",
        "form.sizeFieldResolution": "Nombre del parámetro: resolución",
        "seat.sizeAutoHelp": "Activado, el modelo ajusta el tamaño según lo que pida el usuario.",
        "seat.sizeStrictHelp": "Fuerza el tamaño configurado (la imagen original se conserva).",
        "form.paramSize": "Tamaño",
        "form.paramQuality": "Calidad",
        "form.paramPrompt": "Prompt",
        "form.paramNegative": "Prompt negativo",
        "form.paramModel": "Modelo",
        "form.paramN": "Cantidad",
        "form.paramImage": "Imagen de referencia",
        "form.paramLock": "Bloquear esta clave",
        "form.lockOn": "Bloqueada: la configuración la omite",
        "form.lockOff": "Desbloqueada: la configuración la sobrescribe",
        "form.inputSettings": "Ajustes de entrada",
        "form.outputSettings": "Ajustes de salida",
        "form.paramsCommon": "General",
        "form.paramName": "Nombre del parámetro",
        "form.paramType": "Tipo",
        "form.paramDefault": "Valor predeterminado",
        "form.paramDescription": "Descripción",
        "form.paramExpose": "Exponer",
        "form.paramOptions": "Opciones",
        "form.paramNameHint": "Nombre del campo que se envía en el cuerpo; la fila del prompt solo se puede renombrar",
        "form.paramDescriptionHint": "Se muestra al modelo de chat",
        "form.paramExposeHint": "Solo las filas expuestas se pueden ajustar con params",
        "form.paramOptionLabel": "Nombre de la opción",
        "form.paramOptionValue": "Valor",
        "form.paramOptionDefault": "Predeterminado",
        "form.paramAddOption": "Añadir opción",
        "form.paramRemoveOption": "Eliminar esta opción",
        "form.paramActions": "Acciones",
        "form.paramRowLockHint": "Bloqueada: la configuración no la modifica",
        "form.paramAdd": "Añadir parámetro",
        "form.paramRemove": "Eliminar parámetro",
        "form.paramConfirmRemove": "¿Eliminar?",
        "form.paramDescPrompt": "Prompt de imagen",
        "form.paramDescNegative": "Lo que se debe evitar",
        "form.paramDescModel": "Nombre del modelo enviado en la petición",
        "form.paramDescN": "Imágenes por petición",
        "form.paramNameHintWorkflow": "El nombre de un parámetro de flujo es solo la clave que ve el modelo",
        "form.paramNameRequired": "El nombre del parámetro no puede estar vacío; sin él la petición no lleva nombre de modelo y este modelo no se puede enviar",
        "form.paramWorkflowTableHint": "Expón un parámetro del flujo para que el modelo de chat pueda ajustarlo.",
        "form.paramsEmptyWorkflow": "Aún no hay parámetros analizados. Pega un flujo de trabajo y luego pulsa «Analizar flujo de trabajo».",
        "form.paramsEmpty": "Este modelo aún no tiene parámetros ajustables. Pulsa «Añadir parámetro» para crear uno.",
        "form.a1111ParamRowsHint": "Los valores por defecto se envían con la petición; vacía uno para usar la configuración del WebUI",
        "form.qualitySupported": "Admite calidad",
        "form.qualityField": "Nombre del parámetro",
        "form.qualityOptionLabel": "Nombre del nivel",
        "form.qualityOptionValue": "Valor",
        "form.qualityOptionDefault": "Predeterminado",
        "form.qualityAddOption": "Añadir nivel",
        "form.qualityRemoveOption": "Eliminar este nivel",
        "form.imageAs": "Codificación",
        "form.imageField": "Nombre del campo",
        "form.imageSupported": "Admite imagen de referencia",
        "form.imageMode": "Varias imágenes",
        "form.imageModeSingle": "Una sola",
        "form.imageModeArray": "Matriz",
        "form.imageModeNumbered": "Numeradas",
        "form.imageModeHint": "Una sola usa un campo; matriz mete todas las imágenes en ese campo; numeradas expande a name / name_2 / name_3 …",
        "form.detectNeedsModels": "Añade primero un modelo",
        "form.bulkConfigureAll": "Configurar todos los modelos",
        "form.bulkConfiguring": "Configurando…",
        "form.configureOne": "Configurar",
        "form.lockAll": "Bloquear todo",
        "form.unlockAll": "Desbloquear todo",
        "form.bulkConfigDone": "Se configuraron {count} modelos; {unmatched} no tienen regla propia y usan los valores del protocolo (sin escribir ni bloquear)",
        "form.bulkConfigNone": "Estos modelos no tienen regla propia: se envían con los valores del protocolo, sin escribir ni bloquear",
        "form.bulkConfigSkipped": "Todas las claves están bloqueadas — la configuración no escribió nada",
        "errors.detectRule": "Falló la detección de reglas",
        "form.protocolMore": "Más protocolos…",
        "form.detectProtocol": "Detectar protocolo",
        "form.detectProtocolBusy": "Detectando…",
        "form.detectProtocolTrying": "Probando {path}…",
        "form.detectProtocolLastTried": "; último intento: {path}",
        "form.detectProtocolMatched": "Detectado: {protocol}",
        "form.detectProtocolCompatible": "El endpoint responde: {protocol}",
        "form.detectProtocolCustom": "No se reconoce el protocolo: cambiado a Personalizado con las URL rellenadas",
        "form.detectProtocolProbe": "Detectado: {protocol} ({probe} devolvió {shape})",
        "form.detectProtocolVerified": "La URL coincide con el ajuste {protocol}",
        "form.detectProtocolVerifiedProbe": "Lista de modelos accesible ({probe} devolvió {shape})",
        "form.detectProtocolMismatch": "La dirección no parece {protocol}: la selección no se ha cambiado",
        "form.detectProtocolMismatchSuggested": "La dirección no parece {protocol}, sino {suggested}. La selección no se ha cambiado.",
        "form.detectProtocolNoKey": "No hay ninguna clave de API utilizable (sin rellenar o no se pudo resolver): {probe} no puede autenticarse",
        "form.detectProtocolAuthFailed": "Falló la autenticación ({probe} devolvió {status}): la clave no es válida, falta o no tiene permiso",
        "form.detectProtocolNoEndpoint": "Esta dirección no tiene ese endpoint ({probe} devolvió {status})",
        "form.detectProtocolUnreachable": "No se puede conectar con {url}. Comprueba que el servicio esté iniciado y vuelve a intentarlo.",
        "form.detectProtocolTimeout": "Se agotó el tiempo de espera al conectar con {url}. Comprueba la red o el proxy y vuelve a intentarlo.",
        "form.detectProtocolHttpError": "El servidor devolvió {status} ({probe})",
        "form.detectProtocolIssueSuffix": "; {issue}",
        "form.detectProtocolSwitchedToCustom": "; cambiado a Personalizado con las URL rellenadas",
        "form.probeShape.openai-data": "una lista data",
        "form.probeShape.gemini-models": "una lista models",
        "form.probeShape.array": "una matriz",
        "form.probeShape.object": "un objeto JSON",
        "errors.detectProtocol": "Falló la detección del protocolo",
        "protocolGroup.general": "Generales",
        "protocolGroup.gateway": "Pasarelas",
        "protocolGroup.native": "APIs nativas",
        "protocolGroup.local": "Local",
        "protocolGroup.async": "Asíncrono",
        "protocol.openai-images": "OpenAI Images",
        "protocol.openai-responses": "OpenAI Responses",
        "protocol.openai-chat": "OpenAI Chat Completions",
        "protocol.openrouter-images": "OpenRouter Images",
        "protocol.google-gemini": "Google Gemini",
        "protocol.recraft": "Recraft",
        "protocol.ideogram": "Ideogram",
        "protocol.stability": "Stability AI",
        "protocol.dashscope-qwen-image": "Alibaba Qwen-Image",
        "protocol.dashscope-wanx": "Alibaba Wanx",
        "protocol.tokenhub-hy-image": "TokenHub Hy-Image",
        "protocol.a1111": "AUTOMATIC1111",
        "protocol.comfyui": "ComfyUI",
        "protocol.swarmui": "SwarmUI",
        "protocol.bfl": "Black Forest Labs",
        "protocol.fal": "fal.ai",
        "protocol.replicate": "Replicate",
        "protocol.modelscope": "ModelScope",
      },
      "fr": {
        "form.outputPreset.detect": "Détection automatique",
        "form.outputPreset.detectHint": "La première génération réussie enregistre le préréglage ou les champs personnalisés. Aucune génération supplémentaire. En cas de doute, la détection reste active.",
        "form.transport": "Encodage de requête",
        "form.fileUpload": "Envoi de fichier",
        "form.mask.unavailable": "Activez les images de référence et la retouche.",
        "viewer.actions": "Actions sur l’image",
        "viewer.image": "Image générée",
        "viewer.copy": "Copier l’image",
        "viewer.download": "Télécharger l’image",
        "viewer.quote": "Ajouter au message",
        "viewer.inpaint": "Retouche avec masque",
        "viewer.outpaint": "Étendre l’image",
        "viewer.layout": "Composition par zones",
        "viewer.layoutAdd": "Ajouter une zone",
        "viewer.layoutArea": "Zones",
        "viewer.layoutDraw": "Faites glisser pour tracer un cadre",
        "viewer.layoutHelp": "Chaque zone accepte une description, une image ou les deux.",
        "viewer.layoutBackground": "Fond (facultatif)",
        "viewer.layoutScene": "Scène et style (facultatif)",
        "viewer.layoutRef": "Référence de zone (facultatif)",
        "viewer.layoutText": "Que placer ici ?",
        "viewer.layoutUsage": "Références {used} / {limit}",
        "viewer.layoutHint": "Faites glisser pour tracer, déplacer ou redimensionner. Le fond compte dans la limite des images.",
        "viewer.layoutRequired": "Ajoutez du texte ou une image à chaque zone.",
        "viewer.layoutFull": "Limite d’images atteinte. Vous pouvez ajouter des cadres et des descriptions.",
        "viewer.layoutLong": "La consigne est trop longue. Raccourcissez les descriptions.",
        "viewer.layoutSize": "Réduisez la taille ou le nombre des images.",
        "viewer.layoutFixed": "Désactivez le préréglage fixe ou utilisez {prompt}.",
        "viewer.camera": "Multi-angle",
        "viewer.cameraHint": "Glissez sur l’image avec le bouton droit. A/D pivote, W/S règle la distance.",
        "viewer.cameraDiagram": "Aperçu de l’angle",
        "viewer.cameraPosition": "Axe {yaw}° · Incl. {pitch}° · Dist. {distance}×",
        "viewer.cameraExtra": "Consignes supplémentaires (facultatif)",
        "viewer.cameraFixed": "Une consigne fixe ne permet pas d’ajouter l’angle. Choisissez un préréglage modifiable ou désactivez-le.",
        "viewer.front": "Face",
        "viewer.frontLeft": "Avant G",
        "viewer.frontRight": "Avant D",
        "viewer.backRight": "Arrière D",
        "viewer.backLeft": "Arrière G",
        "viewer.leftSide": "Gauche",
        "viewer.rightSide": "Droite",
        "viewer.back": "Dos",
        "viewer.high": "Plongée",
        "viewer.low": "Contre-plongée",
        "viewer.copied": "Image copiée",
        "viewer.quoted": "Ajoutée au brouillon",
        "viewer.failed": "Vérifiez l’image et le modèle.",
        "viewer.open": "Ouvrir l’éditeur · {mode}",
        "viewer.file": "Choisir l’image",
        "viewer.prompt": "Décrivez le résultat souhaité",
        "viewer.brush": "Pinceau",
        "viewer.erase": "Gomme",
        "viewer.undo": "Annuler",
        "viewer.top": "Haut",
        "viewer.right": "Droite",
        "viewer.bottom": "Bas",
        "viewer.left": "Gauche",
        "viewer.rect": "Rectangle",
        "viewer.move": "Déplacer",
        "viewer.redo": "Rétablir",
        "viewer.expandHint": "Faites glisser le cadre ou indiquez les pixels. Les zones bleues seront complétées.",
        "viewer.paintHint": "Peignez ou tracez un rectangle. Chaque trait peut être déplacé.",
        "viewer.submit": "Générer",
        "viewer.busy": "Génération…",
        "viewer.pending": "Déjà envoyé. Vérifiez le résultat.",
        "viewer.changed": "Réglages modifiés. Rouvrez l’éditeur.",
        "viewer.size": "Réduisez l’image ou les marges.",
        "viewer.empty": "Sélectionnez une partie de l’image.",
        "viewer.source": "Sélectionnez à nouveau l’image.",
        "viewer.moveHint": "Déplacez la sélection et redimensionnez le rectangle avec les poignées.",
        "viewer.eraseHint": "La gomme efface les traits et conserve les rectangles.",
        "canvas.support": "Activer",
        "canvas.images": "Images de référence max.",
        "setup.title": "Assistant de configuration IA",
        "setup.help": "L’assistant IA aide les débutants à configurer rapidement les modèles. Il utilise le quota du modèle de discussion.",
        "setup.provider": "Nom ou site du fournisseur",
        "setup.example": "Ex. MiniMax ou https://platform.minimax.io",
        "setup.hint": "La confirmation envoie le nom ou l’URL publique dans une nouvelle discussion. Ne saisissez pas votre clé API.",
        "setup.confirm": "Confirmer",
        "setup.opening": "Ouverture d’une discussion…",
        "setup.failed": "Impossible de lancer l’assistant. Actualisez la page et réessayez.",
        "setup.retrySend": "Message non envoyé. Cliquez sur Envoyer dans la nouvelle discussion.",
        "setup.prompt": "Guide-moi pas à pas pour ajouter {provider} dans « {section} ». Indique où cliquer et quoi saisir. Ne navigue pas à ma place et ne consulte ni ne modifie mes paramètres.",
        "form.mask.name": "Nom du paramètre",
        "form.mask.as": "Encodage",
        "form.mask.format": "Zone à modifier",
        "form.mask.alpha": "Transparente (alpha)",
        "form.mask.white": "Zone blanche",
        "form.mask.black": "Zone noire",
        "form.specialInputs": "Entrées et fonctions spéciales",
        "form.outputPreset.relay-images": "Image via passerelle (JSON / Chat / SSE)",
        "form.outputPreset.task-images": "Tâche image (/v1/images/tasks)",
        "form.outputPreset.task-kie": "Tâche image (recordInfo / resultJson)",
        "form.mask.help": "Une API d’édition est requise. Dans ComfyUI, placez l’original puis une entrée nommée Mask.",
        "form.mask.url": "URL HTTP(S)",
        "form.mask.base64": "Base64 (sans préfixe)",
        "form.mask.dataUrl": "URL de données (avec type MIME)",
        "media.retryImage": "Nouvelle vérification de l’image",
        "nav": "Modèles d'image",
        "section.title": "Modèles d'image",
        "section.intro": "Ajoutez une clé d'API cloud ou connectez un service d'images sur cet ordinateur ou votre réseau local.",
        "section.unnamedProvider": "Fournisseur sans nom",
        "section.loading": "Chargement des modèles…",
        "tag.local": "Local",
        "tag.custom": "Personnalisé",
        "status.ready": "Prêt",
        "status.missingLocal": "URL d'API ou modèle manquant",
        "status.missingCloud": "URL d'API, clé ou modèle manquant",
        "status.missingConfig": "Non configuré",
        "action.edit": "Modifier",
        "action.delete": "Supprimer",
        "action.retry": "Réessayer",
        "action.addProvider": "Ajouter un fournisseur",
        "delete.title": "Supprimer {name} ?",
        "delete.description": "Supprimer {name} retire ce fournisseur et ses modèles de la configuration, et efface la clé d’API enregistrée.",
        "delete.confirm": "Supprimer {name}",
        "form.displayName": "Nom affiché",
        "form.baseUrlRequired": "Saisissez l’adresse de l’API.",
        "form.baseUrl": "URL de l'API",
        "form.protocol": "Protocole d'API",
        "form.protocolUnset": "Non sélectionné",
        "form.protocolRequired": "Aucun protocole d’API sélectionné : choisissez-en un ou utilisez « Détecter le protocole ».",
        "form.convertToCustom": "Passer en API personnalisée",
        "form.convertToCustomHint": "Passez en API personnalisée pour modifier le protocole, l’authentification et les formats de réponse par défaut du fournisseur. L’adresse, les modèles de champs et les modèles du préréglage sont conservés.",
        "form.convertToCustomConfirm": "Continuer",
        "form.convertToCustomWarning": "Attention : le passage en API personnalisée est irréversible ; pour revenir au préréglage, rajoutez-le depuis le catalogue.",
        "form.convertedHint": "Passé en API personnalisée — enregistrez pour appliquer",
        "form.protocolRoutes": "Adresses du protocole",
        "form.protocolSettings": "Paramètres du protocole",
        "form.protocolOption.edit": "Point d’accès image-vers-image",
        "form.protocolOption.edit.edits": "/images/edits distinct",
        "form.protocolOption.edit.same": "Même /images/generations",
        "form.protocolOption.edit.none": "Pas d'édition d'image",
        "form.protocolOption.editHint": "Où partent les requêtes d'édition : choisissez Même si le fournisseur n'expose que /images/generations, ou Pas d'édition d'image s'il n'en propose aucune.",
        "form.auth": "Authentification",
        "form.auth.bearer": "Authorization: Bearer <key>",
        "form.auth.api-key": "api-key: <key>",
        "form.auth.x-key": "x-key: <key>",
        "form.auth.fal-key": "Authorization: Key <key>",
        "form.auth.custom": "En-tête personnalisé",
        "form.auth.none": "Sans authentification",
        "form.auth.basic": "HTTP Basic",
        "form.auth.query": "Paramètre de requête",
        "form.authQueryName": "Nom du paramètre",
        "form.authBasicCredential": "Identifiants (username:password)",
        "form.operationOutput": "Format de réponse pour {operation}",
        "form.outputPreset.inherit": "Hériter du fournisseur",
        "form.outputPreset.protocol": "Par défaut du protocole ({format})",
        "form.outputPreset.customJson": "JSON personnalisé",
        "form.outputPreset.jsonExample": "L’exemple utilise OpenAI Images. Adaptez path et as au champ d’image et à son type dans la réponse de votre API.",
        "form.outputPreset.required": "Choisissez un format de réponse pour {operation}.",
        "form.outputPreset.invalidJson": "Saisissez un objet JSON valide ou un tableau non vide pour la réponse de {operation}.",
        "form.outputPreset.openai": "OpenAI Images (data[0])",
        "form.outputPreset.dashscope-wanx-multimodal": "DashScope Wan (multimodal)",
        "form.outputPreset.binary": "Image binaire",
        "form.outputPreset.image-url": "URL de l’image",
        "form.outputPreset.image-base64": "Image Base64",
        "form.outputPreset.task-location": "Tâche asynchrone (Location)",
        "form.outputPreset.task-json": "Tâche asynchrone (ID JSON)",
        "form.outputPreset.customLegacy": "Personnalisé (configuration héritée)",
        "form.outputPreset.customLegacyHint": "Cette valeur a été saisie à la main auparavant et reste inchangée. Choisissez un préréglage ci-dessus pour la remplacer.",
        "form.saving": "Enregistrement…",
        "serverError.provider.invalidAuth": "Vérifiez le mode d’authentification et ses champs.",
        "serverError.provider.invalidOperations": "Vérifiez la configuration des opérations. {message}",
        "form.authHint": "Quel en-tête porte la clé : la plupart des services utilisent Authorization: Bearer, ceux de type Azure utilisent api-key ; Personnalisé accepte n'importe quel nom d'en-tête et préfixe.",
        "form.authHeader": "Nom de l'en-tête",
        "form.authPrefix": "Préfixe",
        "form.route.generate": "Texte vers image",
        "form.route.edit": "Image vers image",
        "form.route.models": "Lister les modèles",
        "form.routeUnsupported": "Non pris en charge",
        "form.customProtocol": "Personnalisé",
        "form.hostModel": "Modèle hôte",
        "form.hostModelHint": "L'API Responses nécessite un modèle principal capable d'appeler l'outil d'image.",
        "form.apiKey": "Clé d'API",
        "form.keyLocalOptional": "Facultatif pour un service local sans authentification",
        "form.keyEnter": "Saisissez la clé d'API",
        "form.keyEnvSaved": "Utilisation de la clé enregistrée dans l'environnement",
        "form.keySaved": "Laissez vide pour utiliser les identifiants enregistrés",
        "form.modelDirectory": "Catalogue de modèles",
        "form.modelDirectoryCustom": "Catalogue de modèles personnalisé",
        "form.modelDirectoryDefault": "Utilisation des modèles par défaut de l'adaptateur",
        "form.fetchNeedsBaseUrl": "Saisissez d'abord l'URL de l'API",
        "form.fetching": "Récupération…",
        "form.fetchPresetModels": "Obtenir les modèles prédéfinis",
        "form.choosePresetModels": "Choisir les modèles prédéfinis",
        "form.fetchModels": "Récupérer les modèles disponibles",
        "form.modelId": "ID du modèle",
        "form.reorderModel": "Réorganiser le modèle",
        "form.reorderModelHelp": "Faites glisser pour réorganiser ou utilisez les touches fléchées haut et bas.",
        "form.deleteModel": "Supprimer le modèle",
        "form.modelOptions": "Options du modèle",
        "form.modelOptionsUnsupported": "Les workflows personnalisés ne sont disponibles qu’avec le déploiement ComfyUI",
        "form.modelWorkflow": "Workflow personnalisé (format API ComfyUI)",
        "form.modelWorkflowPlaceholder": "Dans ComfyUI, utilisez Exporter (API) puis collez le JSON ici · Laissez vide pour utiliser le workflow intégré choisi selon le type de modèle.",
        "form.modelOptionsDone": "Terminé",
        "form.modelWorkflowSample": "Insérer un modèle d’exemple",
        "form.modelEmpty": "Le sélecteur de modèles sera vide. Ajoutez d'abord au moins un ID de modèle au catalogue.",
        "form.addModel": "Ajouter un modèle",
        "form.advanced": "Paramètres avancés",
        "form.addMode": "Mode d'ajout",
        "form.modeCatalog": "Fournisseur de modèles",
        "form.modeCustom": "API personnalisée",
        "form.modeLocal": "Modèle local",
        "form.modeCatalogHint": "Choisissez une plateforme officielle ou majeure dans la liste intégrée (OpenAI, Volcengine Ark, Alibaba Cloud Bailian, etc.), puis ajoutez sa clé d'API.",
        "form.modeCustomHint": "Connectez une API d’images tierce ou locale et configurez ses points de terminaison, son authentification, ses paramètres et ses formats de réponse.",
        "form.modeLocalHint": "Connectez un service d'images sur cet ordinateur ou votre réseau local. Un service local sans authentification peut laisser la clé d'API vide.",
        "form.provider": "Fournisseur",
        "form.providerWebsite": "Site du fournisseur",
        "form.providerDocs": "Guide d’installation",
        "form.localDeployer": "Déploiement local",
        "form.emptyPresets": "Aucun préréglage de fournisseur.",
        "form.localPresetsMissing": "L'hôte n'a pas fourni la liste des déploiements locaux. Rechargez la page et réessayez.",
        "form.providerUnrecognized": "Aucun préréglage de fournisseur reconnu : vérifiez le protocole d’API ou choisissez-en un dans « Fournisseur de modèles » pour une configuration sans effort.",
        "form.save": "Enregistrer",
        "form.cancel": "Annuler",
        "picker.title": "Choisir les modèles",
        "picker.close": "Fermer",
        "picker.description": "Voici les modèles disponibles chez ce fournisseur. Les modèles cochés constituent la liste.",
        "picker.search": "Rechercher des modèles",
        "picker.selectAll": "Tout sélectionner",
        "picker.deselectAll": "Tout désélectionner",
        "picker.showAll": "Afficher tous les modèles",
        "picker.filtered": "Modèles probablement non génératifs écartés : {count}",
        "picker.noMatches": "Aucun modèle correspondant",
        "picker.adopt": "Mettre à jour la liste",
        "picker.keepOne": "Gardez au moins un modèle coché.",
        "seat.noMatches": "Aucun modèle correspondant",
        "seat.empty": "Aucun modèle pour l'instant. Ajoutez-en un dans Paramètres → Modèles d'image.",
        "seat.auto": "Automatique",
        "seat.fallback": "Modèle d'image",
        "seat.menuModel": "Modèle",
        "seat.chooseModel": "Changer de modèle",
        "seat.menuQuality": "Qualité",
        "seat.menuSize": "Taille",
        "seat.promptSettings": "Paramètres du prompt",
        "seat.menuPromptPresets": "Préréglages de prompt",
        "seat.aiOptimize": "Optimiser avec l’IA",
        "seat.promptOptimizationHelp": "L’IA adapte le prompt au modèle actuel. Avec un préréglage elle optimise uniquement le texte de {slot}. Sans ce marqueur l’optimisation est suspendue.",
        "seat.editPromptPresets": "Modifier les préréglages",
        "seat.addPromptPreset": "Ajouter un préréglage",
        "seat.presetName": "Nom du préréglage",
        "seat.presetPlaceholderHelp": "Placez {slot} là où le modèle doit ajouter du texte. Sans ce marqueur le préréglage est utilisé tel quel.",
        "seat.presetContent": "Contenu du préréglage",
        "seat.promptOptimizationUsage": "Consomme plus de quota",
        "seat.notSelected": "Non sélectionné",
        "seat.on": "Activé",
        "seat.off": "Désactivé",
        "seat.sizeAutoValue": "Auto",
        "seat.sizeAutoHint": "Laissez le modèle choisir la taille",
        "seat.sizeAutoAria": "Taille automatique",
        "seat.width": "Largeur",
        "seat.height": "Hauteur",
        "seat.searchAria": "Rechercher des modèles d'image",
        "seat.searchPlaceholder": "Rechercher des modèles",
        "seat.clearSearch": "Effacer la recherche",
        "seat.menuAria": "Modèles d'image",
        "seat.choose": "Choisir un modèle d'image",
        "seat.triggerAria": "Modèle d'image : {model}",
        "seat.triggerAriaQuality": "Modèle d'image : {model}, qualité {quality}",
        "seat.settingsAria": "Paramètres d'image",
        "seat.settings": "Réglages",
        "seat.moreSettings": "Autres réglages",
        "seat.outputLimit": "Limiter le nombre de résultats",
        "seat.outputLimitHelp": "Limite les résultats au nombre demandé. En cas d’échec confirmé, le modèle peut ajuster les paramètres et réessayer jusqu’à 3 fois par résultat.",
        "seat.generationProtection": "Protection du résultat",
        "seat.generationProtectionHelp": "Tente de récupérer les images en cache après une interruption, sans garantie. Ne générez pas de contenu inapproprié sous peine de suspension de votre compte DeepSeek.",
        "seat.proactiveRead": "Lecture proactive",
        "seat.proactiveReadHelp": "Autorise le modèle à examiner vos fichiers importés selon les besoins.",
        "seat.qualityUnsupported": "Ce modèle n'expose pas de niveaux de qualité",
        "seat.qualityWarning": "Consomme le quota plus vite",
        "seat.levelsCount": "{count} niveaux",
        "seat.sizeTitle": "Réglages de taille",
        "seat.back": "Retour",
        "seat.modelAutoHint": "Laissez le modèle choisir",
        "errors.loadConfig": "Impossible de charger les paramètres d'image : HTTP {status}",
        "errors.loadConfigDetail": "Impossible de charger les paramètres d'image : {message}",
        "errors.saveConfig": "Impossible d'enregistrer les paramètres d'image : HTTP {status}",
        "errors.saveConfigDetail": "Impossible d'enregistrer les paramètres d'image : {message}",
        "errors.saveFailed": "Impossible d'enregistrer les paramètres d'image",
        "errors.fetchModels": "Impossible de récupérer la liste des modèles : HTTP {status}",
        "errors.fetchModelsDetail": "Impossible de récupérer la liste des modèles : {message}",
        "errors.noModels": "Le service n'a renvoyé aucun modèle. Saisissez un ID de modèle manuellement.",
        "errors.localUnreachable": "Impossible de joindre le service local du plugin. Vérifiez que l'hôte DSH est en cours d'exécution.",
        "errors.localTimeout": "Le service local a expiré. Réessayez.",
        "serverError.network.format": "Échec de la requête réseau vers {host} : {cause} ({via}). {hint}",
        "serverError.network.viaDirect": "connexion directe",
        "serverError.network.viaIndirect": "via la configuration réseau du système",
        "serverError.network.hint.timeout": "Délai de connexion TCP dépassé.",
        "serverError.network.hint.dns": "Échec de la résolution DNS. Vérifiez le domaine ou votre DNS.",
        "serverError.network.hint.connection": "Connexion refusée ou réinitialisée. Le port est peut-être fermé, ou le service a coupé la connexion.",
        "serverError.network.hint.tls": "La vérification du certificat TLS a échoué. Il est peut-être expiré ou auto-signé.",
        "serverError.network.timeout": "La requête vers {host} a expiré.",
        "serverError.network.routeInvalid": "La configuration de connexion réseau n'est pas valide. Vérifiez les paramètres réseau de l'hôte ou du système.",
        "serverError.upstream.http": "Le service d'images a renvoyé HTTP {status} : {detail}",
        "serverError.upstream.httpNoDetail": "Le service d'images a renvoyé HTTP {status}.",
        "serverError.upstream.invalidJson": "Le service d'images a renvoyé une réponse non JSON.",
        "serverError.upstream.invalidResponse": "La réponse de {service} ne contient pas {field}.",
        "serverError.upstream.tooLarge": "La réponse du service d'images dépasse la limite de taille.",
        "serverError.provider.notFound": "Le fournisseur d'images sélectionné est introuvable.",
        "serverError.provider.missingBaseUrl": "Saisissez d'abord l'URL de l'API.",
        "serverError.provider.missingKey": "Le fournisseur d'images « {provider} » n'a pas de clé d'API.",
        "serverError.provider.missingKeyWithRef": "Le fournisseur d'images « {provider} » n'a pas de clé d'API (identifiant {ref}).",
        "serverError.provider.invalidProbe": "Ce chemin de sonde ne fait pas partie du plan de détection de cette adresse.",
        "serverError.models.unsupported": "Ce fournisseur n'expose pas de liste de modèles.",
        "serverError.models.notFound": "Cette adresse n'a pas d'endpoint de liste de modèles (HTTP 404). Saisissez l'ID du modèle manuellement.",
        "serverError.adapter.unknownProtocol": "Protocole d'image non pris en charge : {protocol}. Disponibles : {available}.",
        "serverError.adapter.notFound": "Adaptateur d'images introuvable : {adapter}. Disponibles : {available}.",
        "serverError.adapter.noProtocol": "Le fournisseur {provider} n’a pas encore de protocole d’API : choisissez-en un dans Réglages → Modèles d’image ou utilisez « Détecter le protocole ».",
        "serverError.config.credentialsUnavailable": "Le service d'identifiants n'est pas disponible ; la clé d'API ne peut pas être stockée en toute sécurité.",
        "serverError.config.credentialSaveFailed": "Impossible d'enregistrer la clé d'API : {message}",
        "serverError.config.legacyKeyMigrationFailed": "Impossible de migrer l'ancienne clé d'API : {message}",
        "serverError.config.writeFailed": "Impossible d'enregistrer les paramètres d'image : {message}",
        "serverError.request.methodNotAllowed": "Cette méthode de requête n'est pas autorisée.",
        "serverError.request.bodyTooLarge": "Le corps de la requête est trop volumineux.",
        "serverError.request.invalidJson": "Le corps de la requête n'est pas un JSON valide.",
        "quality.off": "Désactivée",
        "quality.low": "Basse",
        "quality.medium": "Moyenne",
        "quality.high": "Haute",
        "quality.xhigh": "Très haute",
        "quality.max": "Maximale",
        "quality.auto": "Automatique",
        "quality.standard": "Standard",
        "quality.hd": "HD",
        "quality.default": "Par défaut",
        "quality.quality": "Haute qualité",
        "quality.turbo": "Turbo",
        "update.available": "Mise à jour disponible",
        "update.title": "Mise à jour disponible",
        "update.version": "{from} → {to}",
        "update.cancel": "Annuler",
        "update.apply": "Mettre à jour",
        "update.close": "Fermer",
        "update.starting": "Mise à jour de dsh-mo-image…",
        "update.doneRestart": "Mise à jour installée — redémarrez DSH pour l'appliquer",
        "update.done": "Mis à jour vers {version}",
        "update.failed": "La mise à jour ne s'est pas terminée — réessayez",
        "update.failedRestored": "La mise à jour a échoué ; la version précédente a été restaurée",
        "update.failedBroken": "La mise à jour a échoué et la version précédente n'a pas été restaurée ; réinstallez le greffon depuis la gestion des plugins",
        "update.unsupported": "Cet environnement ne permet pas la mise à jour automatique ; exécutez {command}",
        "update.localDev": "Installation de développement local — lancez git pull",
        "update.command": "dsh plugin --profile web add dsh-mo-image@{tag} --registry=https://registry.npmmirror.com",
        "update.viewRelease": "Voir sur npm",
        "update.noNotes": "Cette version n'a pas de notes.",
        "form.modelMappingParse": "Analyser le workflow",
        "form.modelMappingParsing": "Analyse…",
        "form.modelMappingFailed": "Analyse impossible",
        "form.modelMappingFormatApi": "Format API",
        "form.modelMappingFormatUi": "Format UI",
        "form.modelMappingSampler": "Sampler",
        "form.modelMappingAmbiguousImage": "Plusieurs entrées d’image détectées. Utilisez {{image}} pour une référence ou numérotez-les avec {{image_1}}, {{image_2}}, etc.",
        "form.modelAutoInjectHint": "Les prompts sont insérés automatiquement. Réglez la taille et les niveaux de qualité pris en charge dans le sélecteur de modèles.",
        "param.steps": "Étapes",
        "param.cfg": "Intensité du prompt",
        "param.sampler_name": "Échantillonneur",
        "param.scheduler": "Planificateur",
        "param.denoise": "Redessin",
        "param.batch_size": "Taille du lot",
        "param.guidance": "Intensité du guidage",
        "param.cfg.desc": "Force avec laquelle le prompt contraint l’image ; trop élevé fige, trop bas dérive",
        "param.sampler_name.desc": "Algorithme d’échantillonnage qui décide de la convergence et de la texture",
        "param.scheduler.desc": "Courbe de bruit ; avec l’échantillonneur, règle le rythme de débruitage",
        "param.denoise.desc": "Part de l’image d’origine conservée ; 1 la redessine entièrement",
        "param.batch_size.desc": "Nombre d’images par exécution ; plus grand consomme plus de VRAM",
        "param.guidance.desc": "Échelle de guidage des modèles distillés, généralement proche de 1",
        "param.steps.desc": "Étapes d’échantillonnage ; plus d’étapes = plus de détail et de temps",
        "param.seed.desc": "Graine aléatoire ; même graine et mêmes réglages reproduisent l’image",
        "seat.sizeAspect": "Ratio",
        "seat.sizeTier": "Palier",
        "seat.sizePreset": "Préréglage",
        "seat.sizeCustom": "Personnalisé",
        "seat.sizeStrict": "Strict",
        "seat.sizeStrictHint": "La taille finale est forcée; sans taille demandée cela ne s applique pas",
        "seat.sizePromptHint": "Ce modèle n accepte pas de taille ; elle est écrite dans le prompt",
        "seat.sizeHint.ratioOnly": "La résolution suit le ratio",
        "seat.sizeHint.fixedPixels": "La résolution est fixe : core 1.5MP, sd3/ultra 1MP",
        "seat.sizeHint.noSizeField": "Ce modèle n accepte pas de taille",
        "seat.sizeHint.modelDecides": "Sans taille, le modèle choisit",
        "form.sizeParamsHint": "C'est l'adaptateur qui décide comment ce modèle reçoit sa taille ; surchargez-le ici, laissez vide pour garder la valeur par défaut.",
        "form.sizeMode": "Encodage",
        "form.sizeModeDefault": "Suivre la valeur par défaut",
        "form.sizeModeWhString": "size = LxH",
        "form.sizeModeWhFields": "champs width + height",
        "form.sizeModeAspect": "Format d'image",
        "form.sizeModeTier": "Nom de palier",
        "form.sizeModePrompt": "Ajouter au prompt",
        "form.sizeField": "Nom du paramètre",
        "form.sizeFieldHint": "Vide pour la valeur par défaut ; les chemins a.b.c sont acceptés.",
        "form.sizeSeparator": "Séparateur",
        "form.sizeSeparatorCustom": "Personnalisé",
        "form.sizeSecond": "Second champ",
        "form.sizeSecondHint": "Facultatif : envoyer le format ou le palier dans un autre champ ; vide pour ne rien envoyer.",
        "form.sizeFieldWidth": "Nom du paramètre : largeur",
        "form.sizeFieldHeight": "Nom du paramètre : hauteur",
        "form.sizeFieldAspect": "Nom du paramètre : ratio",
        "form.sizeFieldResolution": "Nom du paramètre : résolution",
        "seat.sizeAutoHelp": "Activé, le modèle adapte la taille d'après la demande de l'utilisateur.",
        "seat.sizeStrictHelp": "Force la taille configurée (l'original est conservé).",
        "form.paramSize": "Taille",
        "form.paramQuality": "Qualité",
        "form.paramPrompt": "Prompt",
        "form.paramNegative": "Prompt négatif",
        "form.paramModel": "Modèle",
        "form.paramN": "Nombre",
        "form.paramImage": "Image de référence",
        "form.paramLock": "Verrouiller cette clé",
        "form.lockOn": "Verrouillée : la configuration l’ignore",
        "form.lockOff": "Déverrouillée : la configuration la remplace",
        "form.inputSettings": "Paramètres d'entrée",
        "form.outputSettings": "Paramètres de sortie",
        "form.paramsCommon": "Général",
        "form.paramName": "Nom du paramètre",
        "form.paramType": "Type",
        "form.paramDefault": "Valeur par défaut",
        "form.paramDescription": "Description",
        "form.paramExpose": "Exposer",
        "form.paramOptions": "Options",
        "form.paramNameHint": "Nom du champ envoyé dans le corps ; la ligne du prompt peut seulement être renommée",
        "form.paramDescriptionHint": "Affiché au modèle de conversation",
        "form.paramExposeHint": "Seules les lignes exposées sont réglables via params",
        "form.paramOptionLabel": "Nom de l'option",
        "form.paramOptionValue": "Valeur",
        "form.paramOptionDefault": "Par défaut",
        "form.paramAddOption": "Ajouter une option",
        "form.paramRemoveOption": "Supprimer cette option",
        "form.paramActions": "Actions",
        "form.paramRowLockHint": "Verrouillée : la configuration ne la modifie pas",
        "form.paramAdd": "Ajouter un paramètre",
        "form.paramRemove": "Supprimer le paramètre",
        "form.paramConfirmRemove": "Supprimer ?",
        "form.paramDescPrompt": "Prompt d'image",
        "form.paramDescNegative": "Ce qu'il faut éviter",
        "form.paramDescModel": "Nom du modèle envoyé dans la requête",
        "form.paramDescN": "Images par requête",
        "form.paramNameHintWorkflow": "Le nom d'un paramètre de workflow n'est que la clé vue par le modèle",
        "form.paramNameRequired": "Le nom du paramètre ne peut pas être vide ; sans lui la requête ne porte pas de nom de modèle et ce modèle ne peut pas être envoyé",
        "form.paramWorkflowTableHint": "Exposez un paramètre du workflow pour que le modèle de chat puisse l’ajuster.",
        "form.paramsEmptyWorkflow": "Aucun paramètre analysé pour l’instant. Collez un workflow, puis cliquez sur « Analyser le workflow ».",
        "form.paramsEmpty": "Ce modèle n’a pas encore de paramètres réglables. Cliquez sur « Ajouter un paramètre » pour en créer un.",
        "form.a1111ParamRowsHint": "Les valeurs par défaut sont envoyées avec la requête ; videz-en une pour suivre le réglage du WebUI",
        "form.qualitySupported": "Gère la qualité",
        "form.qualityField": "Nom du paramètre",
        "form.qualityOptionLabel": "Nom du palier",
        "form.qualityOptionValue": "Valeur",
        "form.qualityOptionDefault": "Par défaut",
        "form.qualityAddOption": "Ajouter un palier",
        "form.qualityRemoveOption": "Supprimer ce palier",
        "form.imageAs": "Encodage",
        "form.imageField": "Nom du champ",
        "form.imageSupported": "Gère l'image de référence",
        "form.imageMode": "Images multiples",
        "form.imageModeSingle": "Une seule",
        "form.imageModeArray": "Tableau",
        "form.imageModeNumbered": "Numéroté",
        "form.imageModeHint": "Une seule utilise un champ ; tableau y met toutes les images ; numéroté développe en name / name_2 / name_3 …",
        "form.detectNeedsModels": "Ajoutez d'abord un modèle",
        "form.bulkConfigureAll": "Configurer tous les modèles",
        "form.bulkConfiguring": "Configuration…",
        "form.configureOne": "Configurer",
        "form.lockAll": "Tout verrouiller",
        "form.unlockAll": "Tout déverrouiller",
        "form.bulkConfigDone": "Configured {count} modèle(s) ; {unmatched} sans règle dédiée utilisent les valeurs du protocole (non écrites, non verrouillées)",
        "form.bulkConfigNone": "Aucune règle dédiée pour ces modèles : les valeurs du protocole s’appliquent, rien n’est écrit ni verrouillé",
        "form.bulkConfigSkipped": "Toutes les clés sont verrouillées — la configuration n'a rien écrit",
        "errors.detectRule": "Échec de la détection des règles",
        "form.protocolMore": "Plus de protocoles…",
        "form.detectProtocol": "Détecter le protocole",
        "form.detectProtocolBusy": "Détection…",
        "form.detectProtocolTrying": "Essai de {path}…",
        "form.detectProtocolLastTried": "; dernière tentative : {path}",
        "form.detectProtocolMatched": "Détecté : {protocol}",
        "form.detectProtocolCompatible": "Point d'accès OK : {protocol}",
        "form.detectProtocolCustom": "Protocole non reconnu : passé en Personnalisé avec les URL préremplies",
        "form.detectProtocolProbe": "Détecté : {protocol} ({probe} a renvoyé {shape})",
        "form.detectProtocolVerified": "L’URL correspond au préréglage {protocol}",
        "form.detectProtocolVerifiedProbe": "Liste de modèles accessible ({probe} a renvoyé {shape})",
        "form.detectProtocolMismatch": "Cette adresse ne ressemble pas à {protocol} — sélection inchangée",
        "form.detectProtocolMismatchSuggested": "Cette adresse ne ressemble pas à {protocol} mais à {suggested}. Sélection inchangée.",
        "form.detectProtocolNoKey": "Aucune clé d'API utilisable (non renseignée ou impossible à résoudre) : {probe} ne peut pas s'authentifier",
        "form.detectProtocolAuthFailed": "Échec de l'authentification ({probe} a renvoyé {status}) : la clé est invalide, absente ou sans permission",
        "form.detectProtocolNoEndpoint": "Cette adresse n'a pas cet endpoint ({probe} a renvoyé {status})",
        "form.detectProtocolUnreachable": "Impossible de se connecter à {url}. Vérifiez que le service est démarré, puis réessayez.",
        "form.detectProtocolTimeout": "Délai d'attente dépassé en se connectant à {url}. Vérifiez le réseau ou le proxy, puis réessayez.",
        "form.detectProtocolHttpError": "Le serveur a renvoyé {status} ({probe})",
        "form.detectProtocolIssueSuffix": "; {issue}",
        "form.detectProtocolSwitchedToCustom": "; passé en Personnalisé avec les URL préremplies",
        "form.probeShape.openai-data": "une liste data",
        "form.probeShape.gemini-models": "une liste models",
        "form.probeShape.array": "un tableau",
        "form.probeShape.object": "un objet JSON",
        "errors.detectProtocol": "Échec de la détection du protocole",
        "protocolGroup.general": "Généraux",
        "protocolGroup.gateway": "Passerelles",
        "protocolGroup.native": "API natives",
        "protocolGroup.local": "Local",
        "protocolGroup.async": "Asynchrone",
        "protocol.openai-images": "OpenAI Images",
        "protocol.openai-responses": "OpenAI Responses",
        "protocol.openai-chat": "OpenAI Chat Completions",
        "protocol.openrouter-images": "OpenRouter Images",
        "protocol.google-gemini": "Google Gemini",
        "protocol.recraft": "Recraft",
        "protocol.ideogram": "Ideogram",
        "protocol.stability": "Stability AI",
        "protocol.dashscope-qwen-image": "Alibaba Qwen-Image",
        "protocol.dashscope-wanx": "Alibaba Wanx",
        "protocol.tokenhub-hy-image": "TokenHub Hy-Image",
        "protocol.a1111": "AUTOMATIC1111",
        "protocol.comfyui": "ComfyUI",
        "protocol.swarmui": "SwarmUI",
        "protocol.bfl": "Black Forest Labs",
        "protocol.fal": "fal.ai",
        "protocol.replicate": "Replicate",
        "protocol.modelscope": "ModelScope",
      },
      "de": {
        "form.outputPreset.detect": "Automatisch erkennen",
        "form.outputPreset.detectHint": "Die erste erfolgreiche Generierung speichert die passende Vorlage oder benutzerdefinierte Felder. Keine zusätzliche Generierung. Im Zweifel bleibt die Erkennung aktiv.",
        "form.transport": "Anfragekodierung",
        "form.fileUpload": "Datei-Upload",
        "form.mask.unavailable": "Zuerst Referenzbilder und Bearbeitung aktivieren.",
        "viewer.actions": "Bildaktionen",
        "viewer.image": "Erzeugtes Bild",
        "viewer.copy": "Bild kopieren",
        "viewer.download": "Bild herunterladen",
        "viewer.quote": "Zum Chat hinzufügen",
        "viewer.inpaint": "Mit Maske bearbeiten",
        "viewer.outpaint": "Bild erweitern",
        "viewer.layout": "Bildaufteilung",
        "viewer.layoutAdd": "Bereich hinzufügen",
        "viewer.layoutArea": "Bereiche",
        "viewer.layoutDraw": "Ziehen, um einen Rahmen zu zeichnen",
        "viewer.layoutHelp": "Je Bereich sind eine Beschreibung, ein Bild oder beides möglich.",
        "viewer.layoutBackground": "Hintergrund (optional)",
        "viewer.layoutScene": "Szene und Stil (optional)",
        "viewer.layoutRef": "Bereichsbild (optional)",
        "viewer.layoutText": "Was soll hier zu sehen sein?",
        "viewer.layoutUsage": "Referenzen {used} / {limit}",
        "viewer.layoutHint": "Zum Zeichnen, Verschieben oder Skalieren ziehen. Das Hintergrundbild zählt zum Bildlimit.",
        "viewer.layoutRequired": "Für jeden Bereich Text oder Bild angeben.",
        "viewer.layoutFull": "Bildlimit erreicht. Weitere Rahmen und Beschreibungen sind möglich.",
        "viewer.layoutLong": "Der Layout-Prompt ist zu lang. Beschreibungen kürzen.",
        "viewer.layoutSize": "Größe oder Anzahl der Bilder reduzieren.",
        "viewer.layoutFixed": "Feste Vorlage deaktivieren oder eine mit {prompt} wählen.",
        "viewer.camera": "Blickwinkel",
        "viewer.cameraHint": "Bild mit der rechten Maustaste ziehen. A/D dreht, W/S ändert den Abstand.",
        "viewer.cameraDiagram": "Winkelvorschau",
        "viewer.cameraPosition": "Winkel {yaw}° · Höhe {pitch}° · Abstand {distance}×",
        "viewer.cameraExtra": "Weitere Angaben (optional)",
        "viewer.cameraFixed": "Eine feste Vorgabe lässt keine Kamerahinweise zu. Wähle eine bearbeitbare Vorlage oder deaktiviere sie.",
        "viewer.front": "Vorne",
        "viewer.frontLeft": "Vorne links",
        "viewer.frontRight": "Vorne rechts",
        "viewer.backRight": "Hinten rechts",
        "viewer.backLeft": "Hinten links",
        "viewer.leftSide": "Links",
        "viewer.rightSide": "Rechts",
        "viewer.back": "Hinten",
        "viewer.high": "Aufsicht",
        "viewer.low": "Untersicht",
        "viewer.copied": "Bild kopiert",
        "viewer.quoted": "Zum Entwurf hinzugefügt",
        "viewer.failed": "Bild und Modelleinstellungen prüfen.",
        "viewer.open": "Editor öffnen · {mode}",
        "viewer.file": "Original wählen",
        "viewer.prompt": "Gewünschten Inhalt beschreiben",
        "viewer.brush": "Pinsel",
        "viewer.erase": "Radierer",
        "viewer.undo": "Rückgängig",
        "viewer.top": "Oben",
        "viewer.right": "Rechts",
        "viewer.bottom": "Unten",
        "viewer.left": "Links",
        "viewer.rect": "Rechteck",
        "viewer.move": "Verschieben",
        "viewer.redo": "Wiederholen",
        "viewer.expandHint": "Rand ziehen oder Pixel eingeben. Blaue Bereiche werden ergänzt.",
        "viewer.paintHint": "Malen oder Rechteck aufziehen. Jeder Strich ist einzeln verschiebbar.",
        "viewer.submit": "Generieren",
        "viewer.busy": "Wird generiert…",
        "viewer.pending": "Bereits gesendet. Ergebnis prüfen.",
        "viewer.changed": "Einstellungen geändert. Editor erneut öffnen.",
        "viewer.size": "Bild oder Ränder verkleinern.",
        "viewer.empty": "Nur einen Teil des Bildes auswählen.",
        "viewer.source": "Original erneut auswählen.",
        "viewer.moveHint": "Auswahl ziehen. Rechteck an den Griffen skalieren.",
        "viewer.eraseHint": "Der Radierer entfernt Pinselstriche und lässt Rechtecke intakt.",
        "canvas.support": "Aktiv",
        "canvas.images": "Max. Referenzbilder",
        "setup.title": "KI-Einrichtungshilfe",
        "setup.help": "Die KI hilft Einsteigern bei der schnellen Einrichtung von Modellen und verbraucht Kontingent des Chatmodells.",
        "setup.provider": "Name oder Website des Anbieters",
        "setup.example": "Z. B. MiniMax oder https://platform.minimax.io",
        "setup.hint": "Nach der Bestätigung wird der Name oder die öffentliche URL in einem neuen Chat gesendet. Gib keinen API-Schlüssel ein.",
        "setup.confirm": "Bestätigen",
        "setup.opening": "Neuer Chat wird geöffnet…",
        "setup.failed": "Einrichtungshilfe konnte nicht gestartet werden. Lade die Seite neu und versuche es erneut.",
        "setup.retrySend": "Nachricht nicht gesendet. Klicke im neuen Chat auf Senden.",
        "setup.prompt": "Zeig mir Schritt für Schritt, wo ich unter „{section}“ klicken und was ich eingeben muss, um {provider} hinzuzufügen. Bitte navigiere nicht für mich und lies oder ändere meine Einstellungen nicht.",
        "form.mask.name": "Parametername",
        "form.mask.as": "Kodierung",
        "form.mask.format": "Bearbeitungsbereich",
        "form.mask.alpha": "Transparent (Alpha)",
        "form.mask.white": "Weißer Bereich",
        "form.mask.black": "Schwarzer Bereich",
        "form.specialInputs": "Besondere Eingaben und Funktionen",
        "form.outputPreset.relay-images": "Gateway-Bild (JSON / Chat / SSE)",
        "form.outputPreset.task-images": "Bildauftrag (/v1/images/tasks)",
        "form.outputPreset.task-kie": "Bildauftrag (recordInfo / resultJson)",
        "form.mask.help": "Masken erfordern eine Bearbeitungs-API. In ComfyUI erst das Original, dann den Eingang Mask zuweisen.",
        "form.mask.url": "HTTP(S)-URL",
        "form.mask.base64": "Base64 (ohne Präfix)",
        "form.mask.dataUrl": "Daten-URL (mit MIME-Typ)",
        "media.retryImage": "Bildstatus erneut abfragen",
        "nav": "Bildmodelle",
        "section.title": "Bildmodelle",
        "section.intro": "Fügen Sie einen Cloud-API-Schlüssel hinzu oder verbinden Sie einen Bilddienst auf diesem Rechner oder im lokalen Netzwerk.",
        "section.unnamedProvider": "Unbenannter Anbieter",
        "section.loading": "Modelle werden geladen…",
        "tag.local": "Lokal",
        "tag.custom": "Benutzerdefiniert",
        "status.ready": "Bereit",
        "status.missingLocal": "API-URL oder Modell fehlt",
        "status.missingCloud": "API-URL, Schlüssel oder Modell fehlt",
        "status.missingConfig": "Nicht konfiguriert",
        "action.edit": "Bearbeiten",
        "action.delete": "Löschen",
        "action.retry": "Erneut versuchen",
        "action.addProvider": "Anbieter hinzufügen",
        "delete.title": "{name} löschen?",
        "delete.description": "Beim Löschen von {name} werden Anbieter und Modelle aus dieser Konfiguration entfernt und der gespeicherte API-Schlüssel gelöscht.",
        "delete.confirm": "{name} löschen",
        "form.displayName": "Anzeigename",
        "form.baseUrlRequired": "Gib die API-Adresse ein.",
        "form.baseUrl": "API-URL",
        "form.protocol": "API-Protokoll",
        "form.protocolUnset": "Nicht ausgewählt",
        "form.protocolRequired": "Noch kein API-Protokoll ausgewählt – eines wählen oder „Protokoll erkennen“ nutzen.",
        "form.convertToCustom": "Zu eigener API wechseln",
        "form.convertToCustomHint": "Nach dem Wechsel können das Protokoll, die Authentifizierung und die Standard-Antwortformate des Anbieters bearbeitet werden. Adresse, Feldvorlagen und Modelle der Voreinstellung bleiben erhalten.",
        "form.convertToCustomConfirm": "Trotzdem wechseln",
        "form.convertToCustomWarning": "Achtung: Der Wechsel zu einer eigenen API ist endgültig – um zur Voreinstellung zurückzukehren, erneut aus dem Katalog hinzufügen.",
        "form.convertedHint": "Auf eigene API umgestellt – zum Übernehmen speichern",
        "form.protocolRoutes": "Protokoll-Endpunkte",
        "form.protocolSettings": "Protokoll-Einstellungen",
        "form.protocolOption.edit": "Bild-zu-Bild-Endpunkt",
        "form.protocolOption.edit.edits": "Eigenes /images/edits",
        "form.protocolOption.edit.same": "Gleiches /images/generations",
        "form.protocolOption.edit.none": "Keine Bildbearbeitung",
        "form.protocolOption.editHint": "Wohin Bearbeitungsanfragen gehen: Wählen Sie Gleiches, wenn der Anbieter nur /images/generations anbietet, oder Keine Bildbearbeitung, wenn er keine unterstützt.",
        "form.auth": "Authentifizierung",
        "form.auth.bearer": "Authorization: Bearer <key>",
        "form.auth.api-key": "api-key: <key>",
        "form.auth.x-key": "x-key: <key>",
        "form.auth.fal-key": "Authorization: Key <key>",
        "form.auth.custom": "Benutzerdefinierter Header",
        "form.auth.none": "Keine Authentifizierung",
        "form.auth.basic": "HTTP Basic",
        "form.auth.query": "Abfrageparameter",
        "form.authQueryName": "Parametername",
        "form.authBasicCredential": "Zugangsdaten (username:password)",
        "form.operationOutput": "Antwortformat für {operation}",
        "form.outputPreset.inherit": "Vom Anbieter übernehmen",
        "form.outputPreset.protocol": "Protokollstandard ({format})",
        "form.outputPreset.customJson": "Eigenes JSON",
        "form.outputPreset.jsonExample": "Das Beispiel verwendet OpenAI Images. Passe path und as an das Bildfeld und seinen Typ in der API-Antwort an.",
        "form.outputPreset.required": "Wähle ein Antwortformat für {operation}.",
        "form.outputPreset.invalidJson": "Geben Sie für die Antwort von {operation} ein gültiges JSON-Objekt oder ein nicht leeres Array ein.",
        "form.outputPreset.openai": "OpenAI Images (data[0])",
        "form.outputPreset.dashscope-wanx-multimodal": "DashScope Wan (multimodal)",
        "form.outputPreset.binary": "Binärbild",
        "form.outputPreset.image-url": "Bild-URL",
        "form.outputPreset.image-base64": "Base64-Bild",
        "form.outputPreset.task-location": "Asynchroner Auftrag (Location)",
        "form.outputPreset.task-json": "Asynchroner Auftrag (JSON-ID)",
        "form.outputPreset.customLegacy": "Benutzerdefiniert (aus alter Konfiguration)",
        "form.outputPreset.customLegacyHint": "Dieser Wert wurde früher von Hand geschrieben und bleibt unverändert. Wählen Sie oben eine Vorlage, um ihn zu überschreiben.",
        "form.saving": "Wird gespeichert…",
        "serverError.provider.invalidAuth": "Prüfen Sie die Authentifizierungsmethode und ihre Felder.",
        "serverError.provider.invalidOperations": "Prüfen Sie die Konfiguration der Vorgänge. {message}",
        "form.authHint": "Welcher Header den Schlüssel trägt: Die meisten Dienste nutzen Authorization: Bearer, Azure-ähnliche api-key; Benutzerdefiniert akzeptiert jeden Header-Namen und jedes Präfix.",
        "form.authHeader": "Header-Name",
        "form.authPrefix": "Präfix",
        "form.route.generate": "Text zu Bild",
        "form.route.edit": "Bild zu Bild",
        "form.route.models": "Modelle laden",
        "form.routeUnsupported": "Nicht unterstützt",
        "form.customProtocol": "Benutzerdefiniert",
        "form.hostModel": "Host-Modell",
        "form.hostModelHint": "Die Responses-API benötigt ein Hauptmodell, das das Bildwerkzeug aufrufen kann.",
        "form.apiKey": "API-Schlüssel",
        "form.keyLocalOptional": "Optional für lokale Dienste ohne Authentifizierung",
        "form.keyEnter": "API-Schlüssel eingeben",
        "form.keyEnvSaved": "Gespeicherter Schlüssel aus der Umgebung wird verwendet",
        "form.keySaved": "Leer lassen, um die gespeicherten Anmeldedaten zu verwenden",
        "form.modelDirectory": "Modellkatalog",
        "form.modelDirectoryCustom": "Benutzerdefinierter Modellkatalog",
        "form.modelDirectoryDefault": "Standardmodelle des Adapters werden verwendet",
        "form.fetchNeedsBaseUrl": "Zuerst die API-URL eingeben",
        "form.fetching": "Wird abgerufen…",
        "form.fetchPresetModels": "Voreingestellte Modelle abrufen",
        "form.choosePresetModels": "Voreingestellte Modelle auswählen",
        "form.fetchModels": "Verfügbare Modelle abrufen",
        "form.modelId": "Modell-ID",
        "form.reorderModel": "Modell neu anordnen",
        "form.reorderModelHelp": "Ziehen Sie, um die Reihenfolge neu anzuordnen, oder verwenden Sie die Aufwärts- und Abwärtspfeiltasten.",
        "form.deleteModel": "Modell entfernen",
        "form.modelOptions": "Modelloptionen",
        "form.modelOptionsUnsupported": "Eigene Workflows gibt es nur bei der ComfyUI-Bereitstellung",
        "form.modelWorkflow": "Eigener Workflow (ComfyUI-API-Format)",
        "form.modelWorkflowPlaceholder": "In ComfyUI „Exportieren (API)“ nutzen und das JSON hier einfügen · Leer lassen, um den eingebauten Workflow passend zum Modelltyp zu nutzen.",
        "form.modelOptionsDone": "Fertig",
        "form.modelWorkflowSample": "Beispiel einfügen",
        "form.modelEmpty": "Die Modellauswahl bleibt leer. Fügen Sie zuerst mindestens eine Modell-ID zum Katalog hinzu.",
        "form.addModel": "Modell hinzufügen",
        "form.advanced": "Erweiterte Einstellungen",
        "form.addMode": "Hinzufügen über",
        "form.modeCatalog": "Modellanbieter",
        "form.modeCustom": "Benutzerdefinierte API",
        "form.modeLocal": "Lokales Modell",
        "form.modeCatalogHint": "Wählen Sie eine offizielle oder große Plattform aus der integrierten Liste (OpenAI, Volcengine Ark, Alibaba Cloud Bailian und weitere) und geben Sie den API-Schlüssel ein.",
        "form.modeCustomHint": "Verbinden Sie eine externe oder lokale Bild-API und konfigurieren Sie Endpunkte, Authentifizierung, Parameter und Antwortformate.",
        "form.modeLocalHint": "Verbinden Sie einen Bilddienst auf diesem Rechner oder im lokalen Netzwerk. Lokale Dienste ohne Authentifizierung können den API-Schlüssel leer lassen.",
        "form.provider": "Anbieter",
        "form.providerWebsite": "Anbieterseite",
        "form.providerDocs": "Installationsanleitung",
        "form.localDeployer": "Lokale Bereitstellung",
        "form.emptyPresets": "Keine Anbietervoreinstellungen verfügbar.",
        "form.localPresetsMissing": "Der Host hat die Liste lokaler Bereitstellungen nicht bereitgestellt. Laden Sie die Seite neu und versuchen Sie es erneut.",
        "form.providerUnrecognized": "Keine Anbieter-Voreinstellung erkannt: Prüfen Sie das API-Protokoll oder wählen Sie unter „Modellanbieter“ für eine Konfiguration ohne Einrichtung.",
        "form.save": "Speichern",
        "form.cancel": "Abbrechen",
        "picker.title": "Modelle auswählen",
        "picker.close": "Schließen",
        "picker.description": "Dies sind die vom Anbieter verfügbaren Modelle. Angehakte Modelle bilden die Liste.",
        "picker.search": "Modelle suchen",
        "picker.selectAll": "Alle auswählen",
        "picker.deselectAll": "Auswahl aufheben",
        "picker.showAll": "Alle Modelle anzeigen",
        "picker.filtered": "Als wahrscheinlich nicht bildgenerierend gefiltert: {count}",
        "picker.noMatches": "Keine passenden Modelle",
        "picker.adopt": "Liste aktualisieren",
        "picker.keepOne": "Mindestens ein Modell muss angehakt bleiben.",
        "seat.noMatches": "Keine passenden Modelle",
        "seat.empty": "Noch keine Modelle. Fügen Sie eines unter Einstellungen → Bildmodelle hinzu.",
        "seat.auto": "Automatisch",
        "seat.fallback": "Bildmodell",
        "seat.menuModel": "Modell",
        "seat.chooseModel": "Modell wechseln",
        "seat.menuQuality": "Qualität",
        "seat.menuSize": "Größe",
        "seat.promptSettings": "Prompt-Einstellungen",
        "seat.menuPromptPresets": "Prompt-Vorlagen",
        "seat.aiOptimize": "KI-Optimierung",
        "seat.promptOptimizationHelp": "Die KI optimiert den Prompt für das aktuelle Modell. Bei Vorlagen wird nur der Text für {slot} optimiert. Ohne Platzhalter ist die Optimierung vorübergehend deaktiviert.",
        "seat.editPromptPresets": "Prompt-Vorlagen bearbeiten",
        "seat.addPromptPreset": "Vorlage hinzufügen",
        "seat.presetName": "Vorlagenname",
        "seat.presetPlaceholderHelp": "Mit {slot} markieren Sie die Stelle für den Modelltext. Ohne Platzhalter wird die Vorlage unverändert verwendet.",
        "seat.presetContent": "Vorlageninhalt",
        "seat.promptOptimizationUsage": "Verbraucht mehr Kontingent",
        "seat.notSelected": "Nicht ausgewählt",
        "seat.on": "Ein",
        "seat.off": "Aus",
        "seat.sizeAutoValue": "Auto",
        "seat.sizeAutoHint": "Größe dem Modell überlassen",
        "seat.sizeAutoAria": "Automatische Größe",
        "seat.width": "Breite",
        "seat.height": "Höhe",
        "seat.searchAria": "Bildmodelle suchen",
        "seat.searchPlaceholder": "Modelle suchen",
        "seat.clearSearch": "Suche löschen",
        "seat.menuAria": "Bildmodelle",
        "seat.choose": "Bildmodell auswählen",
        "seat.triggerAria": "Bildmodell: {model}",
        "seat.triggerAriaQuality": "Bildmodell: {model}, Qualität {quality}",
        "seat.settingsAria": "Bildeinstellungen",
        "seat.settings": "Einstellungen",
        "seat.moreSettings": "Weitere Einstellungen",
        "seat.outputLimit": "Ausgabeanzahl begrenzen",
        "seat.outputLimitHelp": "Begrenzt die Ausgaben auf die gewünschte Anzahl. Bei einem bestätigten Fehler kann das Modell die Eingaben anpassen und es pro Ausgabe bis zu 3 Mal erneut versuchen.",
        "seat.generationProtection": "Generierungsergebnisse schützen",
        "seat.generationProtectionHelp": "Versucht nach einem Abbruch Bilder aus dem Cache wiederherzustellen. Dies kann fehlschlagen. Unangemessene Inhalte können zur Sperrung Ihres DeepSeek-Kontos führen.",
        "seat.proactiveRead": "Proaktives Lesen",
        "seat.proactiveReadHelp": "Erlaubt dem Modell, deine Uploads bei Bedarf zu lesen.",
        "seat.qualityUnsupported": "Dieses Modell bietet keine Qualitätsstufen",
        "seat.qualityWarning": "Verbraucht das Kontingent schneller",
        "seat.levelsCount": "{count} Stufen",
        "seat.sizeTitle": "Größeneinstellungen",
        "seat.back": "Zurück",
        "seat.modelAutoHint": "Das Modell wählen lassen",
        "errors.loadConfig": "Bildeinstellungen konnten nicht geladen werden: HTTP {status}",
        "errors.loadConfigDetail": "Bildeinstellungen konnten nicht geladen werden: {message}",
        "errors.saveConfig": "Bildeinstellungen konnten nicht gespeichert werden: HTTP {status}",
        "errors.saveConfigDetail": "Bildeinstellungen konnten nicht gespeichert werden: {message}",
        "errors.saveFailed": "Bildeinstellungen konnten nicht gespeichert werden",
        "errors.fetchModels": "Modellliste konnte nicht abgerufen werden: HTTP {status}",
        "errors.fetchModelsDetail": "Modellliste konnte nicht abgerufen werden: {message}",
        "errors.noModels": "Der Dienst hat keine Modelle zurückgegeben. Geben Sie eine Modell-ID manuell ein.",
        "errors.localUnreachable": "Der lokale Dienst des Plugins ist nicht erreichbar. Prüfen Sie, ob der DSH-Host läuft.",
        "errors.localTimeout": "Der lokale Dienst hat nicht rechtzeitig geantwortet. Versuchen Sie es erneut.",
        "serverError.network.format": "Netzwerkanfrage an {host} fehlgeschlagen: {cause} ({via}). {hint}",
        "serverError.network.viaDirect": "direkt",
        "serverError.network.viaIndirect": "über die Systemnetzwerkkonfiguration",
        "serverError.network.hint.timeout": "TCP-Verbindungs-Timeout.",
        "serverError.network.hint.dns": "DNS-Auflösung fehlgeschlagen. Prüfen Sie die Domain oder Ihr DNS.",
        "serverError.network.hint.connection": "Verbindung abgelehnt oder zurückgesetzt. Der Port ist möglicherweise geschlossen oder der Dienst hat die Verbindung getrennt.",
        "serverError.network.hint.tls": "Die TLS-Zertifikatsprüfung ist fehlgeschlagen. Das Zertifikat ist möglicherweise abgelaufen oder selbstsigniert.",
        "serverError.network.timeout": "Zeitüberschreitung bei der Anfrage an {host}.",
        "serverError.network.routeInvalid": "Die Netzwerkverbindungskonfiguration ist ungültig. Prüfen Sie die Netzwerkeinstellungen des Hosts oder Systems.",
        "serverError.upstream.http": "Der Bilddienst hat HTTP {status} zurückgegeben: {detail}",
        "serverError.upstream.httpNoDetail": "Der Bilddienst hat HTTP {status} zurückgegeben.",
        "serverError.upstream.invalidJson": "Der Bilddienst hat eine Antwort zurückgegeben, die kein JSON ist.",
        "serverError.upstream.invalidResponse": "In der {service}-Antwort fehlt {field}.",
        "serverError.upstream.tooLarge": "Die Antwort des Bilddienstes überschreitet das Größenlimit.",
        "serverError.provider.notFound": "Der ausgewählte Bildanbieter wurde nicht gefunden.",
        "serverError.provider.missingBaseUrl": "Geben Sie zuerst die API-URL ein.",
        "serverError.provider.missingKey": "Der Bildanbieter „{provider}“ hat keinen API-Schlüssel.",
        "serverError.provider.missingKeyWithRef": "Der Bildanbieter „{provider}“ hat keinen API-Schlüssel (Anmeldedaten {ref}).",
        "serverError.provider.invalidProbe": "Dieser Prüfpfad gehört nicht zum Erkennungsplan dieser Adresse.",
        "serverError.models.unsupported": "Dieser Anbieter stellt keine Modellliste bereit.",
        "serverError.models.notFound": "Diese Adresse hat keinen Modelllisten-Endpunkt (HTTP 404). Geben Sie die Modell-ID manuell ein.",
        "serverError.adapter.unknownProtocol": "Nicht unterstütztes Bildprotokoll: {protocol}. Verfügbar: {available}.",
        "serverError.adapter.notFound": "Bildadapter nicht gefunden: {adapter}. Verfügbar: {available}.",
        "serverError.adapter.noProtocol": "Für den Anbieter {provider} ist noch kein API-Protokoll gewählt: eines unter Einstellungen → Bildmodelle wählen oder „Protokoll erkennen“ nutzen.",
        "serverError.config.credentialsUnavailable": "Der Anmeldedatendienst ist nicht verfügbar; der API-Schlüssel kann nicht sicher gespeichert werden.",
        "serverError.config.credentialSaveFailed": "Der API-Schlüssel konnte nicht gespeichert werden: {message}",
        "serverError.config.legacyKeyMigrationFailed": "Der alte API-Schlüssel konnte nicht migriert werden: {message}",
        "serverError.config.writeFailed": "Bildeinstellungen konnten nicht gespeichert werden: {message}",
        "serverError.request.methodNotAllowed": "Diese Anforderungsmethode ist nicht zulässig.",
        "serverError.request.bodyTooLarge": "Der Anfragetext ist zu groß.",
        "serverError.request.invalidJson": "Der Anfragetext ist kein gültiges JSON.",
        "quality.off": "Aus",
        "quality.low": "Niedrig",
        "quality.medium": "Mittel",
        "quality.high": "Hoch",
        "quality.xhigh": "Sehr hoch",
        "quality.max": "Maximal",
        "quality.auto": "Automatisch",
        "quality.standard": "Standard",
        "quality.hd": "HD",
        "quality.default": "Standard",
        "quality.quality": "Hohe Qualität",
        "quality.turbo": "Turbo",
        "update.available": "Update verfügbar",
        "update.title": "Update verfügbar",
        "update.version": "{from} → {to}",
        "update.cancel": "Abbrechen",
        "update.apply": "Aktualisieren",
        "update.close": "Schließen",
        "update.starting": "dsh-mo-image wird aktualisiert…",
        "update.doneRestart": "Update installiert – DSH neu starten, um es anzuwenden",
        "update.done": "Auf {version} aktualisiert",
        "update.failed": "Das Update wurde nicht abgeschlossen – bitte erneut versuchen",
        "update.failedRestored": "Das Update ist fehlgeschlagen – die vorherige Version wurde wiederhergestellt",
        "update.failedBroken": "Das Update ist fehlgeschlagen und die vorherige Version wurde nicht wiederhergestellt – installieren Sie das Plugin über die Plugin-Verwaltung neu",
        "update.unsupported": "Diese Umgebung kann sich nicht selbst aktualisieren; führen Sie {command} aus",
        "update.localDev": "Lokale Entwicklungsinstallation – bitte selbst git pull ausführen",
        "update.command": "dsh plugin --profile web add dsh-mo-image@{tag} --registry=https://registry.npmmirror.com",
        "update.viewRelease": "Auf npm ansehen",
        "update.noNotes": "Diese Version hat keine Hinweise.",
        "form.modelMappingParse": "Workflow analysieren",
        "form.modelMappingParsing": "Analysiere…",
        "form.modelMappingFailed": "Analyse fehlgeschlagen",
        "form.modelMappingFormatApi": "API-Format",
        "form.modelMappingFormatUi": "UI-Format",
        "form.modelMappingSampler": "Sampler",
        "form.modelMappingAmbiguousImage": "Mehrere Bildeingänge gefunden. Verwende {{image}} für eine Referenz oder nummeriere sie mit {{image_1}}, {{image_2}} usw.",
        "form.modelAutoInjectHint": "Prompts werden automatisch eingefügt. Größe und verfügbare Qualitätsstufen lassen sich in der Modellauswahl einstellen.",
        "param.steps": "Schritte",
        "param.cfg": "Prompt-Stärke",
        "param.sampler_name": "Sampler",
        "param.scheduler": "Scheduler",
        "param.denoise": "Neuzeichnen",
        "param.batch_size": "Stapelgröße",
        "param.guidance": "Führungsstärke",
        "param.cfg.desc": "Wie stark der Prompt das Bild bestimmt; zu hoch wirkt starr, zu niedrig schweift ab",
        "param.sampler_name.desc": "Sampling-Algorithmus, der Konvergenz und Textur bestimmt",
        "param.scheduler.desc": "Rauschplan; legt mit dem Sampler den Entrauschungsrhythmus fest",
        "param.denoise.desc": "Wie viel vom Ausgangsbild erhalten bleibt; 1 zeichnet komplett neu",
        "param.batch_size.desc": "Bilder pro Lauf; größere Werte brauchen mehr VRAM",
        "param.guidance.desc": "Führungsskala für distillierte Modelle, meist nahe 1",
        "param.steps.desc": "Sampling-Schritte; mehr Schritte = mehr Detail und längere Laufzeit",
        "param.seed.desc": "Zufalls-Seed; gleicher Seed und gleiche Einstellungen ergeben dasselbe Bild",
        "seat.sizeAspect": "Seitenverhältnis",
        "seat.sizeTier": "Stufe",
        "seat.sizePreset": "Voreinstellung",
        "seat.sizeCustom": "Benutzerdefiniert",
        "seat.sizeStrict": "Strikt",
        "seat.sizeStrictHint": "Die Ausgabegröße wird erzwungen; ohne Größe im Request wirkungslos",
        "seat.sizePromptHint": "Dieses Modell nimmt keine Größe an; sie wird in den Prompt geschrieben",
        "seat.sizeHint.ratioOnly": "Die Auflösung folgt dem Seitenverhältnis",
        "seat.sizeHint.fixedPixels": "Die Auflösung ist fest: core 1.5MP, sd3/ultra 1MP",
        "seat.sizeHint.noSizeField": "Dieses Modell nimmt keine Größe an",
        "seat.sizeHint.modelDecides": "Ohne Größe wählt das Modell",
        "form.sizeParamsHint": "Wie dieses Modell seine Größe erhält, entscheidet der Adapter; hier überschreibbar, leer lassen für den Standard.",
        "form.sizeMode": "Kodierung",
        "form.sizeModeDefault": "Standard folgen",
        "form.sizeModeWhString": "size = BxH",
        "form.sizeModeWhFields": "Felder width + height",
        "form.sizeModeAspect": "Seitenverhältnis",
        "form.sizeModeTier": "Stufenname",
        "form.sizeModePrompt": "An den Prompt anhängen",
        "form.sizeField": "Parametername",
        "form.sizeFieldHint": "Leer lassen für den Standard; Pfade wie a.b.c werden unterstützt.",
        "form.sizeSeparator": "Trennzeichen",
        "form.sizeSeparatorCustom": "Benutzerdefiniert",
        "form.sizeSecond": "Zweites Feld",
        "form.sizeSecondHint": "Optional: Verhältnis oder Stufe in ein weiteres Feld schreiben; leer lassen zum Auslassen.",
        "form.sizeFieldWidth": "Parametername: Breite",
        "form.sizeFieldHeight": "Parametername: Höhe",
        "form.sizeFieldAspect": "Parametername: Verhältnis",
        "form.sizeFieldResolution": "Parametername: Auflösung",
        "seat.sizeAutoHelp": "Aktiviert wählt das Modell die Größe passend zur Anfrage.",
        "seat.sizeStrictHelp": "Erzwingt die eingestellte Größe (das Original bleibt erhalten).",
        "form.paramSize": "Größe",
        "form.paramQuality": "Qualität",
        "form.paramPrompt": "Prompt",
        "form.paramNegative": "Negativ-Prompt",
        "form.paramModel": "Modell",
        "form.paramN": "Anzahl",
        "form.paramImage": "Referenzbild",
        "form.paramLock": "Diesen Schlüssel sperren",
        "form.lockOn": "Gesperrt: Sammelkonfiguration überspringt sie",
        "form.lockOff": "Entsperrt: Sammelkonfiguration überschreibt sie",
        "form.inputSettings": "Eingabeeinstellungen",
        "form.outputSettings": "Ausgabeeinstellungen",
        "form.paramsCommon": "Allgemein",
        "form.paramName": "Parametername",
        "form.paramType": "Typ",
        "form.paramDefault": "Standardwert",
        "form.paramDescription": "Beschreibung",
        "form.paramExpose": "Bereitstellen",
        "form.paramOptions": "Optionen",
        "form.paramNameHint": "Feldname im Anfrage-Body; die Prompt-Zeile lässt sich nur umbenennen",
        "form.paramDescriptionHint": "Wird dem Chat-Modell angezeigt",
        "form.paramExposeHint": "Nur freigegebene Zeilen lassen sich über params ändern",
        "form.paramOptionLabel": "Optionsname",
        "form.paramOptionValue": "Wert",
        "form.paramOptionDefault": "Standard",
        "form.paramAddOption": "Option hinzufügen",
        "form.paramRemoveOption": "Diese Option entfernen",
        "form.paramActions": "Aktionen",
        "form.paramRowLockHint": "Gesperrt: Sammelkonfiguration ändert sie nicht",
        "form.paramAdd": "Parameter hinzufügen",
        "form.paramRemove": "Parameter entfernen",
        "form.paramConfirmRemove": "Löschen?",
        "form.paramDescPrompt": "Bild-Prompt",
        "form.paramDescNegative": "Was vermieden werden soll",
        "form.paramDescModel": "Im Request gesendeter Modellname",
        "form.paramDescN": "Bilder pro Anfrage",
        "form.paramNameHintWorkflow": "Der Name eines Workflow-Parameters ist nur der Schlüssel für das Chat-Modell",
        "form.paramNameRequired": "Der Parametername darf nicht leer sein; ohne ihn enthält die Anfrage keinen Modellnamen und dieses Modell kann nicht gesendet werden",
        "form.paramWorkflowTableHint": "Gib einen Workflow-Parameter frei damit das Chatmodell ihn anpassen kann.",
        "form.paramsEmptyWorkflow": "Noch keine Parameter analysiert. Fügen Sie zuerst einen Workflow ein und klicken Sie dann auf „Workflow analysieren“.",
        "form.paramsEmpty": "Dieses Modell hat noch keine einstellbaren Parameter. Klicken Sie auf „Parameter hinzufügen“, um einen anzulegen.",
        "form.a1111ParamRowsHint": "Standardwerte werden mitgesendet; ein geleerter Wert folgt der WebUI-Einstellung",
        "form.qualitySupported": "Unterstützt Qualität",
        "form.qualityField": "Parametername",
        "form.qualityOptionLabel": "Stufenname",
        "form.qualityOptionValue": "Wert",
        "form.qualityOptionDefault": "Standard",
        "form.qualityAddOption": "Stufe hinzufügen",
        "form.qualityRemoveOption": "Diese Stufe entfernen",
        "form.imageAs": "Kodierung",
        "form.imageField": "Feldname",
        "form.imageSupported": "Unterstützt Referenzbild",
        "form.imageMode": "Mehrere Bilder",
        "form.imageModeSingle": "Einzeln",
        "form.imageModeArray": "Array",
        "form.imageModeNumbered": "Nummeriert",
        "form.imageModeHint": "Einzeln nutzt ein Feld; Array legt alle Bilder hinein; nummeriert expandiert zu name / name_2 / name_3 …",
        "form.detectNeedsModels": "Zuerst ein Modell hinzufügen",
        "form.bulkConfigureAll": "Alle Modelle konfigurieren",
        "form.bulkConfiguring": "Wird konfiguriert…",
        "form.configureOne": "Konfigurieren",
        "form.lockAll": "Alle sperren",
        "form.unlockAll": "Alle entsperren",
        "form.bulkConfigDone": "{count} Modell(e) konfiguriert; {unmatched} ohne eigene Regel nutzen die Protokollvorgaben (nicht geschrieben, nicht gesperrt)",
        "form.bulkConfigNone": "Keine eigene Regel für diese Modelle: Es gelten die Protokollvorgaben, nichts wird geschrieben oder gesperrt",
        "form.bulkConfigSkipped": "Alle Schlüssel sind gesperrt — die Konfiguration hat nichts geschrieben",
        "errors.detectRule": "Regelerkennung fehlgeschlagen",
        "form.protocolMore": "Weitere Protokolle…",
        "form.detectProtocol": "Protokoll erkennen",
        "form.detectProtocolBusy": "Wird erkannt…",
        "form.detectProtocolTrying": "Versuche {path}…",
        "form.detectProtocolLastTried": "; zuletzt versucht: {path}",
        "form.detectProtocolMatched": "Erkannt: {protocol}",
        "form.detectProtocolCompatible": "Endpoint erreichbar: {protocol}",
        "form.detectProtocolCustom": "Protokoll nicht erkannt – auf Benutzerdefiniert umgestellt, URLs vorausgefüllt",
        "form.detectProtocolProbe": "Erkannt: {protocol} ({probe} lieferte {shape})",
        "form.detectProtocolVerified": "Die URL passt zur Vorlage {protocol}",
        "form.detectProtocolVerifiedProbe": "Modellliste erreichbar ({probe} lieferte {shape})",
        "form.detectProtocolMismatch": "Diese Adresse sieht nicht nach {protocol} aus – Auswahl unverändert",
        "form.detectProtocolMismatchSuggested": "Diese Adresse sieht nicht nach {protocol} aus, sondern nach {suggested}. Auswahl unverändert.",
        "form.detectProtocolNoKey": "Kein nutzbarer API-Schlüssel (fehlt oder konnte nicht aufgelöst werden) – {probe} kann sich nicht authentifizieren",
        "form.detectProtocolAuthFailed": "Authentifizierung fehlgeschlagen ({probe} lieferte {status}): Schlüssel ungültig, fehlt oder ohne Berechtigung",
        "form.detectProtocolNoEndpoint": "Diese Adresse hat keinen solchen Endpunkt ({probe} lieferte {status})",
        "form.detectProtocolUnreachable": "Keine Verbindung zu {url}. Stellen Sie sicher, dass der Dienst läuft, und versuchen Sie es erneut.",
        "form.detectProtocolTimeout": "Zeitüberschreitung beim Verbinden mit {url}. Prüfen Sie Netzwerk oder Proxy und versuchen Sie es erneut.",
        "form.detectProtocolHttpError": "Server lieferte {status} ({probe})",
        "form.detectProtocolIssueSuffix": "; {issue}",
        "form.detectProtocolSwitchedToCustom": "; auf Benutzerdefiniert umgestellt, URLs vorausgefüllt",
        "form.probeShape.openai-data": "eine data-Liste",
        "form.probeShape.gemini-models": "eine models-Liste",
        "form.probeShape.array": "ein Array",
        "form.probeShape.object": "ein JSON-Objekt",
        "errors.detectProtocol": "Protokollerkennung fehlgeschlagen",
        "protocolGroup.general": "Allgemein",
        "protocolGroup.gateway": "Gateways",
        "protocolGroup.native": "Anbieter-APIs",
        "protocolGroup.local": "Lokal",
        "protocolGroup.async": "Asynchron",
        "protocol.openai-images": "OpenAI Images",
        "protocol.openai-responses": "OpenAI Responses",
        "protocol.openai-chat": "OpenAI Chat Completions",
        "protocol.openrouter-images": "OpenRouter Images",
        "protocol.google-gemini": "Google Gemini",
        "protocol.recraft": "Recraft",
        "protocol.ideogram": "Ideogram",
        "protocol.stability": "Stability AI",
        "protocol.dashscope-qwen-image": "Alibaba Qwen-Image",
        "protocol.dashscope-wanx": "Alibaba Wanx",
        "protocol.tokenhub-hy-image": "TokenHub Hy-Image",
        "protocol.a1111": "AUTOMATIC1111",
        "protocol.comfyui": "ComfyUI",
        "protocol.swarmui": "SwarmUI",
        "protocol.bfl": "Black Forest Labs",
        "protocol.fal": "fal.ai",
        "protocol.replicate": "Replicate",
        "protocol.modelscope": "ModelScope",
      },
      "ru": {
        "form.outputPreset.detect": "Автоопределение",
        "form.outputPreset.detectHint": "После первой успешной генерации сохраняется подходящий шаблон или поля. Дополнительная генерация не нужна. При сомнении автоопределение остаётся включённым.",
        "form.transport": "Кодировка запроса",
        "form.fileUpload": "Загрузка файла",
        "form.mask.unavailable": "Включите изображения-образцы и редактирование.",
        "viewer.actions": "Действия с изображением",
        "viewer.image": "Созданное изображение",
        "viewer.copy": "Копировать изображение",
        "viewer.download": "Скачать изображение",
        "viewer.quote": "Добавить в чат",
        "viewer.inpaint": "Правка по маске",
        "viewer.outpaint": "Расширение изображения",
        "viewer.layout": "Композиция по областям",
        "viewer.layoutAdd": "Добавить область",
        "viewer.layoutArea": "Области",
        "viewer.layoutDraw": "Потяните, чтобы нарисовать рамку",
        "viewer.layoutHelp": "В каждой области можно задать описание, одно изображение или оба варианта.",
        "viewer.layoutBackground": "Фон (необязательно)",
        "viewer.layoutScene": "Сцена и стиль (необязательно)",
        "viewer.layoutRef": "Образец области (необязательно)",
        "viewer.layoutText": "Что изобразить в этой области?",
        "viewer.layoutUsage": "Изображения {used} / {limit}",
        "viewer.layoutHint": "Рисуйте, перемещайте и меняйте размер рамок. Фон учитывается в общем числе изображений.",
        "viewer.layoutRequired": "Добавьте текст или картинку в каждую область.",
        "viewer.layoutFull": "Достигнут лимит изображений. Можно добавлять рамки и описания.",
        "viewer.layoutLong": "Запрос слишком длинный. Сократите описания.",
        "viewer.layoutSize": "Уменьшите размер или количество изображений.",
        "viewer.layoutFixed": "Отключите фиксированный шаблон или выберите шаблон с {prompt}.",
        "viewer.camera": "Ракурсы",
        "viewer.cameraHint": "Тяните изображение правой кнопкой. A/D меняют угол, W/S меняют расстояние.",
        "viewer.cameraDiagram": "Предпросмотр ракурса",
        "viewer.cameraPosition": "Азимут {yaw}° · Наклон {pitch}° · Дист. {distance}×",
        "viewer.cameraExtra": "Дополнения (необязательно)",
        "viewer.cameraFixed": "Фиксированный запрос не позволяет добавить ракурс. Отключите шаблон или выберите редактируемый.",
        "viewer.front": "Спереди",
        "viewer.frontLeft": "Спереди слева",
        "viewer.frontRight": "Спереди справа",
        "viewer.backRight": "Сзади справа",
        "viewer.backLeft": "Сзади слева",
        "viewer.leftSide": "Слева",
        "viewer.rightSide": "Справа",
        "viewer.back": "Сзади",
        "viewer.high": "Сверху",
        "viewer.low": "Снизу",
        "viewer.copied": "Изображение скопировано",
        "viewer.quoted": "Добавлено в черновик",
        "viewer.failed": "Проверьте изображение и настройки модели.",
        "viewer.open": "Открыть редактор · {mode}",
        "viewer.file": "Выбрать оригинал",
        "viewer.prompt": "Опишите желаемый результат",
        "viewer.brush": "Кисть",
        "viewer.erase": "Ластик",
        "viewer.undo": "Отменить",
        "viewer.top": "Сверху",
        "viewer.right": "Справа",
        "viewer.bottom": "Снизу",
        "viewer.left": "Слева",
        "viewer.rect": "Прямоугольник",
        "viewer.move": "Переместить",
        "viewer.redo": "Повторить",
        "viewer.expandHint": "Перетащите рамку или укажите отступы в пикселях. Синие области будут заполнены.",
        "viewer.paintHint": "Закрасьте или выделите прямоугольник. Каждый штрих можно переместить.",
        "viewer.submit": "Создать",
        "viewer.busy": "Создание…",
        "viewer.pending": "Уже отправлено. Проверьте результат.",
        "viewer.changed": "Настройки изменились. Откройте редактор заново.",
        "viewer.size": "Уменьшите изображение или поля.",
        "viewer.empty": "Выделите часть изображения.",
        "viewer.source": "Выберите исходное изображение ещё раз.",
        "viewer.moveHint": "Перетащите выделение. Изменяйте размер рамки за маркеры.",
        "viewer.eraseHint": "Ластик стирает только мазки. Прямоугольники сохраняются.",
        "canvas.support": "Включить",
        "canvas.images": "Макс. изображений",
        "setup.title": "ИИ-помощник по настройке",
        "setup.help": "ИИ-помощник поможет новичкам быстро настроить модель. При этом расходуется квота модели чата.",
        "setup.provider": "Название или сайт поставщика",
        "setup.example": "Например, MiniMax или https://platform.minimax.io",
        "setup.hint": "После подтверждения название или общедоступная ссылка будут отправлены в новый чат. Не вводите API-ключ.",
        "setup.confirm": "Подтвердить",
        "setup.opening": "Открываем новый чат…",
        "setup.failed": "Не удалось запустить помощника. Обновите страницу и повторите попытку.",
        "setup.retrySend": "Сообщение не отправлено. Нажмите «Отправить» в новом чате.",
        "setup.prompt": "Пошагово объясни, как добавить {provider} в разделе «{section}». Скажи, куда нажать и что ввести. Не переходи по страницам за меня, не читай и не меняй мои настройки.",
        "form.mask.name": "Имя параметра",
        "form.mask.as": "Кодировка маски",
        "form.mask.format": "Область правки",
        "form.mask.alpha": "Прозрачная (альфа)",
        "form.mask.white": "Белая область",
        "form.mask.black": "Чёрная область",
        "form.specialInputs": "Специальные входные данные и возможности",
        "form.outputPreset.relay-images": "Изображение шлюза (JSON / чат / SSE)",
        "form.outputPreset.task-images": "Задача изображения (/v1/images/tasks)",
        "form.outputPreset.task-kie": "Задача изображения (recordInfo / resultJson)",
        "form.mask.help": "Нужен API редактирования. В ComfyUI укажите оригинал и второй вход Mask.",
        "form.mask.url": "URL HTTP(S)",
        "form.mask.base64": "Base64 (без префикса)",
        "form.mask.dataUrl": "Data URL (с MIME-типом)",
        "media.retryImage": "Повторная проверка изображения",
        "nav": "Модели изображений",
        "section.title": "Модели изображений",
        "section.intro": "Добавьте облачный ключ API или подключите службу изображений на этом компьютере или в локальной сети.",
        "section.unnamedProvider": "Поставщик без названия",
        "section.loading": "Загрузка моделей…",
        "tag.local": "Локальный",
        "tag.custom": "Пользовательский",
        "status.ready": "Готово",
        "status.missingLocal": "Не указан URL API или модель",
        "status.missingCloud": "Не указан URL API, ключ или модель",
        "status.missingConfig": "Не настроено",
        "action.edit": "Изменить",
        "action.delete": "Удалить",
        "action.retry": "Повторить",
        "action.addProvider": "Добавить поставщика",
        "delete.title": "Удалить {name}?",
        "delete.description": "Удаление {name} уберёт провайдера и модели из конфигурации и сотрёт сохранённый ключ API.",
        "delete.confirm": "Удалить {name}",
        "form.displayName": "Отображаемое имя",
        "form.baseUrlRequired": "Укажите адрес API.",
        "form.baseUrl": "URL API",
        "form.protocol": "Протокол API",
        "form.protocolUnset": "Не выбрано",
        "form.protocolRequired": "Протокол API ещё не выбран: выберите один или нажмите «Определить протокол».",
        "form.convertToCustom": "Перейти на свой API",
        "form.convertToCustomHint": "Переключитесь, чтобы изменить протокол, аутентификацию и форматы ответов поставщика по умолчанию. Адрес, шаблоны полей и модели из предустановки сохранятся.",
        "form.convertToCustomConfirm": "Всё равно перейти",
        "form.convertToCustomWarning": "Внимание: переход на свой API необратим — чтобы вернуться к предустановке, добавьте её заново из каталога.",
        "form.convertedHint": "Переключено на свой API — сохраните, чтобы применить",
        "form.protocolRoutes": "Адреса протокола",
        "form.protocolSettings": "Настройки протокола",
        "form.protocolOption.edit": "Эндпоинт «из изображения»",
        "form.protocolOption.edit.edits": "Отдельный /images/edits",
        "form.protocolOption.edit.same": "Тот же /images/generations",
        "form.protocolOption.edit.none": "Без редактирования",
        "form.protocolOption.editHint": "Куда отправляются запросы редактирования: выберите Тот же, если провайдер предоставляет только /images/generations, или Без редактирования, если редактирование не поддерживается.",
        "form.auth": "Аутентификация",
        "form.auth.bearer": "Authorization: Bearer <key>",
        "form.auth.api-key": "api-key: <key>",
        "form.auth.x-key": "x-key: <key>",
        "form.auth.fal-key": "Authorization: Key <key>",
        "form.auth.custom": "Свой заголовок",
        "form.auth.none": "Без аутентификации",
        "form.auth.basic": "HTTP Basic",
        "form.auth.query": "Параметр запроса",
        "form.authQueryName": "Имя параметра",
        "form.authBasicCredential": "Данные входа (username:password)",
        "form.operationOutput": "Формат ответа для {operation}",
        "form.outputPreset.inherit": "Настройка поставщика",
        "form.outputPreset.protocol": "По протоколу ({format})",
        "form.outputPreset.customJson": "Свой JSON",
        "form.outputPreset.jsonExample": "В примере используется OpenAI Images. Укажите в path и as путь и тип поля с изображением в ответе вашего API.",
        "form.outputPreset.required": "Выберите формат ответа для операции «{operation}».",
        "form.outputPreset.invalidJson": "Для ответа {operation} укажите допустимый объект JSON или непустой массив.",
        "form.outputPreset.openai": "OpenAI Images (data[0])",
        "form.outputPreset.dashscope-wanx-multimodal": "DashScope Wan (мультимодальный)",
        "form.outputPreset.binary": "Двоичное изображение",
        "form.outputPreset.image-url": "URL изображения",
        "form.outputPreset.image-base64": "Изображение Base64",
        "form.outputPreset.task-location": "Асинхронная задача (Location)",
        "form.outputPreset.task-json": "Асинхронная задача (ID JSON)",
        "form.outputPreset.customLegacy": "Своё (из старой конфигурации)",
        "form.outputPreset.customLegacyHint": "Это значение было задано вручную раньше и сохраняется как есть. Выберите шаблон выше, чтобы переопределить его.",
        "form.saving": "Сохранение…",
        "serverError.provider.invalidAuth": "Проверьте способ аутентификации и его поля.",
        "serverError.provider.invalidOperations": "Проверьте конфигурацию операций. {message}",
        "form.authHint": "Какой заголовок несёт ключ: большинство сервисов использует Authorization: Bearer, сервисы вроде Azure — api-key; «Свой заголовок» принимает любое имя заголовка и префикс.",
        "form.authHeader": "Имя заголовка",
        "form.authPrefix": "Префикс",
        "form.route.generate": "Из текста",
        "form.route.edit": "Из изображения",
        "form.route.models": "Список моделей",
        "form.routeUnsupported": "Не поддерживается",
        "form.customProtocol": "Свой",
        "form.hostModel": "Ведущая модель",
        "form.hostModelHint": "Responses API требует основную модель, которая может вызывать инструмент изображений.",
        "form.apiKey": "Ключ API",
        "form.keyLocalOptional": "Необязательно для локальных служб без авторизации",
        "form.keyEnter": "Введите ключ API",
        "form.keyEnvSaved": "Используется сохранённый ключ из окружения",
        "form.keySaved": "Оставьте пустым, чтобы использовать сохранённые учётные данные",
        "form.modelDirectory": "Каталог моделей",
        "form.modelDirectoryCustom": "Пользовательский каталог моделей",
        "form.modelDirectoryDefault": "Используются модели адаптера по умолчанию",
        "form.fetchNeedsBaseUrl": "Сначала укажите URL API",
        "form.fetching": "Получение…",
        "form.fetchPresetModels": "Получить модели из предустановки",
        "form.choosePresetModels": "Выбрать модели из предустановки",
        "form.fetchModels": "Получить доступные модели",
        "form.modelId": "ID модели",
        "form.reorderModel": "Изменить порядок модели",
        "form.reorderModelHelp": "Перетащите, чтобы изменить порядок, или используйте клавиши со стрелками вверх и вниз.",
        "form.deleteModel": "Удалить модель",
        "form.modelOptions": "Параметры модели",
        "form.modelOptionsUnsupported": "Свои workflow доступны только при развёртывании ComfyUI",
        "form.modelWorkflow": "Свой workflow (формат API ComfyUI)",
        "form.modelWorkflowPlaceholder": "В ComfyUI выберите «Экспорт (API)» и вставьте JSON сюда · Оставьте пустым, чтобы использовать встроенный workflow по типу модели.",
        "form.modelOptionsDone": "Готово",
        "form.modelWorkflowSample": "Вставить пример",
        "form.modelEmpty": "Выбор моделей будет пустым. Сначала добавьте хотя бы один ID модели в каталог.",
        "form.addModel": "Добавить модель",
        "form.advanced": "Дополнительные настройки",
        "form.addMode": "Способ добавления",
        "form.modeCatalog": "Поставщик моделей",
        "form.modeCustom": "Пользовательский API",
        "form.modeLocal": "Локальная модель",
        "form.modeCatalogHint": "Выберите официальную или крупную платформу из встроенного списка (OpenAI, Volcengine Ark, Alibaba Cloud Bailian и другие) и укажите её ключ API.",
        "form.modeCustomHint": "Подключите сторонний или локальный API генерации изображений и настройте адреса запросов, аутентификацию, параметры и форматы ответов.",
        "form.modeLocalHint": "Подключите службу изображений на этом компьютере или в локальной сети. Для локальных служб без авторизации ключ API можно оставить пустым.",
        "form.provider": "Поставщик",
        "form.providerWebsite": "Сайт поставщика",
        "form.providerDocs": "Руководство по установке",
        "form.localDeployer": "Локальное развёртывание",
        "form.emptyPresets": "Нет предустановок поставщиков.",
        "form.localPresetsMissing": "Хост не передал список локальных развёртываний. Обновите страницу и повторите попытку.",
        "form.providerUnrecognized": "Предустановка провайдера не распознана: проверьте протокол API или выберите в «Поставщик моделей», чтобы настроить без параметров.",
        "form.save": "Сохранить",
        "form.cancel": "Отмена",
        "picker.title": "Выберите модели",
        "picker.close": "Закрыть",
        "picker.description": "Это модели, доступные у поставщика. Отмеченные модели составят список.",
        "picker.search": "Поиск моделей",
        "picker.selectAll": "Выбрать все",
        "picker.deselectAll": "Снять выбор",
        "picker.showAll": "Показать все модели",
        "picker.filtered": "Исключено как вероятно не-изображения: {count}",
        "picker.noMatches": "Подходящих моделей нет",
        "picker.adopt": "Обновить список",
        "picker.keepOne": "Оставьте отмеченной хотя бы одну модель.",
        "seat.noMatches": "Подходящих моделей нет",
        "seat.empty": "Моделей пока нет. Добавьте их в «Настройки → Модели изображений».",
        "seat.auto": "Авто",
        "seat.fallback": "Модель изображений",
        "seat.menuModel": "Модель",
        "seat.chooseModel": "Сменить модель",
        "seat.menuQuality": "Качество",
        "seat.menuSize": "Размер",
        "seat.promptSettings": "Настройки промпта",
        "seat.menuPromptPresets": "Шаблоны промптов",
        "seat.aiOptimize": "ИИ-оптимизация",
        "seat.promptOptimizationHelp": "ИИ адаптирует промпт к текущей модели. В шаблоне оптимизируется только текст для {slot}. Без этого заполнителя оптимизация временно отключается.",
        "seat.editPromptPresets": "Редактировать шаблоны",
        "seat.addPromptPreset": "Добавить шаблон",
        "seat.presetName": "Название шаблона",
        "seat.presetPlaceholderHelp": "Вставьте {slot} в место для текста модели. Без него шаблон используется как есть.",
        "seat.presetContent": "Содержимое шаблона",
        "seat.promptOptimizationUsage": "Расходует больше квоты",
        "seat.notSelected": "Не выбрано",
        "seat.on": "Вкл.",
        "seat.off": "Выкл.",
        "seat.sizeAutoValue": "Авто",
        "seat.sizeAutoHint": "Размер выбирает модель",
        "seat.sizeAutoAria": "Автоматический размер",
        "seat.width": "Ширина",
        "seat.height": "Высота",
        "seat.searchAria": "Поиск моделей изображений",
        "seat.searchPlaceholder": "Поиск моделей",
        "seat.clearSearch": "Очистить поиск",
        "seat.menuAria": "Модели изображений",
        "seat.choose": "Выберите модель изображений",
        "seat.triggerAria": "Модель изображений: {model}",
        "seat.triggerAriaQuality": "Модель изображений: {model}, качество {quality}",
        "seat.settingsAria": "Настройки изображений",
        "seat.settings": "Настройки",
        "seat.moreSettings": "Другие настройки",
        "seat.outputLimit": "Ограничить число результатов",
        "seat.outputLimitHelp": "Ограничивает число результатов по запросу пользователя. При подтверждённой ошибке модель может изменить параметры и повторить попытку до 3 раз для каждого результата.",
        "seat.generationProtection": "Защита результатов генерации",
        "seat.generationProtectionHelp": "При прерывании пытается восстановить изображения из кеша. Успех не гарантирован. Не создавайте неприемлемый контент, иначе ваш аккаунт DeepSeek могут заблокировать.",
        "seat.proactiveRead": "Проактивное чтение",
        "seat.proactiveReadHelp": "Разрешает модели читать ваши загруженные файлы по мере необходимости.",
        "seat.qualityUnsupported": "У этой модели нет уровней качества",
        "seat.qualityWarning": "Быстрее расходует квоту",
        "seat.levelsCount": "{count} уровней",
        "seat.sizeTitle": "Настройки размера",
        "seat.back": "Назад",
        "seat.modelAutoHint": "Пусть модель выберет",
        "errors.loadConfig": "Не удалось загрузить настройки изображений: HTTP {status}",
        "errors.loadConfigDetail": "Не удалось загрузить настройки изображений: {message}",
        "errors.saveConfig": "Не удалось сохранить настройки изображений: HTTP {status}",
        "errors.saveConfigDetail": "Не удалось сохранить настройки изображений: {message}",
        "errors.saveFailed": "Не удалось сохранить настройки изображений",
        "errors.fetchModels": "Не удалось получить список моделей: HTTP {status}",
        "errors.fetchModelsDetail": "Не удалось получить список моделей: {message}",
        "errors.noModels": "Служба не вернула модели. Введите ID модели вручную.",
        "errors.localUnreachable": "Не удалось подключиться к локальной службе плагина. Проверьте, что хост DSH запущен.",
        "errors.localTimeout": "Локальная служба не ответила вовремя. Повторите попытку.",
        "serverError.network.format": "Ошибка сети при запросе к {host}: {cause} ({via}). {hint}",
        "serverError.network.viaDirect": "напрямую",
        "serverError.network.viaIndirect": "через сетевые настройки системы",
        "serverError.network.hint.timeout": "Тайм-аут TCP-соединения.",
        "serverError.network.hint.dns": "Не удалось разрешить DNS. Проверьте домен или DNS.",
        "serverError.network.hint.connection": "Соединение отклонено или сброшено. Порт может быть закрыт, или служба разорвала соединение.",
        "serverError.network.hint.tls": "Не удалось проверить TLS-сертификат. Возможно, он просрочен или самоподписан.",
        "serverError.network.timeout": "Время ожидания запроса к {host} истекло.",
        "serverError.network.routeInvalid": "Конфигурация сетевого подключения недействительна. Проверьте сетевые настройки хоста или системы.",
        "serverError.upstream.http": "Служба изображений вернула HTTP {status}: {detail}",
        "serverError.upstream.httpNoDetail": "Служба изображений вернула HTTP {status}.",
        "serverError.upstream.invalidJson": "Служба изображений вернула ответ, который не является JSON.",
        "serverError.upstream.invalidResponse": "В ответе {service} отсутствует {field}.",
        "serverError.upstream.tooLarge": "Ответ службы изображений превысил ограничение размера.",
        "serverError.provider.notFound": "Выбранный поставщик изображений не найден.",
        "serverError.provider.missingBaseUrl": "Сначала укажите URL API.",
        "serverError.provider.missingKey": "У поставщика изображений «{provider}» нет ключа API.",
        "serverError.provider.missingKeyWithRef": "У поставщика изображений «{provider}» нет ключа API (учётные данные {ref}).",
        "serverError.provider.invalidProbe": "Этот путь проверки не входит в план определения для этого адреса.",
        "serverError.models.unsupported": "Этот поставщик не предоставляет список моделей.",
        "serverError.models.notFound": "У этого адреса нет эндпоинта списка моделей (HTTP 404). Введите ID модели вручную.",
        "serverError.adapter.unknownProtocol": "Неподдерживаемый протокол изображений: {protocol}. Доступны: {available}.",
        "serverError.adapter.notFound": "Адаптер изображений не найден: {adapter}. Доступны: {available}.",
        "serverError.adapter.noProtocol": "У провайдера {provider} не выбран протокол API: выберите его в «Настройки → Модели изображений» или нажмите «Определить протокол».",
        "serverError.config.credentialsUnavailable": "Служба учётных данных недоступна, поэтому ключ API нельзя сохранить безопасно.",
        "serverError.config.credentialSaveFailed": "Не удалось сохранить ключ API: {message}",
        "serverError.config.legacyKeyMigrationFailed": "Не удалось перенести старый ключ API: {message}",
        "serverError.config.writeFailed": "Не удалось сохранить настройки изображений: {message}",
        "serverError.request.methodNotAllowed": "Этот метод запроса не разрешён.",
        "serverError.request.bodyTooLarge": "Тело запроса слишком велико.",
        "serverError.request.invalidJson": "Тело запроса не является допустимым JSON.",
        "quality.off": "Выкл.",
        "quality.low": "Низкое",
        "quality.medium": "Среднее",
        "quality.high": "Высокое",
        "quality.xhigh": "Очень высокое",
        "quality.max": "Максимум",
        "quality.auto": "Авто",
        "quality.standard": "Стандартное",
        "quality.hd": "HD",
        "quality.default": "По умолчанию",
        "quality.quality": "Высокое качество",
        "quality.turbo": "Турбо",
        "update.available": "Доступно обновление",
        "update.title": "Доступно обновление",
        "update.version": "{from} → {to}",
        "update.cancel": "Отмена",
        "update.apply": "Обновить",
        "update.close": "Закрыть",
        "update.starting": "Обновление dsh-mo-image…",
        "update.doneRestart": "Обновление установлено — перезапустите DSH",
        "update.done": "Обновлено до {version}",
        "update.failed": "Обновление не завершено — повторите попытку",
        "update.failedRestored": "Обновление не удалось — прежняя версия восстановлена",
        "update.failedBroken": "Обновление не удалось, и прежняя версия не восстановлена — переустановите плагин в управлении плагинами",
        "update.unsupported": "Эта среда не поддерживает самообновление — выполните {command}",
        "update.localDev": "Локальная установка для разработки — выполните git pull",
        "update.command": "dsh plugin --profile web add dsh-mo-image@{tag} --registry=https://registry.npmmirror.com",
        "update.viewRelease": "Открыть на npm",
        "update.noNotes": "В этом выпуске нет примечаний.",
        "form.modelMappingParse": "Разобрать workflow",
        "form.modelMappingParsing": "Разбор…",
        "form.modelMappingFailed": "Не удалось разобрать",
        "form.modelMappingFormatApi": "Формат API",
        "form.modelMappingFormatUi": "Формат UI",
        "form.modelMappingSampler": "Сэмплер",
        "form.modelMappingAmbiguousImage": "Найдено несколько входов для изображений. Используйте {{image}} для одного референса или нумеруйте их как {{image_1}}, {{image_2}} и т. д.",
        "form.modelAutoInjectHint": "Промпты подставляются автоматически. Размер и доступные уровни качества настраиваются в меню выбора модели.",
        "param.steps": "Шаги",
        "param.cfg": "Сила промпта",
        "param.sampler_name": "Сэмплер",
        "param.scheduler": "Планировщик",
        "param.denoise": "Перерисовка",
        "param.batch_size": "Размер пакета",
        "param.guidance": "Сила наведения",
        "param.cfg.desc": "Насколько промпт управляет изображением; слишком высоко — жёстко, слишком низко — уходит в сторону",
        "param.sampler_name.desc": "Алгоритм сэмплирования, определяющий сходимость и текстуру",
        "param.scheduler.desc": "Расписание шума; вместе с сэмплером задаёт ритм удаления шума",
        "param.denoise.desc": "Доля исходного изображения, которая сохраняется; 1 — полная перерисовка",
        "param.batch_size.desc": "Сколько изображений за запуск; больше — больше видеопамяти",
        "param.guidance.desc": "Коэффициент наведения для дистиллированных моделей, обычно около 1",
        "param.steps.desc": "Шаги сэмплирования; больше шагов — больше деталей и времени",
        "param.seed.desc": "Сид; тот же сид и те же настройки дают ту же картинку",
        "seat.sizeAspect": "Пропорции",
        "seat.sizeTier": "Уровень",
        "seat.sizePreset": "Пресет",
        "seat.sizeCustom": "Свой",
        "seat.sizeStrict": "Строго",
        "seat.sizeStrictHint": "Размер результата принудительно задаётся; без размера в запросе не действует",
        "seat.sizePromptHint": "Модель не принимает размер; он добавляется в промпт",
        "seat.sizeHint.ratioOnly": "Разрешение зависит от пропорций",
        "seat.sizeHint.fixedPixels": "Разрешение задаёт платформа: core 1.5MP, sd3/ultra 1MP",
        "seat.sizeHint.noSizeField": "Модель не принимает размер",
        "seat.sizeHint.modelDecides": "Без размера выбирает модель",
        "form.sizeParamsHint": "Как передавать размер, решает адаптер; здесь можно переопределить, пусто — значение по умолчанию.",
        "form.sizeMode": "Кодирование",
        "form.sizeModeDefault": "Как по умолчанию",
        "form.sizeModeWhString": "size = ШxВ",
        "form.sizeModeWhFields": "поля width + height",
        "form.sizeModeAspect": "Соотношение сторон",
        "form.sizeModeTier": "Название ступени",
        "form.sizeModePrompt": "Дописать в промпт",
        "form.sizeField": "Имя параметра",
        "form.sizeFieldHint": "Пусто — значение по умолчанию; поддерживаются пути вида a.b.c.",
        "form.sizeSeparator": "Разделитель",
        "form.sizeSeparatorCustom": "Другой",
        "form.sizeSecond": "Второе поле",
        "form.sizeSecondHint": "Необязательно: отправить пропорцию или ступень в другое поле; пусто — не отправлять.",
        "form.sizeFieldWidth": "Имя параметра: ширина",
        "form.sizeFieldHeight": "Имя параметра: высота",
        "form.sizeFieldAspect": "Имя параметра: пропорция",
        "form.sizeFieldResolution": "Имя параметра: разрешение",
        "seat.sizeAutoHelp": "Включено — модель сама подбирает размер под запрос.",
        "seat.sizeStrictHelp": "Принудительно приводит к заданному размеру (оригинал сохраняется).",
        "form.paramSize": "Размер",
        "form.paramQuality": "Качество",
        "form.paramPrompt": "Промпт",
        "form.paramNegative": "Негативный промпт",
        "form.paramModel": "Модель",
        "form.paramN": "Количество",
        "form.paramImage": "Референсное изображение",
        "form.paramLock": "Заблокировать ключ",
        "form.lockOn": "Заблокировано: настройка пропускает",
        "form.lockOff": "Разблокировано: настройка перезапишет",
        "form.inputSettings": "Настройки ввода",
        "form.outputSettings": "Настройки вывода",
        "form.paramsCommon": "Общие",
        "form.paramName": "Имя параметра",
        "form.paramType": "Тип",
        "form.paramDefault": "По умолчанию",
        "form.paramDescription": "Описание",
        "form.paramExpose": "Показывать",
        "form.paramOptions": "Варианты",
        "form.paramNameHint": "Имя поля в теле запроса; строку промпта можно только переименовать",
        "form.paramDescriptionHint": "Показывается чат-модели",
        "form.paramExposeHint": "Только показанные строки можно менять через params",
        "form.paramOptionLabel": "Название варианта",
        "form.paramOptionValue": "Значение",
        "form.paramOptionDefault": "По умолчанию",
        "form.paramAddOption": "Добавить вариант",
        "form.paramRemoveOption": "Удалить этот вариант",
        "form.paramActions": "Действия",
        "form.paramRowLockHint": "Заблокировано: настройка её не изменит",
        "form.paramAdd": "Добавить параметр",
        "form.paramRemove": "Удалить параметр",
        "form.paramConfirmRemove": "Удалить?",
        "form.paramDescPrompt": "Промпт изображения",
        "form.paramDescNegative": "Чего не должно быть",
        "form.paramDescModel": "Имя модели в запросе",
        "form.paramDescN": "Изображений за запрос",
        "form.paramNameHintWorkflow": "Имя параметра workflow — только ключ для чат-модели",
        "form.paramNameRequired": "Имя параметра не может быть пустым; без него в запросе нет имени модели и эту модель нельзя отправить",
        "form.paramWorkflowTableHint": "Откройте параметр рабочего процесса для изменения моделью чата.",
        "form.paramsEmptyWorkflow": "Параметры ещё не разобраны. Вставьте workflow и нажмите «Разобрать workflow».",
        "form.paramsEmpty": "У этой модели пока нет настраиваемых параметров. Нажмите «Добавить параметр», чтобы создать.",
        "form.a1111ParamRowsHint": "Значения по умолчанию отправляются с запросом; очистите — возьмётся настройка WebUI",
        "form.qualitySupported": "Поддерживает качество",
        "form.qualityField": "Имя параметра",
        "form.qualityOptionLabel": "Название ступени",
        "form.qualityOptionValue": "Значение",
        "form.qualityOptionDefault": "По умолчанию",
        "form.qualityAddOption": "Добавить ступень",
        "form.qualityRemoveOption": "Удалить эту ступень",
        "form.imageAs": "Кодирование",
        "form.imageField": "Имя поля",
        "form.imageSupported": "Поддерживает референсное изображение",
        "form.imageMode": "Несколько изображений",
        "form.imageModeSingle": "По одной",
        "form.imageModeArray": "Массив",
        "form.imageModeNumbered": "По номерам",
        "form.imageModeHint": "По одной — одно поле; массив — все изображения в этом поле; по номерам — name / name_2 / name_3 …",
        "form.detectNeedsModels": "Сначала добавьте модель",
        "form.bulkConfigureAll": "Настроить все модели",
        "form.bulkConfiguring": "Настройка…",
        "form.configureOne": "Настроить",
        "form.lockAll": "Заблокировать всё",
        "form.unlockAll": "Разблокировать всё",
        "form.bulkConfigDone": "Настроено моделей: {count}; у {unmatched} нет отдельного правила — используются значения протокола (не записаны, не заблокированы)",
        "form.bulkConfigNone": "Для этих моделей нет отдельного правила: действуют значения протокола, ничего не записано и не заблокировано",
        "form.bulkConfigSkipped": "Все ключи заблокированы — настройка ничего не записала",
        "errors.detectRule": "Не удалось определить правила",
        "form.protocolMore": "Ещё протоколы…",
        "form.detectProtocol": "Определить протокол",
        "form.detectProtocolBusy": "Определение…",
        "form.detectProtocolTrying": "Проверяем {path}…",
        "form.detectProtocolLastTried": "; последняя попытка: {path}",
        "form.detectProtocolMatched": "Определено: {protocol}",
        "form.detectProtocolCompatible": "Адрес отвечает: {protocol}",
        "form.detectProtocolCustom": "Протокол не распознан: включён «Свой» с заполненными адресами",
        "form.detectProtocolProbe": "Определено: {protocol} ({probe} вернул {shape})",
        "form.detectProtocolVerified": "URL соответствует шаблону {protocol}",
        "form.detectProtocolVerifiedProbe": "Список моделей доступен ({probe} вернул {shape})",
        "form.detectProtocolMismatch": "Адрес не похож на {protocol} — выбор не изменён",
        "form.detectProtocolMismatchSuggested": "Адрес похож не на {protocol}, а на {suggested}. Выбор не изменён.",
        "form.detectProtocolNoKey": "Нет доступного ключа API (не заполнен или не удалось получить): {probe} не может пройти аутентификацию",
        "form.detectProtocolAuthFailed": "Ошибка аутентификации ({probe} вернул {status}): ключ недействителен, отсутствует или без прав",
        "form.detectProtocolNoEndpoint": "По этому адресу нет такого эндпоинта ({probe} вернул {status})",
        "form.detectProtocolUnreachable": "Не удалось подключиться к {url}. Убедитесь, что служба запущена, и повторите попытку.",
        "form.detectProtocolTimeout": "Истекло время ожидания подключения к {url}. Проверьте сеть или прокси и повторите попытку.",
        "form.detectProtocolHttpError": "Сервер вернул {status} ({probe})",
        "form.detectProtocolIssueSuffix": "; {issue}",
        "form.detectProtocolSwitchedToCustom": "; включён «Свой» с заполненными адресами",
        "form.probeShape.openai-data": "список data",
        "form.probeShape.gemini-models": "список models",
        "form.probeShape.array": "массив",
        "form.probeShape.object": "JSON-объект",
        "errors.detectProtocol": "Не удалось определить протокол",
        "protocolGroup.general": "Общие",
        "protocolGroup.gateway": "Шлюзы",
        "protocolGroup.native": "Собственные API",
        "protocolGroup.local": "Локально",
        "protocolGroup.async": "Асинхронно",
        "protocol.openai-images": "OpenAI Images",
        "protocol.openai-responses": "OpenAI Responses",
        "protocol.openai-chat": "OpenAI Chat Completions",
        "protocol.openrouter-images": "OpenRouter Images",
        "protocol.google-gemini": "Google Gemini",
        "protocol.recraft": "Recraft",
        "protocol.ideogram": "Ideogram",
        "protocol.stability": "Stability AI",
        "protocol.dashscope-qwen-image": "Alibaba Qwen-Image",
        "protocol.dashscope-wanx": "Alibaba Wanx",
        "protocol.tokenhub-hy-image": "TokenHub Hy-Image",
        "protocol.a1111": "AUTOMATIC1111",
        "protocol.comfyui": "ComfyUI",
        "protocol.swarmui": "SwarmUI",
        "protocol.bfl": "Black Forest Labs",
        "protocol.fal": "fal.ai",
        "protocol.replicate": "Replicate",
        "protocol.modelscope": "ModelScope",
      },
      "pt": {
        "form.outputPreset.detect": "Detecção automática",
        "form.outputPreset.detectHint": "A primeira geração bem-sucedida salva o formato ou os campos personalizados. Nenhuma geração extra. Na dúvida, a detecção continua ativa.",
        "form.transport": "Codificação da solicitação",
        "form.fileUpload": "Enviar arquivo",
        "form.mask.unavailable": "Ative as imagens de referência e a edição.",
        "viewer.actions": "Ações da imagem",
        "viewer.image": "Imagem gerada",
        "viewer.copy": "Copiar imagem",
        "viewer.download": "Baixar imagem",
        "viewer.quote": "Adicionar à conversa",
        "viewer.inpaint": "Retoque com máscara",
        "viewer.outpaint": "Expandir imagem",
        "viewer.layout": "Composição por áreas",
        "viewer.layoutAdd": "Adicionar área",
        "viewer.layoutArea": "Áreas",
        "viewer.layoutDraw": "Arraste para desenhar uma caixa",
        "viewer.layoutHelp": "Cada área aceita uma descrição, uma imagem ou ambas.",
        "viewer.layoutBackground": "Fundo (opcional)",
        "viewer.layoutScene": "Cena e estilo (opcional)",
        "viewer.layoutRef": "Referência da área (opcional)",
        "viewer.layoutText": "O que deve aparecer aqui?",
        "viewer.layoutUsage": "Referências {used} / {limit}",
        "viewer.layoutHint": "Arraste para desenhar, mover ou redimensionar. O fundo conta no limite de imagens.",
        "viewer.layoutRequired": "Adicione texto ou imagem em cada área.",
        "viewer.layoutFull": "Limite de imagens atingido. Ainda pode adicionar caixas e descrições.",
        "viewer.layoutLong": "A instrução é muito longa. Encurte as descrições.",
        "viewer.layoutSize": "Reduza o tamanho ou a quantidade de imagens.",
        "viewer.layoutFixed": "Desative a predefinição fixa ou use uma com {prompt}.",
        "viewer.camera": "Vários ângulos",
        "viewer.cameraHint": "Arraste a imagem com o botão direito. A/D gira e W/S ajusta a distância.",
        "viewer.cameraDiagram": "Prévia do ângulo",
        "viewer.cameraPosition": "Giro {yaw}° · Incl. {pitch}° · Dist. {distance}×",
        "viewer.cameraExtra": "Instruções adicionais (opcional)",
        "viewer.cameraFixed": "Não é possível acrescentar instruções de câmera a um texto fixo. Troque por uma predefinição editável ou desative-a.",
        "viewer.front": "Frente",
        "viewer.frontLeft": "Frente esq.",
        "viewer.frontRight": "Frente dir.",
        "viewer.backRight": "Atrás dir.",
        "viewer.backLeft": "Atrás esq.",
        "viewer.leftSide": "Esquerda",
        "viewer.rightSide": "Direita",
        "viewer.back": "Trás",
        "viewer.high": "De cima",
        "viewer.low": "De baixo",
        "viewer.copied": "Imagem copiada",
        "viewer.quoted": "Adicionada ao rascunho",
        "viewer.failed": "Confira a imagem e o modelo.",
        "viewer.open": "Abrir editor · {mode}",
        "viewer.file": "Escolher imagem",
        "viewer.prompt": "Descreva o que deseja gerar",
        "viewer.brush": "Pincel",
        "viewer.erase": "Borracha",
        "viewer.undo": "Desfazer",
        "viewer.top": "Acima",
        "viewer.right": "Direita",
        "viewer.bottom": "Abaixo",
        "viewer.left": "Esquerda",
        "viewer.rect": "Retângulo",
        "viewer.move": "Mover",
        "viewer.redo": "Refazer",
        "viewer.expandHint": "Arraste a borda ou digite os pixels. As áreas azuis serão preenchidas.",
        "viewer.paintHint": "Pinte ou desenhe um retângulo. Mova cada traço separadamente.",
        "viewer.submit": "Gerar",
        "viewer.busy": "Gerando…",
        "viewer.pending": "Já enviado. Confira o resultado.",
        "viewer.changed": "Configuração alterada. Reabra o editor.",
        "viewer.size": "Reduza a imagem ou as margens.",
        "viewer.empty": "Selecione parte da imagem.",
        "viewer.source": "Escolha a imagem original novamente.",
        "viewer.moveHint": "Arraste a seleção para mover. Use as alças para redimensionar o retângulo.",
        "viewer.eraseHint": "A borracha apaga pinceladas e preserva os retângulos.",
        "canvas.support": "Ativar",
        "canvas.images": "Máx. de imagens",
        "setup.title": "Assistente de configuração com IA",
        "setup.help": "O assistente de IA ajuda iniciantes a configurar modelos rapidamente e consome a cota do modelo de conversa.",
        "setup.provider": "Nome ou site do provedor",
        "setup.example": "Ex.: MiniMax ou https://platform.minimax.io",
        "setup.hint": "Ao confirmar, o nome ou URL público será enviado em uma nova conversa. Não insira sua chave de API.",
        "setup.confirm": "Confirmar",
        "setup.opening": "Abrindo nova conversa…",
        "setup.failed": "Não foi possível iniciar o assistente. Recarregue a página e tente novamente.",
        "setup.retrySend": "Mensagem não enviada. Clique em Enviar na nova conversa.",
        "setup.prompt": "Mostre passo a passo como adicionar {provider} em «{section}». Diga onde clicar e o que preencher. Não navegue por mim nem consulte ou altere minhas configurações.",
        "form.mask.name": "Nome do parâmetro",
        "form.mask.as": "Codificação",
        "form.mask.format": "Área de edição",
        "form.mask.alpha": "Transparente (alfa)",
        "form.mask.white": "Área branca",
        "form.mask.black": "Área preta",
        "form.specialInputs": "Entradas e funções especiais",
        "form.outputPreset.relay-images": "Imagem de gateway (JSON / Chat / SSE)",
        "form.outputPreset.task-images": "Tarefa de imagem (/v1/images/tasks)",
        "form.outputPreset.task-kie": "Tarefa de imagem (recordInfo / resultJson)",
        "form.mask.help": "Máscaras exigem API de edição. No ComfyUI use o original e depois uma entrada chamada Mask.",
        "form.mask.url": "URL HTTP(S)",
        "form.mask.base64": "Base64 (sem prefixo)",
        "form.mask.dataUrl": "URL de dados (com tipo MIME)",
        "media.retryImage": "Consultando a imagem novamente",
        "nav": "Modelos de imagem",
        "section.title": "Modelos de imagem",
        "section.intro": "Adicione uma chave de API na nuvem ou conecte um serviço de imagens neste computador ou na sua rede local.",
        "section.unnamedProvider": "Provedor sem nome",
        "section.loading": "Carregando modelos…",
        "tag.local": "Local",
        "tag.custom": "Personalizado",
        "status.ready": "Pronto",
        "status.missingLocal": "Falta a URL da API ou o modelo",
        "status.missingCloud": "Falta a URL da API, a chave ou o modelo",
        "status.missingConfig": "Não configurado",
        "action.edit": "Editar",
        "action.delete": "Excluir",
        "action.retry": "Tentar novamente",
        "action.addProvider": "Adicionar provedor",
        "delete.title": "Excluir {name}?",
        "delete.description": "Excluir {name} remove o provedor e os modelos desta configuração e apaga a chave de API salva.",
        "delete.confirm": "Excluir {name}",
        "form.displayName": "Nome de exibição",
        "form.baseUrlRequired": "Informe o endereço da API.",
        "form.baseUrl": "URL da API",
        "form.protocol": "Protocolo da API",
        "form.protocolUnset": "Não selecionado",
        "form.protocolRequired": "Nenhum protocolo de API selecionado ainda: escolha um ou use «Detectar protocolo».",
        "form.convertToCustom": "Mudar para API personalizada",
        "form.convertToCustomHint": "Mude para editar o protocolo, a autenticação e os formatos de resposta padrão do provedor. O endereço, os modelos de campo e os modelos do preset são mantidos.",
        "form.convertToCustomConfirm": "Mudar assim mesmo",
        "form.convertToCustomWarning": "Atenção: mudar para API personalizada é irreversível; para voltar ao preset, adicione-o de novo pelo catálogo.",
        "form.convertedHint": "Mudado para API personalizada — guarde para aplicar",
        "form.protocolRoutes": "Endereços do protocolo",
        "form.protocolSettings": "Configurações do protocolo",
        "form.protocolOption.edit": "Endpoint de imagem para imagem",
        "form.protocolOption.edit.edits": "/images/edits separado",
        "form.protocolOption.edit.same": "Mesmo /images/generations",
        "form.protocolOption.edit.none": "Sem edição de imagem",
        "form.protocolOption.editHint": "Para onde vão as requisições de edição: escolha Mesmo se o provedor só expõe /images/generations, ou Sem edição de imagem se não houver edição.",
        "form.auth": "Autenticação",
        "form.auth.bearer": "Authorization: Bearer <key>",
        "form.auth.api-key": "api-key: <key>",
        "form.auth.x-key": "x-key: <key>",
        "form.auth.fal-key": "Authorization: Key <key>",
        "form.auth.custom": "Cabeçalho personalizado",
        "form.auth.none": "Sem autenticação",
        "form.auth.basic": "HTTP Basic",
        "form.auth.query": "Parâmetro de consulta",
        "form.authQueryName": "Nome do parâmetro",
        "form.authBasicCredential": "Credenciais (username:password)",
        "form.operationOutput": "Formato de resposta de {operation}",
        "form.outputPreset.inherit": "Herdar do provedor",
        "form.outputPreset.protocol": "Padrão do protocolo ({format})",
        "form.outputPreset.customJson": "JSON personalizado",
        "form.outputPreset.jsonExample": "O exemplo usa OpenAI Images. Ajuste path e as ao campo de imagem e ao tipo dele na resposta da sua API.",
        "form.outputPreset.required": "Escolha um formato de resposta para {operation}.",
        "form.outputPreset.invalidJson": "Insira um objeto JSON válido ou uma lista não vazia para a resposta de {operation}.",
        "form.outputPreset.openai": "OpenAI Images (data[0])",
        "form.outputPreset.dashscope-wanx-multimodal": "DashScope Wan (multimodal)",
        "form.outputPreset.binary": "Imagem binária",
        "form.outputPreset.image-url": "URL da imagem",
        "form.outputPreset.image-base64": "Imagem Base64",
        "form.outputPreset.task-location": "Tarefa assíncrona (Location)",
        "form.outputPreset.task-json": "Tarefa assíncrona (ID JSON)",
        "form.outputPreset.customLegacy": "Personalizado (de configuração antiga)",
        "form.outputPreset.customLegacyHint": "Este valor foi escrito à mão anteriormente e é mantido como está. Escolha um ajuste acima para substituí-lo.",
        "form.saving": "Salvando…",
        "serverError.provider.invalidAuth": "Verifique o método de autenticação e os campos.",
        "serverError.provider.invalidOperations": "Verifique a configuração das operações. {message}",
        "form.authHint": "Qual cabeçalho leva a chave: a maioria dos serviços usa Authorization: Bearer, os no estilo Azure usam api-key; Personalizado aceita qualquer nome de cabeçalho e prefixo.",
        "form.authHeader": "Nome do cabeçalho",
        "form.authPrefix": "Prefixo",
        "form.route.generate": "Texto para imagem",
        "form.route.edit": "Imagem para imagem",
        "form.route.models": "Listar modelos",
        "form.routeUnsupported": "Não suportado",
        "form.customProtocol": "Personalizado",
        "form.hostModel": "Modelo host",
        "form.hostModelHint": "A API Responses precisa de um modelo principal que possa chamar a ferramenta de imagem.",
        "form.apiKey": "Chave de API",
        "form.keyLocalOptional": "Opcional para serviços locais sem autenticação",
        "form.keyEnter": "Insira a chave de API",
        "form.keyEnvSaved": "Usando a chave salva no ambiente",
        "form.keySaved": "Deixe em branco para usar a credencial salva",
        "form.modelDirectory": "Catálogo de modelos",
        "form.modelDirectoryCustom": "Catálogo de modelos personalizado",
        "form.modelDirectoryDefault": "Usando os modelos padrão do adaptador",
        "form.fetchNeedsBaseUrl": "Insira a URL da API primeiro",
        "form.fetching": "Obtendo…",
        "form.fetchPresetModels": "Obter modelos predefinidos",
        "form.choosePresetModels": "Selecionar modelos predefinidos",
        "form.fetchModels": "Obter modelos disponíveis",
        "form.modelId": "ID do modelo",
        "form.reorderModel": "Reordenar modelo",
        "form.reorderModelHelp": "Arraste para reordenar ou use as teclas de seta para cima e para baixo.",
        "form.deleteModel": "Remover modelo",
        "form.modelOptions": "Opções do modelo",
        "form.modelOptionsUnsupported": "Fluxos de trabalho personalizados só estão disponíveis na implantação ComfyUI",
        "form.modelWorkflow": "Fluxo de trabalho personalizado (formato API do ComfyUI)",
        "form.modelWorkflowPlaceholder": "No ComfyUI use Exportar (API) e cole o JSON aqui · Deixe vazio para usar o fluxo integrado conforme o tipo do modelo.",
        "form.modelOptionsDone": "Concluído",
        "form.modelWorkflowSample": "Inserir modelo de exemplo",
        "form.modelEmpty": "O seletor de modelos ficará vazio. Adicione pelo menos um ID de modelo ao catálogo primeiro.",
        "form.addModel": "Adicionar modelo",
        "form.advanced": "Configurações avançadas",
        "form.addMode": "Forma de adicionar",
        "form.modeCatalog": "Provedor de modelos",
        "form.modeCustom": "API personalizada",
        "form.modeLocal": "Modelo local",
        "form.modeCatalogHint": "Escolha uma plataforma oficial ou de grande porte na lista integrada (OpenAI, Volcengine Ark, Alibaba Cloud Bailian e outras) e adicione a chave de API.",
        "form.modeCustomHint": "Conecte uma API externa ou local de geração de imagens e configure endpoints, autenticação, parâmetros e formatos de resposta.",
        "form.modeLocalHint": "Conecte um serviço de imagens neste computador ou na sua rede local. Serviços locais sem autenticação podem deixar a chave de API em branco.",
        "form.provider": "Provedor",
        "form.providerWebsite": "Site do provedor",
        "form.providerDocs": "Guia de instalação",
        "form.localDeployer": "Implantação local",
        "form.emptyPresets": "Nenhuma predefinição de provedor disponível.",
        "form.localPresetsMissing": "O host não enviou a lista de implantações locais. Recarregue a página e tente novamente.",
        "form.providerUnrecognized": "Nenhum preset de provedor reconhecido: verifique o protocolo de API ou escolha em «Provedor de modelos» para uma experiência sem configuração.",
        "form.save": "Salvar",
        "form.cancel": "Cancelar",
        "picker.title": "Escolher modelos",
        "picker.close": "Fechar",
        "picker.description": "Estes são os modelos disponíveis neste provedor. Os modelos marcados compõem a lista.",
        "picker.search": "Pesquisar modelos",
        "picker.selectAll": "Selecionar tudo",
        "picker.deselectAll": "Desmarcar tudo",
        "picker.showAll": "Mostrar todos os modelos",
        "picker.filtered": "Filtrados como prováveis não-imagens: {count}",
        "picker.noMatches": "Nenhum modelo correspondente",
        "picker.adopt": "Atualizar lista",
        "picker.keepOne": "Mantenha pelo menos um modelo marcado.",
        "seat.noMatches": "Nenhum modelo correspondente",
        "seat.empty": "Ainda não há modelos. Adicione um em Configurações → Modelos de imagem.",
        "seat.auto": "Automático",
        "seat.fallback": "Modelo de imagem",
        "seat.menuModel": "Modelo",
        "seat.chooseModel": "Trocar modelo",
        "seat.menuQuality": "Qualidade",
        "seat.menuSize": "Tamanho",
        "seat.promptSettings": "Configurações de prompt",
        "seat.menuPromptPresets": "Predefinições de prompt",
        "seat.aiOptimize": "Otimizar com IA",
        "seat.promptOptimizationHelp": "A IA ajusta o prompt ao modelo atual. Com uma predefinição só otimiza o texto de {slot}. Sem esse marcador a otimização fica temporariamente desativada.",
        "seat.editPromptPresets": "Editar predefinições",
        "seat.addPromptPreset": "Adicionar predefinição",
        "seat.presetName": "Nome da predefinição",
        "seat.presetPlaceholderHelp": "Use {slot} onde o modelo deve inserir texto. Sem ele a predefinição é usada como está.",
        "seat.presetContent": "Conteúdo da predefinição",
        "seat.promptOptimizationUsage": "Usa mais cota",
        "seat.notSelected": "Não selecionado",
        "seat.on": "Ativado",
        "seat.off": "Desativado",
        "seat.sizeAutoValue": "Automático",
        "seat.sizeAutoHint": "Deixe o modelo escolher o tamanho",
        "seat.sizeAutoAria": "Tamanho automático",
        "seat.width": "Largura",
        "seat.height": "Altura",
        "seat.searchAria": "Pesquisar modelos de imagem",
        "seat.searchPlaceholder": "Pesquisar modelos",
        "seat.clearSearch": "Limpar pesquisa",
        "seat.menuAria": "Modelos de imagem",
        "seat.choose": "Escolher um modelo de imagem",
        "seat.triggerAria": "Modelo de imagem: {model}",
        "seat.triggerAriaQuality": "Modelo de imagem: {model}, qualidade {quality}",
        "seat.settingsAria": "Configurações de imagem",
        "seat.settings": "Configurações",
        "seat.moreSettings": "Mais ajustes",
        "seat.outputLimit": "Limitar quantidade de resultados",
        "seat.outputLimitHelp": "Limita os resultados à quantidade solicitada. Em caso de falha confirmada, o modelo pode ajustar os parâmetros e tentar novamente até 3 vezes por resultado.",
        "seat.generationProtection": "Proteção do resultado",
        "seat.generationProtectionHelp": "Tenta recuperar imagens da cache após uma interrupção, sem garantia de sucesso. Não gere conteúdo impróprio ou a sua conta DeepSeek poderá ser bloqueada.",
        "seat.proactiveRead": "Leitura proativa",
        "seat.proactiveReadHelp": "Permite que o modelo examine os seus arquivos enviados quando necessário.",
        "seat.qualityUnsupported": "Este modelo não oferece níveis de qualidade",
        "seat.qualityWarning": "Consome a cota mais rápido",
        "seat.levelsCount": "{count} níveis",
        "seat.sizeTitle": "Configurações de tamanho",
        "seat.back": "Voltar",
        "seat.modelAutoHint": "Deixe o modelo escolher",
        "errors.loadConfig": "Não foi possível carregar as configurações de imagem: HTTP {status}",
        "errors.loadConfigDetail": "Não foi possível carregar as configurações de imagem: {message}",
        "errors.saveConfig": "Não foi possível salvar as configurações de imagem: HTTP {status}",
        "errors.saveConfigDetail": "Não foi possível salvar as configurações de imagem: {message}",
        "errors.saveFailed": "Não foi possível salvar as configurações de imagem",
        "errors.fetchModels": "Não foi possível obter a lista de modelos: HTTP {status}",
        "errors.fetchModelsDetail": "Não foi possível obter a lista de modelos: {message}",
        "errors.noModels": "O serviço não retornou modelos. Insira um ID de modelo manualmente.",
        "errors.localUnreachable": "Não foi possível conectar ao serviço local do plugin. Verifique se o host do DSH está em execução.",
        "errors.localTimeout": "O serviço local expirou. Tente novamente.",
        "serverError.network.format": "Falha na requisição de rede para {host}: {cause} ({via}). {hint}",
        "serverError.network.viaDirect": "conexão direta",
        "serverError.network.viaIndirect": "via configuração de rede do sistema",
        "serverError.network.hint.timeout": "Tempo limite de conexão TCP.",
        "serverError.network.hint.dns": "Falha na resolução DNS. Verifique o domínio ou o DNS.",
        "serverError.network.hint.connection": "Conexão recusada ou redefinida. A porta pode estar fechada ou o serviço encerrou a conexão.",
        "serverError.network.hint.tls": "Falha na verificação do certificado TLS. Ele pode estar expirado ou ser autoassinado.",
        "serverError.network.timeout": "A solicitação para {host} expirou.",
        "serverError.network.routeInvalid": "A configuração de conexão de rede não é válida. Verifique as configurações de rede do host ou do sistema.",
        "serverError.upstream.http": "O serviço de imagens retornou HTTP {status}: {detail}",
        "serverError.upstream.httpNoDetail": "O serviço de imagens retornou HTTP {status}.",
        "serverError.upstream.invalidJson": "O serviço de imagens retornou uma resposta que não é JSON.",
        "serverError.upstream.invalidResponse": "A resposta de {service} não inclui {field}.",
        "serverError.upstream.tooLarge": "A resposta do serviço de imagens excedeu o limite de tamanho.",
        "serverError.provider.notFound": "O provedor de imagens selecionado não foi encontrado.",
        "serverError.provider.missingBaseUrl": "Insira a URL da API primeiro.",
        "serverError.provider.missingKey": "O provedor de imagens “{provider}” não tem chave de API.",
        "serverError.provider.missingKeyWithRef": "O provedor de imagens “{provider}” não tem chave de API (credencial {ref}).",
        "serverError.provider.invalidProbe": "Esse caminho de sondagem não faz parte do plano de detecção deste endereço.",
        "serverError.models.unsupported": "Este provedor não expõe uma lista de modelos.",
        "serverError.models.notFound": "Este endereço não tem endpoint de lista de modelos (HTTP 404). Digite o ID do modelo manualmente.",
        "serverError.adapter.unknownProtocol": "Protocolo de imagem não suportado: {protocol}. Disponíveis: {available}.",
        "serverError.adapter.notFound": "Adaptador de imagem não encontrado: {adapter}. Disponíveis: {available}.",
        "serverError.adapter.noProtocol": "O provedor {provider} ainda não tem protocolo de API: escolha em Configurações → Modelos de imagem ou use «Detectar protocolo».",
        "serverError.config.credentialsUnavailable": "O serviço de credenciais não está disponível, então a chave de API não pode ser armazenada com segurança.",
        "serverError.config.credentialSaveFailed": "Não foi possível salvar a chave de API: {message}",
        "serverError.config.legacyKeyMigrationFailed": "Não foi possível migrar a chave de API antiga: {message}",
        "serverError.config.writeFailed": "Não foi possível salvar as configurações de imagem: {message}",
        "serverError.request.methodNotAllowed": "Esse método de solicitação não é permitido.",
        "serverError.request.bodyTooLarge": "O corpo da solicitação é muito grande.",
        "serverError.request.invalidJson": "O corpo da solicitação não é um JSON válido.",
        "quality.off": "Desativado",
        "quality.low": "Baixa",
        "quality.medium": "Média",
        "quality.high": "Alta",
        "quality.xhigh": "Muito alta",
        "quality.max": "Máxima",
        "quality.auto": "Automática",
        "quality.standard": "Padrão",
        "quality.hd": "HD",
        "quality.default": "Padrão",
        "quality.quality": "Alta qualidade",
        "quality.turbo": "Turbo",
        "update.available": "Atualização disponível",
        "update.title": "Atualização disponível",
        "update.version": "{from} → {to}",
        "update.cancel": "Cancelar",
        "update.apply": "Atualizar",
        "update.close": "Fechar",
        "update.starting": "Atualizando dsh-mo-image…",
        "update.doneRestart": "Atualização instalada — reinicie o DSH para aplicar",
        "update.done": "Atualizado para {version}",
        "update.failed": "A atualização não terminou — tente novamente",
        "update.failedRestored": "A atualização falhou — a versão anterior foi restaurada",
        "update.failedBroken": "A atualização falhou e a versão anterior não foi restaurada — reinstale pelo gerenciamento de plugins",
        "update.unsupported": "Este ambiente não permite atualização automática; execute {command}",
        "update.localDev": "Instalação de desenvolvimento local — execute git pull",
        "update.command": "dsh plugin --profile web add dsh-mo-image@{tag} --registry=https://registry.npmmirror.com",
        "update.viewRelease": "Ver no npm",
        "update.noNotes": "Esta versão não tem notas.",
        "form.modelMappingParse": "Analisar fluxo",
        "form.modelMappingParsing": "Analisando…",
        "form.modelMappingFailed": "Falha ao analisar",
        "form.modelMappingFormatApi": "Formato API",
        "form.modelMappingFormatUi": "Formato UI",
        "form.modelMappingSampler": "Amostrador",
        "form.modelMappingAmbiguousImage": "Há várias entradas de imagem. Use {{image}} para uma referência ou numere-as com {{image_1}}, {{image_2}} e assim por diante.",
        "form.modelAutoInjectHint": "Os prompts são inseridos automaticamente. Ajuste o tamanho e os níveis de qualidade disponíveis no seletor de modelos.",
        "param.steps": "Passos",
        "param.cfg": "Intensidade do prompt",
        "param.sampler_name": "Amostrador",
        "param.scheduler": "Agendador",
        "param.denoise": "Redesenho",
        "param.batch_size": "Tamanho do lote",
        "param.guidance": "Intensidade de orientação",
        "param.cfg.desc": "Quanto o prompt restringe a imagem; alto demais fica rígido, baixo demais desvia",
        "param.sampler_name.desc": "Algoritmo de amostragem que define convergência e textura",
        "param.scheduler.desc": "Curva de ruído; com o amostrador define o ritmo de remoção de ruído",
        "param.denoise.desc": "Quanto da imagem original é mantido; 1 redesenha por completo",
        "param.batch_size.desc": "Imagens por execução; valores maiores usam mais VRAM",
        "param.guidance.desc": "Escala de orientação para modelos destilados, normalmente perto de 1",
        "param.steps.desc": "Passos de amostragem; mais passos dão mais detalhe e demoram mais",
        "param.seed.desc": "Semente aleatória; a mesma semente e ajustes geram a mesma imagem",
        "seat.sizeAspect": "Proporção",
        "seat.sizeTier": "Nível",
        "seat.sizePreset": "Predefinição",
        "seat.sizeCustom": "Personalizado",
        "seat.sizeStrict": "Estrito",
        "seat.sizeStrictHint": "O resultado é forçado ao tamanho configurado; sem tamanho no pedido não se aplica",
        "seat.sizePromptHint": "Este modelo não aceita tamanho; ele vai no prompt",
        "seat.sizeHint.ratioOnly": "A resolução segue a proporção",
        "seat.sizeHint.fixedPixels": "A resolução é fixa: core 1.5MP, sd3/ultra 1MP",
        "seat.sizeHint.noSizeField": "Este modelo não aceita tamanho",
        "seat.sizeHint.modelDecides": "Sem tamanho, o modelo escolhe",
        "form.sizeParamsHint": "O adaptador decide como este modelo recebe o tamanho; sobrescreva aqui, deixe vazio para o padrão.",
        "form.sizeMode": "Codificação",
        "form.sizeModeDefault": "Seguir o padrão",
        "form.sizeModeWhString": "size = LxA",
        "form.sizeModeWhFields": "campos width + height",
        "form.sizeModeAspect": "Proporção",
        "form.sizeModeTier": "Nome do nível",
        "form.sizeModePrompt": "Anexar ao prompt",
        "form.sizeField": "Nome do parâmetro",
        "form.sizeFieldHint": "Vazio para o padrão; aceita caminhos como a.b.c.",
        "form.sizeSeparator": "Separador",
        "form.sizeSeparatorCustom": "Personalizado",
        "form.sizeSecond": "Segundo campo",
        "form.sizeSecondHint": "Opcional: enviar a proporção ou o nível em outro campo; deixe vazio para não enviar.",
        "form.sizeFieldWidth": "Nome do parâmetro: largura",
        "form.sizeFieldHeight": "Nome do parâmetro: altura",
        "form.sizeFieldAspect": "Nome do parâmetro: proporção",
        "form.sizeFieldResolution": "Nome do parâmetro: resolução",
        "seat.sizeAutoHelp": "Ativado, o modelo ajusta o tamanho conforme o pedido do usuário.",
        "seat.sizeStrictHelp": "Força o tamanho configurado (o original é mantido).",
        "form.paramSize": "Tamanho",
        "form.paramQuality": "Qualidade",
        "form.paramPrompt": "Prompt",
        "form.paramNegative": "Prompt negativo",
        "form.paramModel": "Modelo",
        "form.paramN": "Quantidade",
        "form.paramImage": "Imagem de referência",
        "form.paramLock": "Bloquear esta chave",
        "form.lockOn": "Bloqueada: a configuração ignora",
        "form.lockOff": "Desbloqueada: a configuração sobrescreve",
        "form.inputSettings": "Configurações de entrada",
        "form.outputSettings": "Configurações de saída",
        "form.paramsCommon": "Geral",
        "form.paramName": "Nome do parâmetro",
        "form.paramType": "Tipo",
        "form.paramDefault": "Valor padrão",
        "form.paramDescription": "Descrição",
        "form.paramExpose": "Expor",
        "form.paramOptions": "Opções",
        "form.paramNameHint": "Nome do campo enviado no corpo; a linha do prompt só pode ser renomeada",
        "form.paramDescriptionHint": "Mostrado ao modelo de conversa",
        "form.paramExposeHint": "Só as linhas expostas podem ser ajustadas via params",
        "form.paramOptionLabel": "Nome da opção",
        "form.paramOptionValue": "Valor",
        "form.paramOptionDefault": "Padrão",
        "form.paramAddOption": "Adicionar opção",
        "form.paramRemoveOption": "Remover esta opção",
        "form.paramActions": "Ações",
        "form.paramRowLockHint": "Bloqueada: a configuração não a altera",
        "form.paramAdd": "Adicionar parâmetro",
        "form.paramRemove": "Remover parâmetro",
        "form.paramConfirmRemove": "Excluir?",
        "form.paramDescPrompt": "Prompt da imagem",
        "form.paramDescNegative": "O que deve ser evitado",
        "form.paramDescModel": "Nome do modelo enviado na requisição",
        "form.paramDescN": "Imagens por requisição",
        "form.paramNameHintWorkflow": "O nome de um parâmetro de fluxo é só a chave vista pelo modelo",
        "form.paramNameRequired": "O nome do parâmetro não pode ficar vazio; sem ele a requisição não leva nome de modelo e este modelo não pode ser enviado",
        "form.paramWorkflowTableHint": "Exponha um parâmetro do fluxo para permitir que o modelo de chat o ajuste.",
        "form.paramsEmptyWorkflow": "Nenhum parâmetro analisado ainda. Cole um fluxo de trabalho e clique em «Analisar fluxo».",
        "form.paramsEmpty": "Este modelo ainda não tem parâmetros ajustáveis. Clique em «Adicionar parâmetro» para criar um.",
        "form.a1111ParamRowsHint": "Os padrões são enviados com a requisição; limpe um valor para seguir a configuração do WebUI",
        "form.qualitySupported": "Aceita qualidade",
        "form.qualityField": "Nome do parâmetro",
        "form.qualityOptionLabel": "Nome do nível",
        "form.qualityOptionValue": "Valor",
        "form.qualityOptionDefault": "Padrão",
        "form.qualityAddOption": "Adicionar nível",
        "form.qualityRemoveOption": "Remover este nível",
        "form.imageAs": "Codificação",
        "form.imageField": "Nome do campo",
        "form.imageSupported": "Aceita imagem de referência",
        "form.imageMode": "Várias imagens",
        "form.imageModeSingle": "Uma só",
        "form.imageModeArray": "Array",
        "form.imageModeNumbered": "Numeradas",
        "form.imageModeHint": "Uma só usa um campo; array põe todas as imagens nesse campo; numeradas expande em name / name_2 / name_3 …",
        "form.detectNeedsModels": "Adicione um modelo primeiro",
        "form.bulkConfigureAll": "Configurar todos os modelos",
        "form.bulkConfiguring": "Configurando…",
        "form.configureOne": "Configurar",
        "form.lockAll": "Bloquear tudo",
        "form.unlockAll": "Desbloquear tudo",
        "form.bulkConfigDone": "Configurado(s) {count} modelo(s); {unmatched} sem regra própria usam os padrões do protocolo (não gravados, não bloqueados)",
        "form.bulkConfigNone": "Estes modelos não têm regra própria: valem os padrões do protocolo, nada é gravado nem bloqueado",
        "form.bulkConfigSkipped": "Todas as chaves estão bloqueadas — a configuração não gravou nada",
        "errors.detectRule": "Falha na detecção de regras",
        "form.protocolMore": "Mais protocolos…",
        "form.detectProtocol": "Detectar protocolo",
        "form.detectProtocolBusy": "Detectando…",
        "form.detectProtocolTrying": "Tentando {path}…",
        "form.detectProtocolLastTried": "; última tentativa: {path}",
        "form.detectProtocolMatched": "Detectado: {protocol}",
        "form.detectProtocolCompatible": "Endpoint responde: {protocol}",
        "form.detectProtocolCustom": "Protocolo não reconhecido: mudado para Personalizado com as URL preenchidas",
        "form.detectProtocolProbe": "Detectado: {protocol} ({probe} retornou {shape})",
        "form.detectProtocolVerified": "A URL corresponde à predefinição {protocol}",
        "form.detectProtocolVerifiedProbe": "Lista de modelos acessível ({probe} retornou {shape})",
        "form.detectProtocolMismatch": "O endereço não parece {protocol} — seleção inalterada",
        "form.detectProtocolMismatchSuggested": "O endereço não parece {protocol}, e sim {suggested}. Seleção inalterada.",
        "form.detectProtocolNoKey": "Nenhuma chave de API utilizável (não preenchida ou não foi possível resolver): {probe} não consegue autenticar",
        "form.detectProtocolAuthFailed": "Falha na autenticação ({probe} retornou {status}): a chave é inválida, está ausente ou não tem permissão",
        "form.detectProtocolNoEndpoint": "Este endereço não tem esse endpoint ({probe} retornou {status})",
        "form.detectProtocolUnreachable": "Não foi possível conectar a {url}. Verifique se o serviço está iniciado e tente novamente.",
        "form.detectProtocolTimeout": "Tempo esgotado ao conectar a {url}. Verifique a rede ou o proxy e tente novamente.",
        "form.detectProtocolHttpError": "O servidor retornou {status} ({probe})",
        "form.detectProtocolIssueSuffix": "; {issue}",
        "form.detectProtocolSwitchedToCustom": "; mudado para Personalizado com as URL preenchidas",
        "form.probeShape.openai-data": "uma lista data",
        "form.probeShape.gemini-models": "uma lista models",
        "form.probeShape.array": "uma matriz",
        "form.probeShape.object": "um objeto JSON",
        "errors.detectProtocol": "Falha na detecção do protocolo",
        "protocolGroup.general": "Gerais",
        "protocolGroup.gateway": "Gateways",
        "protocolGroup.native": "APIs nativas",
        "protocolGroup.local": "Local",
        "protocolGroup.async": "Assíncrono",
        "protocol.openai-images": "OpenAI Images",
        "protocol.openai-responses": "OpenAI Responses",
        "protocol.openai-chat": "OpenAI Chat Completions",
        "protocol.openrouter-images": "OpenRouter Images",
        "protocol.google-gemini": "Google Gemini",
        "protocol.recraft": "Recraft",
        "protocol.ideogram": "Ideogram",
        "protocol.stability": "Stability AI",
        "protocol.dashscope-qwen-image": "Alibaba Qwen-Image",
        "protocol.dashscope-wanx": "Alibaba Wanx",
        "protocol.tokenhub-hy-image": "TokenHub Hy-Image",
        "protocol.a1111": "AUTOMATIC1111",
        "protocol.comfyui": "ComfyUI",
        "protocol.swarmui": "SwarmUI",
        "protocol.bfl": "Black Forest Labs",
        "protocol.fal": "fal.ai",
        "protocol.replicate": "Replicate",
        "protocol.modelscope": "ModelScope",
      },
    };
    // END GENERATED LOCALES

    const IMAGE_PREVIEW_TOKEN = /^[A-Za-z0-9_-]{1,8192}\.[A-Za-z0-9_-]{43}$/;
    const IMAGE_PREVIEW = '/api/mo-image/preview/';
    const EDITOR_PATH = '/api/mo-image/editor/';
    const IMAGE_ACTION_PATHS = {
      copy: 'M8 9a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2z M15 4V3H5a2 2 0 0 0-2 2v11h2',
      download: 'M12 3v12m-5-5 5 5 5-5 M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4',
      quote: 'M10 5H5a2 2 0 0 0-2 2v6h5c0 3-1 4-4 6 5 0 6-4 6-7z M21 5h-5a2 2 0 0 0-2 2v6h5c0 3-1 4-4 6 5 0 6-4 6-7z',
      inpaint: 'M10 14 19 3a1.6 1.6 0 0 1 2 2l-9 11 M11 15c-2-3-6-1-6 2 0 2-1 3-3 4 6 1 12-1 9-6Z',
      outpaint: 'M3 9V3h6M3 3l6 6 M15 3h6v6m0-6-6 6 M3 15v6h6m-6 0 6-6 M21 15v6h-6m6 0-6-6',
      camera: 'M3 8a2 2 0 0 1 2-2h3l2-3h4l2 3h3a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z M16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0'
    };
    const imageEditorModes = ['inpaint', 'outpaint', 'camera', 'layout'];

    function editorAction(store, key) {
      const { providerId, model } = store.active;
      const models = imageCatalog.capabilities.find(group => group.providerId === providerId)?.models || [];
      const match = models.find(item => (model === 'auto' || item.model === model) && item.editor?.modes.includes(key));
      if (match) return { key, provider: providerId, model: match.model };
    }
    function imageActions(store) {
      const actions = ['copy', 'download', 'quote'].map(key => ({ key }));
      for (const key of ['inpaint', 'outpaint', 'camera']) {
        const action = editorAction(store, key);
        if (action) actions.push(action);
      }
      return actions;
    }

    function pngBlob(canvas) {
      return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error()), 'image/png'));
    }

    function imageSurface(width, height) {
      if (width < 1 || height < 1 || width > 8192 || height > 8192 || width * height > 16777216) throw new Error('size');
      return Object.assign(document.createElement('canvas'), { width, height });
    }

    async function imageFile(img, png = false) {
      const src = img.currentSrc || img.src;
      const url = new URL(src, document.baseURI);
      let blob;
      if (url.protocol === 'blob:' || url.protocol === 'data:' || url.origin === new URL(document.baseURI).origin) {
        const response = await fetch(src);
        if (!response.ok) throw new Error();
        blob = await response.blob();
      }
      if (!/^image\/(png|jpeg|gif|webp)$/.test(blob?.type) || (png && blob.type !== 'image/png')) {
        const canvas = imageSurface(img.naturalWidth, img.naturalHeight);
        canvas.getContext('2d').drawImage(img, 0, 0);
        blob = await pngBlob(canvas);
      }
      const name = url.searchParams.get('path')?.split(/[\\/]/).pop() || 'image.' + blob.type.split('/')[1];
      return new File([blob], name, { type: blob.type });
    }

    // Keep DSH's inline dimensions, authorized attachment loader, drag and
    // lightbox intact. A single floating toolbar also covers older turns.
    function ChatImageViewer({ t, store, input, conversation, sessionId }) {
      const [target, setTarget] = React.useState(null);
      const [editing, setEditing] = React.useState(null);
      const [notice, setNotice] = React.useState('');
      const anchor = React.useRef(null);
      const bar = React.useRef(null);
      const actions = imageActions(store);
      React.useEffect(() => {
        if (!notice) return;
        const timeout = setTimeout(() => setNotice(''), 2200);
        return () => clearTimeout(timeout);
      }, [notice]);
      React.useEffect(() => {
        const find = element => {
          const img = element?.closest?.('img') || element?.closest?.('button,a')?.querySelector('img');
          if (!img?.naturalWidth || !img.closest('[data-chat-flow-kind="assistant-step"],[data-chat-flow-kind="user"],[data-mo-chat-image]')) return;
          if (img.closest('[data-tool], [data-chat-group-part="reasoning"], dialog, [role="dialog"]')) return;
          let scope = anchor.current?.parentElement;
          while (scope && !scope.querySelector('[data-chat-flow]')) scope = scope.parentElement;
          if (scope && !scope.contains(img)) return;
          return img;
        };
        const close = () => setTarget(null);
        const show = event => {
          if (bar.current?.contains(event.target)) return;
          const img = find(event.target);
          if (!img) return setTarget(old => old?.menu && event.type === 'pointerover' ? old : null);
          const menu = event.type === 'contextmenu';
          if (menu) { event.preventDefault(); event.stopPropagation(); }
          const rect = img.getBoundingClientRect();
          const x = menu ? event.clientX : rect.left + 8;
          const y = menu ? event.clientY : rect.top + 8;
          setTarget(old => !menu && old?.menu ? old : { img, menu, x, y });
        };
        const leave = event => {
          if (event.relatedTarget?.nodeType && (bar.current?.contains(event.relatedTarget) || find(event.relatedTarget))) return;
          setTarget(old => old?.menu ? old : null);
        };
        const outside = event => { if (!bar.current?.contains(event.target)) close(); };
        const key = event => { if (event.key === 'Escape') close(); };
        const listeners = { pointerover: show, focusin: show, contextmenu: show, pointerout: leave,
          pointerdown: outside, keydown: key, scroll: close };
        for (const [name, fn] of Object.entries(listeners)) document.addEventListener(name, fn, true);
        window.addEventListener('resize', close);
        return () => {
          for (const [name, fn] of Object.entries(listeners)) document.removeEventListener(name, fn, true);
          window.removeEventListener('resize', close);
        };
      }, []);
      React.useLayoutEffect(() => {
        if (!target || !bar.current) return;
        const el = bar.current;
        el.style.left = Math.max(5, Math.min(target.x, window.innerWidth - el.offsetWidth - 5)) + 'px';
        el.style.top = Math.max(5, Math.min(target.y, window.innerHeight - el.offsetHeight - 5)) + 'px';
        if (target.menu) el.querySelector('button')?.focus({ preventScroll: true });
      }, [target, actions.length]);
      async function perform(action) {
        const { img } = target;
        setTarget(null);
        try {
          if (action.key === 'copy') {
            await navigator.clipboard.write([new ClipboardItem({ 'image/png': imageFile(img, true) })]);
            setNotice(t('viewer.copied'));
          } else if (action.key === 'download') {
            const file = await imageFile(img);
            const href = URL.createObjectURL(file);
            Object.assign(document.createElement('a'), { href, download: file.name }).click();
            setTimeout(() => URL.revokeObjectURL(href), 30000);
          } else if (action.key === 'quote') {
            const file = await imageFile(img);
            if (!input?.addAttachments || !conversation?.createDrafts) throw new Error();
            const drafts = conversation.createDrafts(sessionId, [file], true);
            if (!input.addAttachments(drafts.map(draft => draft.id))) {
              conversation.releaseDraftAttachments(drafts);
              throw new Error();
            }
            setNotice(t('viewer.quoted'));
          } else {
            const turn = img.closest('[data-chat-turn]')?.dataset.chatTurn;
            setEditing({ ...action, img, turn });
          }
        } catch { setNotice(t('viewer.failed')); }
      }
      const menu = target?.menu;
      return h(React.Fragment, null, h('span', { ref: anchor, hidden: true }),
        target && !editing && createPortal(h('div', {
          ref: bar, role: menu ? 'menu' : 'toolbar', className: 'mo-image-tools', 'aria-label': t('viewer.actions'),
          onContextMenu: event => event.preventDefault(),
          onKeyDown: e => {
            if (!['ArrowDown', 'ArrowUp', 'ArrowRight', 'ArrowLeft'].includes(e.key)) return;
            e.preventDefault();
            const buttons = [...bar.current.querySelectorAll('button')];
            buttons[(buttons.indexOf(e.target) + (/Down|Right/.test(e.key) ? 1 : -1) + buttons.length) % buttons.length].focus();
          }
        }, actions.map((action, index) => {
          const label = t(`viewer.${action.key}`);
          return h('button', { type: 'button', key: action.key, 'data-mo-action': action.key, 'data-divider': index === 3 ? '' : undefined,
            role: menu ? 'menuitem' : undefined, title: label, 'aria-label': label, onClick: () => perform(action) },
          h('svg', { viewBox: '0 0 24 24', width: 17, height: 17, fill: 'none', stroke: 'currentColor', strokeWidth: 1.8,
            strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true }, h('path', { d: IMAGE_ACTION_PATHS[action.key] })),
          menu ? label : null);
        })), document.body),
        notice && createPortal(h('div', { className: 'mo-image-notice', role: 'status' }, notice), document.body),
        editing && h(ImageEditor, { t, request: editing, onClose: () => setEditing(null),
          onDone: result => recordEdit(sessionId, editing.turn, result) }));
    }

    async function editorRequest(path, init) {
      const response = await fetch(EDITOR_PATH + path, { cache: 'no-store', ...init });
      const data = await response.json();
      if (!response.ok) throw Object.assign(new Error(), { issue: data.error, detail: data.message });
      return data;
    }

    function drawStroke(ctx, points, brush, erase) {
      ctx.save();
      ctx.globalCompositeOperation = erase ? 'destination-out' : 'source-over';
      ctx.strokeStyle = '#ff496d';
      ctx.lineCap = ctx.lineJoin = 'round';
      ctx.lineWidth = brush;
      ctx.beginPath();
      ctx.moveTo(...points[0]);
      if (points.length === 1) ctx.lineTo(points[0][0] + .01, points[0][1]);
      else for (const point of points) ctx.lineTo(...point);
      ctx.stroke();
      ctx.restore();
    }

    // Keep the translucent UI overlay separate from the full-resolution PNGs.
    async function editorFiles(image, layer, pads, format, pose) {
      const { left, right, top, bottom } = pads;
      const w = image.naturalWidth, h = image.naturalHeight;
      const canvas = imageSurface(w + left + right, h + top + bottom);
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(image, left, top);
      const source = await pngBlob(canvas);
      if (source.size > 15 * 1024 * 1024) throw Object.assign(new Error(), { issue: 'size' });
      const body = new FormData();
      body.append('image', source, 'image.png');
      if (pose) {
        for (const [key, value] of Object.entries(cameraValues(pose))) body.append(key, String(value));
        return body;
      }
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (layer) ctx.drawImage(layer, 0, 0);
      else {
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.clearRect(left, top, w, h);
      }
      let any = false, all = true;
      for (let y = 0; y < canvas.height; y += 128) {
        const strip = ctx.getImageData(0, y, canvas.width, Math.min(128, canvas.height - y));
        const data = strip.data;
        for (let i = 0; i < data.length; i += 4) {
          const painted = data[i + 3] >= 128;
          any ||= painted;
          all &&= painted;
          data[i] = data[i + 1] = data[i + 2] = format !== 'alpha' && painted === (format === 'white') ? 255 : 0;
          data[i + 3] = format === 'alpha' && painted ? 0 : 255;
        }
        ctx.putImageData(strip, 0, y);
      }
      if (!any || all) throw Object.assign(new Error(), { issue: 'empty' });
      const mask = await pngBlob(canvas);
      if (mask.size > 15 * 1024 * 1024 || format === 'alpha' && mask.size >= 4194304)
        throw Object.assign(new Error(), { issue: 'size' });
      body.append('mask', mask, 'mask.png');
      return body;
    }

    // One gesture produces one selection. History shares the unchanged geometry,
    // including eraser paths in each selection's own coordinate system.
    function maskRegion(points, brush) {
      let [left, top] = points[0], right = left, bottom = top;
      for (const [x, y] of points) {
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
      }
      return { points, brush, cuts: [], x: 0, y: 0, left: left - brush / 2, top: top - brush / 2,
        width: right - left + brush, height: bottom - top + brush };
    }
    function touchesStroke({ points, brush }, x, y) {
      let [a, b] = points[0];
      for (const [c, d] of points) {
        const dx = c - a, dy = d - b;
        const u = Math.max(0, Math.min(1, ((x - a) * dx + (y - b) * dy) / (dx * dx + dy * dy || 1)));
        if ((x - a - u * dx) ** 2 + (y - b - u * dy) ** 2 <= (brush / 2) ** 2) return true;
        a = c;
        b = d;
      }
      return false;
    }
    function maskHit(regions, [px, py]) {
      for (let i = regions.length - 1; i >= 0; i--) {
        const r = regions[i], x = px - r.x, y = py - r.y;
        if (x < r.left || x > r.left + r.width || y < r.top || y > r.top + r.height) continue;
        if ((!r.brush || touchesStroke(r, x, y)) && !r.cuts.some(c => touchesStroke(c, x + c.x, y + c.y))) return i;
      }
      return -1;
    }
    function changeMask({ initial, tool, brush, points, index, edge }, point, width, height) {
      const start = points[0];
      if (tool === 'move') {
        const r = initial[index];
        if (!r) return initial;
        if (edge && !r.brush) {
          const dx = point[0] - start[0], dy = point[1] - start[1];
          const left = r.left + r.x, top = r.top + r.y;
          const right = left + r.width, bottom = top + r.height;
          const x1 = edge.includes('w') ? Math.max(0, Math.min(right - 1, left + dx)) : left;
          const x2 = edge.includes('e') ? Math.max(left + 1, Math.min(width, right + dx)) : right;
          const y1 = edge.includes('n') ? Math.max(0, Math.min(bottom - 1, top + dy)) : top;
          const y2 = edge.includes('s') ? Math.max(top + 1, Math.min(height, bottom + dy)) : bottom;
          if (x1 === left && x2 === right && y1 === top && y2 === bottom) return initial;
          const rect = maskRegion([[x1, y1], [x2, y2]], 0);
          return initial.map(item => item === r ? rect : item);
        }
        const offset = (v, delta, min, max) => Math.min(Math.max(max, v), Math.max(Math.min(min, v), v + Math.round(delta)));
        const x = offset(r.x, point[0] - start[0], -r.left, width - r.left - r.width);
        const y = offset(r.y, point[1] - start[1], -r.top, height - r.top - r.height);
        return x === r.x && y === r.y ? initial : initial.map(item => item === r ? { ...r, x, y } : item);
      }
      if (tool === 'rect') {
        const rect = maskRegion([start, point], 0);
        return rect.width && rect.height ? [...initial, rect] : initial;
      }
      const last = points[points.length - 1];
      if (last[0] !== point[0] || last[1] !== point[1]) points.push(point);
      const line = maskRegion(points.slice(), brush);
      if (tool !== 'erase') return [...initial, line];
      let changed = false;
      const next = initial.map(r => {
        if (!r.brush) return r;
        const left = r.x + r.left, top = r.y + r.top;
        if (line.left > left + r.width || line.left + line.width < left
          || line.top > top + r.height || line.top + line.height < top) return r;
        changed = true;
        return { ...r, cuts: [...r.cuts, { points: line.points, brush, x: r.x, y: r.y }] };
      });
      return changed ? next : initial;
    }
    function paintMask(canvas, regions, scratch) {
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const r of regions) {
        // Erase only from this region so moving a cutout cannot punch a hole in another stroke.
        const isolated = r.cuts.length > 0;
        if (isolated && !scratch.current) scratch.current = imageSurface(canvas.width, canvas.height);
        const target = isolated ? scratch.current.getContext('2d') : ctx;
        if (isolated) target.clearRect(0, 0, canvas.width, canvas.height);
        target.save();
        target.translate(r.x, r.y);
        if (r.brush) drawStroke(target, r.points, r.brush, false);
        else {
          target.fillStyle = '#ff496d';
          target.fillRect(r.left, r.top, r.width, r.height);
        }
        for (const cut of r.cuts) {
          target.save();
          target.translate(-cut.x, -cut.y);
          drawStroke(target, cut.points, cut.brush, true);
          target.restore();
        }
        target.restore();
        if (isolated) ctx.drawImage(scratch.current, 0, 0);
      }
    }

    const zeroPads = { top: 0, bottom: 0, left: 0, right: 0 };
    function resizedPads({ initial, edge, scale, start }, x, y) {
      const result = { ...initial };
      const adjust = (side, delta) => { result[side] = Math.min(8192, Math.max(0, initial[side] + Math.round(delta * scale))); };
      if (edge.includes('w')) adjust('left', start[0] - x);
      if (edge.includes('e')) adjust('right', x - start[0]);
      if (edge.includes('n')) adjust('top', start[1] - y);
      if (edge.includes('s')) adjust('bottom', y - start[1]);
      return Object.keys(initial).some(k => result[k] !== initial[k]) ? result : initial;
    }
    const frameEdges = ['n', 's', 'w', 'e', 'nw', 'ne', 'sw', 'se'];
    function frameGrip(edge, disabled, compact = false) {
      const horizontal = edge === 'n' || edge === 's', vertical = edge === 'e' || edge === 'w';
      const size = compact ? 14 : 20;
      const center = compact ? 'calc(50% - 7px)' : 10;
      return h('span', { key: edge, 'data-mo-edge': edge, 'aria-hidden': true, style: {
        cursor: disabled ? 'default' : edge + '-resize',
        [edge.includes('w') ? 'left' : 'right']: horizontal ? center : -size / 2,
        [edge.includes('n') ? 'top' : 'bottom']: vertical ? center : -size / 2,
        width: horizontal && !compact ? 'calc(100% - 20px)' : size,
        height: vertical && !compact ? 'calc(100% - 20px)' : size,
        '--grip-width': horizontal ? '28px' : vertical ? '5px' : undefined,
        '--grip-height': vertical ? '28px' : horizontal ? '5px' : undefined
      } });
    }
    const MASK_TOOL_PATHS = {
      brush: 'M9 13 18.3 3.6a2 2 0 0 1 2.8 2.8L12 16M9 13c-4-.2-3 5-6.5 6.5C8 22 13 20 12 16Z',
      erase: 'M10 20H7l-4-4a2 2 0 0 1 0-3l10-10a2 2 0 0 1 3 0l5 5a2 2 0 0 1 0 3l-9 9H9M7 9l8 8M11 20h10',
      rect: 'M3 7V4h3M10 4h4M18 4h3v3M21 11v2M21 17v3h-3M14 20h-4M6 20H3v-3M3 13v-2',
      move: 'M12 2v20M2 12h20M9 5l3-3 3 3M9 19l3 3 3-3M5 9l-3 3 3 3M19 9l3 3-3 3'
    };
    function editorStep(history, value, replace = false) {
      if (value === history.steps[history.index]) return history;
      const steps = history.steps.slice(0, history.index + (replace ? 0 : 1));
      steps.push(value);
      return { steps, index: steps.length - 1 };
    }
    const cameraPresets = {
      front: [0, 0], frontLeft: [315, 0], frontRight: [45, 0], leftSide: [270, 0],
      rightSide: [90, 0], back: [180, 0], high: [0, 60], low: [0, -30]
    };
    const initialCamera = { yaw: 45, pitch: 0, distance: 1 };
    const wrapAngle = angle => (angle % 360 + 360) % 360;
    const signedAngle = angle => wrapAngle(angle + 180) - 180;
    function moveCamera(pose, yaw, pitch, distance) {
      return {
        yaw: wrapAngle(pose.yaw + yaw),
        pitch: signedAngle(pose.pitch + pitch),
        distance: Math.max(.55, Math.min(1.8, pose.distance + distance))
      };
    }
    function cameraValues(pose) {
      // Crossing a pole reverses the horizontal bearing and turns the camera upside down.
      const flipped = Math.abs(pose.pitch) > 90;
      const pitch = flipped ? Math.sign(pose.pitch) * (180 - Math.abs(pose.pitch)) : pose.pitch;
      return {
        yaw: wrapAngle(Math.round(pose.yaw) + (flipped ? 180 : 0)), pitch: Math.round(pitch),
        distance: +pose.distance.toFixed(2), ...(flipped ? { roll: 180 } : {})
      };
    }

    const cameraDirections = ['front', 'frontRight', 'rightSide', 'backRight', 'back', 'backLeft', 'leftSide', 'frontLeft'];
    function cameraPreview(pose, aspect) {
      const rad = Math.PI / 180;
      const rx = -pose.pitch, ry = -pose.yaw;
      const sx = Math.sin(rx * rad), cx = Math.cos(rx * rad);
      const sy = Math.sin(ry * rad), cy = Math.cos(ry * rad);
      const right = -sy * cx, up = -sx, front = cy * cx;
      const x = 13 * right, y = -13 * up;
      const zoom = Math.sqrt(.55 / pose.distance);

      // Project the four corners of a unit-height print at the closest zoom.
      // Fit both axes independently so wide photos and portraits keep their
      // full frame, including the edge closest to the viewer.
      const depth = 2 * Math.max(1, aspect);
      let w = 80 / aspect, h = 94, left = 0, rightmost = 0;
      for (const u of [-aspect / 2, aspect / 2]) {
        for (const v of [-.5, .5]) {
          const z = v * sx - u * sy * cx;
          const factor = depth / (depth - z);
          const px = u * cy * factor, py = (v * cx + u * sy * sx) * factor;
          left = Math.min(left, px);
          rightmost = Math.max(rightmost, px);
          if (px) w = Math.min(w, (47 - Math.sign(px) * x) / Math.abs(px));
          if (py) h = Math.min(h, (47 - Math.sign(py) * y) / Math.abs(py));
        }
      }
      // Keep the projected right edge clear of the inset. Move the photo only
      // as far as necessary and shrink it only when the whole width cannot fit.
      const unit = 'min(' + w * zoom + 'cqw,' + h * zoom + 'cqh, (97cqw - var(--mo-map-size) - 14px) / '
        + Math.max(.001, rightmost - left) + ')';
      const size = length => 'calc(' + unit + ' * ' + length + ')';
      const offset = 'min(' + x + 'cqw, 50cqw - var(--mo-map-size) - 14px - ' + size(rightmost) + ')';
      const values = cameraValues(pose);
      return {
        values, direction: cameraDirections[Math.round(values.yaw / 45) % 8],
        right, up, front,
        style: {
          width: size(aspect), aspectRatio: String(aspect),
          transform: 'translate3d(' + offset + ',' + y + 'cqh,0) perspective(' + size(depth)
            + ') rotateX(' + rx + 'deg) rotateY(' + ry + 'deg)',
          '--mo-edge-x': right > 0 ? '100%' : '0%', '--mo-edge-y': up > 0 ? '0%' : '100%'
        }
      };
    }

    // Fixed oblique view. The near arc is the front of the reference photo.
    function CameraMap({ image, preview }) {
      const { right, up, front, values } = preview;
      const radius = 44 + (values.distance - .55) * 13;
      const x = radius * right, ground = radius * front * .55;
      const y = ground - radius * up * .8;
      const angle = Math.atan2(-y, -x) * 180 / Math.PI;
      const length = Math.hypot(x, y);
      return h('svg', { className: 'mo-camera-map', viewBox: '-80 -71 160 142', 'aria-hidden': true },
        h('ellipse', { rx: radius, ry: radius * .55, fill: '#92b9f009', stroke: '#6481a6', strokeDasharray: '3 4' }),
        h('path', { d: 'M-' + radius + ' 0 a' + radius + ' ' + radius * .55 + ' 0 0 0 ' + 2 * radius + ' 0',
          stroke: '#8ba6ca', fill: 'none' }),
        h('path', { d: 'M-4 ' + radius * .55 + 'h8l-4 5z', fill: '#b9d5f4' }),
        Math.abs(y - ground) > 2 && h('g', null,
          h('line', { x1: x, x2: x, y1: ground, y2: y, stroke: '#92c8ff', strokeDasharray: '3 3' }),
          h('circle', { cx: x, cy: ground, r: 2.5, fill: '#9dd5ff' })),
        h('rect', { x: -14, y: -11, width: 28, height: 22, rx: 3, fill: '#34435b', stroke: '#d1ddef' }),
        h('image', { href: image.src, x: -13, y: -10, width: 26, height: 20 }),
        h('g', { transform: 'translate(' + x + ' ' + y + ') rotate(' + angle + ')' },
          length > 14 && h('path', { d: 'M8 0 L' + length + ' -8 v16 Z', fill: '#69b9ff42', stroke: '#80caff99' }),
          h('g', { fill: '#83ceff', stroke: '#101c2b', strokeWidth: 1.5, strokeLinejoin: 'round' },
            h('rect', { x: -11, y: -7, width: 16, height: 14, rx: 3 }),
            h('path', { d: 'M5 -3 L12 -7 V7 L5 3Z' }),
            h('circle', { cx: -6, cy: -2, r: 1.6, fill: '#163658', stroke: 'none' }))));
    }

    function CameraControls({ t, image, pose, setPose, busy }) {
      const viewport = React.useRef(null);
      const transition = React.useRef(0);
      const [frame, setFrame] = React.useState(null);
      const drag = React.useRef(null);
      const keys = React.useRef(new Set());
      const timer = React.useRef(0);
      const [dragging, setDragging] = React.useState(false);
      const aspect = image.naturalWidth / image.naturalHeight;
      const preview = cameraPreview(frame || pose, aspect);
      const { values } = preview;
      const heading = t(`viewer.${preview.direction}`);
      const elevation = values.pitch > 0 ? t('viewer.high') : values.pitch < 0 ? t('viewer.low') : '';
      function takeControl() {
        if (!frame) return;
        cancelAnimationFrame(transition.current);
        setPose(frame);
        setFrame(null);
      }
      function selectView(yaw, pitch) {
        cancelAnimationFrame(transition.current);
        // Interpolate one pose for both views. Submission always uses the selected preset.
        const from = frame || pose;
        const turn = signedAngle(yaw - from.yaw), rise = signedAngle(pitch - from.pitch);
        if ((turn || rise) && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
          const start = performance.now(), duration = 145 + Math.max(Math.abs(turn), Math.abs(rise));
          function animate(now) {
            const t = Math.max(0, (now - start) / duration);
            if (t >= 1) { setFrame(null); return; }
            const step = t * t * (3 - 2 * t);
            setFrame(moveCamera(from, turn * step, rise * step, 0));
            transition.current = requestAnimationFrame(animate);
          }
          animate(start);
        } else {
          setFrame(null);
        }
        setPose({ ...pose, yaw, pitch });
        viewport.current.focus({ preventScroll: true });
      }
      const stop = () => {
        keys.current.clear();
        cancelAnimationFrame(timer.current);
        timer.current = 0;
        drag.current = null;
        setDragging(false);
      };
      React.useEffect(() => {
        if (busy) { stop(); setFrame(null); return; }
        viewport.current.focus({ preventScroll: true });
        window.addEventListener('blur', stop);
        return () => {
          window.removeEventListener('blur', stop);
          cancelAnimationFrame(timer.current);
          cancelAnimationFrame(transition.current);
        };
      }, [busy]);
      function keyChange(e) {
        const code = e.code;
        if (busy || !['KeyA', 'KeyD', 'KeyW', 'KeyS', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(code)) return;
        if (e.type === 'keydown' && (e.ctrlKey || e.altKey || e.metaKey)) return;
        e.preventDefault();
        e.stopPropagation();
        const held = keys.current;
        if (e.type === 'keyup') {
          held.delete(code);
          if (!held.size) {
            cancelAnimationFrame(timer.current);
            timer.current = 0;
          }
          return;
        }
        if (held.has(code)) return;
        takeControl();
        held.add(code);
        if (timer.current) return;
        let previous = performance.now() - 32;
        function tick(now) {
          if (!held.size) { timer.current = 0; return; }
          const dt = Math.max(0, Math.min(50, now - previous)) / 1000;
          previous = now;
          const turn = Number(held.has('KeyD') || held.has('ArrowRight')) - Number(held.has('KeyA') || held.has('ArrowLeft'));
          const rise = Number(held.has('ArrowUp')) - Number(held.has('ArrowDown'));
          const dolly = Number(held.has('KeyS')) - Number(held.has('KeyW'));
          setPose(old => moveCamera(old, turn * dt * 100, rise * dt * 80, dolly * dt * .8));
          timer.current = requestAnimationFrame(tick);
        }
        tick(performance.now());
      }
      function start(e) {
        if (busy || !e.isPrimary || (e.button !== 2 && e.pointerType !== 'touch')) return;
        e.preventDefault();
        e.currentTarget.focus({ preventScroll: true });
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
        takeControl();
        setDragging(true);
      }
      function move(e) {
        if (drag.current?.id !== e.pointerId || busy) return;
        const dx = (e.clientX - drag.current.x) * 300 / e.currentTarget.clientWidth;
        const dy = (drag.current.y - e.clientY) * 180 / e.currentTarget.clientHeight;
        drag.current.x = e.clientX;
        drag.current.y = e.clientY;
        setPose(old => moveCamera(old, dx, dy, 0));
      }
      const finish = e => {
        if (drag.current?.id !== e.pointerId) return;
        drag.current = null;
        setDragging(false);
      };
      return h(React.Fragment, null,
        h('div', { ref: viewport, className: 'mo-camera-viewport', tabIndex: 0, role: 'group',
          'aria-label': t('viewer.cameraHint'), 'data-dragging': dragging ? '' : undefined,
          'data-turning': frame ? '' : undefined,
          onContextMenu: e => { e.preventDefault(); e.stopPropagation(); },
          onPointerDown: start, onPointerMove: move, onPointerUp: finish, onPointerCancel: finish, onLostPointerCapture: finish,
          onKeyDown: keyChange, onKeyUp: keyChange, onBlur: stop },
        h('div', { className: 'mo-camera-readout' },
          h('output', { 'aria-live': 'off' }, t('viewer.cameraPosition', values), values.roll ? '　↻ 180°' : ''),
          h('span', null, [heading, elevation].filter(Boolean).join(' · '))),
        h('div', { className: 'mo-camera-stage' },
          h('div', { className: 'mo-camera-photo', style: preview.style },
            h('img', { src: image.src, alt: t('viewer.cameraDiagram'), draggable: false }),
            h('div', { className: 'mo-camera-back' })),
          h(CameraMap, { image, preview }))),
        h('fieldset', { className: 'mo-camera-presets', disabled: busy },
          Object.entries(cameraPresets).map(([key, [yaw, pitch]]) => h('button', {
            key, type: 'button', 'data-mo-preset': key,
            'aria-pressed': !values.roll && values.yaw === yaw && values.pitch === pitch,
            onClick: () => selectView(yaw, pitch)
          }, t(`viewer.${key}`)))));
    }

    const layoutColors = ['#659fff', '#ffac65', '#41ceb2', '#cb97ff', '#ff849d', '#d3cf64'];
    const layoutRatios = { '1:1': [1024, 1024], '4:3': [1152, 864], '3:4': [864, 1152],
      '16:9': [1536, 864], '9:16': [864, 1536] };
    const layoutBox = ({ left, top, width, height, x, y }) =>
      [left + x, top + y, left + x + width, top + y + height];

    async function layoutFile(blob) {
      if (!/^image\/(png|jpeg|webp|gif)$/.test(blob.type)) throw new Error();
      const url = URL.createObjectURL(blob);
      try {
        const img = new Image();
        img.src = url;
        await img.decode();
        const width = img.naturalWidth, height = img.naturalHeight;
        const canvas = imageSurface(width, height);
        canvas.getContext('2d').drawImage(img, 0, 0);
        const png = await pngBlob(canvas);
        if (png.size > 15 * 1024 * 1024) throw new Error('size');
        return { png, width, height };
      } finally { URL.revokeObjectURL(url); }
    }

    function LayoutImage({ file }) {
      const ref = React.useRef(null);
      React.useLayoutEffect(() => {
        const url = URL.createObjectURL(file.png);
        ref.current.src = url;
        return () => URL.revokeObjectURL(url);
      }, [file]);
      return h('img', { ref, alt: '', draggable: false });
    }

    async function layoutFiles({ background, ratio, items, prompt }, { byteLimit, maxRefs }) {
      const body = new FormData();
      const regions = items.map(row => ({ box: layoutBox(row.shape), text: row.text }));
      let image = background?.png;
      if (!image && items.filter(row => row.file).length < maxRefs) {
        // Only send a diagram when it won't displace a real reference.
        const [w, h] = layoutRatios[ratio];
        const canvas = imageSurface(w, h);
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, w, h);
        ctx.lineWidth = 3;
        ctx.font = 'bold 24px sans-serif';
        regions.forEach(({ box: [l, t, r, b] }, i) => {
          const x = l * w / 1000, y = t * h / 1000;
          const color = layoutColors[i % layoutColors.length];
          ctx.strokeStyle = color;
          ctx.fillStyle = color + '25';
          ctx.fillRect(x, y, (r - l) * w / 1000, (b - t) * h / 1000);
          ctx.strokeRect(x, y, (r - l) * w / 1000, (b - t) * h / 1000);
          ctx.fillStyle = '#202631';
          ctx.fillText(String(i + 1), x + 6, y + 26);
        });
        image = await pngBlob(canvas);
      }
      let bytes = image?.size || 0;
      if (image) body.append('image', image, 'image.png');
      items.forEach(({ file }, index) => {
        if (!file) return;
        bytes += file.png.size;
        body.append('ref-' + index, file.png, 'ref-' + index + '.png');
      });
      if (bytes > byteLimit) throw Object.assign(new Error(), { issue: 'layoutSize' });
      body.append('layout', JSON.stringify({ background: !!background, regions, size: layoutRatios[ratio].join('x') }));
      body.append('prompt', prompt);
      return body;
    }

    function LayoutControls({ t, draft, busy, submit, report, clearIssue }) {
      const limit = draft.maxRefs;
      const [history, setHistory] = React.useState({ index: 0,
        steps: [{ background: null, items: [], ratio: '1:1', prompt: draft.prompt || '' }] });
      const [active, select] = React.useState(0);
      const [loading, setLoading] = React.useState(!!draft.source);
      const [ghost, setGhost] = React.useState(null);
      const gesture = React.useRef(null);
      const typing = React.useRef(null);
      const current = history.steps[history.index];
      const { items, background, prompt, ratio } = current;
      const index = Math.min(active, items.length - 1);
      const selected = items[index];
      const tabs = React.useRef(null);
      React.useLayoutEffect(() => {
        const group = tabs.current, tab = group?.children[index];
        if (!tab) return;
        const y = tab.getBoundingClientRect().top - group.getBoundingClientRect().top;
        if (y < 0) group.scrollTop += y;
        else if (y + tab.offsetHeight > group.clientHeight) group.scrollTop += y + tab.offsetHeight - group.clientHeight;
      }, [index]);
      const used = Number(!!background) + items.filter(row => row.file).length;
      const full = used >= limit;
      const locked = busy || loading;
      const [width, height] = background ? [background.width, background.height] : layoutRatios[ratio];
      const incomplete = !items.length || items.some(row => !row.text.trim() && !row.file);
      const tooLong = items.reduce((sum, item) => sum + item.text.length, prompt.length) > 16000;
      const patch = (fields, group) => {
        const merge = !!group && typing.current === group;
        typing.current = group;
        setHistory(old => {
          const next = editorStep(old, { ...old.steps[old.index], ...fields }, merge);
          return next.steps.length > 25 ? { steps: next.steps.slice(-25), index: 24 } : next;
        });
        clearIssue();
      };
      const update = (i, fields, group) => patch({ items: items.map((row, n) => n === i ? { ...row, ...fields } : row) }, group);
      const add = shape => {
        if (locked) return;
        patch({ items: [...items, { shape, text: '', file: null }] });
        select(items.length);
      };
      const remove = () => {
        if (!selected || locked) return;
        patch({ items: items.filter((_, i) => i !== index) });
        select(Math.max(0, index - 1));
      };
      const travel = delta => {
        if (locked || gesture.current) return;
        typing.current = null;
        setHistory(old => ({ ...old, index: Math.max(0, Math.min(old.steps.length - 1, old.index + delta)) }));
        clearIssue();
      };
      React.useEffect(() => {
        if (!draft.source) return;
        const controller = new AbortController();
        (async () => {
          const response = await fetch(EDITOR_PATH + draft.id + '/source', { signal: controller.signal });
          if (!response.ok) throw new Error();
          const background = await layoutFile(await response.blob());
          if (!controller.signal.aborted) setHistory({ steps: [{ ...current, background }], index: 0 });
        })().catch(() => { if (!controller.signal.aborted) report({ issue: 'source' }); })
          .finally(() => { if (!controller.signal.aborted) setLoading(false); });
        return () => controller.abort();
      }, [draft.id]);
      async function attach(i, blob) {
        if (!blob || locked || gesture.current) return;
        if (full && !(i < 0 ? background : items[i]?.file)) return report({ issue: 'layoutFull' });
        setLoading(true);
        try {
          const file = await layoutFile(blob);
          if (i < 0) patch({ background: file });
          else { update(i, { file }); select(i); }
        } catch (error) { report({ issue: error.message === 'size' ? 'layoutSize' : 'source' }); }
        finally { setLoading(false); }
      }
      const dropZone = i => ({
        onDragOver: e => e.preventDefault(),
        onDrop: e => { e.preventDefault(); e.stopPropagation(); attach(i, e.dataTransfer.files[0]); },
        onPaste: e => {
          if (!e.clipboardData.files.length) return;
          e.preventDefault();
          attach(i, e.clipboardData.files[0]);
        }
      });
      const fileSlot = (i, file, label) => h('div', { className: 'mo-layout-file', ...dropZone(i),
        title: full && !file ? t('viewer.layoutFull') : undefined },
        h('label', null, file ? h(LayoutImage, { file }) : h('span', { 'aria-hidden': true }, '+'),
          h('span', null, label),
          h('input', { type: 'file', disabled: full && !file, accept: 'image/png,image/jpeg,image/webp,image/gif', 'aria-label': label,
            onChange: e => { attach(i, e.target.files[0]); e.target.value = ''; } })),
        file && h('button', { type: 'button', 'aria-label': t('action.delete') + ' · ' + label,
          onClick: () => i < 0 ? patch({ background: null }) : update(i, { file: null }) }, '×'));
      function point(e, rect) {
        const coord = v => Math.max(0, Math.min(1000, Math.round(1000 * v)));
        return [coord((e.clientX - rect.left) / rect.width), coord((e.clientY - rect.top) / rect.height)];
      }
      function begin(e) {
        if (locked || gesture.current || !e.isPrimary || e.button !== 0) return;
        const box = e.target.closest('[data-layout-box]');
        const i = box ? Number(box.dataset.layoutBox) : -1;
        const rect = e.currentTarget.getBoundingClientRect();
        if (i >= 0) select(i);
        gesture.current = { id: e.pointerId, rect, tool: i < 0 ? 'rect' : 'move', index: i,
          points: [point(e, rect)], initial: items.map(item => item.shape), edge: e.target.dataset.moEdge };
        e.currentTarget.setPointerCapture(e.pointerId);
      }
      function cancel() { gesture.current = null; setGhost(null); }
      function drag(e) {
        const g = gesture.current;
        if (!g || g.id !== e.pointerId || locked) return;
        const shapes = changeMask(g, point(e, g.rect), 1000, 1000);
        const i = g.index < 0 ? items.length : g.index;
        const shape = shapes[i];
        const valid = shape && shape.width * g.rect.width >= 8000 && shape.height * g.rect.height >= 8000;
        if (e.type !== 'pointerup') return setGhost(valid ? { i, shape } : null);
        cancel();
        if (!valid || shapes === g.initial) return;
        if (g.index < 0) add(shape);
        else update(i, { shape });
      }
      function shortcut(e) {
        if (locked || gesture.current || e.target.matches('input,textarea,select')) return;
        const key = e.key.toLowerCase();
        if ((e.ctrlKey || e.metaKey) && (key === 'z' || key === 'y')) travel(key === 'y' || e.shiftKey ? 1 : -1);
        else if (e.key === 'Delete') remove();
        else return;
        e.preventDefault();
        e.stopPropagation();
      }
      const rows = ghost?.i === items.length ? [...items, { shape: ghost.shape }] : items;
      const color = i => layoutColors[i % layoutColors.length];
      const number = i => h('span', { className: 'mo-layout-number', style: { background: color(i) } }, i + 1);
      const boxes = rows.map((row, i) => {
        const shape = ghost?.i === i ? ghost.shape : row.shape;
        const [x, y] = layoutBox(shape);
        const chosen = i === index && ghost?.i !== items.length;
        return h('div', { key: i, 'data-layout-box': i, 'data-active': chosen ? '' : undefined, ...dropZone(i),
          style: { left: x / 10 + '%', top: y / 10 + '%', width: shape.width / 10 + '%', height: shape.height / 10 + '%',
            '--color': color(i), background: color(i) + '29' } },
          h('div', { className: 'mo-layout-inside' }, row.file && h(LayoutImage, { file: row.file }),
            number(i), row.text && h('span', { className: 'mo-layout-caption' }, row.text)),
          chosen && !locked && frameEdges.map(edge => frameGrip(edge, false, true)));
      });
      const addDefault = () => {
        const offset = 60 + items.length % 5 * 70;
        add(maskRegion([[offset, offset], [offset + 380, offset + 380]], 0));
      };
      const label = t('viewer.layoutArea');
      return h(React.Fragment, null,
        h('fieldset', { disabled: locked, className: 'mo-layout-fields', onKeyDown: shortcut },
          h('div', { className: 'mo-layout-left' },
            h('div', { className: 'mo-layout-bar' },
              background ? h('span', null, width + ' × ' + height) :
                h('select', { 'aria-label': t('seat.sizeAspect'), value: ratio,
                  onChange: e => patch({ ratio: e.target.value }) },
                  Object.keys(layoutRatios).map(value => h('option', { key: value }, value))),
              h('button', { type: 'button', disabled: !history.index, onClick: () => travel(-1) }, t('viewer.undo')),
              h('button', { type: 'button', disabled: history.index === history.steps.length - 1, onClick: () => travel(1) }, t('viewer.redo')),
              h('button', { type: 'button', 'data-layout-add': '', onClick: addDefault }, '+ ' + t('viewer.layoutAdd'))),
            h('div', { className: 'mo-layout-view' },
              h('div', { className: 'mo-edit-stage mo-layout-stage', tabIndex: 0, ...dropZone(-1),
                style: { width: 'min(100%, ' + width / height * 100 + 'cqh)', aspectRatio: width + '/' + height,
                  cursor: locked ? 'default' : 'crosshair' },
                onPointerDown: begin, onPointerMove: drag, onPointerUp: drag, onPointerCancel: cancel, onLostPointerCapture: cancel },
                background && h(LayoutImage, { file: background }),
                !rows.length && h('span', { className: 'mo-layout-guide' }, t('viewer.layoutDraw')), boxes))),
          h('div', { className: 'mo-layout-right' },
            h('div', { className: 'mo-layout-card' },
              h('strong', { 'data-layout-usage': '' }, t('viewer.layoutUsage', { used, limit })),
              fileSlot(-1, background, t('viewer.layoutBackground')),
              h('textarea', { rows: 2, placeholder: t('viewer.layoutScene'), 'aria-label': t('viewer.layoutScene'),
                value: prompt, maxLength: 16000, onChange: e => patch({ prompt: e.target.value }, 'prompt'),
                onBlur: () => { typing.current = null; } })),
            h('div', { className: 'mo-layout-card' },
              h('div', { className: 'mo-layout-bar' },
                h('strong', null, label + '　' + items.length),
                selected && h('button', { type: 'button', 'data-layout-delete': '', onClick: remove }, t('action.delete'))),
              !selected ? h('span', { className: 'mo-layout-hint' }, t('viewer.layoutHelp'))
                : h(React.Fragment, null,
                  h('div', { className: 'mo-layout-tabs', ref: tabs }, items.map((row, i) =>
                    h('button', { type: 'button', key: i, 'aria-pressed': i === index,
                      'aria-label': label + ' ' + (i + 1), title: row.text || label + ' ' + (i + 1),
                      onClick: () => select(i) }, number(i)))),
                  fileSlot(index, selected.file, t('viewer.layoutRef')),
                  h('textarea', { key: index, rows: 3, 'aria-label': t('viewer.layoutText'),
                    maxLength: 16000, placeholder: t('viewer.layoutText'), value: selected.text,
                    onChange: e => update(index, { text: e.target.value }, 'item' + index),
                    onBlur: () => { typing.current = null; } }))))),
        h('footer', null, h('span', { className: 'mo-layout-hint' },
          t(tooLong ? 'viewer.layoutLong' : incomplete && items.length ? 'viewer.layoutRequired'
            : full ? 'viewer.layoutFull' : 'viewer.layoutHint')),
          h('button', { type: 'button', disabled: locked || incomplete || tooLong || !!ghost,
            onClick: () => submit(() => layoutFiles(current, draft)) }, t(busy ? 'viewer.busy' : 'viewer.submit'))));
    }

    function ImageEditor({ t, request, onClose, onDone }) {
      const layout = request.key === 'layout';
      const camera = request.key === 'camera';
      const [pose, setPose] = React.useState(initialCamera);
      const expand = request.key === 'outpaint';
      const dialog = React.useRef(null);
      const stage = React.useRef(null);
      const image = React.useRef(null);
      const scratch = React.useRef(null);
      const drawing = React.useRef(null);
      const numberEdit = React.useRef(null);
      const [history, setHistory] = React.useState({ steps: [expand ? zeroPads : []], index: 0 });
      const [preview, setPreview] = React.useState(null);
      const [hover, setHover] = React.useState(null);
      const [selected, setSelected] = React.useState(-1);
      const [tool, setTool] = React.useState('brush');
      const current = preview || history.steps[history.index];
      const pads = expand ? current : zeroPads;
      const [draft, setDraft] = React.useState(null);
      const [prompt, setPrompt] = React.useState('');
      const [brush, setBrush] = React.useState(32);
      const [file, setFile] = React.useState(null);
      const [ready, setReady] = React.useState(false);
      const [busy, setBusy] = React.useState(false);
      const [issue, setIssue] = React.useState('');
      const [done, setDone] = React.useState(null);
      function report(error) {
        const code = ['changed', 'pending', 'size', 'empty', 'source', 'cameraFixed', 'layoutFixed', 'layoutSize', 'layoutFull', 'layoutLong'].includes(error.issue) ? error.issue : 'failed';
        setIssue(error.detail || t(`viewer.${code}`));
      }
      React.useEffect(() => {
        const el = dialog.current;
        el.showModal();
        const controller = new AbortController();
        const signal = controller.signal;
        (async () => {
          await configWriteChain;
          const { id } = request.id ? request : await editorRequest('open', {
            method: 'POST', signal, headers: { 'Content-Type': 'application/json', 'X-Mo-Editor': 'open' },
            body: JSON.stringify({ editor: request.key, model: request.model, provider: request.provider })
          });
          const data = await editorRequest(id, { signal });
          if (data.state === 'done') return setDone(data);
          setDraft({ ...data, id });
          setPrompt(data.prompt);
        })().catch(error => { if (!signal.aborted) report(error); });
        return () => { controller.abort(); el.close(); };
      }, []);
      React.useEffect(() => {
        if (!draft || layout) return;
        let live = true;
        let url;
        setReady(false);
        setIssue('');
        (async () => {
          if (!file && !request.img && !draft.source) return;
          const img = new Image();
          if (file || request.img) {
            const original = file || await imageFile(request.img);
            if (!live) return;
            url = URL.createObjectURL(original);
            img.src = url;
          } else img.src = EDITOR_PATH + draft.id + '/source';
          await img.decode();
          if (!live) return;
          const w = img.naturalWidth, h = img.naturalHeight;
          if (w > 8192 || h > 8192 || w * h > 16777216) throw new Error('size');
          image.current = img;
          scratch.current = null;
          drawing.current = null;
          setBrush(Math.max(1, Math.round(Math.min(w, h) / 16)));
          const x = Math.max(1, Math.round(w / 8)), y = Math.max(1, Math.round(h / 8));
          const initial = w + 2 * x > 8192 || h + 2 * y > 8192 || (w + 2 * x) * (h + 2 * y) > 16777216
            ? zeroPads : { top: y, bottom: y, left: x, right: x };
          setHistory({ steps: [expand ? initial : []], index: 0 });
          setPreview(null);
          setHover(null);
          setSelected(-1);
          setReady(true);
        })().catch(error => { if (live) setIssue(t(error.message === 'size' ? 'viewer.size' : 'viewer.source')); });
        return () => { live = false; if (url) URL.revokeObjectURL(url); };
      }, [draft, file]);
      const width = (image.current?.naturalWidth || 0) + pads.left + pads.right;
      const height = (image.current?.naturalHeight || 0) + pads.top + pads.bottom;
      const oversized = width > 8192 || height > 8192 || width * height > 16777216;
      React.useLayoutEffect(() => {
        if (!camera && !expand && ready && stage.current) paintMask(stage.current.querySelector('canvas'), current, scratch);
      }, [current, ready]);

      function pointAt(e, rect) {
        const coord = (n, max) => Math.max(0, Math.min(max, Math.round(n * max)));
        return [coord((e.clientX - rect.left) / rect.width, width), coord((e.clientY - rect.top) / rect.height, height)];
      }
      function begin(e) {
        if (busy || drawing.current || e.button !== 0 || !e.isPrimary) return;
        const edge = e.target.dataset.moEdge;
        if (expand && !edge) return;
        const rect = e.currentTarget.getBoundingClientRect();
        const point = pointAt(e, rect);
        const index = !expand && tool === 'move' ? (edge ? selected : maskHit(current, point)) : -1;
        if (!expand && tool === 'move') {
          setSelected(index);
          if (index < 0) return;
        }
        const parent = e.currentTarget.parentNode.getBoundingClientRect();
        drawing.current = { id: e.pointerId, initial: current, tool, brush, index, points: [point], rect,
          edge, start: [e.clientX, e.clientY], scale: width / rect.width, left: rect.left - parent.left, top: rect.top - parent.top };
        e.currentTarget.setPointerCapture(e.pointerId);
        setIssue('');
        drag(e);
      }
      function drag(e) {
        const action = drawing.current;
        if (busy || !e.isPrimary || action && e.pointerId !== action.id) return;
        const point = !expand && pointAt(e, action?.rect || e.currentTarget.getBoundingClientRect());
        if (!expand) setHover(e.pointerType === 'touch' && e.type === 'pointerup' ? null : point);
        if (!action) return;
        const value = expand ? resizedPads(action, e.clientX, e.clientY) : changeMask(action, point, width, height);
        if (e.type === 'pointerup') {
          if (!expand && action.tool !== 'move') setSelected(value.length > action.initial.length ? value.length - 1 : -1);
          drawing.current = null;
          setPreview(null);
          setHistory(old => editorStep(old, value));
        } else setPreview(value);
      }
      function cancel(e) {
        if (drawing.current?.id !== e.pointerId) return;
        drawing.current = null;
        setPreview(null);
        setHover(null);
      }
      function travel(delta) {
        if (busy || drawing.current) return;
        numberEdit.current = null;
        setSelected(-1);
        setIssue('');
        setHistory(old => ({ ...old, index: Math.min(old.steps.length - 1, Math.max(0, old.index + delta)) }));
      }
      function shortcut(e) {
        if (!(e.ctrlKey || e.metaKey) || e.altKey || e.target.matches('input,textarea')) return;
        const key = e.key.toLowerCase();
        if (key !== 'z' && key !== 'y') return;
        e.preventDefault();
        e.stopPropagation();
        travel(key === 'y' || e.shiftKey ? 1 : -1);
      }
      const roundTool = tool === 'brush' || tool === 'erase';
      const action = drawing.current;
      const moving = !expand && tool === 'move';
      const over = moving && hover ? maskHit(current, hover) : -1;
      const picked = moving ? current[selected] : null;
      const place = (left, top, w, h) => ({
        left: left * 100 / width + '%', top: top * 100 / height + '%', width: w * 100 / width + '%', height: h * 100 / height + '%'
      });
      function renderStage() {
        // Keep the opposite edge anchored and use the original scale throughout a drag.
        const frame = expand && action ? {
          position: 'absolute', left: action.left + (action.initial.left - pads.left) / action.scale,
          top: action.top + (action.initial.top - pads.top) / action.scale,
          width: width / action.scale, height: height / action.scale
        } : { width: 'min(100%, ' + (expand ? 39 : 46) * width / height + 'vh)', aspectRatio: width + '/' + height };
        const surface = h('div', {
          className: 'mo-edit-stage' + (expand ? ' mo-edit-frame' : ''), ref: stage,
          style: { ...frame, overflow: expand || moving ? 'visible' : 'hidden', cursor: busy || expand ? 'default'
            : roundTool ? 'none' : tool === 'rect' ? 'crosshair' : action?.edge ? action.edge + '-resize'
              : action ? 'grabbing' : over >= 0 ? 'grab' : 'default' },
          onPointerDown: begin, onPointerMove: drag, onPointerUp: drag, onPointerCancel: cancel, onLostPointerCapture: cancel,
          onPointerLeave: () => setHover(null)
        }, h('img', { src: image.current.src, alt: title, draggable: false,
          style: place(pads.left, pads.top, image.current.naturalWidth, image.current.naturalHeight) }),
        expand && [
          place(0, 0, width, pads.top), place(0, height - pads.bottom, width, pads.bottom),
          place(0, pads.top, pads.left, image.current.naturalHeight),
          place(width - pads.right, pads.top, pads.right, image.current.naturalHeight)
        ].map((style, key) => h('span', { key, className: 'mo-edit-padding', style })),
        expand ? frameEdges.map(edge => frameGrip(edge, busy))
          : h('canvas', { width, height, 'aria-label': title }),
        !expand && !busy && roundTool && hover && h('span', { className: 'mo-edit-guide mo-edit-ring',
          style: place(hover[0], hover[1], brush, brush) }),
        picked && h('span', { className: 'mo-edit-guide' + (picked.brush ? '' : ' mo-edit-selected'),
          style: place(picked.left + picked.x, picked.top + picked.y, picked.width, picked.height) },
          !picked.brush && frameEdges.map(edge => frameGrip(edge, busy, true))));
        return expand ? h('div', { className: 'mo-edit-viewport' }, surface) : surface;
      }
      function renderTools() {
        const pair = (...keys) => h('span', { className: 'mo-edit-pair' }, keys.map(key => {
          const label = t(`viewer.${key}`);
          return h('button', { key, type: 'button', 'data-mo-tool': key, title: label, 'aria-label': label,
            'aria-pressed': tool === key, onClick: () => setTool(key) },
          h('svg', { viewBox: '0 0 24 24', width: 18, height: 18, fill: 'none', stroke: 'currentColor',
            strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
          h('path', { d: MASK_TOOL_PATHS[key] })));
        }));
        const historyButton = (key, delta, disabled) => h('button', { type: 'button', disabled: disabled || !!action,
          title: t(`viewer.${key}`), 'aria-label': t(`viewer.${key}`),
          onClick: () => travel(delta), 'data-mo-tool': key },
          h('svg', { viewBox: '0 0 20 20', width: 15, height: 15, fill: 'none', stroke: 'currentColor',
            strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true,
            style: { transform: delta > 0 ? 'scaleX(-1)' : undefined } },
          h('path', { d: 'M7 3 2 8l5 5M3 8h8a6 6 0 0 1 6 6v2' })), h('span', null, t(`viewer.${key}`)));
        return h('fieldset', { disabled: busy, className: 'mo-edit-tools' },
          expand ? Object.keys(pads).map(side =>
            h('label', { key: side }, t(`viewer.${side}`), h('input', { type: 'number', min: 0, max: 8192,
              value: pads[side] || '', placeholder: '0', onBlur: () => { numberEdit.current = null; },
              onChange: e => {
                const next = { ...pads, [side]: Math.max(0, Math.min(8192, Math.round(Number(e.target.value)))) };
                const replace = numberEdit.current === side;
                numberEdit.current = side;
                setHistory(old => editorStep(old, next, replace));
                setIssue('');
              } }))) : h(React.Fragment, null,
            pair('brush', 'erase'), pair('rect', 'move'),
            roundTool && h('label', null, h('input', { type: 'range', min: 1, max: Math.ceil(Math.min(width, height) / 2),
              value: brush, 'aria-label': t('viewer.brush'), onChange: e => setBrush(Number(e.target.value)) }), brush + ' px')),
          h('span', { className: 'mo-edit-history' },
            historyButton('undo', -1, !history.index), historyButton('redo', 1, history.index === history.steps.length - 1)),
          h('output', null, width + ' × ' + height));
      }
      async function submit(makeBody) {
        if (busy || !layout && (!ready || oversized || drawing.current)) return;
        setBusy(true);
        setIssue('');
        try {
          const body = layout ? await makeBody()
            : await editorFiles(image.current, stage.current?.querySelector('canvas'), pads, draft.format, camera ? pose : null);
          if (!layout) body.append('prompt', prompt);
          const result = await editorRequest(draft.id, { method: 'POST', headers: { 'X-Mo-Editor': 'submit' }, body });
          setDone(result);
          onDone?.(result);
        } catch (error) { report(error); }
        finally { setBusy(false); }
      }
      const title = t(`viewer.${request.key}`);
      const placeholder = t(camera ? 'viewer.cameraExtra' : 'viewer.prompt');
      return createPortal(h('dialog', { ref: dialog, className: 'mo-image-editor' + (layout ? ' mo-layout-editor' : ''),
        'aria-label': title, onKeyDown: layout ? undefined : shortcut,
        onCancel: event => { event.preventDefault(); if (!busy) onClose(); } },
      h('header', null, h('strong', null, title), h('span', null, draft?.model),
        h('button', { type: 'button', disabled: busy, onClick: onClose }, t('picker.close'))),
      done ? h(React.Fragment, null, h(ImagePreview, { result: done, t }),
        layout && h('a', { href: IMAGE_PREVIEW + done.token, download: 'image.png' }, t('viewer.download')))
      : draft && (layout ? h(LayoutControls, { t, draft, busy, submit, report, clearIssue: () => setIssue('') })
      : h(React.Fragment, null,
        ready ? camera ? h(CameraControls, { t, image: image.current, pose, setPose, busy })
          : h(React.Fragment, null, renderStage(), renderTools()) :
          h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/gif',
            'aria-label': t('viewer.file'), onChange: e => setFile(e.target.files[0]) }),
        h('textarea', { value: prompt, readOnly: draft.fixed, disabled: busy, maxLength: camera ? 15000 : 16000, rows: 2,
          'aria-label': placeholder, placeholder, onChange: e => setPrompt(e.target.value) }),
        h('footer', { className: camera ? 'mo-camera-footer' : undefined }, h('span', null,
          t(camera ? 'viewer.cameraHint' : expand ? 'viewer.expandHint' : tool === 'move' ? 'viewer.moveHint'
          : tool === 'erase' ? 'viewer.eraseHint' : 'viewer.paintHint')),
          h('button', { type: 'button', disabled: busy || !ready || oversized || (!camera && !prompt.trim()), onClick: submit },
            t(busy ? 'viewer.busy' : 'viewer.submit'))))),
      (issue || oversized) && h('div', { role: 'alert' }, oversized ? t('viewer.size') : issue)), document.body);
    }

    function ImagePreview({ result, t, checkInline }) {
      const ref = React.useRef(null);
      const [inline, setInline] = React.useState(false);
      const zoom = React.useRef(null);
      const src = IMAGE_PREVIEW + result.token;
      React.useLayoutEffect(() => {
        if (!checkInline) return;
        const row = ref.current?.closest('[data-chat-turn]');
        const flow = row?.closest('[data-chat-flow]');
        if (!flow) return;
        // Markdown may stream in after the tool has settled. Prefer the
        // inline original once the same signed URL or local path appears.
        const matches = img => {
          if (img.closest('[data-chat-turn]')?.dataset.chatTurn !== row.dataset.chatTurn || !img.src) return false;
          const url = new URL(img.src, document.baseURI);
          return url.pathname.endsWith(src) || !!result.path &&
            url.searchParams.get('path')?.replaceAll('\\', '/') === result.path.replaceAll('\\', '/');
        };
        const sync = () => {
          if (![...flow.querySelectorAll('[data-chat-flow-kind="assistant-step"] img')].some(matches)) return;
          observer.disconnect();
          setInline(true);
        };
        const observer = new MutationObserver(sync);
        observer.observe(flow, { childList: true, subtree: true, attributes: true, attributeFilter: ['src'] });
        sync();
        return () => observer.disconnect();
      }, [src, checkInline]);
      return h('div', { ref, hidden: inline }, !inline && h(React.Fragment, null,
        result.note ? h('div', null, result.note) : null,
        h('button', { type: 'button', 'data-mo-chat-image': '', onClick: () => zoom.current.showModal() },
          h('img', { src, alt: t('viewer.image'), loading: 'lazy' })),
        h('dialog', { ref: zoom, onClick: () => zoom.current.close(), style: { padding: 0, border: 0, background: 'transparent' } },
          h('img', { src, alt: t('viewer.image'), loading: 'lazy', style: { display: 'block', maxWidth: '94vw', maxHeight: '92vh', cursor: 'zoom-out' } }))));
    }

    function EditorEntry({ editor, t }) {
      const { store } = useImageStore({ t });
      const [open, setOpen] = React.useState(false);
      const [result, setResult] = React.useState(null);
      React.useEffect(() => {
        let live = true;
        editorRequest(editor.id).then(data => { if (live && data.state === 'done') setResult(data); }).catch(() => {});
        return () => { live = false; };
      }, [editor.id]);
      if (result && !open) return h(ImagePreview, { result, t });
      const available = !!editorAction(store, editor.mode);
      return h(React.Fragment, null, available && h('button', { type: 'button', className: MC.secondaryButton, onClick: () => setOpen(true) },
        t('viewer.open', { mode: t(`viewer.${editor.mode}`) })),
        open && h(ImageEditor, { t, request: { key: editor.mode, id: editor.id }, onClose: () => setOpen(false), onDone: setResult }));
    }

    // Owner-initiated edits are attached to the original turn locally. They
    // never send a chat message or mutate the assistant's response.
    const editKey = (session, turn) => 'mo-image:edits:' + session + ':' + turn;
    function savedEdits(key) {
      try {
        return JSON.parse(localStorage.getItem(key) || '[]').filter(item => IMAGE_PREVIEW_TOKEN.test(item?.token));
      } catch { return []; }
    }
    function recordEdit(session, turn, result) {
      if (turn == null || !session) return;
      const key = editKey(session, turn);
      const items = [...savedEdits(key).filter(item => item.token !== result.token), result].slice(-32);
      try { localStorage.setItem(key, JSON.stringify(items)); } catch { /* Storage may be disabled. */ }
      window.dispatchEvent(new CustomEvent('mo-image-edited', { detail: { key, items } }));
    }
    function EditedImages({ session, turn, t }) {
      const key = editKey(session, turn);
      const [items, setItems] = React.useState(() => savedEdits(key));
      React.useEffect(() => {
        const sync = event => { if (event.detail.key === key) setItems(event.detail.items); };
        window.addEventListener('mo-image-edited', sync);
        return () => window.removeEventListener('mo-image-edited', sync);
      }, [key]);
      return items.map(result => h(ImagePreview, { key: result.token, result, t }));
    }

    function imagePreviews(toolRows, t, session, turn) {
      const previews = new Map();
      const collect = (call) => {
        if (call.kind === 'tool-result' && !call.isError && /^(?:mo_image_(?:generate|edit))?$/.test(call.name)) {
          const result = call.meta?.moImageResult;
          const editor = call.meta?.moImageEditor;
          if (IMAGE_PREVIEW_TOKEN.test(result?.token)) previews.set(result.token,
            h(ImagePreview, { key: result.token, result, t, checkInline: true }));
          if (call.name !== 'mo_image_generate' && /^[a-f0-9-]{36}$/.test(editor?.id) && imageEditorModes.includes(editor.mode))
            previews.set(editor.id, h(EditorEntry, { key: editor.id, editor, t }));
        }
        for (const child of call.subCalls || []) collect(child);
      };
      for (const { root } of toolRows) collect(root);
      if (session) previews.set('edits', h(EditedImages, { key: editKey(session, turn), session, turn, t }));
      return previews.size ? h('div', { className: 'mo-image-previews' }, [...previews.values()]) : null;
    }

    function ImageTurnSource({ source, t, session, turn }) {
      const rows = React.useSyncExternalStore(source.subscribe, source.getSnapshot);
      return imagePreviews(rows, t, session, turn);
    }

    function ImageTurnTail({ turn, useChat, t, sessionId }) {
      if (typeof useChat !== 'function') return null;
      const snapshot = useChat((chat) => chat.nodes.turnDataSource?.(turn.turn, 'tool-call') || chat);
      if (!snapshot.nodes) return h(ImageTurnSource, { source: snapshot, t, session: sessionId, turn: turn.turn });

      // Older Chat stores expose the turn's rows through the location index.
      const nodes = snapshot.locations?.getTurn
        ? snapshot.locations.getTurn(turn.turn).map((key) => snapshot.nodes.get(key))
        : Array.from(snapshot.nodes.values()).filter((node) => node.location.turn?.turn === turn.turn);
      return imagePreviews(nodes.filter((node) => node?.kind === 'tool-call').map((node) => node.data), t, sessionId, turn.turn);
    }

    const inject = ['slots', 'locale'];
    function apply(ctx) {
      const locale = ctx.locale;
      const t = locale && typeof locale.bind === 'function' ? locale.bind(NS) : fallbackTranslate;
      if (locale && typeof locale.register === 'function') {
        ctx.effect(() => locale.register(NS, MESSAGES), 'mo-image: locale dictionaries');
      }
      ctx.effect(() => {
        if (!document.head || typeof document.createElement !== 'function') return;
        const style = document.createElement('style');
        style.textContent = SETTINGS_LAYOUT_CSS;
        document.head.appendChild(style);
        return () => style.remove();
      }, 'mo-image: responsive settings layout');
      loadImageStore(t);
      refreshThemeClasses();
      if (typeof ctx.inject === 'function') {
        ctx.inject(['loader'], (host) => {
          const loader = host.loader;
          if (typeof loader?.entries !== 'function') return;
          host.effect(() => {
            seatPluginLoader = loader;
            refreshThemeClasses();
            return () => { seatPluginLoader = undefined; };
          }, 'mo-image: selector plugin state');
          host.on('internal/status', (fiber) => {
            if (fiber.entry?.options.name === CODEX_SELECTOR_PLUGIN) refreshThemeClasses();
          });
        });
      }
      // DSH 的客户端插件样式是异步注入的：启动后再补几次解析，并在新 <style>
      // 出现时重试，保证拿到的是当前页面真正在用的前缀。
  ctx.effect(() => {
        let queued = 0;
        const schedule = () => {
          if (queued) return;
          queued = setTimeout(() => {
            queued = 0;
            refreshThemeClasses();
          }, 50);
        };
        const timers = [0, 120, 600, 1500, 3000].map((delay) => setTimeout(refreshThemeClasses, delay));
        const onFocus = () => refreshThemeClasses();
        const onVisible = () => { if (!document.hidden) refreshThemeClasses(); };
        if (typeof window.addEventListener === 'function') window.addEventListener('focus', onFocus);
        if (typeof document.addEventListener === 'function') document.addEventListener('visibilitychange', onVisible);
        const observer = typeof MutationObserver === 'undefined' ? null : new MutationObserver((records) => {
          for (const record of records) {
            for (const node of record.addedNodes) {
              if (node && node.nodeName === 'STYLE') {
                schedule();
                return;
              }
            }
          }
        });
        if (observer) observer.observe(document.head, { childList: true });
        return () => {
          for (const timer of timers) clearTimeout(timer);
          if (queued) clearTimeout(queued);
          if (observer) observer.disconnect();
          if (typeof window.removeEventListener === 'function') window.removeEventListener('focus', onFocus);
          if (typeof document.removeEventListener === 'function') document.removeEventListener('visibilitychange', onVisible);
        };
      }, 'mo-image: theme classes');
      ctx.slots.inject('settings.section.icon', () => ctx.slots.register({
        name: 'settings.section.icon', id: 'mo-image-models', order: 12
      }, ImageSectionIcon));
      ctx.slots.inject('conversation.input.right', () => ctx.slots.register({
        name: 'conversation.input.right', id: 'mo-image-model-seat', order: 10, label: () => t('nav'),
        inject: () => ({ t, conversationService: ctx.get?.('conversation') })
      }, ImageModelSeat));
      ctx.slots.inject('conversation.chat.turnTail', () => ctx.slots.register({
        name: 'conversation.chat.turnTail', id: 'mo-image-previews', order: -10,
        inject: () => ({ t })
      }, ImageTurnTail));
      ctx.slots.inject('settings.section', () => ctx.slots.register({
        name: 'settings.section', id: 'mo-image-models', order: 12, label: () => t('nav'),
        inject: () => ({ t, setupChat: (provider, close) => startSetupChat(ctx, t, 'image', provider, close) })
      }, ImageModelSettings));
      ctx.slots.inject('shell.overlay', () => ctx.slots.register({
        name: 'shell.overlay', id: 'mo-image-update-toast', order: 90,
        inject: () => ({ t: t })
      }, UpdateToastHost));
    }
    /** 读宿主下发的更新状态；拿不到就返回 null，界面保持安静。 */
    async function fetchUpdateStatus() {
      try {
        const { response, data } = await fetchTimedJson('/api/mo-image/update', { cache: 'no-store' }, 5000);
        if (!response || !response.ok) return null;
        return data && data.ok ? data : null;
      } catch (_error) {
        return null;
      }
    }

    /** 把 Release 的 markdown 拆成能渲染的块：标题、列表项、段落。不执行 HTML。 */
    function renderUpdateNotes(markdown) {
      const blocks = [];
      for (const raw of String(markdown || '').split(/\r?\n/)) {
        const line = raw.trim();
        if (!line) continue;
        if (/^#{1,6}\s+/.test(line)) {
          blocks.push({ kind: 'h', text: line.replace(/^#{1,6}\s+/, '') });
          continue;
        }
        const bullet = /^(?:[-*+]\s+|\d+\.\s+)(.*)$/.exec(line);
        if (bullet) {
          blocks.push({ kind: 'li', text: bullet[1] });
          continue;
        }
        blocks.push({ kind: 'p', text: line });
      }
      return blocks;
    }

    /** 状态对应的气泡文案；没有可弹的就返回 null。 */
    function updateToastFor(status, translate) {
      const state = status && status.state;
      if (state === 'done') {
        return status.updatedBeforeRestart
          ? translate('update.done', { version: status.latest })
          : translate('update.doneRestart');
      }
      if (state === 'failed') {
        if (status.error === 'update.failedRestored') return translate('update.failedRestored');
        if (status.error === 'update.failedBroken') return translate('update.failedBroken');
        return translate('update.failed');
      }
      if (state === 'updating') return translate('update.starting');
      return null;
    }

    /** 页面底部的一条气泡；只保留最新一条，4 秒后自己消失。 */
    function createToastQueue() {
      let current = null;
      let timer = 0;
      const listeners = new Set();
      const notify = () => {
        for (const listener of [...listeners]) {
          try { listener(current); } catch (_error) { /* 单个订阅者出错不影响别人 */ }
        }
      };
      return {
        push(text, tone) {
          if (!text) return;
          current = { text: String(text), tone: tone || 'info', seq: (current ? current.seq : 0) + 1 };
          if (timer) clearTimeout(timer);
          timer = setTimeout(() => { current = null; timer = 0; notify(); }, 4000);
          if (timer && typeof timer.unref === 'function') timer.unref();
          notify();
        },
        clear() {
          current = null;
          if (timer) clearTimeout(timer);
          timer = 0;
          notify();
        },
        subscribe(listener) {
          listeners.add(listener);
          return () => listeners.delete(listener);
        },
        current() { return current; }
      };
    }
    const toastQueue = createToastQueue();
    function pushToast(text, tone) { toastQueue.push(text, tone); }

    // 点过「更新」之后的一段时间里，气泡宿主持续问状态：装新版本时插件会被
    // 替换，路由会短暂 404，所以拿不到状态也要接着问，不能一失败就放弃。
    let updateWatchUntil = 0;
    function watchUpdate() { updateWatchUntil = Date.now() + 180_000; }

    /** 给宿主发一条更新指令；返回失败码（空串表示成功或已忽略）。 */
    function postUpdateAction(body) {
      try {
        return fetch('/api/mo-image/update', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body)
        }).then((response) => (response && response.ok ? response.json() : null))
          .then((data) => (data && data.ok === false ? String(data.code || 'update.unsupported') : ''))
          .catch(() => '');
      } catch (_error) {
        return Promise.resolve('');
      }
    }

    // Test-only seam: the module loader ignores extra exports; browser code only
    // consumes inject/apply. Kept here so error composition can be unit-tested.
    const __test = {
      serverErrorText: serverErrorText,
      responseError: responseError,
      fetchUpdateStatus: fetchUpdateStatus,
      renderUpdateNotes: renderUpdateNotes,
      updateToastFor: updateToastFor,
      UpdateHeader: UpdateHeader,
      UpdateDialog: UpdateDialog,
      toastQueue: toastQueue,
      postUpdateAction: postUpdateAction,
      qualityRailLevels: qualityRailLevels,
      qualityBucketOf: qualityBucketOf,
      sizeSpecFor: sizeSpecFor,
      sizeValueLabel: sizeValueLabel,
      sizeControlOf: sizeControlOf,
      normalizeImageStore: normalizeImageStore,
      normalizeDefaults: normalizeDefaults,
      deriveSeatView: deriveSeatView,
      detectSeatSkin: detectSeatSkin,
      pickTriggerStyle: pickTriggerStyle,
      codexPlacement: codexPlacement,
      buildCodexSparkles: buildCodexSparkles,
      buildCodexBloom: buildCodexBloom,
      CodexImageSeat: CodexImageSeat,
      OfficialImageSeat: OfficialImageSeat,
      ImageProviderForm: ImageProviderForm,
      applyCatalog: applyCatalog,
      imageActions, editorAction, editorFiles, maskHit, changeMask, editorStep, resizedPads, cameraValues, moveCamera, cameraPreview,
      ModelSetupDialog,
      // 键锁与「一键配置」的合并逻辑：纯函数，测试直接驱动，不必渲染整张表单。
      PARAM_KEYS: PARAM_KEYS,
      lockDefaultsFor: lockDefaultsFor,
      lockedMapOf: lockedMapOf,
      writeLock: writeLock,
      writeAllLocks: writeAllLocks,
      mergeRuleResult: mergeRuleResult,
      ruleEntriesOf: ruleEntriesOf,
      sizeOverrideFromRule: sizeOverrideFromRule,
      qualityOverrideFromRule: qualityOverrideFromRule,
      fieldPathOf: fieldPathOf,
      fieldTemplateOf: fieldTemplateOf,
      pendingFieldAsOf: pendingFieldAsOf,
      imageStrategyOf: imageStrategyOf,
      imageNameOf: imageNameOf,
      imageKindOf: imageKindOf,
      imageTemplateOf: imageTemplateOf
    };
    return { inject, apply, __test };
  }
});
