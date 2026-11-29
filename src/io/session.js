/**
 * io/session.js — .bark session import/export
 *
 * The .bark format is a ZIP archive containing:
 *   image.png           — the processed image
 *   fissure_mask.png    — fissure mask (optional)
 *   ridge_mask.png      — ridge mask (optional)
 *   side_mask.png       — side mask (optional)
 *   skeleton.png        — fissure skeleton (optional)
 *   session.json        — all scalar state values and metrics
 *
 * This format is identical to the Python application's .bark format
 * and must remain compatible.
 *
 * =================================================================
 * IMPLEMENTATION STATUS
 * =================================================================
 *  Session SAVE:  NOT YET IMPLEMENTED (requires JSZip or native
 *                 CompressionStream + ZIP construction).
 *  Session LOAD:  NOT YET IMPLEMENTED (requires ZIP reading).
 *
 *  Planned library: JSZip (https://stuk.github.io/jszip/)
 *  → Must be installed as a local npm dependency (not CDN).
 *  → Run: npm install jszip
 *
 * =================================================================
 *
 * @module io/session
 */

/**
 * Save the current analysis session as a .bark file.
 * NOT YET IMPLEMENTED.
 *
 * @param {object} state - Application state snapshot.
 * @returns {Promise<never>}
 */
export async function saveBarkSession(state) {  // eslint-disable-line
  throw new Error(
    '.bark session export is not yet implemented. ' +
    'Planned for Phase 2 (requires JSZip npm package).'
  );
}

/**
 * Load a .bark session file.
 * NOT YET IMPLEMENTED.
 *
 * @param {File} file
 * @returns {Promise<never>}
 */
export async function loadBarkSession(file) {  // eslint-disable-line
  throw new Error(
    '.bark session import is not yet implemented. ' +
    'Planned for Phase 2 (requires JSZip npm package).'
  );
}
