/** Python v53 export and merge. V50_HEADERS supports the legacy comparison tool. */
import { countNonZeroUint8 } from '../algorithms/cvUtils.js';
import { pyRound } from '../../js/pipeline/analysis_v50.js';

import {resultRow,formatted} from '../../js/v53/result.js';

export const CSV_HEADERS = [
  'Sample_ID', 'Species', 'Circumference_cm',
  'DBH_cm', 'Bark_thickness_mm', 'Orientation',
  'Comment', 'ID', 'Image_Name',
  'Scale_px_per_cm', 'Image_Area_cm2', 'Analysis_Status',
  'Analyzer_Version', 'Segmentation_Version', 'Fissure_Tone',
  'Side_Analysis', 'Kernel_cm', 'Min_Area_cm2',
  'Min_Line_Length_cm', 'Total_Fissures', 'Fissure_Count_per_m2',
  'Total_Fissure_Length_cm', 'Mean_Fissure_Length_cm', 'Total_Fissure_Area_cm2',
  'Fissure_Coverage_pct', 'Mean_Fissure_Width_cm', 'Fissure_Width_SD_cm',
  'Median_Fissure_Width_cm', 'Fissure_Width_IQR_cm', 'Fissure_Width_P90_cm',
  'Fissure_Pattern', 'Vertical_Orientation_Ratio_pct', 'Fissure_Edge_Length_cm',
  'Fissure_Edge_Density_cm_per_cm2', 'V_Index_Fissure', 'X_Index_Fissure',
  'V_Index_Fissure_per_m2', 'X_Index_Fissure_per_m2', 'Branching_Intensity_Fissure_per_cm',
  'Ridge_Area_cm2', 'Ridge_Coverage_pct', 'Total_Ridge_Length_cm',
  'V_Index_Ridge', 'X_Index_Ridge', 'V_Index_Ridge_per_m2',
  'X_Index_Ridge_per_m2', 'Branching_Intensity_Ridge_per_cm', 'Enclosed_Ridge_Count',
  'Enclosed_Ridge_Density_per_m2', 'Side_Area_cm2', 'Side_Coverage_pct',
  'Measured_Depths_Count', 'Mean_Fissure_Depth_cm', 'Fissure_Depth_SD_cm',
  'Measured_Length_cm', 'Measured_Length_pct', 'Depth_Width_Ratio',
  'Depth_Width_IQR', 'Fissure_Volume_cm3', 'Fissure_Volume_Density_cm3_per_cm2',
  'Estimated_Side_3D_Area_cm2', 'Ratio_3D_vs_2D', 'Rugosity_Index',
  'Fissure_Orientation_Vector_deg', 'Side_Width_Fallback_Count', 'Excluded_Depths_Count',
  'V_Index', 'X_Index', 'V_Index_per_m2',
  'X_Index_per_m2',
];

export function buildCsvRow(state) {
  const a = state.analysis;
  if (!a?.status) return buildV50Row(state);
  if (a.status==='not_run') throw Error('No completed analysis');
  const row = resultRow(a);
  return CSV_HEADERS.map(key=>row[key]);
}

export const V50_HEADERS = [
  'Sample_ID', 'Species', 'Circumference_cm', 'DBH_cm',
  'Bark_thickness_mm', 'Inner_bark_thickness_mm', 'Orientation', 'Comment',
  'ID', 'Image_Name', 'Scale_px_per_cm', 'Image_Area_cm2',
  'Total_Fissures', 'Mean_Fissure_Length_cm', 'Total_Fissure_Area_cm2',
  'Fissure_Coverage_pct', 'Mean_Fissure_Width_cm', 'Vertical_Orientation_Ratio_pct',
  'X_Index', 'V_Index',
  'Fissure_Count_per_m2', 'V_Index_per_m2', 'X_Index_per_m2',
  'V_Index_Fissure', 'X_Index_Fissure', 'V_Index_Ridge', 'X_Index_Ridge',
  'Ridge_Area_cm2', 'Ridge_Coverage_pct',
  'Side_Area_cm2', 'Side_Coverage_pct',
  'Measured_Depths_Count', 'Mean_Fissure_Depth_cm',
  'Estimated_Side_3D_Area_cm2', 'Ratio_3D_vs_2D',
  'Rugosity_Index', 'Fissure_Orientation_Vector_deg',
  'Depth_Width_Ratio',
];

/**
 * Build the legacy v50 CSV row for archived comparison tools.
 *
 * @param {object} state
 * @returns {Array<string|number>}
 */
export function buildV50Row(state) {
  const analysis = state?.analysis || {};
  const fissureMetrics = analysis.fissureMetrics || [];
  if (fissureMetrics.length === 0) {
    throw new Error('No analysis data available to export.');
  }

  const pxcm = state.pxPerCm ? state.pxPerCm : 1.0;
  const rawName = state.imageInfo?.filename || 'unknown_image';
  const fname = rawName.split(/[/\\]/).pop() || 'unknown_image';
  const dotIdx = fname.lastIndexOf('.');
  const imgName = dotIdx > 0 ? fname.slice(0, dotIdx) : fname;

  const imgW = state.imageData?.width || state.imageInfo?.width || analysis.fissureMask?.width || 0;
  const imgH = state.imageData?.height || state.imageInfo?.height || analysis.fissureMask?.height || 0;
  const imgAreaCm2 = (imgW > 0 && imgH > 0) ? (imgH * imgW) / (pxcm * pxcm) : 0.0;
  const imgAreaM2 = imgAreaCm2 / 10000.0;

  const totalFissures = fissureMetrics.length;
  let totalFissureLengthCm = 0.0;
  let totalFissureAreaCm2 = 0.0;
  let sumMeanWidth = 0.0;
  let vertCount = 0;

  for (const m of fissureMetrics) {
    totalFissureLengthCm += m.length_cm || 0.0;
    totalFissureAreaCm2 += m.area_cm2 || 0.0;
    sumMeanWidth += m.mean_width_cm || 0.0;
    if (m.orientation_deg >= 45.0 && m.orientation_deg <= 135.0) {
      vertCount++;
    }
  }

  const meanFissureLengthCm = totalFissures > 0 ? totalFissureLengthCm / totalFissures : 0.0;
  const fissureCoveragePct = imgAreaCm2 > 0 ? (totalFissureAreaCm2 / imgAreaCm2) * 100.0 : 0.0;
  const meanFissureWidthCm = totalFissures > 0 ? sumMeanWidth / totalFissures : 0.0;
  const vertRatioPct = totalFissures > 0 ? (vertCount / totalFissures) * 100.0 : 0.0;

  const xIndex = analysis.xIndex ?? 0;
  const vIndex = analysis.vIndex ?? 0;
  const vIndexFissure = analysis.vIndexFissure ?? 0;
  const xIndexFissure = analysis.xIndexFissure ?? 0;
  const vIndexRidge = analysis.vIndexRidge ?? 0;
  const xIndexRidge = analysis.xIndexRidge ?? 0;

  const ridgeAreaCm2 = analysis.ridgeMask?.data
    ? countNonZeroUint8(analysis.ridgeMask.data) / (pxcm * pxcm)
    : 0.0;
  const ridgeCoveragePct = imgAreaCm2 > 0 ? (ridgeAreaCm2 / imgAreaCm2) * 100.0 : 0.0;

  const sideAreaCm2 = analysis.sideMask?.data
    ? countNonZeroUint8(analysis.sideMask.data) / (pxcm * pxcm)
    : 0.0;
  const sideCoveragePct = imgAreaCm2 > 0 ? (sideAreaCm2 / imgAreaCm2) * 100.0 : 0.0;

  const depthVals = Object.values(analysis.fissureDepths || {});
  const measuredDepthsCount = depthVals.length;
  const meanFissureDepthCm = measuredDepthsCount > 0
    ? depthVals.reduce((a, b) => a + b, 0) / measuredDepthsCount
    : 0.0;

  const est3dSideAreaCm2 = (analysis.estimatedSideArea3dCm2 !== null && analysis.estimatedSideArea3dCm2 !== undefined)
    ? analysis.estimatedSideArea3dCm2
    : 0.0;
  const ratio3dVs2d = sideAreaCm2 > 0 ? est3dSideAreaCm2 / sideAreaCm2 : 1.0;

  const meta = state.metadata || {};
  let innerBarkMm = '';
  if (meta.bark_thickness_mm && measuredDepthsCount > 0) {
    const barkVal = Number(meta.bark_thickness_mm);
    if (Number.isFinite(barkVal)) {
      innerBarkMm = (barkVal - (meanFissureDepthCm * 10.0)).toFixed(4);
    }
  }

  // Note: preserves Python `meta.get("ID", img_name)` quirk where initialized `""` yields `""`
  const sampleId = (meta.id !== undefined && meta.id !== null) ? meta.id : imgName;

  return [
    sampleId,
    meta.species ?? '',
    meta.circumference_cm ?? '',
    meta.dbh_cm ?? '',
    meta.bark_thickness_mm ?? '',
    innerBarkMm,
    meta.orientation ?? '',
    meta.comment ?? '',
    imgName,
    fname,
    pyRound(pxcm, 4),
    pyRound(imgAreaCm2, 4),
    totalFissures,
    pyRound(meanFissureLengthCm, 4),
    pyRound(totalFissureAreaCm2, 4),
    pyRound(fissureCoveragePct, 4),
    pyRound(meanFissureWidthCm, 4),
    pyRound(vertRatioPct, 4),
    xIndex,
    vIndex,
    pyRound(imgAreaM2 > 0 ? totalFissures / imgAreaM2 : 0.0, 4),
    pyRound(imgAreaM2 > 0 ? vIndex / imgAreaM2 : 0.0, 4),
    pyRound(imgAreaM2 > 0 ? xIndex / imgAreaM2 : 0.0, 4),
    vIndexFissure,
    xIndexFissure,
    vIndexRidge,
    xIndexRidge,
    pyRound(ridgeAreaCm2, 4),
    pyRound(ridgeCoveragePct, 4),
    pyRound(sideAreaCm2, 4),
    pyRound(sideCoveragePct, 4),
    measuredDepthsCount,
    pyRound(meanFissureDepthCm, 4),
    pyRound(est3dSideAreaCm2, 4),
    pyRound(ratio3dVs2d, 6),
    (analysis.rugosityIndex !== null && analysis.rugosityIndex !== undefined) ? analysis.rugosityIndex : '',
    (analysis.fissureOrientationVector !== null && analysis.fissureOrientationVector !== undefined) ? analysis.fissureOrientationVector : '',
    (analysis.depthToWidthRatio !== null && analysis.depthToWidthRatio !== undefined) ? analysis.depthToWidthRatio : '',
  ];
}

/**
 * Serialize headers + single data row to a CSV string (CRLF line endings).
 *
 * @param {object} state
 * @returns {string}
 */
export function buildCsvString(state) {
  const row = buildCsvRow(state);
  const headerLine = (state.analysis.status ? CSV_HEADERS : V50_HEADERS).map(csvEscape).join(',');
  const rowLine = row.map(value=>csvEscape(state.analysis.status ? formatted(value) : value)).join(',');
  return `${headerLine}\r\n${rowLine}\r\n`;
}

/**
 * Export analysis results as a single-row downloadable UTF-8 CSV file.
 *
 * @param {object} state
 * @returns {Promise<string>} Downloaded filename
 */
export async function exportCsv(state) {
  const csvString = buildCsvString(state);
  const baseName = (state.imageInfo?.filename || 'bark_analysis').replace(/\.[^.]+$/, '');
  const filename = `${baseName}_results.csv`;
  downloadCsv(csvString, filename);
  return filename;
}

/**
 * Parse a CSV string (RFC 4180) into an array of string rows.
 * Strips an optional leading UTF-8 BOM.
 *
 * @param {string} text
 * @returns {Array<Array<string>>}
 */
export function parseCsv(text) {
  const clean = text.charCodeAt(0) === 0xFEFF ? text.slice(1) : text;
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false, closed = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
          closed = true;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      if (field || closed) throw Error('Unexpected quote in CSV field');
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
      closed = false;
    } else if (ch === '\r') {
      if (clean[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      closed = false;
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      closed = false;
    } else {
      if (closed) throw Error('Unexpected text after quoted CSV field');
      field += ch;
    }
  }

  if (inQuotes) throw Error('Unclosed quoted CSV field');
  if (closed || field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows;
}

// Validate the full input set before offering any merged download.
export function mergeCsvTexts(files) {
  const rows = [];
  let header;
  for (const file of files) {
    const [fields,...body] = parseCsv(file.text);
    // Normalize older CSV labels before validating and reordering the columns.
    const names = fields?.map(field => field === 'Min_Spine_cm' ? 'Min_Line_Length_cm' : field);
    if (!names?.length || names.some(n=>!n.trim()) || new Set(names).size!==names.length)
      throw Error('Invalid or duplicate CSV headers in '+file.name);
    header ??= names;
    const order = header.map(n=>names.indexOf(n));
    if (names.length!==header.length || order.includes(-1)) throw Error('CSV fields differ in '+file.name);
    for (const row of body) {
      if (row.length!==header.length) throw Error('Malformed CSV row in '+file.name);
      rows.push(order.map(i=>row[i]));
    }
  }
  if (!header) throw Error('No CSV files');
  const csvString = [header,...rows].map(row=>row.map(csvEscape).join(',')).join('\r\n')+'\r\n';
  return {csvString,fileCount:files.length,rowCount:rows.length,headerMismatchFiles:[]};
}

/**
 * Merge multiple browser `File` objects and trigger download of the merged CSV.
 *
 * @param {FileList|File[]} fileList
 * @returns {Promise<{ filename: string, fileCount: number, rowCount: number, headerMismatchFiles: string[] }>}
 */
export async function mergeCsvFiles(fileList) {
  const files = Array.from(fileList || []);
  if (files.length === 0) {
    throw new Error('No CSV files selected.');
  }

  const entries = await Promise.all(
    files.map(async (f) => ({
      name: f.name,
      text: await f.text(),
    })),
  );

  const result = mergeCsvTexts(entries);
  const filename = 'merged_bark_results.csv';
  downloadCsv(result.csvString, filename);

  return {
    filename,
    ...result,
  };
}

/**
 * Trigger a browser download of the given CSV string with UTF-8 BOM for Excel compatibility.
 *
 * @param {string} csvString
 * @param {string} filename
 */
export function downloadCsv(csvString, filename) {
  const withBom = csvString.charCodeAt(0) === 0xFEFF ? csvString : `\uFEFF${csvString}`;
  const blob = new Blob([withBom], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    a.remove();
    URL.revokeObjectURL(url);
  }, 100);
}

/**
 * Escape a CSV field value (RFC 4180).
 *
 * @param {string|number|null|undefined} value
 * @returns {string}
 */
export function csvEscape(value) {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}
