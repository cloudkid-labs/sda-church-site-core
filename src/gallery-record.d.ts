import type { GalleryText } from './gallery-editor.js';

export const MAX_GALLERY_PHOTOS: 200;

export type GalleryDraftPhoto = { id: string; width: number; height: number; alt: GalleryText; caption: GalleryText };
export type GalleryDraftVideo = { id: string; caption: GalleryText; parts?: number };
export type GalleryDraftSnapshot = {
  title: GalleryText; date: string; cover: string;
  photos: GalleryDraftPhoto[]; videos?: GalleryDraftVideo[];
};
export type GalleryLiveRecord = {
  slug: string; rev: number; generation?: number;
  draft: GalleryDraftSnapshot; published: GalleryDraftSnapshot | null;
};
export type GalleryTombstone = { slug: string; rev: number; deleted: true };
export type GalleryStoredRecord = GalleryLiveRecord | GalleryTombstone;
export type GalleryPublicationSummary = Pick<GalleryDraftSnapshot, 'title' | 'date' | 'cover'>;
export type GalleryMutationPlan =
  | { ok: true; action: 'gallery.delete'; record: GalleryTombstone }
  | { ok: true; action: 'gallery.create' | 'gallery.save' | 'gallery.publish' | 'gallery.unpublish'; record: GalleryLiveRecord }
  | { ok: false; outcome: 'conflict'; status: 409 }
  | { ok: false; outcome: 'not-found'; status: 404 }
  | { ok: false; outcome: 'invalid' | 'publish-invalid'; status: 400 };

export function liveGalleryRecord(record: GalleryStoredRecord | null | undefined): GalleryLiveRecord | null;
export function galleryPublicationSummary(record: GalleryStoredRecord): GalleryPublicationSummary | null;
export function compareGallerySummaries(a: { slug: string; date: string }, b: { slug: string; date: string }): number;
export function parseGalleryDraft(body: unknown, current?: GalleryDraftSnapshot, isDate?: (input: unknown) => boolean): GalleryDraftSnapshot | null;
export function planGalleryMutation(slug: string, current: GalleryStoredRecord | null | undefined, method: 'PUT' | 'PATCH',
  body: Record<string, unknown>, isDate?: (input: unknown) => boolean): GalleryMutationPlan;
export function galleryIsSameGeneration(latest: GalleryStoredRecord | null | undefined, start: GalleryLiveRecord): latest is GalleryLiveRecord;
export function galleryUploadIsCurrent(latest: GalleryStoredRecord | null | undefined, start: GalleryLiveRecord): latest is GalleryLiveRecord;
export function appendGalleryPhoto<T extends GalleryLiveRecord>(record: T, photo: GalleryDraftPhoto): T;
export function appendGalleryVideo<T extends GalleryLiveRecord>(record: T, video: GalleryDraftVideo): T;
export function galleryContainsPhoto(snapshot: GalleryDraftSnapshot | null | undefined, id: string): boolean;
export function galleryContainsVideo(snapshot: GalleryDraftSnapshot | null | undefined, id: string,
  part?: number, partCount?: (clip: GalleryDraftVideo) => number): boolean;
export function retiredGalleryVideos(before: GalleryLiveRecord, after: GalleryLiveRecord): GalleryDraftVideo[];
