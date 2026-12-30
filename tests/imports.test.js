import test from 'node:test';
import assert from 'node:assert/strict';
import { imageFormat, imageAccept } from '../src/image/formats.js';
import { isSupportedFormat } from '../src/image/ImageLoader.js';
import { inventory } from '../src/io/batch.js';
import {
  demoPaths, isPatternSample, sampleLabel, repositoryWidth, sampleGroups, samplePlan,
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
  assert.equal(sampleGroups(files.map(f => f.name))[0][1].length, files.length);
});

test('the picker is confined to bundled samples and displays readable names', () => {
  const photo = 'Betula_pendula_DBH_26_fissure+pattern.jpg';
  assert.deepEqual(sampleGroups(['../a.png', 'dir/name.jpg', '.hidden.jpg', 'readme.md', 'a/b.bark', photo]),
    [['combined', [photo]]]);
  assert.equal(sampleLabel(photo), 'Betula pendula, DBH=26 cm');
  assert.equal(sampleLabel('Quercus_cerris_DBH_47_rectification.jpg'), 'Quercus cerris, DBH=47 cm');
  assert.equal(sampleLabel('Gingko_biloba_DBH_14_fissure.jpg'), 'Ginkgo biloba, DBH=14 cm');
  assert.equal(sampleLabel('Prunus_avium_DBH_26_pattern.jpg'), 'Prunus avium, DBH=26 cm');
  assert.equal(samplePlan('test_images/' + photo).tone, 'Reddish-brown');
  assert.equal(samplePlan(photo), null);
});

test('repository quadrats open at 10 cm while field photos and sessions keep their own scale', () => {
  assert.equal(demoPaths.rectification, 'demo/for_rectification.jpg');
  assert.equal(demoPaths.analysis, 'demo/for_analysis.png');
  assert.equal(repositoryWidth(demoPaths.analysis), 10);
  assert.equal(demoPaths.pattern, 'demo/for_pattern_analysis.jpg');
  assert.equal(repositoryWidth(demoPaths.pattern), 10);
  assert.equal(demoPaths.combined, 'demo/for_combined_analysis.jpg');
  assert.equal(repositoryWidth(demoPaths.combined), 10);
  assert.equal(repositoryWidth('test_images/example_overlay.JPG'), 10);
  assert.equal(repositoryWidth('test_images/nested/É #1_overlay.heic'), null);
  assert.equal(repositoryWidth('test_images/future sample.jpeg'), 10);
  assert.equal(repositoryWidth('test_images/new/q1.heif'), null);
  for (const path of [
    demoPaths.rectification,
    'demo/other.png',
    'other/for_analysis.png',
    'for_analysis.png',
    'test_images/Quercus_cerris_DBH_47_rectification.jpg',
    'test_images/new_rectification.png',
    'other/a_overlay.png',
    'test_images/a.bark',
    'test_images/a.txt',
    'test_images2/a.jpg',
    'other/a.jpg',
    'a.jpg',
  ])
    assert.equal(repositoryWidth(path), null);
});

test('the pattern group contains suffix-tagged samples', () => {
  const examples = ['Fagus_sylvatica_DBH_26_pattern.jpg', 'Tilia_tomentosa_DBH_15_pattern.jpg', 'Populus_alba_DBH_15_pattern.jpg', 'Prunus_avium_DBH_26_pattern.jpg'];
  for (const name of examples) {
    assert.equal(isPatternSample('test_images/' + name), true);
    assert.equal(repositoryWidth('test_images/' + name), 10);
    assert.equal(isPatternSample(name), false);
    assert.equal(isPatternSample('other/' + name), false);
    assert.equal(repositoryWidth(name), null);
  }
  const raw = 'new_rectification.jpg';
  const other = ['new_fissure.png', 'new.jpeg'];
  const groups = sampleGroups([raw, 'test.bark', ...other, ...examples, 'sample_fissure+pattern.jpg']);
  assert.deepEqual(groups.map(([key]) => key), ['originals', 'rectifiedSamples', 'patterns', 'combined', 'sessions']);
  assert.deepEqual(groups[0][1], [raw]);
  assert.deepEqual(groups[1][1], other);
  assert.deepEqual(groups[3][1], ['sample_fissure+pattern.jpg']);
  assert.deepEqual(groups[2][1].toSorted(), examples.toSorted());
  assert.deepEqual(groups[4][1], ['test.bark']);
});
