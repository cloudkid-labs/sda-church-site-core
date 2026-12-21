import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { renderBeigeBoardNotification } from '../src/board-notification.js';

const fixtures = JSON.parse(readFileSync(new URL('./fixtures/beige-board-notification.json', import.meta.url), 'utf8'));
for (const { site, enquiry, expected } of fixtures) {
  test(`beige notification exactly matches the original site layout (${site.origin})`, () => {
    assert.deepEqual(renderBeigeBoardNotification(site, enquiry), expected);
  });
}

test('beige renderer continues to reject off-site screenshot paths', () => {
  const { site, enquiry } = fixtures[0];
  assert.throws(() => renderBeigeBoardNotification({
    ...site, screenshots: [{ path: 'https://unrelated.example.test/guide.png', label: 'External' }],
  }, enquiry));
});
