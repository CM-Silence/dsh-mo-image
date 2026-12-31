const IMAGE_OFFLOAD = 'image/offload';

function contentOf(event) {
  if (event?.type === 'user/message') return event.data?.content;
  if (event?.type === 'tool/result') return event.data?.message?.content;
}

export function installImageContext(ctx, log = () => {}, proactiveRead = () => false, isSetup = () => false) {
  if (typeof ctx.on !== 'function') return;
  const active = new WeakMap();

  function imagePath(ref) {
    try {
      const hostPath = ctx.get?.('attachments')?.imageHostPath?.(ref);
      if (!hostPath) return '';
      const mapped = ctx.get?.('fs')?.processPathFromHostPath?.(hostPath);
      return typeof mapped === 'string' && mapped ? mapped : '';
    } catch { return ''; }
  }

  function pathText(ref, localPath) {
    const id = ref?.attachmentId ?? ref?.id ?? '';
    const label = ref?.name ? '"' + ref.name + '"' + (id ? ' (' + id + ')' : '') : String(id);
    return '[Image attachment' + (label ? ' ' + label : '') + ' is offloaded for this turn; local copy (read-only): '
      + localPath + '. Use read_image with this path to inspect it.]';
  }

  function pendingFor(session) {
    let state = active.get(session);
    if (state) return state;
    state = { turn: undefined, pending: new Set() };
    for (const seq of session.surface?.nodes ?? []) {
      if (contentOf(session.eventAt(seq))?.some((block) => block.type === 'image')) state.pending.add(seq);
    }
    active.set(session, state);
    return state;
  }

  function offload(session, state) {
    if (!state?.pending.size) return;
    if (!ctx.get?.('sessions')?.messageProjections?.some((projection) => projection.type === IMAGE_OFFLOAD)) {
      state.pending.clear();
      return;
    }
    const nodes = new Set(session.surface?.nodes ?? []);
    const targets = [];
    for (const seq of state.pending) {
      if (!nodes.has(seq)) continue;
      const message = session.deriveEventMessage(session.eventAt(seq));
      const content = message?.content ?? [];
      const userUpload = session.eventAt(seq)?.type === 'user/message' && message?.source?.kind === 'user';
      const imageIndexes = [];
      let index = 0;
      for (const block of content) {
        if (block.type !== 'image') continue;
        if (!block.offloaded) {
          const localPath = imagePath(block.attachment);
          if (localPath) {
            // Without an explicit path in the same message, an offloaded upload
            // can render as a pathless placeholder on hosts that do not expose
            // normalized attachment paths to the model. Keep that image inline.
            const hasPath = !userUpload || content.some((item) => item.type === 'text'
              && typeof item.text === 'string' && item.text.includes(localPath));
            if (hasPath) imageIndexes.push(index);
          }
        }
        index++;
      }
      if (imageIndexes.length) targets.push({ seq, imageIndexes });
    }
    if (targets.length) session.append(IMAGE_OFFLOAD, { targets });
    state.pending.clear();
  }

  const offloadSafely = (session, state) => {
    try { offload(session, state); }
    catch (error) { log('image context offload: ' + error.message); }
  };

  ctx.on('session/event', (session, event) => {
    const state = active.get(session);
    if (state && contentOf(event)?.some((block) => block.type === 'image' && !block.offloaded)) state.pending.add(event.seq);
  });

  ctx.on('agent/pre-step', async ({ agent, turn }, next) => {
    const decision = await next();
    if (decision.kind !== 'enter' || !agent?.session) return decision;
    const session = agent.session;
    const state = pendingFor(session);
    if (state.turn !== turn) {
      offloadSafely(session, state);
      state.turn = turn;
    }
    let changed = false;
    const messages = decision.messages.map((message) => {
      // PTC and other tool-supplied images are evidence requested during this turn.
      if (message.source?.kind !== 'user') return message;
      const content = [];
      for (const block of message.content) {
        if (block.type === 'image' && !block.offloaded) {
          const localPath = imagePath(block.attachment);
          if (localPath) {
            content.push({ ...block, offloaded: true });
            // Carry the path in a normal text block so it survives hosts whose
            // model adapter cannot render a local path for an offloaded image.
            content.push({ type: 'text', text: pathText(block.attachment, localPath) });
            continue;
          }
        }
        content.push(block);
      }
      if (content.length === message.content.length) return message;
      changed = true;
      return { ...message, content };
    });
    return changed ? { ...decision, messages } : decision;
  });

  ctx.on('agent/turn-stopping', ({ agent }) => {
    if (agent?.session) offloadSafely(agent.session, active.get(agent.session));
  });

  const register = (target) => target.systemPrompt?.section?.({
    name: 'mo-image:image-on-demand', order: 2949,
    text: context => isSetup(context?.agent)
      ? 'AI配置助手只教用户操作。按 mo-model-setup 内附的预设和表单说明回答，只能用 web_search 和 web_fetch 查公开文档。不要跳转、读取或改动设置、调用其他工具或运行脚本。'
      : [
      proactiveRead()
        ? 'Proactive reading is on. You may inspect user uploads without asking when their contents help complete the task.'
        : 'Proactive reading is off. Inspect user uploads only when the user requests reading or analysis.',
      'Use read_image for uploaded images. Pass attachment paths directly as generation references if their contents need no inspection.',
      'Generated images include their local path; when proactive reading is on the generated image is attached to the tool result too.',
      'For generation and editing, deliver only the finished assets unless the user requests commentary or analysis. Inspect the generated assets only when asked.'
    ].join(' ')
  });
  if (typeof ctx.inject === 'function') ctx.inject(['systemPrompt'], register);
  else register(ctx);
}
