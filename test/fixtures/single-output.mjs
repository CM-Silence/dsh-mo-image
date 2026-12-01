// Existing provider/transport tests model a user requesting one deliverable.
export function singleOutputTool(tool) {
  if (!tool.parameters.properties?.output_count) return tool;
  return {
    ...tool,
    execute(args, exec) {
      if (args?.resume_job_id) return tool.execute(args, exec);
      return tool.execute({ output_count: 1, output_index: 1, ...args }, exec);
    }
  };
}

export const userMessage = { type: 'user/message', data: { source: { kind: 'user' } } };

// For small host fixtures without a session event bus.
export function sessionEvents() {
  const listeners = [];
  return {
    on(name, fn) { if (name === 'session/event') listeners.push(fn); },
    userRequest(exec) { for (const fn of listeners) fn(exec.agent.session, userMessage); }
  };
}
