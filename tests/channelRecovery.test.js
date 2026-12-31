import test from 'node:test';
import assert from 'node:assert/strict';
import { joinSupportedGaps } from '../js/v53/channels.js';

test('only aligned channels with a sustained depression across the gap are linked', () => {
  const w = 100, h = 80;
  const mask = new Uint8Array(w*h), green = new Uint8Array(w*h).fill(170);
  for (const x of [20, 42, 64]) for (let y=10; y<70; y++) {
    const gap = y>=35 && y<39;
    mask[y*w+x] = gap ? 0 : 255;
    green[y*w+x] = gap && x===42 ? 170 : gap && x===64 && y===36 ? 200 : 80;
  }
  // Parallel fissures, with a dark strip across their ends but no lateral arms.
  for (let y=10; y<70; y++) mask[y*w+68]=255;
  for (let x=65; x<68; x++) green[20*w+x]=65;
  assert.equal(joinSupportedGaps(mask,green,w,h,4),4);
  for (let y=35; y<39; y++) {
    assert.equal(mask[y*w+20],255);
    assert.equal(mask[y*w+42],0);
    assert.equal(mask[y*w+64],0);
  }
  assert.equal(mask[20*w+66],0);
});
