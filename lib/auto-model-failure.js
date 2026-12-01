// Called only after a concrete Auto selection fails. Candidate checks never submit a job.
export function autoModelFailure(error, provider, model, supports) {
  const position = provider.models.indexOf(model);
  if (position < 0 || error?.name === 'AbortError') return error;
  const candidates = provider.models.slice(position + 1).filter((candidate) => {
    try { return supports(candidate); }
    catch { return false; } // A malformed candidate must not hide the original failure.
  });
  const guidance = candidates.length
    ? `是否改用后面的兼容模型（${candidates.join('、')}）？请先询问用户，等用户明确同意并确定模型后再调用。`
    : '当前提供商列表中没有后续兼容模型。请报告结果并停止。';
  const failure = Object.assign(new Error(error?.message || String(error), { cause: error }), error);
  failure.name = error?.name || 'Error';
  failure.message += `\nAuto 模型 ${model} 调用失败。${guidance}`;
  return failure;
}
