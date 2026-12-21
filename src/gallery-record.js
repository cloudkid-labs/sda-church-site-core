import { galleryText, galleryPublishable } from './gallery-editor.js';
import { MAX_GALLERY_VIDEOS } from './gallery-video.js';
import { isIsoDate } from './site-cms/validate.js';

export const MAX_GALLERY_PHOTOS = 200;

/** A tombstone advances revisions but is never editor-visible or published. */
export function liveGalleryRecord(record) {
  return record && !('deleted' in record) ? record : null;
}

/** Record index metadata must never come from the private draft. */
export function galleryPublicationSummary(record) {
  const published = liveGalleryRecord(record)?.published;
  if (!published) return null;
  const { title, date, cover } = published;
  return { title, date, cover };
}

export function compareGallerySummaries(a, b) {
  return b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug);
}

export function parseGalleryDraft(body, current, isDate = isIsoDate) {
  if (body === null || typeof body !== 'object') return null;
  const title = galleryText(body.title, 120);
  const { date, cover, photos, videos } = body;
  if (!title || !title.af || !title.en || !isDate(date) ||
      typeof cover !== 'string' || !Array.isArray(photos) || photos.length > MAX_GALLERY_PHOTOS) return null;

  const available = new Map(current?.photos.map(photo => [photo.id, photo]));
  const ordered = [];
  for (const photo of photos) {
    if (!photo || typeof photo !== 'object') return null;
    const original = available.get(photo.id);
    if (!original) return null;
    const alt = galleryText(photo.alt, 240, original.alt);
    const caption = galleryText(photo.caption, 400, original.caption);
    if (!alt || !caption) return null;
    available.delete(photo.id);
    ordered.push({ ...original, alt, caption });
  }
  if (cover !== '' && !ordered.some(photo => photo.id === cover)) return null;
  if (videos === undefined) {
    // Older cached editors don't send videos. Preserve them instead of deleting them.
    return { title, date, cover, photos: ordered, ...(current?.videos && { videos: current.videos }) };
  }
  if (!Array.isArray(videos) || videos.length > MAX_GALLERY_VIDEOS) return null;
  const existing = new Map(current?.videos?.map(video => [video.id, video]));
  const clips = [];
  for (const clip of videos) {
    if (!clip || typeof clip !== 'object') return null;
    const original = existing.get(clip.id);
    if (!original) return null;
    const caption = galleryText(clip.caption, 400, original.caption);
    if (!caption) return null;
    clips.push({ ...original, caption });
    existing.delete(original.id);
  }
  return { title, date, cover, photos: ordered, videos: clips };
}

/**
 * Plan a validated PUT/PATCH without writing storage or changing the input.
 * A site must authorize its caller first and conditionally write against the
 * same loaded storage version. A successful plan never substitutes for CAS.
 */
export function planGalleryMutation(slug, current, method, body, isDate = isIsoDate) {
  const live = liveGalleryRecord(current);
  if (body.rev !== (live?.rev ?? 0)) return { ok: false, outcome: 'conflict', status: 409 };
  const rev = (current?.rev ?? 0) + 1;
  if (method === 'PUT') {
    const draft = parseGalleryDraft(body.draft ?? {}, live?.draft, isDate);
    if (!draft) return { ok: false, outcome: 'invalid', status: 400 };
    return {
      ok: true, action: live ? 'gallery.save' : 'gallery.create',
      record: { slug, rev, generation: live ? live.generation : rev, draft, published: live?.published ?? null },
    };
  }
  if (!live) return { ok: false, outcome: 'not-found', status: 404 };
  if (body.action === 'delete') return { ok: true, action: 'gallery.delete', record: { slug, rev, deleted: true } };
  if (body.action === 'publish' && galleryPublishable(live.draft)) {
    return { ok: true, action: 'gallery.publish', record: { ...live, rev, published: live.draft } };
  }
  if (body.action === 'unpublish') {
    return { ok: true, action: 'gallery.unpublish', record: { ...live, rev, published: null } };
  }
  return { ok: false, outcome: 'publish-invalid', status: 400 };
}

/** A photo may merge edit revisions, but never across deletion/recreation. */
export function galleryIsSameGeneration(latest, start) {
  const live = liveGalleryRecord(latest);
  return live !== null && live.slug === start.slug && live.generation === start.generation;
}

/** Videos require the same generation and exact revision before CAS. */
export function galleryUploadIsCurrent(latest, start) {
  return galleryIsSameGeneration(latest, start) && latest.rev === start.rev;
}

export function appendGalleryPhoto(record, photo) {
  const draft = { ...record.draft, photos: [...record.draft.photos, photo], cover: record.draft.cover || photo.id };
  return { ...record, rev: record.rev + 1, draft };
}

export function appendGalleryVideo(record, video) {
  const draft = { ...record.draft, videos: [...(record.draft.videos ?? []), video] };
  return { ...record, rev: record.rev + 1, draft };
}

export function galleryContainsPhoto(snapshot, id) {
  return snapshot?.photos.some(photo => photo.id === id) ?? false;
}

/** A legacy clip without a parts field has exactly one playable part. */
export function galleryContainsVideo(snapshot, id, part = 1, partCount = clip => clip.parts ?? 1) {
  if (!Number.isInteger(part) || part < 1) return false;
  const clip = snapshot?.videos?.find(item => item.id === id);
  return clip !== undefined && part <= partCount(clip);
}

/** Return old clip references absent from both snapshots after a successful CAS. */
export function retiredGalleryVideos(before, after) {
  const remaining = new Set([...(after.draft.videos ?? []), ...(after.published?.videos ?? [])].map(clip => clip.id));
  return [...(before.draft.videos ?? []), ...(before.published?.videos ?? [])].filter(clip => !remaining.has(clip.id));
}
