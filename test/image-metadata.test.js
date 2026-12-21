import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { hasIdentifyingMetadata, imageSize, sniffImage, stripImageMetadata } from '../src/image-metadata.js';

const ascii = (s) => [...s].map((c) => c.charCodeAt(0));
const seg = (marker, payload) => [0xff, marker, (payload.length + 2) >> 8, (payload.length + 2) & 255, ...payload];

function jpeg(width, height, { exif = true } = {}) {
  const jfif = seg(0xe0, [...ascii('JFIF\0'), 1, 1, 0, 0, 1, 0, 1, 0, 0]);
  // A GPS-bearing EXIF block, as a phone camera writes one.
  const exifSeg = seg(0xe1, [...ascii('Exif\0\0'), 0x4d, 0x4d, 0, 42, ...ascii('GPS -33.8974 18.6235')]);
  const comment = seg(0xfe, ascii('taken by someone'));
  const icc = seg(0xe2, [...ascii('ICC_PROFILE\0'), 1, 1, 9, 9]);
  const sof = seg(0xc0, [8, height >> 8, height & 255, width >> 8, width & 255, 3, 1, 0x11, 0, 2, 0x11, 1, 3, 0x11, 1]);
  const sos = [0xff, 0xda, 0, 12, 3, 1, 0, 2, 0x11, 3, 0x11, 0, 63, 0];
  return Uint8Array.from([0xff, 0xd8, ...jfif, ...(exif ? [...exifSeg, ...comment] : []), ...icc, ...sof, ...sos, 1, 2, 3, 4, 0xff, 0xd9]);
}

function webp(w, h, { exif = true } = {}) {
  const le = (n) => [n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >> 24) & 255];
  const chunk = (type, data) => [...ascii(type), ...le(data.length), ...data, ...(data.length % 2 ? [0] : [])];
  const vp8x = chunk('VP8X', [exif ? 0x08 : 0, 0, 0, 0, ...le(w - 1).slice(0, 3), ...le(h - 1).slice(0, 3)]);
  const vp8 = chunk('VP8 ', [0, 0, 0, 0x9d, 0x01, 0x2a, w & 255, (w >> 8) & 0x3f, h & 255, (h >> 8) & 0x3f]);
  const body = [...ascii('WEBP'), ...vp8x, ...vp8, ...(exif ? chunk('EXIF', [...ascii('MM\0*'), 1, 2, 3]) : [])];
  return Uint8Array.from([...ascii('RIFF'), ...le(body.length), ...body]);
}

describe('metadata stripping', () => {
  test('JPEG: EXIF and comments go; JFIF, ICC and the image stay', () => {
    const src = jpeg(4000, 6000);
    assert.equal(hasIdentifyingMetadata(src, 'image/jpeg'), true);
    const out = stripImageMetadata(src, 'image/jpeg');
    assert.equal(hasIdentifyingMetadata(out, 'image/jpeg'), false);
    const text = String.fromCharCode(...out);
    assert.doesNotMatch(text, /Exif|GPS|taken by/);
    assert.match(text, /JFIF/);
    assert.match(text, /ICC_PROFILE/);
    assert.deepEqual(imageSize(out, 'image/jpeg'), { width: 4000, height: 6000 });
    assert.deepEqual([...out.slice(-6)], [1, 2, 3, 4, 0xff, 0xd9], 'scan data untouched');
  });

  test('WebP: EXIF chunk and flag go, the size header is rewritten', () => {
    const out = stripImageMetadata(webp(1280, 1600), 'image/webp');
    assert.equal(hasIdentifyingMetadata(out, 'image/webp'), false);
    assert.equal(sniffImage(out), 'image/webp');
    assert.deepEqual(imageSize(out, 'image/webp'), { width: 1280, height: 1600 });
    const riff = out[4] | (out[5] << 8) | (out[6] << 16) | (out[7] << 24);
    assert.equal(riff, out.length - 8);
  });

  test('sniffing is by bytes, never by the declared type', () => {
    assert.equal(sniffImage(ascii('GIF89a')), null);
    assert.equal(sniffImage(jpeg(1, 1)), 'image/jpeg');
  });
});

test('PNG removes identifying chunks byte-for-byte and leaves essential chunks intact', () => {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const header = Buffer.alloc(13);
  header.writeUInt32BE(1920);
  header.writeUInt32BE(1080, 4);
  const chunk = (name, payload) => {
    const out = Buffer.alloc(payload.length + 12);
    out.writeUInt32BE(payload.length);
    out.write(name, 4);
    Buffer.from(payload).copy(out, 8);
    return out;
  };
  const headerChunk = chunk('IHDR', header);
  const data = chunk('IDAT', [1, 2, 3]);
  const end = chunk('IEND', []);
  const metadata = ['eXIf', 'tEXt', 'zTXt', 'iTXt', 'tIME'].map((name) => chunk(name, Buffer.from('location')));
  const image = Buffer.concat([sig, headerChunk, ...metadata, data, end]);
  assert.equal(sniffImage(image), 'image/png');
  assert.deepEqual(imageSize(image, 'image/png'), { width: 1920, height: 1080 });
  assert.equal(hasIdentifyingMetadata(image, 'image/png'), true);
  assert.deepEqual(Buffer.from(stripImageMetadata(image, 'image/png')), Buffer.concat([sig, headerChunk, data, end]));
  assert.throws(() => stripImageMetadata(image.subarray(0, image.length - 7), 'image/png'), /no IEND/);
});
