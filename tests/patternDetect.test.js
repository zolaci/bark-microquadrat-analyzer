import test from 'node:test';
import assert from 'node:assert/strict';
import { detectPatterns } from '../src/pattern/detect.js';
import { practiceImage } from './fixtures/patterns.js';
import { summarizePatterns } from '../src/pattern/metrics.js';
import { measureObject } from '../src/pattern/geometry.js';
import { validOutline, MAX_OBJECTS } from '../src/pattern/model.js';

function image(width, height, shade) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0, i = 0; y < height; y++) {
    for (let x = 0; x < width; x++, i += 4) {
      const delta = shade(x, y);
      data[i] = 134 + delta;
      data[i + 1] = 124 + delta;
      data[i + 2] = 111 + delta;
      data[i + 3] = 255;
    }
  }
  return { width, height, data };
}

const sample = image(320, 220, (x, y) => {
  if (((x - 60) / 20) ** 2 + ((y - 60) / 7) ** 2 <= 1) return -65;
  if (Math.abs(x - 170) / 22 + Math.abs(y - 80) / 10 <= 1) return 75;
  if ((x - 235) ** 2 + (y - 120) ** 2 <= 121) return 60;
  if (x > 280 && x < 287 && y > 10 && y < 200) return -100;
  return 0;
});

test('practice sample reproduces the four rows, three shape classes and calibrated density', () => {
  const img = practiceImage();
  const { objects, truncated } = detectPatterns(img, 100);
  assert.equal(truncated, false);
  const m = summarizePatterns(objects, img.width, img.height, 100);
  assert.deepEqual([m.count, m.areaCm2, m.densityPer100Cm2, m.densityPerM2], [24, 80, 30, 3000]);
  assert.deepEqual([m.diamondCount, m.ellipseCount, m.roundCount, m.unknownShapePct], [8, 8, 8, 0]);
  assert.deepEqual([m.transversePct, m.axialPct, m.bandCount, m.bandMembershipPct], [50, 50, 4, 100]);
});

test('native contours recover an oval, a diamond and a round spot, excluding the long fissure', () => {
  const steps = [];
  const { objects, truncated } = detectPatterns(sample, 100, {}, [], p => steps.push(p));
  assert.equal(steps[0], 0);
  assert.equal(steps.at(-1), 100);
  assert.deepEqual(steps, [...steps].sort((a, b) => a - b));
  assert.equal(truncated, false);
  assert.equal(objects.length, 3);
  const expected = {
    ellipse: [60, 60, 4, 'lenticel'],
    diamond: [170, 80, 4.4, 'lenticel'],
    round: [235, 120, 2.2, 'knob'],
  };
  let previous = 1;
  for (const { points, score, kind } of objects) {
    assert.ok(validOutline(points, sample.width, sample.height) && points.length >= 3);
    assert.ok(score > 0 && score <= previous);
    previous = score;
    const { shape, center, lengthMm } = measureObject(points, 100);
    const [x, y, length, type] = expected[shape];
    assert.equal(kind, type);
    assert.ok(Math.hypot(center[0] - x, center[1] - y) < 1);
    assert.ok(Math.abs(lengthMm - length) < 0.2);
    delete expected[shape];
  }
  assert.deepEqual(expected, {});
});

test('elongated vertical diamonds survive the axial groove penalty', () => {
  const diamonds = image(700, 180, (x, y) => {
    const aspect = Math.floor(x / 100) + 1;
    return Math.abs(x % 100 - 50) * aspect + Math.abs(y - 90) <= 49 ? -60 : 0;
  });
  const axial = detectPatterns(diamonds, 140, {}).objects;
  assert.equal(axial.length, 7);
  const measures = axial.map(o => measureObject(o.points, 140));
  assert.equal(measures.filter(o => o.direction === 'axial' && o.shape === 'diamond').length, 6);
  assert.equal(detectPatterns(diamonds, 140, { axisDeg: 90 }).objects.length, axial.length);
});

test('contrast, target and calibration bound which suggestions are offered', () => {
  const search = (settings, scale = 100) => detectPatterns(sample, scale, settings).objects;
  assert.deepEqual(search({ tone: 'dark' }).map(o => o.kind), ['lenticel']);
  assert.equal(search({ tone: 'light' }).length, 2);
  assert.equal(search({ target: 'lenticel' }).length, 2);
  assert.equal(search({ target: 'knob' }).length, 1);
  assert.deepEqual(search({ target: 'other' }).map(o => o.kind), ['other', 'other', 'other']);
  assert.equal(search({ minMm: 3, maxMm: 5 }).length, 2);
  assert.equal(search({ minMm: 3, maxMm: 5 }, 200).length, 0);
});

test('positive and negative examples affect similar objects only when enabled, suppressing duplicates either way', () => {
  const repeated = image(240, 100, (x, y) => ((x % 80 - 40) / 15) ** 2 + ((y - 50) / 6) ** 2 <= 1 ? -70 : 0);
  const base = detectPatterns(repeated, 100, {}).objects;
  assert.equal(base.length, 3);
  const point = { points: [[40, 50]], status: 'accepted', kind: 'other' };
  const unmatched = { ...point, points: [[10, 10]], id: 8 };
  const enabledSearch = detectPatterns(repeated, 100, {}, [{ ...point, id: 3 }, unmatched]);
  assert.deepEqual(enabledSearch.examples, [3]);
  const enabled = enabledSearch.objects;
  assert.equal(enabled.length, 2);
  assert.ok(enabled.every(o => o.kind === 'other' && o.score > base[0].score));
  const negative = { ...base[1], status: 'rejected' };
  assert.equal(detectPatterns(repeated, 100, {}, [negative]).objects.length, 0);
  const off = detectPatterns(repeated, 100, { useExamples: false }, [point, negative]).objects;
  assert.deepEqual(off, [base[2]]);
});

test('higher sensitivity reveals a dim diamond while gradients and cropped objects stay excluded', () => {
  const dim = image(200, 150, (x, y) => Math.abs(x - 100) / 22 + Math.abs(y - 70) / 10 <= 1 ? -15 : 0);
  assert.equal(detectPatterns(dim, 100, { sensitivity: 10 }).objects.length, 0);
  assert.equal(detectPatterns(dim, 100, { sensitivity: 90 }).objects.length, 1);
  const background = image(190, 130, (x, y) => x / 2 - 60 - (x*x + (y - 45) ** 2 < 150 ? 50 : 0));
  assert.deepEqual(detectPatterns(background, 100, {}), { objects: [], truncated: false });
});

test('dense fields report truncation and invalid or oversized inputs fail before allocating work buffers', () => {
  const carpet = image(560, 420, (x, y) => (x % 14 - 7) ** 2 + (y % 14 - 7) ** 2 <= 9 ? -85 : 0);
  const dense = detectPatterns(carpet, 100, { minMm: 0.3, maxMm: 1.1 });
  assert.equal(dense.objects.length, MAX_OBJECTS);
  assert.equal(dense.truncated, true);
  assert.throws(() => detectPatterns(sample, 0, {}));
  assert.throws(() => detectPatterns(sample, 100, { minMm: -1 }));
  assert.throws(() => detectPatterns({ ...sample, data: [] }, 100, {}));
  assert.throws(() => detectPatterns({ width: 4000, height: 3300 }, 100, {}), /13 MP/);
});

test('texture grouping keeps interrupted strips together and flags cropped ends', () => {
  const img = image(600, 600, (x, y) => {
    const grain = (x+y) % 2 ? 10 : -10;
    const bar = Math.abs(y % 150 - 75) < 11 && x > (y < 150 ? -1 : 155) && x < 385;
    return grain - (bar && x % 9 < 6 && Math.abs(x-270) > 5 ? 86 : 0);
  });
  const result = detectPatterns(img, 60);
  assert.equal(result.method, 'strips');
  assert.equal(result.objects.length, 4);
  const stats = summarizePatterns(result.objects, img.width, img.height, 60);
  assert.equal(stats.transversePct, 100);
  assert.equal(stats.edgeCount, 1);
  assert.equal(detectPatterns(img, 60, {maxMm: 10}).objects.length, 0);
  assert.equal(detectPatterns(img, 60, {tone: 'light'}).method, undefined);
});

test('repeated warm marks can be found with little luminance contrast', () => {
  const img = image(360, 360, (x, y) => (x+y) % 2 ? 9 : -9);
  for (let y = 0; y < 360; y++) for (let x = 0; x < 360; x++) {
    if (((x%60 - 30)/7)**2 + ((y%60 - 30)/18)**2 > 1) continue;
    const i = 4*(y*360+x);
    img.data[i] += 18;
    img.data[i+1] -= 9;
  }
  const found = detectPatterns(img, 36);
  assert.equal(found.method, 'warm');
  assert.equal(found.objects.length, 36);
  assert.equal(summarizePatterns(found.objects, 360, 360, 36).axialPct, 100);
  assert.equal(detectPatterns(img, 36, {tone: 'dark'}).objects.length, 0);
});

test('rerunning matches a hand-added centre once, preserves its layer and uses the filled centroid', async () => {
  const { appendObjects, defaultSettings, newPattern, withDetections, restorePatterns } =
    await import('../src/pattern/model.js');
  const { visibleFeature } = await import('../src/pattern/view.js');
  const manual = point => ({ points: [point], kind: 'unknown', source: 'manual', status: 'accepted' });
  for (const useExamples of [true, false]) {
    const initial = appendObjects(newPattern({ ...defaultSettings, useExamples }),
      [manual([66, 60]), manual([30, 20])]);
    const search = pattern => withDetections(pattern, detectPatterns(sample, 100,
      pattern.settings, pattern.objects.filter(o => o.status !== 'pending')), 320, 220);
    const first = search(initial);
    const again = restorePatterns(search(first), 320, 220, 100);
    const [matched, unmatched] = again.objects;
    assert.equal(again.objects.length, 4);
    assert.ok(matched.points.length > 2);
    assert.equal(matched.id, 1);
    assert.equal(matched.source, 'manual');
    assert.ok(visibleFeature(matched, { added: true, show: false }));
    assert.ok(!visibleFeature(matched, { added: false, show: true }));
    assert.deepEqual(unmatched, initial.objects[1]);
    const [x,y] = measureObject(matched.points, 100).center;
    assert.ok(Math.abs(x - 60.5) < 1 && Math.abs(y - 60.5) < 1);
  }
});

test('directed lenticel search ignores axial cracks and never samples outside a fissure', () => {
  const settings = { area: 'fissure', target: 'acrossLenticel' };
  const mask = { width: 320, height: 220, data: new Uint8Array(320 * 220).fill(255) };
  const search = () => detectPatterns(sample, 100, settings, [], undefined, mask).objects;
  assert.equal(search().length, 2); // Both the dark oval and the light diamond.
  for (let i=0; i<mask.data.length; i++) if (i%320 < 120) mask.data[i] = 0;
  assert.equal(search().length, 1);
  settings.tone = 'dark';
  assert.equal(search().length, 0);
});

test('dark transverse search on even bark keeps broad neighbours separate', () => {
  for (const px of [4,8]) {
    const img = image(100*px,60*px,(x,y) => {
      const u = (x/px)%25 - 12.5, v = (y/px)%20 - 10;
      return (u/11)**2 + (v/3.5)**2 < 1 ? -90 : 30;
    });
    const options = {target:'acrossLenticel',tone:'dark',minMm:3,maxMm:30,sensitivity:30};
    const {objects} = detectPatterns(img,10*px,options);
    assert.equal(objects.length,12);
    for (const {points,kind} of objects) {
      assert.equal(kind,'lenticel');
      const xs = points.map(([x]) => x);
      const length = (Math.max(...xs) - Math.min(...xs))/px;
      assert.ok(length>19 && length<23);
    }
  }
});

test('transparent pixels cannot change local contrast or move a neighbouring feature', () => {
  const withMargin = hidden => {
    const photo = image(210, 160, (x, y) => ((x-66)/21)**2 + ((y-80)/8)**2 <= 1 ? -60 : 0);
    for (let y = 0; y < photo.height; y++) for (let x = 0; x < 35; x++) {
      photo.data.set([hidden, hidden, hidden, 64], 4 * (y * photo.width + x));
    }
    return photo;
  };
  const dark = detectPatterns(withMargin(0), 50, {});
  const bright = detectPatterns(withMargin(255), 50, {});
  assert.deepEqual(dark, bright);
  assert.equal(dark.objects.length, 1);
  const [x,y] = measureObject(dark.objects[0].points, 50).center;
  assert.ok(Math.abs(x-66.5) < 0.1 && Math.abs(y-80.5) < 0.1);
});

test('both polarities survive texture grouping and transverse searches without duplicate flanks', () => {
  for (const grain of [0, 10]) {
    const field = image(400, 240, (x, y) => {
      const noise = (x+y)%2 ? grain : -grain;
      const dx = x%100-50, dy = y%80-40;
      return noise + ((dx/18)**2 + (dy/7)**2 <= 1 ? (x%200 < 100 ? 75 : -75) : 0);
    });
    for (const target of ['mixed','lenticel','acrossLenticel']) {
      for (const tone of ['both','dark','light']) {
        const { objects } = detectPatterns(field, 40, { target, tone });
        const centers = objects.map(o => measureObject(o.points,40).center);
        assert.equal(centers.length, tone === 'both' ? 12 : 6, [grain,target,tone].join(' '));
        for (let x = 50; x < 400; x += 100) {
          if (tone !== 'both' && tone !== (x%200 < 100 ? 'light' : 'dark')) continue;
          for (let y = 40; y < 240; y += 80)
            assert.equal(centers.filter(([u,v]) => Math.hypot(u-x,v-y) < 2).length, 1);
        }
      }
    }
  }
});

test('a dark and a bright parallel bar are two objects, even when close', () => {
  const bars = image(220,160,(x,y) => Math.abs(x-110) > 30 ? 0 :
    Math.abs(y-65) <= 5 ? 80 : Math.abs(y-82) <= 5 ? -80 : 0);
  const {objects} = detectPatterns(bars,40,{target:'acrossLenticel'});
  assert.equal(objects.length,2);
  for (const y of [65,82]) assert.ok(objects.some(o => Math.abs(measureObject(o.points,40).center[1]-(y+0.5))<1.5));
});

test('native contour recovery preserves both signs of textured diamonds', () => {
  const field = image(400,240,(x,y) => {
    const inside = Math.abs(x%100-50)/19 + Math.abs(y%80-40)/10 <= 1;
    return ((x+y)%2 ? 10 : -10) + (inside ? (x%200<100 ? 75 : -75) : 0);
  });
  for (const target of ['mixed','acrossLenticel']) {
    const {objects} = detectPatterns(field,40,{target});
    assert.equal(objects.length,12);
    for (const o of objects) {
      const m = measureObject(o.points,40);
      assert.equal(m.shape,'diamond');
      assert.ok(Math.abs(m.areaMm2*16 - 380) < 80);
    }
  }
});

test('a compact raised feature with light and shaded faces produces one proposal', () => {
  const img = image(200,150,(x,y) => (x-90)**2+(y-70)**2 <= 15**2 ? (y>70?-65:65) : 0);
  const {objects} = detectPatterns(img,40,{target:'knob'});
  assert.equal(objects.length,1);
  const m = measureObject(objects[0].points,40);
  assert.ok(Math.hypot(m.center[0]-90,m.center[1]-70)<2);
  assert.ok(m.widthMm > 6 && m.widthMm < 9);
});

test('refitting does not drop a dark transverse mark at the aspect threshold', () => {
  for (const sign of [-1,1]) {
    const field = image(400,400,(x,y) => ((x-200)/12)**2+((y-200)/8)**2<=1 ? sign*60 : 0);
    const {objects}=detectPatterns(field,40,{target:'acrossLenticel'});
    assert.equal(objects.length,1);
    assert.ok(Math.abs(measureObject(objects[0].points,40).center[0]-200.5)<1);
  }
});

test('long transverse strips keep bright bars but exclude isolated bright specks', () => {
  const img = image(600,600,(x,y) => {
    const grain=(x+y)%2 ? 10 : -10;
    if (x>150 && x<385 && Math.abs(y%150-55)<11 && x%9<6) return grain-86;
    if (x>170 && x<280 && Math.abs(y-115)<9) return grain+75;
    if ((x-480)**2+(y-115)**2<45) return grain+80;
    return grain;
  });
  const result=detectPatterns(img,60);
  assert.equal(result.method,'strips');
  assert.equal(result.objects.length,5);
  assert.ok(result.objects.some(o=>Math.abs(measureObject(o.points,60).center[1]-115)<1));
});

test('low-contrast bars on smooth bark retain the centre between their two tips', () => {
  for (const sign of [-1, 1]) {
    const img = image(400, 400, (x, y) => ((x-200)/50)**2 + ((y-200)/8)**2 <= 1 ? sign*30 : 0);
    for (const tone of ['both', sign < 0 ? 'dark' : 'light']) {
      const { objects } = detectPatterns(img, 40, { target: 'acrossLenticel', tone });
      assert.equal(objects.length, 1);
      const { center } = measureObject(objects[0].points, 40);
      assert.ok(Math.hypot(center[0]-200, center[1]-200) < 2);
    }
  }
});

test('end-to-end transverse bars on smooth bark stay separate across a visible gap', () => {
  for (const sign of [-1, 1]) for (const gap of [1, 4, 8]) {
    const img = image(240, 150, (x, y) => {
      const first = x >= 54 && x <= 100, second = x > 100+gap && x <= 147+gap;
      return Math.abs(y-80) <= 6 && (first || second) ? sign*70 : 0;
    });
    const { objects } = detectPatterns(img, 40, { target: 'acrossLenticel' });
    const xs = objects.map(o => measureObject(o.points, 40).center[0]).sort((a,b) => a-b);
    assert.equal(xs.length, 2);
    assert.ok(Math.abs(xs[0]-77.5) < 1 && Math.abs(xs[1]-124.5-gap) < 1);
  }
});
