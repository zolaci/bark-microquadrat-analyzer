import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import rawCv from '@techstark/opencv-js';
import {waitForOpenCV} from '../src/algorithms/opencvLoader.js';
import {parseCsv} from '../src/io/csv.js';
import {compare,difference} from '../tools/compare_with_python.mjs';

test('validation thresholds and zero baseline', () => {
  for (const [field,a,b,c] of [
    ['V_Index_Ridge',0,1,2],['X_Index_Fissure',2,1,0],
    ['ridge_Jaccard',1,0.95,0.9499],['Spine_Length_cm',100,102,102.1],
  ]) {
    assert.equal(difference(field,a,b).at(-1),'within tolerance');
    assert.equal(difference(field,a,c).at(-1),'unexpected');
  }
  assert.equal(difference('X_Index',0,1)[3],'n/a');
});

test('full pipeline comparison on Python B, E, F and G without mask injection', async t => {
  const {cv} = await waitForOpenCV(rawCv);
  for (const key of ['case_b','case_e','case_f','case_g']) {
    await t.test(key, async () => {
      const file = fs.readdirSync('tests/golden_pipeline').find(f=>f.startsWith(key+'_'));
      const g = JSON.parse(fs.readFileSync('tests/golden_pipeline/'+file));
      const [,reference] = parseCsv(fs.readFileSync('tests/validation/'+key+'.csv','utf8'));
      const session = {
        ...g,current_pxcm:g.pxcm,fissure_tone:g.tone,slider_kernel:g.params.kernelCm,
        slider_width:g.params.minSpineLengthCm,slider_area:g.params.minAreaCm2,
        original_path:key+'.png',spine_settings:g.settings,
        extra_metadata:{ID:'SYN01',Species:'Quercus',Circumference_cm:'120',DBH_cm:'38.2',
          Bark_thickness_mm:'15',Orientation:'North',Comment:'synthetic'},
      };
      const {rows} = await compare(cv,{data:Uint8ClampedArray.from(g.rgba),width:g.w,height:g.h},
        session,reference,{fissure:g.fissure_mask,ridge:g.ridge_mask});
      assert.equal(rows.length,42);
      assert.deepEqual(rows.filter(r=>['unexpected','review'].includes(r.at(-1))),[]);
    });
  }
});
