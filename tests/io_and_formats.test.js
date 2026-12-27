import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import UTIF from 'utif';

import {
  V50_HEADERS as CSV_HEADERS,
  buildCsvRow,
  buildCsvString,
  parseCsv,
  mergeCsvTexts,
} from '../src/io/csv.js';
import {
  buildSessionJson,
  createBarkArchive,
  decodeBarkArchive,
  rasterizeRidgeSkeleton,
} from '../src/io/session.js';
import { decodeTiffBuffer, decodeBmpBuffer } from '../src/image/ImageLoader.js';

function makeDummyState(overrides = {}) {
  const w = 100;
  const h = 80;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let p = 0; p < w * h; p++) {
    rgba[p * 4] = 120;
    rgba[p * 4 + 1] = 110;
    rgba[p * 4 + 2] = 100;
    rgba[p * 4 + 3] = 255;
  }
  const fissureMask = new Uint8Array(w * h);
  fissureMask.fill(255, 0, 400);
  const ridgeMask = new Uint8Array(w * h);
  ridgeMask.fill(255, 400, 6400);
  const sideMask = new Uint8Array(w * h);
  sideMask.fill(255, 6400, 8000);
  const fissureSkeleton = new Uint8Array(w * h);
  fissureSkeleton[50] = 255;

  return {
    imageData: { data: rgba, width: w, height: h },
    imageInfo: { filename: 'oak_sample_01.png', width: w, height: h, format: 'PNG', filesize: 12345 },
    pxPerCm: 20.0,
    fissureTone: 'Dark',
    params: { kernelCm: 0.05, minAreaCm2: 0.15, minLineLengthCm: 0.05, analyzeSides: true },
    overlays: { fissures: true, ridge: true, side: false, fissureBottoms: true, ridgeTops: true },
    metadata: {
      id: 'Q-01',
      species: 'Quercus robur',
      circumference_cm: '125.66',
      dbh_cm: '40.00',
      bark_thickness_mm: '22.5',
      orientation: 'North',
      comment: 'Árvíztűrő tükörfúrógép',
    },
    analysis: {
      fissureMask: { data: fissureMask, width: w, height: h },
      ridgeMask: { data: ridgeMask, width: w, height: h },
      sideMask: { data: sideMask, width: w, height: h },
      fissureSkeleton: { data: fissureSkeleton, width: w, height: h },
      fissureMetrics: [
        { id: 1, cx_px: 20, cy_px: 20, area_cm2: 1.0, length_cm: 2.0, mean_width_cm: 0.5, max_width_cm: 0.6, orientation_deg: 90.0, aspect_ratio: 4.0 },
      ],
      fissureDepths: { 1: 1.15 },
      fissureDepthRecords: [
        { id: 1, fid: 1, seg_idx: 0, depth_mm: 11.5, depth_cm: 1.15, click_pt: [20, 20], sub_seg: [[20, 10], [20, 30]], length_cm: 1.0 },
      ],
      fissureBottomPts: { 1: [[[20, 5], [20, 35]]] },
      ridgeTopPtsList: [[[60, 10], [60, 70]]],
      xIndex: 2,
      vIndex: 1,
      estimatedSideArea3dCm2: 5.25,
      reddishBrownDetected: false,
      rugosityIndex: 1.0125,
      fissureOrientationVector: 0.0,
      depthToWidthRatio: 2.3,
    },
    ...overrides,
  };
}

describe('Phase 5: .bark Session Save/Load & CSV Export/Merge', () => {
  it('CSV_HEADERS has exactly 38 columns and buildCsvRow matches Python v50 formatting & Sample_ID quirk', () => {
    assert.equal(CSV_HEADERS.length, 38);
    const state = makeDummyState();
    const row = buildCsvRow(state);
    assert.equal(row.length, 38);
    assert.equal(row[0], 'Q-01');
    assert.equal(row[1], 'Quercus robur');
    assert.equal(row[5], '11.0000'); // 22.5 - 1.15 * 10 = 11.0000
    assert.equal(row[8], 'oak_sample_01');
    assert.equal(row[9], 'oak_sample_01.png');
    assert.equal(row[10], 20);
    assert.equal(row[11], 20); // 100*80 / 400 = 20 cm2
    assert.equal(row[18], 2);
    assert.equal(row[19], 1);
    assert.equal(row[35], 1.0125);
    assert.equal(row[36], 0);
    assert.equal(row[37], 2.3);

    // Sample_ID empty-string quirk preserved
    const emptyIdState = makeDummyState({ metadata: { ...state.metadata, id: '' } });
    const rowEmpty = buildCsvRow(emptyIdState);
    assert.equal(rowEmpty[0], '');
  });

  it('mergeCsvTexts merges multiple files, preserves UTF-8 non-ASCII, and rejects incompatible files', () => {
    const csv1 = buildCsvString(makeDummyState());
    const csv2 = buildCsvString(makeDummyState({
      imageInfo: { filename: 'beech_02.png', width: 100, height: 80, format: 'PNG', filesize: 100 },
    }));
    const csvBad = 'ColA,ColB\r\n1,2\r\n';

    const merged = mergeCsvTexts([
      { name: 'a.csv', text: '\uFEFF' + csv1 },
      { name: 'b.csv', text: csv2 },
    ]);

    assert.equal(merged.fileCount, 2);
    assert.equal(merged.rowCount, 2);
    assert.throws(()=>mergeCsvTexts([{text:csv1},{text:csvBad}]), /fields differ/);

    const parsed = parseCsv(merged.csvString);
    assert.equal(parsed.length, 3);
    assert.equal(parsed[0].length, 38);
    assert.equal(parsed[1][7], 'Árvíztűrő tükörfúrógép');
    assert.equal(parsed[2][8], 'beech_02');
  });

  it('.bark archive round-trip preserves session.json schema, masks, metadata, and re-rasterises ridge_skeleton', async () => {
    const state = makeDummyState();
    const sessionJson = buildSessionJson(state, 100, 80);
    assert.equal(sessionJson.version, '32.0');
    assert.equal(sessionJson.extra_metadata.ID, 'Q-01');
    assert.equal(sessionJson.show_side, false);

    // Inject lightweight mock PNG codecs for Node environment
    const encodeRaw = async (obj) => {
      const hdr = new Uint8Array(8 + obj.data.length);
      const dv = new DataView(hdr.buffer);
      dv.setUint32(0, obj.width);
      dv.setUint32(4, obj.height);
      hdr.set(obj.data, 8);
      return hdr;
    };
    const decodeImgRaw = async (bytes) => {
      const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      const width = dv.getUint32(0);
      const height = dv.getUint32(4);
      const data = new Uint8ClampedArray(bytes.slice(8));
      return { element: null, objectUrl: null, imageData: { width, height, data } };
    };
    const decodeMaskRaw = async (bytes) => {
      const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      const width = dv.getUint32(0);
      const height = dv.getUint32(4);
      const data = new Uint8Array(bytes.slice(8));
      return { width, height, data };
    };

    const zipBytes = await createBarkArchive(state, {
      encodeImage: encodeRaw,
      encodeMask: encodeRaw,
      outputType: 'uint8array',
    });

    const restored = await decodeBarkArchive(zipBytes, {
      decodeImage: decodeImgRaw,
      decodeMask: decodeMaskRaw,
    });

    assert.equal(restored.pxPerCm, 20.0);
    assert.equal(restored.fissureTone, 'Dark');
    assert.equal(restored.metadata.id, 'Q-01');
    assert.equal(restored.metadata.species, 'Quercus robur');
    assert.equal(restored.overlays.side, false);
    assert.equal(restored.analysis.xIndex, 2);
    assert.equal(restored.analysis.vIndex, 1);
    assert.equal(restored.analysis.fissureDepths[1], 1.15);
    assert.equal(restored.analysis.ridgeSkeleton.width, 100);
    assert.ok(restored.analysis.ridgeSkeleton.data[60 + 40 * 100] === 255);
    assert.equal(restored.analysis.summary.totalFissures, 1);

    await assert.rejects(() => decodeBarkArchive(new Uint8Array([1, 2, 3, 4])), /corrupted|Invalid/i);
  });

  it('rasterizeRidgeSkeleton produces non-empty binary mask', () => {
    const skel = rasterizeRidgeSkeleton([[[10, 10], [10, 50]]], 60, 60, 30);
    assert.ok(skel instanceof Uint8Array);
    assert.equal(skel[10 + 30 * 60], 255);
  });
});

describe('Phase 6: TIFF & BMP Decoding', () => {
  it('applies all eight TIFF orientations to non-square images', () => {
    const pixels = Uint8Array.from([1,2,3,4,5,6].flatMap(n => [n,0,0,255]));
    const expected = ['123456','321654','654321','456123','142536','415263','635241','362514'];
    expected.forEach((order,i) => {
      const tiff = UTIF.encodeImage(pixels,3,2,{t274:[i+1]});
      const {width,height,rgba} = decodeTiffBuffer(tiff);
      assert.deepEqual([width,height],i < 4 ? [3,2] : [2,3]);
      assert.equal(rgba.filter((_,k) => k%4 === 0).join(''),order);
    });
  });

  it('decodeTiffBuffer decodes a locally encoded TIFF buffer', () => {
    const w = 4;
    const h = 3;
    const rgba = new Uint8Array(w * h * 4);
    for (let i = 0; i < w * h; i++) {
      rgba[i * 4] = 200;
      rgba[i * 4 + 1] = 100;
      rgba[i * 4 + 2] = 50;
      rgba[i * 4 + 3] = 255;
    }
    const tiffBuf = UTIF.encodeImage(rgba, w, h);
    const decoded = decodeTiffBuffer(tiffBuf);
    assert.equal(decoded.width, w);
    assert.equal(decoded.height, h);
    assert.equal(decoded.rgba[0], 200);
    assert.equal(decoded.rgba[1], 100);
    assert.equal(decoded.rgba[2], 50);
  });

  it('decodeBmpBuffer decodes a 24-bit BGR BMP and rejects invalid signatures', () => {
    const w = 2;
    const h = 2;
    const rowStride = 8; // 2*3=6 padded to 8
    const buf = new ArrayBuffer(54 + rowStride * h);
    const dv = new DataView(buf);
    dv.setUint8(0, 0x42); // 'B'
    dv.setUint8(1, 0x4D); // 'M'
    dv.setUint32(10, 54, true);
    dv.setUint32(14, 40, true);
    dv.setInt32(18, w, true);
    dv.setInt32(22, h, true); // bottom-up
    dv.setUint16(26, 1, true);
    dv.setUint16(28, 24, true);
    // Bottom row (y=1 in top-down): pixel(0,1) = BGR(10, 20, 30)
    dv.setUint8(54, 10);
    dv.setUint8(55, 20);
    dv.setUint8(56, 30);
    // Top row (y=0 in top-down): pixel(0,0) = BGR(40, 50, 60)
    dv.setUint8(54 + rowStride, 40);
    dv.setUint8(54 + rowStride + 1, 50);
    dv.setUint8(54 + rowStride + 2, 60);

    const decoded = decodeBmpBuffer(buf);
    assert.equal(decoded.width, 2);
    assert.equal(decoded.height, 2);
    assert.equal(decoded.rgba[0], 60);
    assert.equal(decoded.rgba[1], 50);
    assert.equal(decoded.rgba[2], 40);
    assert.equal(decoded.rgba[2 * 4], 30);
    assert.equal(decoded.rgba[2 * 4 + 1], 20);
    assert.equal(decoded.rgba[2 * 4 + 2], 10);

    assert.throws(() => decodeBmpBuffer(new ArrayBuffer(10)), /Invalid BMP/i);
  });
});
