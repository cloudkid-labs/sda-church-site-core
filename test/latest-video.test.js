import { strict as assert } from 'node:assert';
import { test, describe } from 'node:test';
import {
  embedPageUrl,
  resolveLatestVideoCached,
  parseLatestFromEmbedHtml,
  pickLatestFromApiItems,
  uploadsPlaylistFor,
} from '../src/latest-video.js';

/**
 * Builds an embed page the way YouTube serves it: the player response is a
 * JSON document escaped into a JSON string inside the page's config. The
 * double JSON.stringify is the point — it produces exactly the `\"`-escaped
 * shape the parser must undo, so these fixtures exercise the real decoding
 * path rather than a convenient one.
 */
function embedPage(playerResponse) {
  const escaped = JSON.stringify(JSON.stringify(playerResponse));
  return `<html><script>var cfg = {"PLAYER_VARS":{"embedded_player_response":${escaped}}};</script></html>`;
}

function pageWithFirstEntry(videoId, titleRuns) {
  return embedPage({
    previewPlayabilityStatus: { status: 'OK' },
    embedPreview: {
      thumbnailPreviewRenderer: {
        playlist: {
          playlistPanelRenderer: {
            contents: [
              { playlistPanelVideoRenderer: { videoId, title: { runs: titleRuns } } },
              { playlistPanelVideoRenderer: { videoId: 'AAAAAAAAAAA', title: { runs: [{ text: 'older' }] } } },
            ],
          },
        },
      },
    },
  });
}

describe('parseLatestFromEmbedHtml', () => {
  test('takes the first playlist entry, id and title', () => {
    const html = pageWithFirstEntry('e7rN_P9-n2I', [
      { text: 'Latest public fixture' },
    ]);
    assert.deepEqual(parseLatestFromEmbedHtml(html), {
      videoId: 'e7rN_P9-n2I',
      title: 'Latest public fixture',
    });
  });

  test('joins multi-run titles and survives escaped quotes in them', () => {
    const html = pageWithFirstEntry('abc-DEF_123', [{ text: 'Diens: ' }, { text: '"Hoop" & genesing' }]);
    assert.deepEqual(parseLatestFromEmbedHtml(html), {
      videoId: 'abc-DEF_123',
      title: 'Diens: "Hoop" & genesing',
    });
  });

  test('a missing playlist panel is null, not a throw — the Error 153 page', () => {
    const html = embedPage({
      previewPlayabilityStatus: { status: 'ERROR', reason: 'Video player configuration error' },
    });
    assert.equal(parseLatestFromEmbedHtml(html), null);
  });

  test('a page with no player response at all is null', () => {
    assert.equal(parseLatestFromEmbedHtml('<html>Error 404 (Not Found)!!1</html>'), null);
  });

  test('an id that is not an 11-char video id is rejected', () => {
    const html = pageWithFirstEntry('not/a/real/id', [{ text: 'x' }]);
    assert.equal(parseLatestFromEmbedHtml(html), null);
  });

  test('malformed inner JSON is null, not a throw', () => {
    const html = '<html>"embedded_player_response":"{broken"</html>';
    assert.equal(parseLatestFromEmbedHtml(html), null);
  });
});

describe('pickLatestFromApiItems', () => {
  const item = (videoId, privacyStatus, title = 't') => ({
    snippet: { title, resourceId: { videoId } },
    status: { privacyStatus },
  });

  test('takes the newest public entry', () => {
    assert.deepEqual(
      pickLatestFromApiItems([item('e7rN_P9-n2I', 'public', 'Latest service')]),
      { videoId: 'e7rN_P9-n2I', title: 'Latest service' },
    );
  });

  test('skips a leading private/deleted upload and takes the first viewable', () => {
    const items = [
      item('AAAAAAAAAAA', 'private', 'Private video'),
      { snippet: { title: 'Deleted video', resourceId: { videoId: 'BBBBBBBBBBB' } }, status: {} },
      item('e7rN_P9-n2I', 'public', 'Real service'),
    ];
    assert.deepEqual(pickLatestFromApiItems(items), {
      videoId: 'e7rN_P9-n2I',
      title: 'Real service',
    });
  });

  test('accepts unlisted, since it plays for anyone with the link', () => {
    assert.deepEqual(pickLatestFromApiItems([item('e7rN_P9-n2I', 'unlisted')]), {
      videoId: 'e7rN_P9-n2I',
      title: 't',
    });
  });

  test('returns null when nothing viewable remains — the fallback chain takes over', () => {
    const items = [
      item('AAAAAAAAAAA', 'private'),
      { snippet: { title: 'Deleted video', resourceId: { videoId: 'BBBBBBBBBBB' } } },
    ];
    assert.equal(pickLatestFromApiItems(items), null);
  });

  test('an entry with no videoId is skipped, not featured', () => {
    assert.equal(pickLatestFromApiItems([{ snippet: { title: 'x' }, status: { privacyStatus: 'public' } }]), null);
  });

  test('empty or missing input is null', () => {
    assert.equal(pickLatestFromApiItems([]), null);
    assert.equal(pickLatestFromApiItems(undefined), null);
  });
});

describe('uploadsPlaylistFor', () => {
  test('maps a channel id to its uploads playlist', () => {
    assert.equal(uploadsPlaylistFor('UCaaaaaaaaaaaaaaaaaaaaaa'), 'UUaaaaaaaaaaaaaaaaaaaaaa');
  });

  test('rejects anything that is not a channel id', () => {
    assert.equal(uploadsPlaylistFor('UUaaaaaaaaaaaaaaaaaaaaaa'), null);
    assert.equal(uploadsPlaylistFor('@not-a-channel-id'), null);
    assert.equal(uploadsPlaylistFor(''), null);
  });
});

describe('embedPageUrl', () => {
  test('names the videoseries embed for the playlist', () => {
    assert.equal(
      embedPageUrl('UUaaaaaaaaaaaaaaaaaaaaaa'),
      'https://www.youtube.com/embed/videoseries?list=UUaaaaaaaaaaaaaaaaaaaaaa',
    );
  });
});

function fixture(fetcher, hit) {
  const writes = [], waits = [];
  const origin = 'https://church.example';
  const cacheKey = new Request(origin + '/tenant-selected-cache-key');
  const options = {
    origin, cacheKey, fallbackUploads: 'UUbbbbbbbbbbbbbbbbbbbbbb', fetcher,
    cache: {
      async match(key) { assert.equal(key, cacheKey); return hit; },
      async put(key, response) { assert.equal(key, cacheKey); writes.push(response); },
    },
    waitUntil(work) { waits.push(work); },
  };
  return { options, writes, waits };
}

test('cache hit including null does not fetch or rewrite a cache entry', async () => {
  const f = fixture(() => assert.fail('cache hit must not fetch'), Response.json({ video: null }));
  assert.deepEqual(await resolveLatestVideoCached(f.options), { video: null, cached: true });
  assert.equal(f.writes.length, 0);
});

test('a valid API response caches a playable upload under the injected cache key', async () => {
  const video = { videoId: 'abc-DEF_123', title: 'Latest service' };
  let calls = 0;
  const f = fixture(async (href, init) => {
    calls++;
    const url = new URL(href);
    assert.equal(url.origin + url.pathname, 'https://www.googleapis.com/youtube/v3/playlistItems');
    assert.equal(url.searchParams.get('key'), 'test-key');
    assert.equal(url.searchParams.get('playlistId'), 'UUaaaaaaaaaaaaaaaaaaaaaa');
    assert.equal(url.searchParams.get('part'), 'snippet,status');
    assert.equal(url.searchParams.get('maxResults'), '10');
    assert.ok(init.signal instanceof AbortSignal);
    return Response.json({ items: [{ snippet: { title: video.title, resourceId: { videoId: video.videoId } }, status: { privacyStatus: 'public' } }] });
  });
  assert.deepEqual(await resolveLatestVideoCached({ ...f.options, channelId: 'UCaaaaaaaaaaaaaaaaaaaaaa', apiKey: 'test-key' }), { video, cached: false });
  assert.equal(calls, 1);
  await Promise.all(f.waits);
  assert.equal(f.writes[0].headers.get('Cache-Control'), 's-maxage=1800');
  assert.deepEqual(await f.writes[0].json(), { video });
});

test('corrupt cache + failed Data API falls back to the channel embed with tenant Referer', async () => {
  const urls = [];
  const f = fixture(async (href, init) => {
    urls.push(href);
    if (urls.length === 1) throw new Error('offline');
    assert.equal(init.headers.Referer, 'https://church.example/');
    assert.ok(init.signal instanceof AbortSignal);
    return new Response(pageWithFirstEntry('abc-DEF_123', [{ text: 'Embed' }]));
  }, new Response('not json'));
  assert.deepEqual(await resolveLatestVideoCached({ ...f.options, channelId: 'UCaaaaaaaaaaaaaaaaaaaaaa', apiKey: 'test-key' }), {
    video: { videoId: 'abc-DEF_123', title: 'Embed' }, cached: false,
  });
  assert.equal(urls[1], 'https://www.youtube.com/embed/videoseries?list=UUaaaaaaaaaaaaaaaaaaaaaa');
});

test('incomplete config uses the injected fallback playlist and upstream failure is negatively cached', async () => {
  const f = fixture(async (href, init) => {
    assert.equal(href, 'https://www.youtube.com/embed/videoseries?list=UUbbbbbbbbbbbbbbbbbbbbbb');
    assert.equal(init.headers.Referer, 'https://church.example/');
    return new Response(null, { status: 404 });
  });
  assert.deepEqual(await resolveLatestVideoCached({ ...f.options, channelId: 'bogus', apiKey: 'test-key' }), { video: null, cached: false });
  await Promise.all(f.waits);
  assert.equal(f.writes[0].headers.get('Cache-Control'), 's-maxage=1800');
  assert.deepEqual(await f.writes[0].json(), { video: null });
});
