import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import rawCv from '@techstark/opencv-js';
import { waitForOpenCV } from '../src/algorithms/opencvLoader.js';
import { documentParagraphs } from '../src/ui/reader.js';
import { nextStep } from '../src/ui/guide.js';
import { toolState } from '../src/ui/topbar.js';
import { cursorCm, scrollAxis, panAt, scrollView } from '../src/ui/viewport.js';
import { patchInput, inspectPatch, containsPixel } from '../src/ui/patch.js';
import { paintLayers, depthNote, patchNote, nearestDepth } from '../src/image/annotations.js';
import { getState, setState, resetAnalysisState } from '../src/state/AppState.js';
import { browserLanguage, setLanguage } from '../src/i18n/index.js';
import en from '../src/i18n/en.js';
import hu from '../src/i18n/hu.js';
import { APP_VERSION, citation, citationFiles, citationStyles } from '../js/config/citation.js';

const read = (file) => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const html = read('index.html');

test('Hungarian is recognized across Chrome UI, regional and website preferences', () => {
  assert.equal(browserLanguage({ language: 'hu-HU', languages: ['en-US'] }, 'en'), 'hu');
  assert.equal(browserLanguage({ languages: ['en-GB', 'HU_hu'] }, 'de'), 'hu');
  assert.equal(browserLanguage({ language: 'en' }, 'hu-HU'), 'hu');
  assert.equal(browserLanguage({ languages: ['de', 'hur', 'fr'] }, 'en-US'), 'en');
  assert.equal(browserLanguage({}, 'fr'), 'en');
});

test('UI dictionaries and referenced labels, including accessible icon names, match in both languages', () => {
  assert.deepEqual(Object.keys(en).sort(), Object.keys(hu).sort());
  for (const key of Object.keys(en)) {
    assert.ok(hu[key].trim() && en[key].trim(), key);
    const vars = (s) => [...s.matchAll(/\{\w+\}/g)].map((m) => m[0]).sort();
    assert.deepEqual(vars(hu[key]), vars(en[key]), key);
  }
  for (const file of [
    'index.html',
    ...readdirSync(new URL('../src', import.meta.url), { recursive: true })
      .filter((x) => x.endsWith('.js') && !x.startsWith('i18n'))
      .map((x) => 'src/' + x),
  ]) {
    for (const [, key] of read(file).matchAll(/(?:\bt\(|data-i18n=)["']([\w.]+)["'](?!\s*\+)/g))
      assert.ok(en[key], file + ' ' + key);
  }
  for (const name of ['zoomIn', 'zoomOut', 'inspect', 'demo', 'help', 'methods', 'bug', 'about', 'cite'])
    assert.ok(en['tool.' + name]);
  for (const text of Object.values(citation)) assert.ok(text.includes(APP_VERSION));
});

test('scrolling pans in pixels, lines or pages while leaving the zoom alone', () => {
  const view = { scale: 2, panX: -10, panY: 0 };
  const rect = { width: 400, height: 300 };
  const image = { naturalWidth: 500, naturalHeight: 400 };
  const scroll = (deltaX, deltaY, deltaMode) => scrollView(view, {deltaX, deltaY, deltaMode}, rect, image);
  assert.deepEqual(scroll(0, 0.75, 0), { panX: -10, panY: -0.75 });
  assert.deepEqual(scroll(-1, 2, 1), { panX: 6, panY: -32 });
  assert.deepEqual(scroll(1, 1, 2), { panX: -410, panY: -300 });
  assert.deepEqual(scroll(4, -4, 2), { panX: -800, panY: 150 });
  assert.equal(view.scale, 2);
});

test('all software citations and downloads retain author order, accents, version and year', () => {
  assert.deepEqual(citationFiles.map(([, ext]) => ext), ['bib', 'enw', 'ris']);
  assert.equal(citationStyles.length, 4);
  for (const text of [
    ...citationStyles.map(([, text]) => text),
    ...citationFiles.map(([, , , lines]) => lines.join(' ')),
  ]) {
    assert.match(text, /Zoltán.*Batári.*Szarvas.*Korda/);
    assert.ok(text.includes('2027') && text.includes(APP_VERSION));
    assert.ok(text.includes('Bark Microquadrat Analyzer'));
    assert.doesNotMatch(text, /10[.]3390/);
  }
});

test('file action audit and right panel order', () => {
  const main = read('src/main.js');
  const handlers = {
    'load-raw-panel': 'LoadRaw',
    'load-rectified-panel': 'LoadRectified',
    'load-session-panel': 'LoadSession',
    'export-session': 'SaveSession',
    'export-csv-panel': 'ExportCsv',
    'export-canvas': 'ExportCanvas',
    'merge-csv': 'MergeCsv',
  };
  for (const [id, fn] of Object.entries(handlers)) {
    assert.equal(html.split('id="btn-' + id + '"').length, 2);
    assert.ok(
      main.split('\n').some((line) => line.includes('btn-' + id) && line.includes('_handle' + fn)),
      id,
    );
  }
  for (const id of [
    'file-prev',
    'file-next',
    'btn-set-scale',
    'btn-clear-image',
    'toggle-vx',
    'btn-toggle-all-overlays',
  ])
    assert.ok(html.includes('id="' + id + '"'));
  assert.doesNotMatch(
    html,
    /workflow-nav|canvas-toolbar|canvas-statusbar|select-mask-layer|select-patch-inspect/,
  );
  assert.deepEqual(
    [...html.matchAll(/data-section="([\w-]+)"/g)].map((m) => m[1]),
    [
      'image-loading',
      'rectification',
      'cropping',
      'analysis',
      'pattern',
      'system-status',
      'view-overlays',
      'export',
      'batch-export',
      'statistics',
    ],
  );
});

const ready = { opencvStatus: 'ready', image: {}, view: {}, analysis: { status: 'not_run' } };
const calibrated = { ...ready, pxPerCm: 10 };
for (const [key, state] of [
  [null, { opencvStatus: 'loading' }],
  ['load', { ...ready, image: null }],
  ['top', ready],
  ['draw', { ...ready, mode: 'DRAW_POLYLINE' }],
  ['resume', { ...ready, rectification: { lines: [{}], tempPolyline: [[50, 20]] } }],
  ['check', { ...ready, rectification: { currentLine: {} } }],
  ['bottom', { ...ready, rectification: { lines: [{}] } }],
  ['calibrate', { ...ready, rectification: { lines: [{}], currentLine: {} } }],
  ['calibrate', { ...ready, mode: 'CALIB_P1' }],
  ['second', { ...ready, mode: 'CALIB_P2' }],
  ['rectify', { ...ready, rectification: { lines: [{}, {}] } }],
  ['tone', calibrated],
  ['run', { ...calibrated, fissureTone: 'Dark' }],
  ['working', { ...calibrated, busy: true }],
  ['done', { ...calibrated, analysis: { status: 'ok', fissureMask: {} } }],
  ['zero', { ...calibrated, analysis: { status: 'zero_detected', fissureMask: {} } }],
  ['review', { ...calibrated, analysis: { status: 'incomplete' } }],
  ['zoom', { ...calibrated, view: { zoomBoxActive: true } }],
  ['depth', { ...calibrated, mode: 'ADD_DEPTH' }],
  ['graduations', { ...ready, mode: 'EDIT_POINTS' }],
  ['crop', { ...ready, mode: 'CROP_START' }],
  ['crop', { ...ready, mode: 'CROP_DRAG' }],
  ['inspect', { ...calibrated, mode: 'INSPECT' }],
  ...['ready', 'running', 'stopping', 'paused', 'finished'].map((phase) => [
    'batch.' + phase,
    { ...ready, batch: { phase } },
  ]),
])
  test('next step — ' + (key ?? 'loading') + ' ' + (state.mode ?? ''), () => {
    assert.equal(nextStep(state), key ? 'guide.' + key : null);
    if (key) assert.ok(hu[nextStep(state)]);
  });

for (const [stage, messageKey] of [
  ['graduations', 'status.detectingGraduations'],
  ['rectify', 'status.rectifying'],
]) {
  test('next step during ' + stage, () => {
    assert.equal(nextStep({ ...ready, busy: true, progress: { stage, messageKey } }), messageKey);
    assert.ok(hu[messageKey]);
  });
}

test('tool eligibility, mutual exclusion and patch reset', () => {
  const empty = toolState(getState());
  assert.ok(empty.demo.enabled && !empty.zoomIn.enabled && !empty.zoomOut.enabled && !empty.inspect.enabled);
  setState({ image: {}, view: { zoomBoxActive: true } });
  const loaded = toolState(getState());
  assert.ok(
    loaded.zoomIn.enabled && loaded.demo.enabled && loaded.zoomOut.enabled && !loaded.inspect.enabled,
  );
  setState({ mode: 'INSPECT', analysis: { fissureMask: {} }, inspectedPatch: { id: 5 } });
  assert.ok(toolState(getState()).inspect.active && !getState().view.zoomBoxActive);
  setState({ mode: 'ADD_DEPTH' });
  assert.equal(getState().inspectedPatch, null);
  resetAnalysisState();
  assert.ok(!toolState(getState()).inspect.enabled);
});

test('screen coordinates apply pan, scale and calibration and exclude all four margins', () => {
  const state = { imageInfo: { width: 50, height: 25 }, view: { panX: 10, panY: -5, scale: 2 }, pxPerCm: 10 };
  assert.deepEqual(cursorCm(10, -5, state), [0, 0]);
  assert.deepEqual(cursorCm(35, 25, state), [1.25, 1.5]);
  for (const [x, y] of [
    [9, 0],
    [110, 0],
    [15, -6],
    [15, 45],
    [null, null],
  ])
    assert.equal(cursorCm(x, y, state), null);
  assert.equal(cursorCm(35, 25, { ...state, pxPerCm: null }), null);
});

for (const scale of [0.5, 3])
  test('scrollbar inverse, centre and bounds at scale ' + scale, () => {
    const view = 300,
      image = 400;
    const axis = scrollAxis(view, image, scale, (view - image * scale) / 2);
    assert.equal(axis.size, view / (view + image * scale));
    assert.equal(axis.fraction, 0.5);
    for (const f of [0, 0.25, 0.5, 0.75, 1])
      assert.equal(scrollAxis(view, image, scale, panAt(axis, f)).fraction, f);
    assert.equal(panAt(axis, -1), 150);
    assert.equal(panAt(axis, 2), 150 - image * scale);
  });

test('canvas and PNG share the final annotation pass, with depth only', () => {
  const order = [];
  paintLayers(new Proxy({}, { get: (_, key) => () => order.push(key) }));
  assert.deepEqual(order, ['frameAndPreviews', 'junctions', 'depths', 'patch', 'tooltip']);
  const rec = { depth_mm: 12.5, length_cm: 1.75 };
  assert.equal(depthNote(rec), 'Depth: 12.5 mm');
  setLanguage('hu');
  assert.equal(depthNote(rec), 'Mélység: 12.5 mm');
  setLanguage('en');
  assert.equal(rec.length_cm, 1.75);
});

const { cv } = await waitForOpenCV(rawCv);
function mask(...rows) {
  return {
    width: rows[0].length,
    height: rows.length,
    data: Uint8Array.from(rows.join(''), (x) => Number(x) * 255),
  };
}
const inspect = (analysis, x, y, p = 2) => inspectPatch(cv, patchInput(analysis, [x, y], p));
test('fissures retain measured ID, dimensions and fissure bottom after component relabelling', () => {
  const a = {
    fissureMask: mask('010', '010', '010'),
    fissureBottomPts: {
      9: [
        [
          [1, 0],
          [1, 2],
        ],
      ],
    },
    fissureMetrics: [{ id: 9, area_cm2: 1.25, mean_width_cm: 0.12, length_cm: 3.4 }],
  };
  const patch = inspect(a, 1, 1);
  assert.deepEqual(patch.lines, a.fissureBottomPts[9]);
  assert.deepEqual(patchNote(patch), ['Fissure #9', 'Area: 1.25 cm²', 'Width: 0.12 cm', 'Length: 3.40 cm']);
  for (const x of [-1, 0, 2, 3]) assert.equal(inspect(a, x, 1), null);
});
test('stored fissure centroids identify patches without saved fissure bottoms', () => {
  const metrics = [{ id: 7, cx_px: 1, cy_px: 1, area_cm2: 0.75, mean_width_cm: 0.5, length_cm: 1 }];
  const a = { fissureMask: mask('010', '010', '010'), fissureMetrics: metrics };
  assert.equal(inspect(a, 1, 1).id, 7);
  assert.deepEqual(inspect(a, 1, 1).lines, []);
});
test('ridge width samples and length are restricted to the clicked component', () => {
  const a = {
    ridgeMask: mask('000000000', '011101110', '011101110', '011101110', '000000000'),
    ridgeTopPtsList: [
      [
        [1, 2],
        [2, 2],
        [3, 2],
      ],
      [
        [5, 2],
        [7, 2],
      ],
    ],
  };
  const r = inspect(a, 2, 2);
  assert.equal(r.area, 2.25);
  assert.equal(r.width, 4 / 3);
  assert.equal(r.length, 1);
  assert.equal(inspect(a, 6, 2).id, 2);
  assert.equal(inspect(a, 2, 2).id, 1);
  assert.equal(
    inspect(
      {
        ...a,
        ridgeTopPtsList: [
          [
            [1, 2],
            [7, 2],
          ],
        ],
      },
      2,
      2,
    ).length,
    1.25,
  );
});
test('corner contact is 8-connected and a frame patch retains its ID', () => {
  const a = { sideMask: mask('10001', '01001', '00100') };
  assert.equal(inspect(a, 2, 2).id, 1);
  assert.equal(inspect(a, 0, 0).area, 0.75);
  assert.equal(inspect(a, 4, 0).id, 2);
  assert.deepEqual(inspect(a, 4, 1).bbox, { x: 4, y: 0, w: 1, h: 2 });
});
test('side dimensions follow a rotated minimum-area rectangle', () => {
  const a = { sideMask: mask('01000', '11100', '01110', '00111', '00010') };
  const side = inspect(a, 2, 2);
  assert.ok(Math.abs(side.width - Math.SQRT2 / 2) < 1e-5);
  assert.ok(Math.abs(side.length - (3 * Math.SQRT2) / 2) < 1e-5);
  assert.deepEqual(side.lines, []);
});

test('depth hover follows the nearest segment and has a constant screen radius', () => {
  const segments = [
    {
      id: 4,
      sub_seg: [
        [0, 0],
        [100, 0],
      ],
    },
    {
      id: 6,
      sub_seg: [
        [0, 8],
        [100, 8],
      ],
    },
  ];
  assert.equal(nearestDepth(segments, [50, 1], 4), 4);
  assert.equal(nearestDepth(segments, [50, 7], 4), 6);
  assert.equal(nearestDepth(segments, [50, -6], 4), null);
  assert.equal(nearestDepth(segments, [50, -6], 2), 4);
  assert.equal(nearestDepth(segments, null, 2), null);
});

test('hover identifies the exact component, excluding holes and disjoint patches', () => {
  const patch = inspect({ sideMask: mask('11111', '10001', '10101', '10001', '11111') }, 0, 1);
  assert.equal(containsPixel(patch, [4.1, 3]), true);
  for (const point of [null, [1, 1], [2, 2], [-1, 0], [0, 5]])
    assert.equal(containsPixel(patch, point), false);
});

test('standalone manuals and technical guides are available in both languages', () => {
  for (const lang of ['en', 'hu']) {
    const markdown = read('docs/' + lang + '/manual.md');
    assert.match(markdown, /\*Quercus cerris\*/);
    const manual = markdown.replaceAll('*', '');
    const technical = read('docs/' + lang + '/methodology.md');
    const paragraphs = documentParagraphs(technical);
    assert.deepEqual(documentParagraphs(technical.replace(/\r?\n/g, '\r\n')), paragraphs);
    assert.equal(paragraphs.filter(p => p.startsWith('$$') && p.endsWith('$$')).length, 60);
    assert.equal(manual.match(/^## /gm).length, 13);
    const photos = [...manual.matchAll(/\(\.\.\/figures\/([\w.-]+)\)/g)].map(m => m[1]);
    assert.equal(new Set(photos).size, 24);
    for (const taxon of ['Fagus sylvatica', 'Prunus avium', 'Quercus cerris', 'Crataegus spp.',
      'Fraxinus excelsior', 'Quercus petraea', 'Paulownia tomentosa', 'Ginkgo biloba',
      'Populus alba', 'Celtis occidentalis', 'Betula pendula']) {
      const caption = manual.split('\n').find(line => line.startsWith('![') && line.includes(taxon));
      assert.match(caption, /4\/[ab]/);
    }
    assert.equal(photos.filter(file => file.startsWith('field-')).length, 8);
    assert.deepEqual(photos.sort(), readdirSync(new URL('../docs/figures/', import.meta.url)).sort());
    assert.ok(manual.includes(citation[lang]) && technical.includes(citation[lang]));
    assert.ok(technical.match(/^## /gm).length >= 16);
    const labels = lang === 'en' ? en : hu;
    assert.doesNotMatch(manual, /test_images|geometry\.bark|Jelkulcs v05/);
    for (const key of ['choose', 'fissure', 'pattern', 'export', 'single', 'png', 'bark', 'csv', 'merged'])
      assert.ok(manual.includes(labels['files.' + key]), lang + ' missing multi-file instruction for ' + key);
    for (const word of [labels['repo.open'], labels['btn.loadSession'], labels['tool.inspect'],
      labels['params.analyzeSides'], labels['rect.single'], labels['demo.combined'], 'Quercus cerris, DBH=47 cm', 'HEIC', 'Esc', 'CSV'])
      assert.ok(manual.includes(word), lang + ' missing ' + word);
    for (const word of ['Kernel_cm', 'Min_Line_Length_cm', 'RI =', 'R₂', 'CLAHE', 'Depth_Width_Ratio', 'Dice', 'npm test'])
      assert.ok(technical.includes(word));
  }
});

test('the streamlined analysis controls use current terminology', () => {
  const html = read('index.html');
  assert.doesNotMatch(html, /check-refine-channels|batch-combined|value="plate"/);
  assert.match(html, /data-i18n="params.recommended"/);
  assert.equal(hu['pattern.stripe'], 'Szalag');
  assert.equal(hu['pattern.stripeDirection'], 'Szalagirány');
});

test('release 1.0 uses the same labels in the workspace, demos and help', () => {
  assert.equal(APP_VERSION, '1.0');
  for (const [key, label] of Object.entries({
    'btn.loadRaw': 'Load image(s)...',
    'btn.loadRectified': 'Load rectified image(s)...',
    'btn.loadSession': 'Load Bark file(s)...',
    'repo.open': 'Load test image(s)',
    'btn.addDepth': 'Add fissure depth',
    'btn.metadata': 'Add metadata',
    'params.analyzeSides': 'Side analysis',
    'rect.editPoints': 'Edit graduation marks',
    'rect.calibrate': 'Calibrate scale',
    'overlay.fissureBottoms': 'Fissure bottoms',
    'overlay.ridgeTops': 'Ridge tops',
  })) assert.equal(en[key], label);
  assert.doesNotMatch(html, /btn-clear-analysis/);
  for (const [lang, labels] of Object.entries({ en, hu })) {
    const docs = ['manual', 'methodology'].map(doc => read('docs/' + lang + '/' + doc + '.md'));
    const copy = [html, ...Object.values(labels), ...docs].join('\n');
    assert.doesNotMatch(copy, /\b(?:spines?|rulers?|ticks?)\b|gerincvonal|vonalzó|\.eml|v53-web|clear overlays|additional metadata|analyze sides/i);
    for (const key of ['above', 'below', 'drawTop', 'drawBottom', 'drawDone', 'drawIdle', 'execute', 'editPoints', 'calibrate'])
      assert.doesNotMatch(labels['rect.' + key], /^\d|[()]/);
    assert.doesNotMatch(copy, /github|btn-continue-pattern|toneCombined/i);
    for (const doc of docs) assert.ok(doc.includes('1.0'));
  }
});
