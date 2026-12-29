import test from 'node:test';
import assert from 'node:assert/strict';
import { imageFormat, imageAccept } from '../src/image/formats.js';
import { isSupportedFormat } from '../src/image/ImageLoader.js';
import { inventory } from '../src/io/batch.js';
import {
  demoPaths, isPatternSample, listing, rawUrl, repositoryWidth, sampleGroups, supportedPaths,
} from '../src/io/repository.js';

test('local, batch and repository imports recognize the same image extensions', () => {
  const names = ['HEIC', 'heif', 'WeBp', 'GIF', 'avif', 'jfif', 'PNG', 'jpg', 'JPEG', 'bmp', 'tif', 'Tiff'];
  const files = names.map((ext, i) => ({ name: i + '.' + ext }));
  for (const f of files) {
    assert.ok(isSupportedFormat(f));
    assert.ok(imageAccept.includes('.' + f.name.split('.')[1].toLowerCase()));
  }
  assert.equal(imageFormat({ type: 'image/heic', name: 'photo' }), 'HEIC');
  assert.equal(imageFormat({ name: 'invalid.heic.csv' }), null);
  assert.equal(inventory([...files, { name: 'empty.bark' }]).pictures.length, files.length);
  assert.equal(supportedPaths(files.map((f) => ({ type: 'blob', path: f.name }))).length, files.length);
});

test('repository navigation shows only relevant directories and escapes filenames', () => {
  const paths = supportedPaths(
    [
      'test_images/É #1.png',
      'test_images/nested/a.heic',
      'tests/v53/a.bark',
      'test_images2/c.jpg',
      'node_modules/a.png',
      'dist/b.png',
      'README.md',
      '../data.png',
    ].map((path) => ({ path, type: 'blob' })),
  );
  assert.deepEqual(listing(paths, 'test_images'), { folders: ['nested'], files: ['É #1.png'] });
  assert.deepEqual(listing(paths, 'tests/v53'), { folders: [], files: ['a.bark'] });
  assert.deepEqual(listing(paths, '').folders, ['test_images', 'test_images2', 'tests']);
  assert.ok(rawUrl(paths[0]).endsWith('/main/test_images/%C3%89%20%231.png'));
});

test('repository quadrats open at 10 cm while the five field photos and sessions keep their own scale', () => {
  assert.equal(demoPaths.rectification, 'demo/for_rectification.jpg');
  assert.equal(demoPaths.analysis, 'demo/for_analysis.png');
  assert.equal(repositoryWidth(demoPaths.analysis), 10);
  assert.equal(demoPaths.pattern, 'test_images/MCS 26 (3).jpg');
  assert.equal(repositoryWidth(demoPaths.pattern), 10);
  assert.equal(repositoryWidth('test_images/example_overlay.JPG'), 10);
  assert.equal(repositoryWidth('test_images/nested/É #1_overlay.heic'), 10);
  assert.equal(repositoryWidth('test_images/future sample.jpeg'), 10);
  assert.equal(repositoryWidth('test_images/new/q1.heif'), 10);
  for (const path of [
    demoPaths.rectification,
    'demo/other.png',
    'other/for_analysis.png',
    'for_analysis.png',
    'test_images/35_1_KTT_D (2).jpg',
    'test_images/35_1_KTT_É (1).jpg',
    'test_images/35_2_CS_É (2).jpg',
    'test_images/35_40_CS_É.jpg',
    'test_images/IMG_20260922_1_CS_D.jpg',
    'other/a_overlay.png',
    'test_images/a.bark',
    'test_images/a.txt',
    'test_images2/a.jpg',
    'other/a.jpg',
    'a.jpg',
  ])
    assert.equal(repositoryWidth(path), null);
});

test('automatic pattern analysis is scoped to the five designated GitHub samples', () => {
  const examples = ['B 26 (2).jpg', 'EH 15 (3).jpg', 'FNY 15 (2).jpg', 'MCS 26 (3).jpg', 'ecetfa 17 (2).jpg'];
  for (const name of examples) {
    assert.equal(isPatternSample('test_images/' + name), true);
    assert.equal(repositoryWidth('test_images/' + name), 10);
    assert.equal(isPatternSample(name), false);
    assert.equal(isPatternSample('other/' + name), false);
    assert.equal(repositoryWidth(name), null);
  }
  const raw = '35_40_CS_É.jpg';
  const other = ['35_40_CS_É_overlay.png', 'new.jpeg'];
  const groups = sampleGroups([raw, 'test.bark', ...other, ...examples], 'test_images');
  assert.equal(groups[0][0], 'patterns');
  assert.equal('test_images/' + groups[0][1][0], demoPaths.pattern);
  assert.deepEqual(groups[0][1].toSorted(), examples);
  assert.deepEqual(groups.slice(1), [
    ['rectifiedSamples', other],
    ['originals', [raw]],
    ['sessions', ['test.bark']],
  ]);
  assert.deepEqual(sampleGroups(['B 26 (2).jpg'], 'test_images/nested'), [['rectifiedSamples', ['B 26 (2).jpg']]]);
});
