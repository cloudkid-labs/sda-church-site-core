export type LatestVideo = { videoId: string; title: string };
export type ApiPlaylistItem = {
  snippet?: { title?: string; resourceId?: { videoId?: string } };
  status?: { privacyStatus?: string };
};
export function uploadsPlaylistFor(channelId: string): string | null;
export function pickLatestFromApiItems(items?: ApiPlaylistItem[]): LatestVideo | null;
export function parseLatestFromEmbedHtml(html: string): LatestVideo | null;
export function embedPageUrl(uploadsPlaylistId: string): string;
export const LATEST_VIDEO_CACHE_SECONDS: 1800;
export function resolveLatestVideoCached(options: {
  origin: string;
  cache: { match(key: Request): Promise<Response | undefined>; put(key: Request, response: Response): Promise<void> };
  cacheKey: Request;
  waitUntil(work: Promise<void>): void;
  fallbackUploads: string;
  apiKey?: string;
  channelId?: string;
  fetcher?: typeof fetch;
}): Promise<{ video: LatestVideo | null; cached: boolean }>;
