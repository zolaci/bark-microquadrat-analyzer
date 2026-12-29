import { APP_VERSION } from '../../js/config/citation.js';
import { t } from '../i18n/index.js';
import { resultRow, usable } from '../../js/v53/result.js';

import { statText, statRow, statTotals } from './statistics.js';

const label = (name, vars) => t('v53.' + name, vars);
export function formatStats53(a) {
  if (a.status === 'not_run') return null;
  const r = resultRow(a);
  const html = [`<h3>${statText(t('section.analysis'))}</h3>`];
  const rows = [];
  function flush() {
    if (rows.length) html.push('<dl>' + rows.join('') + '</dl>');
    rows.length = 0;
  }
  function show(field, name, dp = 0, unit = '') {
    const value = r[field];
    const text = value == null ? '—' : typeof value === 'string' ? value : value.toFixed(dp) + unit;
    rows.push(statRow(label(name), text));
  }
  function section(name) {
    flush();
    html.push(`<h4>${statText(label(name))}</h4>`);
  }
  function note(name, warning = false) {
    flush();
    html.push(`<p class="pattern-${warning ? 'warning' : 'help'}">${statText(label(name))}</p>`);
  }
  function branches(cls) {
    for (const kind of ['V', 'X']) show(kind + '_Index_' + cls, kind);
    for (const kind of ['V', 'X']) show(kind + '_Index_' + cls + '_per_m2', kind + 'density', 2, ' /m²');
  }
  note(a.status, a.status !== 'ok');
  if (usable(a.status)) {
    html.push(statTotals([
      [label('count'), r.Total_Fissures],
      ['/ m²', r.Fissure_Count_per_m2.toFixed(2)],
      [label('cover'), r.Fissure_Coverage_pct.toFixed(2) + '%'],
    ]));
  }
  section('quadrat');
  rows.push(statRow(t('stats.fileLabel'), r.Image_Name));
  for (const key of [
    'Sample_ID',
    'Species',
    'Circumference_cm',
    'DBH_cm',
    'Bark_thickness_mm',
    'Orientation',
    'Comment',
  ]) {
    if (r[key]) show(key, key);
  }
  if (a.verifyAspect) note('verify', true);
  if (r.Fissure_Tone) {
    const tones = {
      Dark: 'Dark',
      'Reddish-brown': 'ReddishBrown',
      'Mixed (Dark & Reddish-brown)': 'Mixed',
      Light: 'Light',
    };
    const key = tones[r.Fissure_Tone];
    rows.push(statRow(label('tone'), key ? t('params.tone' + key) : r.Fissure_Tone));
  }
  show('Scale_px_per_cm', 'scale', 2, ' px/cm');
  show('Image_Area_cm2', 'area', 3, ' cm²');
  for (const [field, key] of [
    ['Kernel_cm', 'params.kernelCm'],
    ['Min_Area_cm2', 'params.minAreaCm2'],
    ['Min_Line_Length_cm', 'params.minLineLengthCm'],
  ]) {
    rows.push(statRow(t(key), r[field]?.toFixed(2) ?? '—'));
  }
  if (a.sourceVersion !== APP_VERSION) show('Segmentation_Version', 'source');
  flush();
  if (!usable(a.status)) return html.join('');

  section('fissures');
  show('Total_Fissure_Area_cm2', 'area', 3, ' cm²');
  show('Total_Fissure_Length_cm', 'length', 3, ' cm');
  show('Mean_Fissure_Length_cm', 'meanLength', 3, ' cm');
  show('Mean_Fissure_Width_cm', 'width', 4, ' cm');
  show('Fissure_Width_SD_cm', 'widthSd', 4, ' cm');
  show('Vertical_Orientation_Ratio_pct', 'vertical', 1, '%');
  branches('Fissure');
  section('ridges');
  show('Ridge_Area_cm2', 'area', 3, ' cm²');
  show('Ridge_Coverage_pct', 'cover', 2, '%');
  show('Total_Ridge_Length_cm', 'length', 3, ' cm');
  show('Enclosed_Ridge_Count', 'patches');
  branches('Ridge');
  if (!r.Side_Analysis) note('sidesOff');
  section('depths');
  show('Measured_Depths_Count', 'readings');
  show('Mean_Fissure_Depth_cm', 'depth', 4, ' cm');
  show('Fissure_Depth_SD_cm', 'depthSd', 4, ' cm');
  show('Measured_Length_cm', 'unique', 3, ' cm');
  show('Measured_Length_pct', 'sampled', 1, '%');
  if (r.Excluded_Depths_Count) show('Excluded_Depths_Count', 'excluded');
  section('surface');
  show('Side_Area_cm2', 'projected', 3, ' cm²');
  show('Side_Coverage_pct', 'sideCover', 2, '%');
  show('Estimated_Side_3D_Area_cm2', 'estimated', 3, ' cm²');
  show('Ratio_3D_vs_2D', 'ratio', 4);
  show('Side_Width_Fallback_Count', 'fallback');

  section('eco');
  show('Rugosity_Index', 'ri', 5);
  show('Fissure_Orientation_Vector_deg', 'sigma', 2, '°');
  show('Depth_Width_Ratio', 'dw', 4);
  rows.push(statRow(label('pattern'), r.Fissure_Pattern ? label(r.Fissure_Pattern) : '—'));
  show('Fissure_Edge_Density_cm_per_cm2', 'edge', 4, ' cm/cm²');
  show('Branching_Intensity_Fissure_per_cm', 'fb', 3, ' /cm');
  show('Branching_Intensity_Ridge_per_cm', 'rb', 3, ' /cm');
  show('Fissure_Volume_Density_cm3_per_cm2', 'volume', 6, ' cm³/cm²');
  show('Enclosed_Ridge_Density_per_m2', 'enclosed', 2, ' /m²');
  if (r.Fissure_Pattern && r.Fissure_Orientation_Vector_deg == null) note('noAxis');
  if (r.Rugosity_Index == null) {
    note(!r.Total_Fissures ? 'noFissure' : !r.Side_Analysis ? 'noSides' : !r.Side_Area_cm2 ? 'noArea' : 'noDepth');
  }
  flush();
  return html.join('');
}
