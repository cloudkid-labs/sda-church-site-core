import assert from 'node:assert/strict';
import test from 'node:test';
import PostalMime from 'postal-mime';
import { decodeInboundMime } from '../src/inbound-mime.js';
import { decodeHtmlEntities } from '../src/inbound-mime-entities.js';

const mime = (...lines) => lines.join('\r\n');
const stream = (body) => new Response(new TextEncoder().encode(body)).body;
const parser = (raw, options) => PostalMime.parse(raw, options);
const from = 'From: Example Sender <Sender@Example.TEST>';
const subject = 'Subject: =?UTF-8?Q?Re=3A_Navraag_=E2=9C=93?=';

test('decoder respects folded UTF-8 headers, quoted-printable and MIME aliases without returning attachments', async () => {
  const raw = mime(
    from, subject, 'Message-ID: <reply@example.test>', 'In-Reply-To: <original@example.test>',
    'References: <root@example.test>', '\t<original@example.test>', 'MIME-Version: 1.0',
    'Content-Type: multipart/mixed; boundary="outer"', '', '--outer',
    'Content-Type: multipart/alternative; boundary="alt"', '', '--alt',
    'Content-Type: text/plain; charset=utf-8', 'Content-Transfer-Encoding: quoted-printable',
    '', 'Thanks =E2=9C=93', '', '--alt', 'Content-Type: text/html; charset=UTF-8',
    '', '<p>HTML alternative</p>', '--alt--', '--outer',
    'Content-Type: text/plain; name="notes.txt"', 'Content-Disposition: attachment; filename="notes.txt"',
    'Content-Transfer-Encoding: base64', '', 'QVRUQUNITUVOVC1PTkxZ', '--outer--', '',
  );
  const parsed = await decodeInboundMime(stream(raw), async (bytes, limits) => {
    assert.deepEqual(limits, { maxNestingDepth: 20, maxHeadersSize: 65_536, maxPartCount: 100 });
    const result = await parser(bytes, limits);
    assert.equal(result.attachments.length, 1);
    assert.equal(result.attachments[0].filename, 'notes.txt');
    return result;
  });
  assert.deepEqual(parsed, {
    sender: 'sender@example.test', subject: 'Re: Navraag ✓', text: 'Thanks ✓',
    messageId: '<reply@example.test>', inReplyTo: '<original@example.test>',
    references: '<root@example.test>\t<original@example.test>',
  });
});

test('an unterminated MIME multipart still decodes the available body', async () => {
  const raw = mime(from, 'Subject: Recovery', 'MIME-Version: 1.0',
    'Content-Type: multipart/mixed; boundary="partial"', '', '--partial',
    'Content-Type: text/plain; charset=UTF-8', '', 'Available before EOF', '');
  const decoded = await decodeInboundMime(stream(raw), parser);
  assert.equal(decoded.text, 'Available before EOF');
});

test('missing sender and attachment-only input retain the old failure semantics', async () => {
  await assert.rejects(decodeInboundMime(stream('Subject: missing\r\n\r\nText'), parser), /missing sender or text body/);
  const onlyAttachment = mime(from, 'MIME-Version: 1.0', 'Content-Type: multipart/mixed; boundary=b', '', '--b',
    'Content-Type: application/octet-stream', 'Content-Disposition: attachment; filename=file.bin',
    'Content-Transfer-Encoding: base64', '', 'AAEC', '--b--');
  await assert.rejects(decodeInboundMime(stream(onlyAttachment), parser), /missing sender or text body/);
});

test('bounds read and normalized output before anything can be filed', async () => {
  const tooLarge = new ReadableStream({
    pull(controller) { controller.enqueue(new Uint8Array(1024 * 1024)); },
  });
  const deadline = decodeInboundMime(tooLarge, () => assert.fail('parser received oversized raw mail'));
  await assert.rejects(deadline, /message exceeds inbox parsing limit/);
  assert.equal(tooLarge.locked, false);
  await tooLarge.cancel();
  const long = await decodeInboundMime(stream('input'), async () => ({
    from: { address: ' A@EXAMPLE.TEST ' }, subject: '\tA\nB\r' + 'x'.repeat(400),
    text: '\ufeff hi\r\n' + 'q'.repeat(100_001),
  }));
  assert.equal(long.sender, 'a@example.test');
  assert.equal(long.subject.length, 300);
  assert.ok(long.subject.startsWith('A B '));
  assert.equal(long.text.length, 100_000);
});

test('visible HTML text joins split named entities and falls back to plain text on extractor failure', async () => {
  const input = stream('example');
  const parse = async () => ({ from: { address: 'a@example.test' }, html: '<p>Alpha &amp; Omega</p>', text: 'Plain fallback' });
  const prior = globalThis.HTMLRewriter;
  try {
    globalThis.HTMLRewriter = class {
      on() { return this; }
      onDocument(handlers) { this.handlers = handlers; return this; }
      transform(response) {
        this.handlers.text({ text: 'Alpha &am' });
        this.handlers.text({ text: 'p; Omega &NotEqualTilde;' });
        this.handlers.text({ text: '<removed>', removed: true });
        return response;
      }
    };
    assert.equal((await decodeInboundMime(input, parse)).text, 'Alpha & Omega ≂̸');
    globalThis.HTMLRewriter = class { on() { throw new Error('unavailable'); } };
    assert.equal((await decodeInboundMime(stream('example'), parse)).text, 'Plain fallback');
  } finally {
    if (prior === undefined) delete globalThis.HTMLRewriter;
    else globalThis.HTMLRewriter = prior;
  }
  assert.equal(decodeHtmlEntities('B&#x26;B &#128; &copy;'), 'B&B € ©');
});
