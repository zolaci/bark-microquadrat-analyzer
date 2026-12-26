/**
 * js/config/line_settings.js — v50 Line & Border-Smoothing Configuration
 *
 * Exact port of v50 constants from `microquadrat_analyzer_-_ridge_detection_v50.py`
 * (lines 22–78).
 *
 * @module config/line_settings
 */

// Keep the original setting keys shared with Python and saved .bark archives.
export const SPINE_MAX_BRANCHES = 3;
export const SPINE_BRANCH_ELONGATION = 2.0;
export const SPINE_BRANCH_SEARCH_PIXELS = 10000;
export const SPINE_CENTER_POWER = 2.0;
export const SPINE_FRAME_TOL_PX = 4;
export const SPINE_FRAME_HUG_RATIO = 2.5;
export const SPINE_FRAME_EXIT_MIN_CM = 0.3;
export const SPINE_MAX_FRAME_ARMS = 12;

export const SPINE_X_TOLERANCE_CM = 0.5;
export const SPINE_V_EXCLUDES_X = true;
export const SPINE_JUNCTION_MERGE_CM = 0.1;
export const SPINE_VX_SHOW_RADIUS_CM = 0.5;

export const BORDER_SMOOTHING_CM = 0.15;

export const USE_V50_PIPELINE = true;
