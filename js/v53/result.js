import { APP_VERSION } from '../config/citation.js';
// Property insertion order is the Python v53 CSV contract.
export const usable = (status) => status === 'ok' || status === 'zero_detected';
export const flagged = (status) => ['low_contrast', 'mask_saturated', 'incomplete'].includes(status);

export function resultRow(a) {
  const { metadata: m, filename, width, height } = a.snapshot;
  const cfg = a.paramsUsed,
    p = cfg.pxPerCm;
  const area = (width * height) / p ** 2,
    stem = filename.replace(/\.[^.]+$/, '');
  const identity = {
    Sample_ID: m.id || stem,
    Species: m.species,
    Circumference_cm: m.circumference_cm,
    DBH_cm: m.dbh_cm,
    Bark_thickness_mm: m.bark_thickness_mm,
    Orientation: m.orientation,
    Comment: m.comment,
    ID: stem,
    Image_Name: filename,
    Scale_px_per_cm: p,
    Image_Area_cm2: area,
    Analysis_Status: a.status,
    Analyzer_Version: APP_VERSION,
    Segmentation_Version: a.methodRevision ?? a.sourceVersion,
    Fissure_Tone: cfg.fissureTone,
    Side_Analysis: cfg.analyzeSides,
    Kernel_cm: cfg.kernelCm,
    Min_Area_cm2: cfg.minAreaCm2,
    Min_Line_Length_cm: cfg.minLineLengthCm,
  };
  const n = a.network ?? {},
    count = a.fissureMetrics.length;
  const depths = Object.values(a.fissureDepths);
  const mean = depths.length ? depths.reduce((sum, d) => sum + d, 0) / depths.length : null;
  const density = (num) => (num * 10000) / area;
  function branches(cls, length) {
    const v = a['vIndex' + cls],
      x = a['xIndex' + cls];
    const paired = a.lineSettings?.SPINE_V_EXCLUDES_X === false ? 0 : 2 * x;
    return {
      ['V_Index_' + cls]: v,
      ['X_Index_' + cls]: x,
      ['V_Index_' + cls + '_per_m2']: density(v),
      ['X_Index_' + cls + '_per_m2']: density(x),
      ['Branching_Intensity_' + cls + '_per_cm']: length ? (v + paired) / length : null,
    };
  }
  const metrics = {
    Total_Fissures: count,
    Fissure_Count_per_m2: density(count),
    Total_Fissure_Length_cm: n.length,
    Mean_Fissure_Length_cm: count ? n.length / count : null,
    Total_Fissure_Area_cm2: n.fissure,
    Fissure_Coverage_pct: (100 * n.fissure) / area,
    Mean_Fissure_Width_cm: n.mean_width_cm,
    Fissure_Width_SD_cm: n.width_sd_cm,
    Median_Fissure_Width_cm: n.median,
    Fissure_Width_IQR_cm: n.iqr,
    Fissure_Width_P90_cm: n.p90,
    Fissure_Pattern: n.pattern,
    Vertical_Orientation_Ratio_pct: n.vertical,
    Fissure_Edge_Length_cm: n.edge,
    Fissure_Edge_Density_cm_per_cm2: n.edge / area,
    ...branches('Fissure', n.length),
    Ridge_Area_cm2: n.ridge,
    Ridge_Coverage_pct: (100 * n.ridge) / area,
    Total_Ridge_Length_cm: n.ridgeLength,
    ...branches('Ridge', n.ridgeLength),
    Enclosed_Ridge_Count: n.enclosed,
    Enclosed_Ridge_Density_per_m2: density(n.enclosed),
    Side_Area_cm2: n.side,
    Side_Coverage_pct: (100 * n.side) / area,
    Measured_Depths_Count: depths.length,
    Mean_Fissure_Depth_cm: mean,
    Fissure_Depth_SD_cm:
      depths.length > 1
        ? Math.sqrt(depths.reduce((sum, d) => sum + (d - mean) ** 2, 0) / depths.length)
        : null,
    Measured_Length_cm: a.measuredLength,
    Measured_Length_pct: a.measuredPct,
    Depth_Width_Ratio: a.depthToWidthRatio,
    Depth_Width_IQR: a.depthIqr,
    Fissure_Volume_cm3: a.volume,
    Fissure_Volume_Density_cm3_per_cm2: a.volumeDensity,
    Estimated_Side_3D_Area_cm2: a.estimatedSideArea3dCm2,
    Ratio_3D_vs_2D: a.ratio3d,
    Rugosity_Index: a.rugosityIndex,
    Fissure_Orientation_Vector_deg: n.sigma,
    Side_Width_Fallback_Count: a.rugosityIndex == null ? null : a.fallbackCount,
    Excluded_Depths_Count: a.excludedDepthRecords.length,
    V_Index: a.vIndex,
    X_Index: a.xIndex,
    V_Index_per_m2: density(a.vIndex),
    X_Index_per_m2: density(a.xIndex),
  };
  for (const key of Object.keys(metrics)) {
    if (!usable(a.status) || metrics[key] == null) metrics[key] = null;
  }
  return { ...identity, ...metrics };
}

export function formatted(value) {
  if (typeof value === 'boolean') return value ? 'True' : 'False';
  if (typeof value !== 'number') return value ?? '';
  if (!Number.isFinite(value)) return '';
  const [digits, exp] = value.toExponential(11).split('e');
  if (+exp >= 12 || +exp < -4)
    return Number(digits) + 'e' + (+exp < 0 ? '-' : '+') + String(Math.abs(+exp)).padStart(2, '0');
  return String(Number(value.toPrecision(12)));
}
