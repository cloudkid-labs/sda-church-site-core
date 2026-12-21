import type { ComponentType, ReactNode } from 'react';
import type { ChurchEvent, PublicHead, PublicEvent } from './site-cms/types.js';
export type CmsApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; outcome: string; errors: string[] };
export type CmsEditorCopy = { readonly [key: string]: string | CmsEditorCopy };
export type CmsEditorAdapter = {
  lang: 'af' | 'en';
  /** Site editor labels, including blocks and fields. */
  copy: CmsEditorCopy;
  cmsApi?: <T>(method: string, path: string, body?: unknown) => Promise<CmsApiResult<T>>;
  uploadMedia?: (path: string, options: RequestInit) => Promise<Response>;
  validateSlug?: (slug: unknown) => boolean;
  staticPages?: readonly { slug: string; label: string }[];
  slugify?: (title: string) => string;
  eventLabel?: (event: Pick<ChurchEvent, 'kind' | 'day' | 'date'>, lang: 'af' | 'en') => string;
  timeRange?: (start: string, end: string) => string;
  WeekCard?: ComponentType<{ event: PublicEvent; lang: 'af' | 'en' }>;
  renderHeadCard?: ComponentType<{ head: PublicHead; lang: 'af' | 'en'; cdn: 'unavailable'; sizer?: boolean }>;
  cdnImageUrl?: (src: string, width: number) => string;
  headshotFallbackFor?: (src: string) => string;
  headNamePlaceholder?: string;
  contactHref?: string;
  previewStoragePrefix?: string;
  previewHref?: (slug: string) => string;
  canDeletePages?: boolean;
  hasLoadErrorDialog?: boolean;
};
export const CmsEditorProvider: ComponentType<{ adapter: CmsEditorAdapter; children?: ReactNode }>;
export const CmsEvents: ComponentType<{ onOpenPage?: (slug: string) => void }>;
export const CmsHeads: ComponentType;
export const CmsPages: ComponentType<{ initialSlug?: string | null }>;
export const PREVIEW_STORAGE_PREFIX: string;
