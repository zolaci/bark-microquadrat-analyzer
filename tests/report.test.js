import test from 'node:test';
import assert from 'node:assert/strict';
import { CONTACT } from '../js/config/citation.js';
import { emailDraft } from '../src/io/report.js';

test('bug draft keeps UTF-8 notes in the body and attaches the original session bytes', async () => {
  const message = 'Képfeldolgozás\r\nTo: unrelated@example.org';
  const data = Uint8Array.from({ length: 602 }, (_, i) => i % 256);
  const draft = await emailDraft(message, new Blob([data]));
  assert.equal(draft.type, 'message/rfc822');
  const text = await draft.text();
  assert.ok(text.startsWith('X-Unsent: 1\r\nTo: ' + CONTACT + '\r\n'));
  assert.ok(!text.includes('unrelated@example.org'));
  assert.ok(text.includes('Content-Disposition: attachment; filename="session.bark"'));
  const parts = [...text.matchAll(/base64\r\n\r\n([a-zA-Z0-9+/=\r\n]+)/g)].map(([, body]) => {
    assert.ok(body.split('\r\n').every((line) => line.length <= 76));
    return Buffer.from(body, 'base64');
  });
  assert.equal(parts.length, 2);
  assert.equal(parts[0].toString(), message);
  assert.deepEqual(parts[1], Buffer.from(data));
});
