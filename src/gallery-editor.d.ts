export type GalleryText = { af: string; en: string };
export function galleryText(input: unknown, max: number, fallback?: GalleryText | null): GalleryText | null;
export function galleryPublishable(draft: {
  title: GalleryText; date: string; cover: string; photos: readonly { id: string }[];
}): boolean;
