import { CONTACT, APP_VERSION } from '../../js/config/citation.js';

export const subject = 'Bark Microquadrat Analyzer ' + APP_VERSION + ' bug report';

// Keep user input out of message headers. Base64 keeps arbitrary UTF-8 text
// and binary session data intact across mail clients and line endings.
function encoded(bytes) {
  const lines = [];
  for (let i = 0; i < bytes.length; i += 57)
    lines.push(btoa(String.fromCharCode(...bytes.subarray(i, i + 57))));
  return lines.join('\r\n');
}

export async function emailDraft(message, archive) {
  const separator = 'bark-session-boundary';
  const lines = [
    'X-Unsent: 1',
    'To: ' + CONTACT,
    'Subject: ' + subject,
    'MIME-Version: 1.0',
    'Content-Type: multipart/mixed; boundary="' + separator + '"',
    '',
    '--' + separator,
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    encoded(new TextEncoder().encode(message)),
  ];
  if (archive)
    lines.push(
      '--' + separator,
      'Content-Type: application/octet-stream; name="session.bark"',
      'Content-Disposition: attachment; filename="session.bark"',
      'Content-Transfer-Encoding: base64',
      '',
      encoded(new Uint8Array(await archive.arrayBuffer())),
    );
  lines.push('--' + separator + '--', '');
  return new Blob([lines.join('\r\n')], { type: 'message/rfc822' });
}
