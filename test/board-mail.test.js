import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canManageBoardMail, isBoardMailMutationOrigin, canPermanentlyDeleteBoardMail, removeBoardMailTrashItem } from '../src/board-mail.js';

test('mail permissions are denied by default, independent of administrative role', () => {
  assert.equal(canManageBoardMail(undefined), false);
  assert.equal(canManageBoardMail([]), false);
  assert.equal(canManageBoardMail([' ']), false);
  assert.equal(canManageBoardMail(['clerk@example.test']), true);
});

test('same-origin mutation required', () => {
  const req = (origin) => new Request('https://church.example.test/api/mail/message', { method: 'DELETE', headers: origin ? { Origin: origin } : {} });
  assert.equal(isBoardMailMutationOrigin(req('https://church.example.test')), true);
  assert.equal(isBoardMailMutationOrigin(req('https://other.example.test')), false);
  assert.equal(isBoardMailMutationOrigin(req()), false);
});

test('permanent deletion requires both visibility and a trashed record', () => {
  assert.equal(canPermanentlyDeleteBoardMail({ trashedAt: '2026-12-24T09:00:00Z' }, true), true);
  assert.equal(canPermanentlyDeleteBoardMail({ trashedAt: '2026-12-24T09:00:00Z' }, false), false);
  assert.equal(canPermanentlyDeleteBoardMail({}, true), false);
  assert.equal(canPermanentlyDeleteBoardMail(null, true), false);
});

test('successful mutation removes only the matching Trash row', () => {
  const rows = [{ id: 'x', source: 'inbox' }, { id: 'x', source: 'sent' }, { id: 'y', source: 'sent' }];
  assert.deepEqual(removeBoardMailTrashItem(rows, 'x', 'sent'), [rows[0], rows[2]]);
});
