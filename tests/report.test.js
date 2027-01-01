import test from 'node:test';
import assert from 'node:assert/strict';
import { APP_VERSION, CONTACT } from '../js/config/citation.js';
import { reportMailto } from '../src/io/report.js';
import en from '../src/i18n/en.js';
import hu from '../src/i18n/hu.js';

test('bug report opens the default mail client with localized prompts and no session data', () => {
  for (const labels of [en, hu]) {
    for (const key of ['report.prompt', 'report.promptSession']) {
      const uri = new URL(reportMailto(labels['tool.bug'], labels[key]));
      assert.equal(uri.protocol, 'mailto:');
      assert.equal(uri.pathname, CONTACT);
      assert.deepEqual([...uri.searchParams.keys()], ['subject', 'body']);
      assert.ok(uri.searchParams.get('subject').includes(APP_VERSION));
      assert.equal(uri.searchParams.get('body'), labels[key]);
      assert.equal(labels[key].includes(labels === en ? 'Bark file' : 'Bark fájl'), key === 'report.promptSession');
      assert.ok(!labels[key].includes('.bark'));
    }
  }
});
