import test from 'node:test';
import assert from 'node:assert/strict';
import { encodeCanvasPng } from '../src/image/imageUtils.js';

test('PNG exports use the Blob when available and release the temporary canvas', async () => {
  const original = new Blob(['image'], {type:'image/png'});
  const canvas = { width:3, height:4, toBlob:done => done(original) };
  assert.equal(await encodeCanvasPng(canvas), original);
  assert.deepEqual([canvas.width,canvas.height],[0,0]);
});

test('a null PNG Blob falls back to the exact data URL bytes', async () => {
  const canvas = {width:3,height:4,toBlob:done => done(null),
    toDataURL:() => 'data:image/png;base64,iVBORw0KGgo='};
  const blob = await encodeCanvasPng(canvas);
  assert.equal(blob.type, 'image/png');
  assert.deepEqual([...new Uint8Array(await blob.arrayBuffer())],[137,80,78,71,13,10,26,10]);
  assert.equal(canvas.width, 0);
});

test('an unusable PNG export reports failure without saving an empty file', async () => {
  const canvas = {width:3,height:4,toBlob:done => done(null),toDataURL:()=>'data:,'};
  await assert.rejects(encodeCanvasPng(canvas),/encoding failed/);
  assert.equal(canvas.height, 0);
});
