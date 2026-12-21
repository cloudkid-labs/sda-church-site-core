import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  MAX_GALLERY_PHOTOS, appendGalleryPhoto, appendGalleryVideo, compareGallerySummaries,
  galleryContainsPhoto, galleryContainsVideo, galleryIsSameGeneration, galleryPublicationSummary,
  galleryUploadIsCurrent, liveGalleryRecord, parseGalleryDraft, planGalleryMutation, retiredGalleryVideos,
} from '../src/gallery-record.js';
import { galleryVideoResponse } from '../src/gallery-video.js';

const bilingual = s => ({ af: s, en: s });
const photo = { id: 'photo-a', width: 800, height: 600, alt: bilingual('old alt'), caption: bilingual('old caption') };
const legacyVideo = { id: 'video-a', caption: bilingual('old video caption') };
const video = { id: 'video-b', parts: 3, caption: bilingual('three parts') };
const draft = { title: bilingual('Gallery'), date: '2026-12-21', cover: photo.id, photos: [photo], videos: [legacyVideo, video] };
const slug = 'fixture';
const live = { slug, rev: 7, generation: 1, draft, published: null };
const plan = (record, method, body) => planGalleryMutation(slug, record, method, body);
const freeze = o => {
  if (o && typeof o === 'object') {
    for (const value of Object.values(o)) freeze(value);
    Object.freeze(o);
  }
  return o;
};

test('create, save, publish, unpublish and tombstone plan immutable next states', () => {
  const original = freeze(structuredClone(live));
  const initial = plan(null, 'PUT', { rev: 0, draft: { ...draft, photos: [], videos: [], cover: '' } });
  assert.deepEqual([initial.action, initial.record.rev, initial.record.generation], ['gallery.create', 1, 1]);
  assert.deepEqual(plan(initial.record, 'PATCH', { rev: 1, action: 'publish' }), { ok: false, status: 400, outcome: 'publish-invalid' });
  const published = plan(original, 'PATCH', { rev: 7, action: 'publish' });
  assert.deepEqual([published.action, published.record.rev, published.record.generation], ['gallery.publish', 8, 1]);
  assert.deepEqual(published.record.published, original.draft);
  assert.deepEqual(galleryPublicationSummary(published.record), { title: draft.title, date: draft.date, cover: photo.id });
  const edited = plan(freeze(published.record), 'PUT', { rev: 8, draft: { ...draft, title: bilingual('New draft') } });
  assert.equal(edited.action, 'gallery.save');
  assert.deepEqual(edited.record.draft.title, bilingual('New draft'));
  assert.deepEqual(galleryPublicationSummary(edited.record).title, bilingual('Gallery'));
  const unpublished = plan(edited.record, 'PATCH', { rev: 9, action: 'unpublish' });
  assert.equal(unpublished.action, 'gallery.unpublish');
  assert.equal(galleryPublicationSummary(unpublished.record), null);
  assert.deepEqual(plan(unpublished.record, 'PATCH', { rev: 7, action: 'delete' }), { ok: false, status: 409, outcome: 'conflict' });
  const deleted = plan(unpublished.record, 'PATCH', { rev: 10, action: 'delete' });
  assert.deepEqual(deleted, { ok: true, action: 'gallery.delete', record: { slug, rev: 11, deleted: true } });
  assert.equal(liveGalleryRecord(deleted.record), null);
  assert.equal(galleryPublicationSummary(deleted.record), null);
  assert.deepEqual(original, live);
  assert.deepEqual(plan(deleted.record, 'PATCH', { rev: 0, action: 'unpublish' }), { ok: false, status: 404, outcome: 'not-found' });
});

test('creation after delete never reuses a revision or media namespace', () => {
  const tombstone = { slug, rev: 8, deleted: true };
  const next = plan(tombstone, 'PUT', { rev: 0, draft: { ...draft, cover: '', photos: [], videos: [] } }).record;
  assert.equal(next.rev, 9);
  assert.equal(next.generation, 9);
  assert.equal(galleryIsSameGeneration(next, live), false);
  assert.equal(galleryUploadIsCurrent(next, live), false);
  assert.equal(galleryIsSameGeneration(tombstone, live), false);
  assert.equal(galleryUploadIsCurrent(null, live), false);
  const originalLegacy = { ...live, generation: undefined };
  const legacyEdit = { ...originalLegacy, rev: 8 };
  assert.equal(galleryIsSameGeneration(legacyEdit, originalLegacy), true);
  assert.equal(galleryUploadIsCurrent(legacyEdit, originalLegacy), false);
  assert.equal(galleryUploadIsCurrent(originalLegacy, originalLegacy), true);
  assert.equal(galleryIsSameGeneration({ ...originalLegacy, slug: 'other' }, originalLegacy), false);
  assert.equal(galleryIsSameGeneration(next, originalLegacy), false);
});

test('editors can only order and caption existing draft assets; legacy editors preserve clips', () => {
  const prior = freeze(structuredClone(draft));
  const fallback = parseGalleryDraft({
    ...draft, photos: [{ id: photo.id, width: 1 }], videos: undefined,
  }, prior);
  assert.deepEqual(fallback.photos, [photo]);
  assert.deepEqual(fallback.videos, [legacyVideo, video]);
  assert.deepEqual(parseGalleryDraft({ ...draft, videos: [{ id: video.id, parts: 7 }] }, prior).videos, [video]);
  for (const candidate of [
    { photos: [{ id: 'not-mine' }] }, { photos: [photo, photo] }, { photos: Array(MAX_GALLERY_PHOTOS + 1).fill(photo) },
    { videos: [{ id: 'unowned' }] }, { videos: [video, video] }, { title: bilingual(' ') },
    { cover: 'unowned' }, { date: '2026-02-30' },
  ]) assert.equal(parseGalleryDraft({ ...draft, ...candidate }, prior), null);
  assert.equal(parseGalleryDraft(null, prior), null);
  const withTemplateDate = planGalleryMutation(slug, live, 'PUT', { rev: 7, draft: { ...draft, date: '0001-01-01' } },
    v => typeof v === 'string' && v === '0001-01-01');
  assert.equal(withTemplateDate.record.draft.date, '0001-01-01');
  assert.equal(withTemplateDate.record.published, null);
  assert.equal(plan(live, 'PUT', { rev: 7, draft: { ...draft, date: '0001-01-01' } }).outcome, 'invalid');
  assert.equal(plan(withTemplateDate.record, 'PATCH', { rev: 8, action: 'publish' }).outcome, 'publish-invalid');
});

test('upload append preserves published content and cover unless it is the first photo', () => {
  const record = freeze(structuredClone(live));
  const start = { ...record, draft: { ...record.draft, photos: [], cover: '' } };
  const withPhoto = appendGalleryPhoto(start, photo);
  assert.deepEqual(withPhoto.draft.photos, [photo]);
  assert.equal(withPhoto.draft.cover, photo.id);
  const withVideo = appendGalleryVideo(withPhoto, { id: 'video-new', parts: 1, caption: bilingual('new') });
  assert.equal(withVideo.rev, start.rev + 2);
  assert.equal(start.draft.videos.length, 2);
  assert.equal(withVideo.draft.videos.length, 3);
  assert.equal(withVideo.published, null);
  assert.equal(galleryContainsPhoto(withVideo.published, photo.id), false);
  assert.equal(galleryContainsPhoto(withVideo.draft, photo.id), true);
});

test('cleanup can retire only clips missing from both new snapshots; filters before key generation', () => {
  const original = { ...live, published: draft };
  const edited = { ...original, draft: { ...draft, videos: [video] } };
  assert.deepEqual(retiredGalleryVideos(original, edited), [], 'draft removal does not retire a published clip');
  const unpublish = plan(edited, 'PATCH', { rev: 7, action: 'unpublish' }).record;
  assert.deepEqual(retiredGalleryVideos(edited, unpublish), [legacyVideo]);
  assert.equal(galleryContainsVideo(unpublish.published, video.id), false);
  assert.equal(galleryContainsVideo(unpublish.draft, video.id, 3), true);
  assert.equal(galleryContainsVideo(unpublish.draft, video.id, 4), false);
  assert.equal(galleryContainsVideo(draft, legacyVideo.id, 1), true);
  assert.equal(galleryContainsVideo(draft, legacyVideo.id, 2), false);
  assert.equal(galleryContainsVideo(draft, legacyVideo.id, Number.NaN), false);
});

test('public adapters can apply the same visibility check before HEAD or byte ranges', async () => {
  const data = new Uint8Array([0, 1, 2, 3]);
  let headCalls = 0;
  let getCalls = 0;
  const bucket = {
    async head() { headCalls++; return { size: data.length, httpEtag: '"legacy"' }; },
    async get(_key, options) {
      getCalls++;
      const { offset, length } = options.range;
      return { body: new Response(data.slice(offset, offset + length)).body };
    },
  };
  const url = 'https://fixture.test/gallery/clip.mp4';
  const serve = (record, part, options) => galleryContainsVideo(liveGalleryRecord(record)?.published, legacyVideo.id, part)
    ? galleryVideoResponse(new Request(url, options), bucket, 'fixture-legacy-key')
    : Promise.resolve(new Response(null, { status: 404 }));
  const published = plan(live, 'PATCH', { rev: 7, action: 'publish' }).record;
  const unpublished = plan(published, 'PATCH', { rev: 8, action: 'unpublish' }).record;
  assert.equal((await serve(live, 1, { method: 'HEAD' })).status, 404);
  assert.equal((await serve(unpublished, 1, { headers: { Range: 'bytes=1-2' } })).status, 404);
  assert.equal((await serve(published, 2, { method: 'HEAD' })).status, 404);
  assert.equal(headCalls, 0);
  assert.equal(getCalls, 0);
  assert.equal((await serve(published, 1, { method: 'HEAD' })).headers.get('content-length'), '4');
  assert.equal(getCalls, 0);
  const seek = await serve(published, 1, { headers: { Range: 'bytes=1-2' } });
  assert.equal(seek.status, 206);
  assert.deepEqual([...new Uint8Array(await seek.arrayBuffer())], [1, 2]);
});

test('publication summaries preserve newest-first and slug tie order', () => {
  const list = [{ slug: 'z', date: '2026-12-21' }, { slug: 'a', date: '2026-12-21' }, { slug: 'new', date: '2027-01-01' }];
  assert.deepEqual(list.sort(compareGallerySummaries).map(x => x.slug), ['new', 'a', 'z']);
});
