import assert from 'node:assert/strict';
import { test } from 'node:test';
import { changedFields, diffEvents, diffHeads, diffPage, eventsOrder, isMoveOnly, movesBetween, pageOrder, mergeMoves, MOVE_MERGE_WINDOW_MS } from '../src/cms-audit-diff.js';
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

test('consecutive move-only entries coalesce without mutating the inputs', () => {
  const a = ev('a','A'), b = ev('b','B'), c = ev('c','C'), d = ev('d','D');
  const initial = [a,b,c,d], between = [a,b,d,c], end = [a,d,b,c];
  const started = Date.parse('2026-11-01T10:00:00Z');
  const row = (at, before, after, by = 'fixture@example.test') => ({
    at: new Date(at).toISOString(), by, action: 'events.save', target: 'events',
    order: eventsOrder(before, after), changes: diffEvents(before, after),
  });
  const first = row(started, initial, between), second = row(started + 500, between, end);
  const entries = [second, first];
  const snapshot = structuredClone(entries);
  assert.deepEqual(mergeMoves(entries), [row(started + 500, initial, end)]);
  assert.deepEqual(entries, snapshot);
  assert.deepEqual(mergeMoves([row(started + 500, between, initial), first]), []);
  assert.deepEqual(mergeMoves([row(started + 500, between, end, 'another@example.test'), first]), [row(started + 500, between, end, 'another@example.test'), first]);
  const later = row(started + MOVE_MERGE_WINDOW_MS + 1, between, end);
  assert.deepEqual(mergeMoves([later, first]), [later, first]);
});
