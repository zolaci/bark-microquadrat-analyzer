import { downloadBlob } from './download.js';
import { APP_VERSION } from '../../js/config/citation.js';
import { PATTERN_HEADERS, patternValues } from '../pattern/csv.js';
import { countNonZeroUint8 } from '../algorithms/cvUtils.js';
import { pyRound } from '../../js/pipeline/analysis_v50.js';

import {resultRow,formatted} from '../../js/v53/result.js';

// Earlier single-row v53 exports contained three extra quantile fields.
// Keep their names and order when merging historical files.
const v53Headers = [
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

export const CSV_HEADERS = v53Headers.filter(name => !/Median|IQR/.test(name));
const sampleHeaders = [...CSV_HEADERS.slice(0, 11), 'Analyzer_Version'];
const patternOnlyHeaders = [...sampleHeaders, ...PATTERN_HEADERS];
const combinedHeaders = [...CSV_HEADERS, ...PATTERN_HEADERS];

const hasFissures = a => a?.status ? a.status !== 'not_run' : !!a?.fissureMetrics?.length;
const hasPatterns = p => !!(p?.run || p?.objects?.length);
export const canExportCsv = state => hasFissures(state.analysis) || hasPatterns(state.pattern);

function sampleValues({ imageInfo, pxPerCm, metadata = {} }) {
  const { filename, width, height } = imageInfo;
  const stem = filename.replace(/\.[^.]+$/, '');
  return [
    metadata.id || stem, metadata.species, metadata.circumference_cm, metadata.dbh_cm,
    metadata.bark_thickness_mm, metadata.orientation, metadata.comment, stem, filename,
    pxPerCm, width * height / pxPerCm ** 2, APP_VERSION,
  ];
}

function csvRecord(state) {
  const { analysis, pattern } = state;
  const fissures = hasFissures(analysis);
  const patterns = hasPatterns(pattern);
  if (!fissures && !patterns) throw Error('No completed analysis');
  let headers, values;
  if (!fissures) {
    headers = patternOnlyHeaders;
    values = sampleValues(state);
  } else if (analysis.status) {
    headers = patterns ? combinedHeaders : CSV_HEADERS;
    const row = resultRow(analysis);
    values = CSV_HEADERS.map(key => row[key]);
  } else {
    headers = patterns ? [...V50_HEADERS, ...PATTERN_HEADERS] : V50_HEADERS;
    values = buildV50Row(state);
  }
  if (patterns) values.push(...patternValues(state));
  if (state.rectification?.singleScale) {
    headers = [...headers, 'Rectification'];
    values.push('single_scale_' + state.rectification.singleScale);
  }
  return { headers, values };
}

export function buildCsvRow(state) {
  return csvRecord(state).values;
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
  const { headers, values } = csvRecord(state);
  const headerLine = headers.map(csvEscape).join(',');
  const rowLine = values.map(value => {
    // Preserve the pattern export's spreadsheet protection for all metadata.
    if (typeof value === 'string' && /^\s*[=+@-]/.test(value)) value = "'" + value;
    return csvEscape(headers === V50_HEADERS ? value : formatted(value));
  }).join(',');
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
  if (!files.length) throw Error('No CSV files');
  const tables = files.map(file => {
    const [fields, ...body] = parseCsv(file.text);
    const names = fields?.map(field => field === 'Min_Spine_cm' ? 'Min_Line_Length_cm' : field);
    if (!names?.length || names.some(n => !n.trim()) || new Set(names).size !== names.length)
      throw Error('Invalid or duplicate CSV headers in ' + file.name);
    if (body.some(row => row.length !== names.length)) throw Error('Malformed CSV row in ' + file.name);
    return { names, body, file: file.name, keys: new Set(names) };
  });
  const matches = (table, schema) => table.keys.size === schema.length && schema.every(name => table.keys.has(name));
  let header = tables[0].names;
  if (tables.some(table => !matches(table, header))) {
    // Only compatible one-row analyzer formats may be combined with missing
    // columns. Unrelated or damaged files still fail the strict schema check.
    const allHeaders = [...v53Headers, ...PATTERN_HEADERS];
    const schemas = [CSV_HEADERS, v53Headers, patternOnlyHeaders, combinedHeaders, allHeaders]
      // Earlier 4/b exports predate the optional surface structures.
      .flatMap(schema => [schema, schema.filter(key => !/^Pattern_(reviewed_)?(stripe|plate|scale)/.test(key))])
      .flatMap(schema => [schema,[...schema,'Rectification']]);
    for (const table of tables) {
      if (!schemas.some(schema => matches(table, schema))) throw Error('CSV fields differ in ' + table.file);
    }
    header = [...allHeaders, 'Rectification'].filter(name => tables.some(table => table.keys.has(name)));
  }
  const rows = [];
  for (const { names, body } of tables) {
    const order = header.map(name => names.indexOf(name));
    for (const row of body) rows.push(order.map(i => i === -1 ? '' : row[i]));
  }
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
  downloadBlob(csvBlob(csvString), filename);
}

export function csvBlob(csvString) {
  const withBom = csvString.charCodeAt(0) === 0xFEFF ? csvString : `\uFEFF${csvString}`;
  return new Blob([withBom], { type: 'text/csv;charset=utf-8;' });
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
