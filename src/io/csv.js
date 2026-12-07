/**
 * io/csv.js — CSV export and merge utilities
 *
 * Python equivalents: export_csv_results(), merge_csv_files()
 *
 * =================================================================
 * IMPLEMENTATION STATUS
 * =================================================================
 *  CSV export: NOT YET IMPLEMENTED (requires analysis results).
 *  CSV merge:  PLANNED — will use File System Access API or
 *              <input type="file" multiple> approach.
 *
 * The CSV column schema (matches Python app exactly):
 *   Sample_ID, Species, Circumference_cm, DBH_cm,
 *   Bark_thickness_mm, Inner_bark_thickness_mm, Orientation, Comment,
 *   ID, Image_Name, Scale_px_per_cm, Image_Area_cm2,
 *   Total_Fissures, Mean_Fissure_Length_cm, Total_Fissure_Area_cm2,
 *   Fissure_Coverage_pct, Mean_Fissure_Width_cm, Vertical_Orientation_Ratio_pct,
 *   X_Index, V_Index,
 *   Fissure_Count_per_m2, V_Index_per_m2, X_Index_per_m2,
 *   Ridge_Area_cm2, Ridge_Coverage_pct,
 *   Side_Area_cm2, Side_Coverage_pct,
 *   Measured_Depths_Count, Mean_Fissure_Depth_cm,
 *   Estimated_Side_3D_Area_cm2, Ratio_3D_vs_2D,
 *   Rugosity_Index, Fissure_Orientation_Vector_deg,
 *   Depth_Width_Ratio
 *
 * @module io/csv
 */

export const CSV_HEADERS = [
  'Sample_ID', 'Species', 'Circumference_cm', 'DBH_cm',
  'Bark_thickness_mm', 'Inner_bark_thickness_mm', 'Orientation', 'Comment',
  'ID', 'Image_Name', 'Scale_px_per_cm', 'Image_Area_cm2',
  'Total_Fissures', 'Mean_Fissure_Length_cm', 'Total_Fissure_Area_cm2',
  'Fissure_Coverage_pct', 'Mean_Fissure_Width_cm', 'Vertical_Orientation_Ratio_pct',
  'X_Index', 'V_Index',
  'Fissure_Count_per_m2', 'V_Index_per_m2', 'X_Index_per_m2',
  'Ridge_Area_cm2', 'Ridge_Coverage_pct',
  'Side_Area_cm2', 'Side_Coverage_pct',
  'Measured_Depths_Count', 'Mean_Fissure_Depth_cm',
  'Estimated_Side_3D_Area_cm2', 'Ratio_3D_vs_2D',
  'Rugosity_Index', 'Fissure_Orientation_Vector_deg',
  'Depth_Width_Ratio',
];

/**
 * Export analysis results as a single-row CSV file.
 * NOT YET IMPLEMENTED.
 *
 * @param {object} state
 * @returns {Promise<never>}
 */
export async function exportCsv(state) {  // eslint-disable-line
  throw new Error(
    'CSV export is not yet implemented. ' +
    'Requires analysis results from the scientific pipeline (Phase 2).'
  );
}

/**
 * Trigger a browser download of the given CSV string.
 *
 * @param {string} csvString
 * @param {string} filename
 */
export function downloadCsv(csvString, filename) {
  const blob = new Blob([csvString], { type: 'text/csv;charset=utf-8;' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href     = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    a.remove();
    URL.revokeObjectURL(url);
  }, 100);
}

/**
 * Escape a CSV field value.
 *
 * @param {string|number|null|undefined} value
 * @returns {string}
 */
export function csvEscape(value) {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}
