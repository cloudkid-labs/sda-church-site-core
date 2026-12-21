import type { ComponentType, ReactNode } from 'react';
import type { ChurchSiteConfig, CmsPageData, Locale } from './index.js';

export const MemberAvatar: ComponentType<{ photo?: string | null; picture?: string | null; name?: string | null; email?: string | null; size?: number }>;
export const ChurchNavigation: ComponentType<{ site: ChurchSiteConfig; locale?: Locale; currentPath?: string }>;
export const CmsPage: ComponentType<{ site: ChurchSiteConfig; page: CmsPageData; locale?: Locale; currentPath?: string; children?: ReactNode }>;
export const ChurchMap: ComponentType<{ lat: number; lng: number; name: string; address: string; markerUrl?: string; zoom?: number; className?: string }>;
export { ChurchVisitMap } from './index.js';

export const NewsletterSignup: ComponentType<{ site: ChurchSiteConfig; locale?: Locale }>;
