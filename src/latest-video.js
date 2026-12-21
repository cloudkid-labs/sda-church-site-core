/** Isomorphic YouTube latest-upload parsing and injected cache orchestration. */
export function uploadsPlaylistFor(channelId) {
  return /^UC[\w-]{22}$/.test(channelId) ? `UU${channelId.slice(2)}` : null;
}
const VIDEO_ID = /^[\w-]{11}$/;
// The uploads playlist can contain private/deleted entries even with an ID.
export function pickLatestFromApiItems(items) {
  for (const item of items ?? []) {
    const privacy = item.status?.privacyStatus;
    const videoId = item.snippet?.resourceId?.videoId;
    if ((privacy === 'public' || privacy === 'unlisted') && typeof videoId === 'string' && VIDEO_ID.test(videoId)) {
      return {
        videoId,
        title: item.snippet?.title ?? ''
      };
    }
  }
  return null;
}
// The player response embeds a JSON document inside an escaped JSON string.
export function parseLatestFromEmbedHtml(html) {
  const m = /"embedded_player_response":"((?:[^"\\]|\\.)*)"/.exec(html);
  if (!m) return null;
  let doc;
  try {
    doc = JSON.parse(JSON.parse(`"${m[1]}"`));
  } catch {
    return null;
  }
  const contents = doc?.embedPreview?.thumbnailPreviewRenderer?.playlist?.playlistPanelRenderer?.contents;
  const first = contents?.[0]?.playlistPanelVideoRenderer;
  const videoId = first?.videoId;
  if (typeof videoId !== 'string' || !VIDEO_ID.test(videoId)) return null;
  const title = (first?.title?.runs ?? []).map((run) => typeof run.text === 'string' ? run.text : '').join('').trim();
  return {
    videoId,
    title
  };
}
export function embedPageUrl(uploadsPlaylistId) {
  return `https://www.youtube.com/embed/videoseries?list=${uploadsPlaylistId}`;
}
// Cache failures as well as playable answers to avoid per-visitor quota burn.
export const LATEST_VIDEO_CACHE_SECONDS = 1800;
async function askApi(apiKey, channelId, fetcher) {
  const playlist = uploadsPlaylistFor(channelId);
  if (!playlist) return null;
  const url = new URL('https://www.googleapis.com/youtube/v3/playlistItems');
  url.searchParams.set('part', 'snippet,status');
  url.searchParams.set('playlistId', playlist);
  url.searchParams.set('maxResults', '10');
  url.searchParams.set('key', apiKey);
  try {
    const res = await fetcher(url.toString(), {
      signal: AbortSignal.timeout(5000)
    });
    if (!res.ok) return null;
    const data = await res.json();
    return pickLatestFromApiItems(data.items);
  } catch {
    return null;
  }
}
// The tenant Referer is required for YouTube to include the playlist panel.
async function askEmbedPage(uploadsPlaylistId, referer, fetcher) {
  try {
    const res = await fetcher(embedPageUrl(uploadsPlaylistId), {
      headers: {
        Referer: referer
      },
      signal: AbortSignal.timeout(8000)
    });
    if (!res.ok) return null;
    return parseLatestFromEmbedHtml(await res.text());
  } catch {
    return null;
  }
}
export async function resolveLatestVideoCached({ origin, cache, cacheKey, waitUntil, fallbackUploads, apiKey, channelId, fetcher = fetch }) {
  const hit = await cache.match(cacheKey);
  if (hit) {
    try {
      const { video } = await hit.json();
      return {
        video,
        cached: true
      };
    } catch {
      // A corrupt entry is a miss, not an error.
    }
  }
  const uploads = channelId && uploadsPlaylistFor(channelId) || fallbackUploads;
  let video = null;
  if (apiKey && channelId) {
    video = await askApi(apiKey, channelId, fetcher);
  }
  if (!video) {
    video = await askEmbedPage(uploads, origin + '/', fetcher);
  }
  const body = {
    video
  };
  waitUntil(cache.put(cacheKey, new Response(JSON.stringify(body), {
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': `s-maxage=${LATEST_VIDEO_CACHE_SECONDS}`
    }
  })));
  return {
    video,
    cached: false
  };
}
