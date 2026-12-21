import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  MAX_GALLERY_VIDEO_MB, galleryVideoResponse, optimizeGalleryVideo, readGalleryVideoUpload, storeOptimizedGalleryVideo, videoDuration,
} from '../src/gallery-video.js';

const box = (kind, ...children) => {
  const payload = Buffer.concat(children);
  const header = Buffer.alloc(8);
  header.writeUInt32BE(8 + payload.length);
  header.write(kind, 4);
  return Buffer.concat([header, payload]);
};
const mp4 = (seconds, handlerType = 'vide') => {
  const mvhd = Buffer.alloc(20);
  mvhd.writeUInt32BE(1000, 12);
  mvhd.writeUInt32BE(seconds * 1000, 16);
  const hdlr = Buffer.alloc(12);
  hdlr.write(handlerType, 8);
  return Buffer.concat([
    box('ftyp', Buffer.from('isom\0\0\0\0mp42')),
    box('moov', box('mvhd', mvhd), box('trak', box('mdia', box('hdlr', hdlr)))),
    box('mdat', Buffer.from('fixture')),
  ]);
};

test('MP4 validation needs a complete video container and extracts its duration', () => {
  const clip = mp4(2.5);
  assert.equal(videoDuration(clip), 2.5);
  assert.equal(videoDuration(mp4(3, 'soun')), null);
  assert.equal(videoDuration(clip.subarray(0, clip.length - 2)), null);
  assert.equal(videoDuration(Buffer.from('fake ftyp')), null);
});

test('Cloudflare transform enforces upload limits and fits 960×540 without upscaling', async () => {
  const inputClip = mp4(3);
  const output = Buffer.from('provider output');
  const binding = {
    input(stream) {
      return {
        transform(options) {
          assert.deepEqual(options, { width: 960, height: 540, fit: 'scale-down' });
          return {
            output(options) {
              assert.deepEqual(options, { mode: 'video', time: '0s', duration: '60s' });
              return {
                async response() {
                  assert.deepEqual(Buffer.from(await new Response(stream).arrayBuffer()), inputClip);
                  return new Response(output, { headers: { 'Content-Type': 'video/mp4' } });
                },
              };
            },
          };
        },
      };
    },
  };
  assert.deepEqual(await optimizeGalleryVideo(null, mp4(61)), { status: 400, error: 'video-duration' });
  assert.deepEqual(await optimizeGalleryVideo(null, Buffer.from('not MP4')), { status: 415, error: 'video-type' });
  assert.deepEqual(Buffer.from((await optimizeGalleryVideo(binding, inputClip)).bytes), output);
});

test('upload intake checks declared length and bounds streamed data independently', async () => {
  const request = (body, headers) => new Request('https://church.test/upload', { method: 'POST', body, headers, duplex: 'half' });
  const limit = MAX_GALLERY_VIDEO_MB * 1024 * 1024;
  assert.equal(await readGalleryVideoUpload(request('small', { 'Content-Length': String(limit + 1) })), null);
  const clip = mp4(1);
  assert.deepEqual(Buffer.from(await readGalleryVideoUpload(request(clip))), clip);
  const block = new Uint8Array(limit / 2);
  const stream = new ReadableStream({
    start(c) { c.enqueue(block); c.enqueue(block); c.enqueue(Uint8Array.of(1)); c.close(); },
  });
  assert.equal(await readGalleryVideoUpload(request(stream)), null);
});

test('authorized same-origin delivery supports HEAD, seeking, and no-store', async () => {
  const bytes = Buffer.from('1234567890');
  let reads = 0;
  const bucket = {
    async head(key) { return key === 'clip' ? { size: bytes.length, httpEtag: '"abc"' } : null; },
    async get(key, { range } = {}) {
      reads += 1;
      return { body: new Response(range ? bytes.subarray(range.offset, range.offset + range.length) : bytes).body };
    },
  };
  const url = 'https://church.test/clip';
  const serve = (init = {}, key = 'clip') => galleryVideoResponse(new Request(url, init), bucket, key);
  const head = await serve({ method: 'HEAD' });
  assert.equal(head.headers.get('content-length'), '10');
  assert.equal(head.headers.get('cache-control'), 'no-store');
  assert.equal(reads, 0);
  const range = await serve({ headers: { Range: 'bytes=2-4', 'If-Range': '"abc"' } });
  assert.equal(range.status, 206);
  assert.equal(range.headers.get('content-range'), 'bytes 2-4/10');
  assert.equal(await range.text(), '345');
  assert.equal(await (await serve({ headers: { Range: 'bytes=-2' } })).text(), '90');
  assert.equal((await serve({ headers: { Range: 'bytes=2-4', 'If-Range': '"old"' } })).status, 200);
  assert.equal((await serve({ headers: { Range: 'bytes=10-' } })).status, 416);
  assert.equal((await serve({ method: 'POST' })).status, 405);
  assert.equal((await serve({}, 'missing')).status, 404);
});

test('180-second upload is encoded and stored one part at a time, without truncation', async () => {
  const clip = mp4(180);
  const stages = [];
  const binding = {
    input(stream) {
      return { transform() {
        return { output(options) {
          stages.push('encode ' + options.time);
          assert.equal(options.duration, '60s');
          return { async response() {
            assert.deepEqual(Buffer.from(await new Response(stream).arrayBuffer()), clip);
            return new Response(options.time, { headers: { 'Content-Type': 'video/mp4' } });
          } };
        } };
      } };
    },
  };
  const result = await storeOptimizedGalleryVideo(binding, clip, async (part, bytes) => {
    stages.push('store ' + part + ': ' + Buffer.from(bytes).toString());
  });
  assert.deepEqual(result, { parts: 3 });
  assert.deepEqual(stages, [
    'encode 0s', 'store 1: 0s', 'encode 60s', 'store 2: 60s', 'encode 120s', 'store 3: 120s',
  ]);
  assert.deepEqual(await storeOptimizedGalleryVideo(null, mp4(181), () => assert.fail()), { error: 'video-duration', status: 400 });
  assert.deepEqual(await optimizeGalleryVideo(null, mp4(61)), { error: 'video-duration', status: 400 });
});

test('61-second and fractional-boundary clips only request their terminal remainder', async () => {
  const steps = [];
  const binding = { input: () => ({ transform: () => ({ output(options) {
    steps.push([options.time, options.duration]);
    return { response: async () => new Response('test MP4', { headers: { 'Content-Type': 'video/mp4' } }) };
  } }) }) };
  assert.deepEqual(await storeOptimizedGalleryVideo(binding, mp4(61), async () => {}), { parts: 2 });
  assert.deepEqual(steps.splice(0), [['0s', '60s'], ['60s', '1s']]);
  assert.deepEqual(await storeOptimizedGalleryVideo(binding, mp4(120.01), async () => {}), { parts: 3 });
  assert.deepEqual(steps, [['0s', '60s'], ['60s', '60s'], ['120s', '1s']]);
});
