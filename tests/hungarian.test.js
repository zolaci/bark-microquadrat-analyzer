import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import hu from '../src/i18n/hu.js';

test('Hungarian demos, controls and guides use the same bark vocabulary', () => {
  const sources = [...Object.values(hu), ...['manual','methodology'].map(name =>
    readFileSync(new URL('../docs/hu/'+name+'.md', import.meta.url), 'utf8'))];
  for (const text of sources) {
    assert.doesNotMatch(text, /gerinc|repedés|lenticell|kötegelt|folt-vizsgáló|(?<!\p{L})(?:árok|árk[ao])/iu);
  }
  assert.match(hu['modal.review'], /Szarvas G\. \(szoftverfejlesztő\)/);
  assert.ok(hu['demo.birchArea'].includes(hu['pattern.ridge']));
  assert.ok(hu['demo.birchTarget'].includes(hu['pattern.acrossLenticel']));
  assert.ok(hu['demo.patternCheck'].includes(hu['tool.inspect']));
});
