import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createSiteCmsValidators, isIsoDate, validateEvents, validateHeads } from '../src/site-cms/validate.js';
import { CmsEditorProvider, CmsEvents, CmsHeads, CmsPages } from '../src/site-cms-editors.js';

const words = { af: 'Gemeente', en: 'Church' };
const blank = { af: '', en: '' };
const page = { slug: 'locale-check', title: words, eyebrow: blank, intro: blank, blocks: [], defaultLang: 'af' };
test('rich site validators keep reserved paths local and opt into defaultLang separately', () => {
  const tygerberg = createSiteCmsValidators({ reservedSlugs: ['beliefs'], allowDefaultLang: true });
  const struisbaai = createSiteCmsValidators({ reservedSlugs: ['gallery'] });
  assert.equal(tygerberg.validatePage(page).value.defaultLang, 'af');
  assert.equal(struisbaai.validatePage(page).value.defaultLang, undefined);
  assert.deepEqual(tygerberg.validatePage({ ...page, defaultLang: 'xx' }), { ok: false, errors: ['defaultLang'] });
  assert.equal(tygerberg.isValidSlug('beliefs'), false);
  assert.equal(struisbaai.isValidSlug('gallery'), false);
  assert.equal(struisbaai.isValidSlug('api'), false);
  assert.equal(struisbaai.isSafeHref('//elsewhere.invalid'), false);
  assert.equal(struisbaai.isSafeHref('/connect/'), true);
  assert.equal(isIsoDate('2028-02-29'), true);
  assert.equal(isIsoDate('2027-02-29'), false);
});

test('list validators ignore client stamps, preserve order and reject duplicate ids or unsafe photos', () => {
  const event = { id: 'service', kind: 'weekly', day: 'Sabbat', start: '11:00', end: '12:00', name: words, where: blank, status: 'live', updatedBy: 'client', order: 50 };
  const result = validateEvents([event, { ...event, id: 'service-2' }]);
  assert.deepEqual(result.value.map(e => e.order), [0, 1]);
  assert.equal(result.value[0].updatedBy, undefined);
  assert.deepEqual(validateEvents([event, event]), { ok: false, errors: ['items.1.id'] });
  const head = { id: 'head', name: 'Volunteer', positions: [words], photo: { src: '/media/heads/portrait.jpg', alt: '' } };
  assert.equal(validateHeads([head]).value[0].photo.alt, 'Volunteer');
  assert.deepEqual(validateHeads([{ ...head, photo: { src: 'https://example.invalid/private.jpg', alt: '' } }]), {
    ok: false, errors: ['items.0.photo.src'],
  });
});

test('shared editors SSR safely without invoking tenant API', () => {
  for (const Editor of [CmsEvents, CmsHeads, CmsPages]) {
    const html = renderToStaticMarkup(createElement(CmsEditorProvider, { adapter: {
      lang: 'en', copy: {}, cmsApi: () => { throw new Error('must not call API during SSR'); },
    } }, createElement(Editor)));
    assert.match(html, /aria-hidden="true"/);
  }
});
