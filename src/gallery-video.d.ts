export const MAX_GALLERY_VIDEO_MB: 25;
export const MAX_GALLERY_VIDEO_SECONDS: 60;
export const MAX_GALLERY_VIDEOS: 12;

export type GalleryMediaBinding = {
  input(bytes: ReadableStream<Uint8Array>): {
    transform(options: { width: number; height: number; fit: 'scale-down' }): {
      output(options: { mode: 'video'; duration: string }): { response(): Promise<Response> };
    };
  };
};
export type GalleryVideoResult =
  | { bytes: Uint8Array<ArrayBuffer> }
  | { error: 'video-type'; status: 415 }
  | { error: 'video-duration'; status: 400 }
  | { error: 'video-unavailable'; status: 502 }
  | { error: 'video-size'; status: 413 };
export type GalleryVideoBucket = {
  head(key: string): Promise<{ size: number; httpEtag: string } | null>;
  get(key: string, options?: { range?: { offset: number; length: number } }): Promise<{ body: ReadableStream<Uint8Array> } | null>;
};

export function videoDuration(bytes: Uint8Array): number | null;
export function readGalleryVideoUpload(request: Request): Promise<Uint8Array<ArrayBuffer> | null>;
export function optimizeGalleryVideo(binding: GalleryMediaBinding, bytes: Uint8Array<ArrayBuffer>): Promise<GalleryVideoResult>;
/** The caller must authorize the draft or verify the live published reference first. */
export function galleryVideoResponse(request: Request, bucket: GalleryVideoBucket, key: string): Promise<Response>;
