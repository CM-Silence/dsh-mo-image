import { looksLikeImage, MAX_IMAGE_BYTES, sniffType } from './adapter-kit.js';

export const RECOVERY_NOTICE = '生成中断，以下是还原效果';

// Only accept self-contained media. Never follow a URL from an incomplete response.
function image(bytes, partial = false) {
  if (!bytes?.length || bytes.length > MAX_IMAGE_BYTES || !looksLikeImage(bytes)) return;
  const contentType = sniffType(bytes);
  if (contentType === 'image/jpeg') {
    const scan = bytes.indexOf(Buffer.from([0xff, 0xda]));
    if (scan < 0 || scan + 4 >= bytes.length || scan + 2 + bytes.readUInt16BE(scan + 2) >= bytes.length) return;
    if (bytes.readUInt16BE(bytes.length - 2) !== 0xffd9) {
      if (!partial || bytes.length + 2 > MAX_IMAGE_BYTES) return;
      bytes = Buffer.concat([bytes, Buffer.from([0xff, 0xd9])]);
    }
  } else if (contentType === 'image/png') {
    if (!bytes.subarray(-12).equals(Buffer.from('0000000049454e44ae426082', 'hex'))) return;
  } else if (contentType === 'image/webp') {
    if (bytes.readUInt32LE(4) + 8 !== bytes.length) return;
  } else if (bytes.at(-1) !== 0x3b) return;
  return { bytes, contentType, recovered: true };
}

export function recoverImage(buffer, interrupted, mime) {
  if (looksLikeImage(buffer)) {
    if (interrupted) return image(buffer, true);
    return;
  }
  const raw = buffer.toString('utf8');
  if (/"(?:error|blockReason|blockedReason)"\s*:|"(?:SAFETY|IMAGE_SAFETY|PROHIBITED_CONTENT|CONTENT_FILTER|FAILED|BLOCKED)"/i.test(raw)) return;
  if (/text\/event-stream/i.test(mime) || raw.startsWith('data:')) {
    let preview;
    for (const line of raw.split('\n')) {
      if (/^event:\s*error/i.test(line)) return;
      if (!line.startsWith('data:')) continue;
      let frame;
      try { frame = JSON.parse(line.slice(5)); } catch { continue; }
      if (frame?.error || frame?.type === 'error') return;
      if (typeof frame?.b64_json !== 'string') continue;
      const result = image(Buffer.from(frame.b64_json, 'base64'));
      if (!result) continue;
      if (frame.type?.endsWith?.('.completed')) return { ...result, recovered: false };
      if (frame.type?.endsWith?.('.partial_image')) preview = result;
    }
    return preview;
  }
  if (!/^\s*[{[]/.test(raw)) return;
  // Restrict salvage to known response fields, including Gemini inlineData.
  let latest;
  for (const match of raw.matchAll(/(?:"b64_json"|"image_base64"|"inline_?data"\s*:\s*\{[^{}]{0,256}?"data"|"images"\s*:\s*\[)\s*:?\s*"(?:data:image\/[\w+.-]+;base64,)?([a-z0-9+/=]+)(?:"|$)/gi)) {
    latest = image(Buffer.from(match[1], 'base64'), true) || latest;
  }
  return latest;
}
