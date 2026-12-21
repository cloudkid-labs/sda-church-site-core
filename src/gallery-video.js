export const MAX_GALLERY_VIDEO_MB = 25;
export const MAX_GALLERY_VIDEO_SECONDS = 180;
export const MAX_GALLERY_VIDEO_PART_SECONDS = 60;
export const MAX_GALLERY_VIDEOS = 12;

/** Read a bounded request body after tenant-specific authentication and upload checks. */
export async function readGalleryVideoUpload(request) {
  if (!request.body || Number(request.headers.get('content-length')) > maxBytes) return null;
  return readBounded(request.body);
}

async function readBounded(stream) {
  const reader = stream.getReader();
  const chunks = [];
  let length = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.length;
      if (length > maxBytes) {
        await reader.cancel().catch(() => {});
        return null;
      }
      chunks.push(value);
    }
    const output = new Uint8Array(length);
    let offset = 0;
    for (const part of chunks) {
      output.set(part, offset);
      offset += part.length;
    }
    return output;
  } finally {
    reader.releaseLock();
  }
}

const noStore = { 'Cache-Control': 'no-store' };
const maxBytes = MAX_GALLERY_VIDEO_MB * 1024 * 1024;

function* boxes(view, start, end) {
  let count = 0;
  for (let offset = start; offset < end;) {
    if (++count > 512) throw new Error('Too many boxes');
    if (offset + 8 > end) throw new Error('Truncated box');
    const raw = view.getUint32(offset);
    const header = raw === 1 ? 16 : 8;
    if (offset + header > end) throw new Error('Truncated extended header');
    const size = raw === 1 ? Number(view.getBigUint64(offset + 8)) : raw || end - offset;
    if (size < header || size > end - offset) throw new Error('Invalid box size');
    yield { kind: text(view, offset + 4), payload: offset + header, end: offset + size };
    offset += size;
  }
}

const text = (view, offset) => String.fromCharCode(
  view.getUint8(offset), view.getUint8(offset + 1), view.getUint8(offset + 2), view.getUint8(offset + 3),
);

// Require a real bounded ISO BMFF container, movie header and video track, not only a MIME type or ftyp magic.
// Cloudflare's decoder validates the actual codec/sample data and only its output is stored.
export function videoDuration(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  try {
    const top = boxes(view, 0, view.byteLength);
    const first = top.next().value;
    if (!first || first.kind !== 'ftyp' || first.end - first.payload < 8 || first.end - first.payload > 256) return null;
    // MP4 only. Reject QuickTime, DASH fragments, HEIF and other ISO BMFF formats.
    const brand = /^(?:isom|iso[2-9]|mp4[12]|avc1|M4V |MSNV)$/;
    let compatible = brand.test(text(view, first.payload));
    for (let offset = first.payload + 8; offset + 4 <= first.end && !compatible; offset += 4) {
      compatible = brand.test(text(view, offset));
    }
    if (!compatible) return null;
    let duration = null;
    let video = false;
    let data = false;
    for (const box of top) {
      if (box.kind === 'mdat' && box.payload < box.end) data = true;
      if (box.kind !== 'moov') continue;
      for (const movie of boxes(view, box.payload, box.end)) {
        if (movie.kind === 'mvhd' && movie.payload < movie.end) {
          const version = view.getUint8(movie.payload);
          if (version !== 0 && version !== 1) return null;
          const shift = version === 1 ? 20 : 12;
          if (movie.payload + shift + (version === 1 ? 12 : 8) > movie.end) return null;
          const scale = view.getUint32(movie.payload + shift);
          const ticks = version === 1 ? Number(view.getBigUint64(movie.payload + shift + 4)) : view.getUint32(movie.payload + shift + 4);
          if (!scale || !ticks) return null;
          duration = ticks / scale;
        }
        if (movie.kind !== 'trak') continue;
        for (const track of boxes(view, movie.payload, movie.end)) {
          if (track.kind !== 'mdia') continue;
          for (const media of boxes(view, track.payload, track.end)) {
            if (media.kind === 'hdlr' && media.payload + 12 <= media.end &&
                text(view, media.payload + 8) === 'vide') video = true;
          }
        }
      }
    }
    return data && video ? duration : null;
  } catch {
    return null;
  }
}

function validatedDuration(bytes) {
  if (bytes.byteLength > maxBytes) return { error: 'video-size', status: 413 };
  const duration = videoDuration(bytes);
  if (duration === null) return { error: 'video-type', status: 415 };
  if (duration > MAX_GALLERY_VIDEO_SECONDS) return { error: 'video-duration', status: 400 };
  return { duration };
}

/** Optimize one short MP4. Longer uploads must use the segmented store API. */
export async function optimizeGalleryVideo(binding, bytes) {
  const validation = validatedDuration(bytes);
  if ('error' in validation) return validation;
  if (validation.duration > MAX_GALLERY_VIDEO_PART_SECONDS) return { error: 'video-duration', status: 400 };
  return optimizePart(binding, bytes, 0);
}

/** Sequentially encode at most three 60-second clip parts. The site owns cleanup for incomplete writes. */
export async function storeOptimizedGalleryVideo(binding, bytes, storePart) {
  const validation = validatedDuration(bytes);
  if ('error' in validation) return validation;
  const partCount = Math.ceil(validation.duration / MAX_GALLERY_VIDEO_PART_SECONDS);
  for (let partIndex = 0; partIndex < partCount; partIndex++) {
    const startSeconds = partIndex * MAX_GALLERY_VIDEO_PART_SECONDS;
    // The binding accepts whole-second strings. Round the final remainder up
    // so the end of the upload is retained, without requesting another full minute.
    const durationSeconds = Math.min(MAX_GALLERY_VIDEO_PART_SECONDS, Math.ceil(validation.duration - startSeconds));
    const result = await optimizePart(binding, bytes, startSeconds, durationSeconds);
    if ('error' in result) return result;
    await storePart(partIndex + 1, result.bytes);
  }
  return { parts: partCount };
}

async function optimizePart(binding, bytes, startSeconds, durationSeconds = MAX_GALLERY_VIDEO_PART_SECONDS) {
  const input = new ReadableStream({ start(controller) { controller.enqueue(bytes); controller.close(); } });
  const rendition = await binding.input(input)
    .transform({ width: 960, height: 540, fit: 'scale-down' })
    .output({ mode: 'video', time: `${startSeconds}s`, duration: `${durationSeconds}s` })
    .response();
  if (!rendition.ok || !rendition.body || rendition.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'video/mp4') {
    await rendition.body?.cancel();
    return { error: 'video-unavailable', status: 502 };
  }
  const output = await readBounded(rendition.body);
  if (output === null) return { error: 'video-size', status: 413 };
  // Trust the provider's MP4 output format; streaming renditions may use fragmented boxes.
  if (output.length === 0) return { error: 'video-unavailable', status: 502 };
  return { bytes: output };
}

function byteRange(header, size) {
  if (!header) return null;
  const match = /^bytes=(\d*)-(\d*)$/i.exec(header);
  if (!match || (!match[1] && !match[2]) || !size) return false;
  const first = Number(match[1]);
  const last = Number(match[2]);
  if (!match[1]) {
    if (!last) return false;
    const length = Math.min(last, size);
    return { offset: size - length, length };
  }
  if (first >= size || (match[2] && last < first)) return false;
  return { offset: first, length: (match[2] ? Math.min(last, size - 1) : size - 1) - first + 1 };
}

/** Serve a caller-authorized clip. Never call from a route before checking publication or editor access. */
export async function galleryVideoResponse(request, bucket, key) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response(null, { status: 405, headers: { ...noStore, Allow: 'GET, HEAD' } });
  }
  const file = await bucket.head(key);
  if (!file) return new Response(null, { status: 404, headers: noStore });
  const headers = new Headers({
    ...noStore, 'Content-Type': 'video/mp4', 'Accept-Ranges': 'bytes',
    'X-Content-Type-Options': 'nosniff', ETag: file.httpEtag,
  });
  const ifRange = request.headers.get('If-Range');
  const range = request.method === 'GET' && (!ifRange || ifRange === file.httpEtag)
    ? byteRange(request.headers.get('Range'), file.size) : null;
  if (range === false) {
    headers.set('Content-Range', `bytes */${file.size}`);
    headers.delete('Content-Type');
    return new Response(null, { status: 416, headers });
  }
  if (range) headers.set('Content-Range', `bytes ${range.offset}-${range.offset + range.length - 1}/${file.size}`);
  headers.set('Content-Length', String(range?.length ?? file.size));
  if (request.method === 'HEAD') return new Response(null, { headers });
  const object = await bucket.get(key, range ? { range } : {});
  if (!object) return new Response(null, { status: 404, headers: noStore });
  return new Response(object.body, { status: range ? 206 : 200, headers });
}
