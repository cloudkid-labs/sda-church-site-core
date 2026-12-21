import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PagedGalleryGrid } from '../src/gallery.js';

const labels = { browse: 'Photo galleries', empty: 'No galleries', loadMore: 'Load More', allGalleries: 'All Galleries' };
const galleries = Array.from({ length: 8 }, (_, i) => ({
  href: '/gallery/album-' + (i + 1) + '/',
  title: 'Gallery ' + (i + 1),
  date: '2026-11-01',
  dateLabel: '1 November 2026',
  cover: '/image-' + i + '.webp',
}));

test('paged gallery server markup shows the first row and a working archive link', () => {
  const html = renderToStaticMarkup(createElement(PagedGalleryGrid, { galleries, labels, archiveHref: '/gallery/', id: 'homepage-albums' }));
  assert.match(html, /id="homepage-albums"/);
  assert.deepEqual([...html.matchAll(/href="(\/gallery\/album-\d+\/)"/g)].map(match => match[1]), galleries.slice(0,3).map(gallery => gallery.href));
  assert.match(html, /href="\/gallery\/">All Galleries<\/a>/);
  assert.doesNotMatch(html, /<button/);
});

test('an empty paged gallery does not render calls to action', () => {
  assert.equal(renderToStaticMarkup(createElement(PagedGalleryGrid, { galleries: [], labels, archiveHref: '/gallery/' })), '');
});
