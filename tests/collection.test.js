import test from 'node:test';
import assert from 'node:assert/strict';
import { newWorkspace } from '../src/state/AppState.js';
import { outputNames, parkWorkspace } from '../src/io/collection.js';

test('collection stems are unique even when an image and session share a name', () => {
  const files = ['oak.png','oak.bark','Oak_2.jpg','oak.jpeg'].map(name => ({file:{name}}));
  assert.deepEqual(outputNames(files), ['oak','oak_2','Oak_2_2','oak_3']);
});

test('parking a photo preserves pixels, crop undo, scales and independent settings', async () => {
  const a = newWorkspace(), b = newWorkspace();
  a.params.kernelCm = 0.21;
  a.metadata.id = 'oak';
  a.imageData = {width:1, height:1, data:new Uint8ClampedArray([10,20,30,255])};
  a.crop.undoImageData = a.imageData;
  a.rectification.tempPolyline.push([1,2]);
  const saved = parkWorkspace(a);
  a.imageData.data.fill(0);
  assert.equal(saved.metadata.id,'oak');
  assert.equal(saved.image, undefined);
  assert.equal(saved.imageObjectUrl, undefined);
  assert.notEqual(saved.params.kernelCm, b.params.kernelCm);
  assert.deepEqual(b.rectification.tempPolyline, []);
  for (const buffer of [saved.imageData,saved.crop.undoImageData])
    assert.deepEqual([...new Uint8Array(await buffer.bytes.arrayBuffer())], [10,20,30,255]);
});
