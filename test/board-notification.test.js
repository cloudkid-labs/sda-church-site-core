import assert from 'node:assert/strict';
import test from 'node:test';
import { boardNotificationUrl, renderBoardNotification } from '../src/board-notification.js';

const site = {
  name: 'Example SDA Church', origin: 'https://church.example',
  screenshots: [
    { path: '/desktop.png', label: 'Desktop', contentId: 'desktop@example' },
    { path: '/mobile.png', label: 'Mobile', contentId: 'mobile@example' },
  ],
};
const enquiry = {
  topic: 'Bible study', name: 'Visitor\r\nName', email: 'visitor@example.com',
  message: 'Boodskap: <em>Hallo & welkom</em>\nNext line.', submittedAt: '2026-12-19', recordId: '123',
};

test('renders provider-neutral English mail and keeps original enquiry text', () => {
  const message = renderBoardNotification(site, enquiry, { inlineContentIds: ['desktop@example'] });
  assert.equal(message.subject, 'New website message: Bible study from Visitor Name');
  assert.ok(message.text.includes(enquiry.message));
  assert.match(message.text, /Consent record: 123/);
  assert.match(message.html, /lang="en"/);
  assert.match(message.html, /&lt;em&gt;Hallo &amp; welkom&lt;\/em&gt;<br>Next line/);
  assert.match(message.html, /src="cid:desktop@example"/);
  assert.doesNotMatch(message.html, /src="cid:mobile@example"/);
  assert.match(message.html, /href="https:\/\/church\.example\/mobile\.png"/);
});

test('offers hosted images for providers without inline attachments', () => {
  assert.match(renderBoardNotification(site, enquiry, { showHostedImages: true }).html,
    /src="https:\/\/church\.example\/desktop\.png"/);
  assert.doesNotMatch(renderBoardNotification({ ...site, screenshots: [] }, enquiry).html, /Sign-in guide/);
});

test('rejects unsafe or off-site links', () => {
  for (const path of ['//outside.example/a', '/\\outside.example/a', 'javascript:alert(1)']) {
    assert.throws(() => boardNotificationUrl(site.origin, path), TypeError);
  }
  assert.throws(() => boardNotificationUrl('http://church.example', '/login'), TypeError);
});
