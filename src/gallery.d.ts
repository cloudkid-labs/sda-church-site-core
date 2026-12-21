import type { ComponentType, ReactNode } from 'react';

export type GalleryCard = { href: string; title: string; date: string; dateLabel: string; cover: string };
export type GalleryPhoto = {
  thumbnail: string;
  full: string;
  width: number;
  height: number;
  alt?: string;
  caption?: string;
};
export type GalleryDirections = { previous: string; next: string };

export const GalleryAlbumGrid: ComponentType<{
  galleries: GalleryCard[];
  labels: { browse: string; empty: string };
}>;
export const PagedGalleryGrid: ComponentType<{
  galleries: GalleryCard[];
  labels: { browse: string; empty: string; loadMore: string; allGalleries: string };
  archiveHref: string;
  /** Stable grid ID when replacing a section with markup rendered in a separate React root. */
  id?: string;
}>;
export const GalleryCarousel: ComponentType<{
  galleries: GalleryCard[];
  labels: GalleryDirections & { browse: string; empty: string };
}>;
export const GalleryGrid: ComponentType<{
  photos: GalleryPhoto[];
  labels: GalleryDirections & { viewer: string; close: string; position: string };
}>;

export const GalleryFeedback: ComponentType<{
  status?: string; error?: string; dismissLabel: string; onDismiss?: () => void;
}>;

export type GalleryVideo = { src: string; parts?: readonly string[]; poster?: string; caption?: string; label?: string };
export const GalleryVideoGrid: ComponentType<{
  videos: readonly GalleryVideo[];
  labels: { videos: string; video: string; part?: string };
  headingId?: string;
  className?: string;
}>;
export const GalleryEditorMediaLayout: ComponentType<{
  date: ReactNode;
  actions: ReactNode;
  upload?: ReactNode;
  children?: ReactNode;
  className?: string;
}>;
