export const MAX_GALLERY_VIDEO_MB: 25;
export const MAX_GALLERY_VIDEO_SECONDS: 180;
export const MAX_GALLERY_VIDEO_PART_SECONDS: 60;
export const MAX_GALLERY_VIDEOS: 12;

export type GalleryMediaBinding = {
  input(bytes: ReadableStream<Uint8Array>): {
    transform(options: { width: number; height: number; fit: 'scale-down' }): {
      output(options: { mode: 'video'; time: string; duration: string }): { response(): Promise<Response> };
    };
  };
};
export type GalleryVideoError =
  { error: 'video-type'; status: 415 }
  | { error: 'video-duration'; status: 400 }
  | { error: 'video-unavailable'; status: 502 }
  | { error: 'video-size'; status: 413 };
export type GalleryVideoResult = { bytes: Uint8Array<ArrayBuffer> } | GalleryVideoError;
export type GalleryVideoBucket = {
  head(key: string): Promise<{ size: number; httpEtag: string } | null>;
  get(key: string, options?: { range?: { offset: number; length: number } }): Promise<{ body: ReadableStream<Uint8Array> } | null>;
};

export function videoDuration(bytes: Uint8Array): number | null;
export function readGalleryVideoUpload(request: Request): Promise<Uint8Array<ArrayBuffer> | null>;
export function optimizeGalleryVideo(binding: GalleryMediaBinding, bytes: Uint8Array<ArrayBuffer>): Promise<GalleryVideoResult>;
/** Encodes and stores parts sequentially; caller rolls back partial writes on failure. */
export function storeOptimizedGalleryVideo(
  binding: GalleryMediaBinding, bytes: Uint8Array<ArrayBuffer>,
  storePart: (index: number, bytes: Uint8Array<ArrayBuffer>) => Promise<void>,
): Promise<{ parts: number } | GalleryVideoError>;
/** The caller must authorize the draft or verify the live published reference first. */
export function galleryVideoResponse(request: Request, bucket: GalleryVideoBucket, key: string): Promise<Response>;
