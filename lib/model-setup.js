import { isIP } from 'node:net';
import { isLocalBaseUrl } from './adapters.js';

const DOC_TOOLS = ['web_search', 'web_fetch'];
const GUIDANCE_ONLY = '配置助手只提供操作步骤。不要读取或操作设置、执行命令或换工具重试。请依据技能中的预设和公开文档回答。';
const STOP_LOOKUP = '停止重试。用已核实的资料回答，缺少信息时只问用户要对应的公开文档或已遮住密钥的示例。';

function invokesSetup(message) {
  const source = message?.source;
  if (source?.kind === 'skill-invocation') return source.name === 'mo-model-setup';
  return source?.kind === 'user' && message.content?.some(block =>
    block.type === 'text' && /(?:^|\s)\/mo-model-setup(?=\s|$)/.test(block.text));
}

function documentUrl(raw) {
  let url;
  try { url = new URL(raw); } catch { return; }
  const host = url.hostname.replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (!/^https?:$/.test(url.protocol) || url.username || url.password
    || isIP(host) || isLocalBaseUrl(host) || /\.(?:internal|lan|home)$/.test(host)
    || host === 'r.jina.ai' || /\.(?:m?js|map)$/i.test(url.pathname)
    || [...url.searchParams.keys()].some(key => /^(?:key|api[_-]?key|token|access_token|secret|password|signature)$/i.test(key))) return;
  url.hash = '';
  return url.href;
}

// 配置指导只占用当前轮。提前收起工具，避免宿主在组装第一步提示词时推荐读取用户设置。
export function installModelSetupGuard(ctx, log) {
  const active = new Map();
  function start(session, agent) {
    if (!session || active.has(session)) return;
    const state = { searches: 0, pages: new Set() };
    active.set(session, state);
    try {
      // agent.ctx 是宿主的独立作用域，不继承插件声明的 inject。
      const tools = agent?.ctx?.get?.('tools') ?? agent?.ctx?.tools;
      if (tools?.restrict) {
        const allow = DOC_TOOLS.filter(name => ctx.tools.get(name, agent));
        state.release = tools.restrict({ allow });
      }
    } catch (error) {
      // 旧宿主可能无法按会话隐藏工具，仍由下方的执行守卫拦截。
      log('model setup tool visibility: ' + error.message);
    }
  }
  function finish(session) {
    const state = active.get(session);
    active.delete(session);
    state?.release?.();
  }
  ctx.on?.('agent/inbox/claimed', ({ agent, message }) => {
    if (invokesSetup(message)) start(agent.session, agent);
  });
  ctx.on?.('tools/result', (exec, result) => {
    if (exec.name === 'skill' && exec.arguments?.name === 'mo-model-setup' && !result.isError) {
      start(exec.agent?.session, exec.agent);
    }
  });
  ctx.on?.('session/event', (session, event) => {
    // 没有 inbox/claimed 的宿主仍能在派发工具之前收到 user/message。
    if (event.type === 'user/message' && invokesSetup(event.data)) start(session);
    if (event.type === 'turn/end') finish(session);
  });
  ctx.effect(() => () => {
    for (const session of active.keys()) finish(session);
  }, 'mo-model-setup: release tool restrictions');

  return {
    active: agent => active.has(agent?.session),
    guard(exec) {
      const state = active.get(exec?.agent?.session);
      if (!state) return;
      if (exec.name === 'web_search') {
        if (++state.searches > 2) return STOP_LOOKUP;
        return;
      }
      if (exec.name !== 'web_fetch') return GUIDANCE_ONLY;
      const url = documentUrl(exec.arguments?.url);
      if (!url || state.pages.has(url) || state.pages.size >= 3) return STOP_LOOKUP;
      state.pages.add(url);
    }
  };
}
