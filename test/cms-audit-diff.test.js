import assert from 'node:assert/strict';
import { test } from 'node:test';
import { changedFields, diffEvents, diffHeads, diffPage, eventsOrder, isMoveOnly, movesBetween, pageOrder } from '../src/cms-audit-diff.js';
import { moveItem } from '../src/cms-reorder.js';

const l = value => ({ af: value, en: value });
const ev = (id, name, extra = {}) => ({ id, name: l(name), status: 'live', start: '09:00', updatedAt: 'stamp', ...extra });

test('events preserve stable field names, statuses, old names and actual moves', () => {
  const a = ev('a', 'Prayer'), b = ev('b', 'Study'), c = ev('c', 'Choir');
  assert.deepEqual(changedFields({ updatedAt: 'y', x: { a: 1, b: 2 } }, { updatedAt: 'z', x: { b: 2, a: 1 } }), []);
  const edited = [ev('a', 'Prayer hour', { start: '18:00', status: 'draft' }), b, ev('d', 'Health')];
  assert.deepEqual(diffEvents([a,b,c], edited), [
    { op:'edited', label:'Prayer hour', from:'Prayer', fields:['name','start'] },
    { op:'unpublished', label:'Prayer hour' }, { op:'added', label:'Health' },
    { op:'published', label:'Health' }, { op:'removed', label:'Choir' },
  ]);
  const moves = diffEvents([a,b,c], [c,a,b]);
  assert.deepEqual(moves, [{ op: 'moved', label: 'Choir', from: 3, to: 1 }]);
  assert.deepEqual(movesBetween(eventsOrder([a,b,c], [c,a,b])), moves);
  assert.equal(isMoveOnly(moves), true);
});

test('heads distinguish photo and position edits from visibility transitions', () => {
  const head = { id: 'x', name: 'Ada', visible: true };
  assert.deepEqual(diffHeads([head], [{ ...head, visible: false, photo: '/a.webp' }]), [
    { op:'edited', label:'Ada', fields:['photo'] }, { op:'hidden', label:'Ada' },
  ]);
});

test('page moves, including duplicate blocks, preserve order metadata and one-based positions', () => {
  const text = { type: 'text', heading: l('Heading'), body: l('Information') };
  const faq = { type: 'faq', items: [] };
  const page = blocks => ({ title: l('Page'), blocks, status: 'draft' });
  const before = page([text, faq, text]), after = page([text, text, faq]);
  assert.deepEqual(diffPage(null, after), []);
  assert.deepEqual(diffPage(before, after), movesBetween(pageOrder(before, after)));
  assert.equal(diffPage(before, after).length, 1);
  assert.deepEqual(diffPage(before, { ...before, title: l('New page') }), [
    { op:'edited', label:'New page', from:'Page', fields:['title'] },
  ]);
});

test('editor reorder returns immutable copy, and invalid moves do not dirty the list', () => {
  const a = Object.freeze(['a','b','c']);
  assert.deepEqual(moveItem(a, 1, -1), ['b','a','c']);
  assert.deepEqual(moveItem(a, 0, 2), ['b','c','a']);
  assert.deepEqual(a, ['a','b','c']);
  assert.equal(moveItem(a, 0, -1), a);
  assert.equal(moveItem(a, 2, 1), a);
  assert.equal(moveItem(a, 0, 0), a);
  assert.equal(moveItem(a, 0.1, 1), a);
});
