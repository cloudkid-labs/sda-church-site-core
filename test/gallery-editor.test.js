import assert from 'node:assert/strict';
import test from 'node:test';
import { galleryPublishable, galleryText } from '../src/gallery-editor.js';

test('galleries need titles, a valid date and a cover, not photo text', () => {
  const title = { af: 'Titel', en: 'Title' };
  const draft = { title, date: '2028-02-29', cover: 'one', photos: [{ id: 'one' }] };
  assert.equal(galleryPublishable(draft), true);
  assert.equal(galleryPublishable({ ...draft, title: { ...title, en: ' ' } }), false);
  assert.equal(galleryPublishable({ ...draft, date: '2027-02-29' }), false);
  assert.equal(galleryPublishable({ ...draft, cover: 'missing' }), false);
});

test('photo text can be omitted or cleared but malformed input is rejected', () => {
  const existing = { af: 'Foto', en: 'Photo' };
  assert.equal(galleryText(undefined, 240, existing), existing);
  assert.deepEqual(galleryText({ af: ' ', en: '' }, 240), { af: '', en: '' });
  assert.equal(galleryText({ af: 42, en: '' }, 240), null);
  assert.equal(galleryText(existing, 2), null);
});
