import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { GalleryEditorMediaLayout, GalleryVideoGrid } from '../src/gallery.js';

const labels = { videos: 'Video clips', video: 'Clip' };
test('clips use native controls and no autoplay or eager preloading', () => {
  const videos = [{ src: '/gallery-clip.mp4', poster: '/cover.webp', caption: '<clip title>' }];
  const html = renderToStaticMarkup(h(GalleryVideoGrid, { videos, labels, headingId: 'clips' }));
  assert.match(html, /aria-labelledby="clips"/);
  assert.match(html, /<video[^>]*controls=""[^>]*playsInline=""[^>]*preload="none"/i);
  assert.match(html, /poster="\/cover.webp"/);
  assert.match(html, /<source src="\/gallery-clip.mp4" type="video\/mp4"/);
  assert.match(html, /<figcaption>&lt;clip title&gt;<\/figcaption>/);
  assert.doesNotMatch(html, /autoplay/i);
  assert.equal(renderToStaticMarkup(h(GalleryVideoGrid, { videos: [], labels })), '');
});

test('editor actions sit after Date and above upload and the media list', () => {
  const html = renderToStaticMarkup(h(GalleryEditorMediaLayout, {
    date: h('input', { type: 'date' }),
    actions: h('button', { type: 'button', disabled: true }, 'Publish'),
    upload: h('button', { type: 'button' }, 'Upload photos and videos'),
    className: 'site-gallery-editor',
  }, h('ul', null, h('li', null, 'Existing photo'))));
  assert.match(html, /^<div class="site-gallery-editor">/);
  assert.match(html, /type="date".*disabled="">Publish<\/button>.*Upload photos and videos.*Existing photo/);
});

test('multipart clips keep ordered playable sources and localised part labels in one card', () => {
  const videos = [{ src: '/one.mp4', parts: ['/two.mp4', '/three.mp4'], label: 'Besoek' }];
  const html = renderToStaticMarkup(h(GalleryVideoGrid, { videos, labels: { ...labels, part: 'Deel' } }));
  assert.equal((html.match(/<li>/g) ?? []).length, 1);
  assert.deepEqual([...html.matchAll(/<source src="([^"]+)"/g)].map(match => match[1]), ['/one.mp4', '/two.mp4', '/three.mp4']);
  assert.deepEqual([...html.matchAll(/aria-label="Besoek: Deel (\d)"/g)].map(match => match[1]), ['1', '2', '3']);
});
