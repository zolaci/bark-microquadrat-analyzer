/**
 * i18n/en.js — English translations (default language)
 *
 * Keys follow a dot-notation namespace convention:
 *   btn.*       — button labels
 *   step.*      — workflow step labels
 *   section.*   — collapsible section titles
 *   info.*      — image info panel strings
 *   status.*    — application status bar
 *   canvas.*    — canvas-related UI strings
 *   dropzone.*  — drag-and-drop zone strings
 *   overlay.*   — overlay toggle labels
 *   scale.*     — calibration / scale strings
 *   stats.*     — statistics panel
 *   placeholder.* — placeholder text for unimplemented features
 *   modal.*     — dialog box strings
 *   toast.*     — toast notification messages
 *   error.*     — error messages
 */

/** @type {Record<string, string>} */
const en = {
  // ── Top bar & buttons ────────────────────────────────────
  'btn.loadRaw':          'Load image…',
  'btn.loadRectified':    'Load pre-rectified…',
  'btn.loadSession':      'Open .bark session…',
  'btn.saveSession':      'Save .bark session…',
  'btn.exportCsv':        'Export CSV…',
  'btn.exportCanvas':     'Save canvas as PNG…',
  'btn.mergeCsv':         'CSV merger…',
  'btn.clearImage':       'Clear image',
  'btn.resetView':        'Reset',
  'btn.zoomIn':           'Zoom in',
  'btn.zoomOut':          'Zoom out',
  'btn.toggleAllOverlays': 'Show / Hide all overlays',

  // ── Workflow steps ────────────────────────────────────────
  'step.import':         'Import',
  'step.rectification':  'Rectification',
  'step.cropping':       'Cropping',
  'step.analysis':       'Analysis',
  'step.export':         'Export',

  // ── Section titles ────────────────────────────────────────
  'section.imageInfo':    'Image Info',
  'section.rectification':'2. Rectification',
  'section.cropping':     '3. Cropping',
  'section.analysis':     '4. Quantitative Analysis',
  'section.viewOverlays': 'View & Overlays',
  'section.parameters':   'Analysis Parameters',
  'section.scaleInfo':    'Scale & Calibration',
  'section.statistics':   'Statistics',
  'section.export':       'Export',

  // ── Image info panel ──────────────────────────────────────
  'info.noImage':    'No image loaded.',
  'info.filename':   'Filename',
  'info.dimensions': 'Dimensions',
  'info.format':     'Format',
  'info.filesize':   'File size',

  // ── Status bar ────────────────────────────────────────────
  'status.idle':     'Ready',
  'status.loading':  'Loading…',
  'status.loaded':   'Image loaded',
  'status.error':    'Error',

  // ── Canvas area ───────────────────────────────────────────
  'canvas.ready':       'Ready. Load an image to begin.',
  'canvas.imageLoaded': 'Image loaded — use scroll to zoom, right-drag to pan.',

  // ── Drop zone ─────────────────────────────────────────────
  'dropzone.title':   'Load an image to begin',
  'dropzone.hint':    'Click "Load image…" or drag a PNG / JPEG file here',
  'dropzone.formats': 'Supported: PNG, JPEG',
  'dropzone.dragActive': 'Drop to load image',

  // ── Overlay toggles ───────────────────────────────────────
  'overlay.fissures':     'Fissures',
  'overlay.ridge':        'Ridge',
  'overlay.side':         'Side',
  'overlay.fissureSpines':'Fissure spines',
  'overlay.ridgeSpines':  'Ridge spines',

  // ── Scale / calibration ───────────────────────────────────
  'scale.uncalibrated':   'Scale: Uncalibrated',
  'scale.calibrated':     'Scale: {value} px/cm',

  // ── Statistics ────────────────────────────────────────────
  'stats.noAnalysis':     'No analysis run yet.',

  // ── Placeholder text ──────────────────────────────────────
  'placeholder.rectification':
    'Perspective rectification will be implemented in a future phase.',
  'placeholder.cropping':
    'Crop tools will be implemented in a future phase.',
  'placeholder.analysis':
    'Scientific image analysis (fissure detection, ridge/side classification, etc.) will be implemented in a future phase using OpenCV.js.',
  'placeholder.parameters':
    'Analysis parameters will be available after the scientific pipeline is implemented.',

  // ── Modal dialogs ─────────────────────────────────────────
  'modal.loadRectified.title':   'Load Pre-rectified Image',
  'modal.loadRectified.prompt':  'Enter the total width of the image in centimetres (cm):',
  'modal.loadRectified.label':   'Image width (cm)',
  'modal.ok':                    'OK',
  'modal.cancel':                'Cancel',

  // ── Toast messages ────────────────────────────────────────
  'toast.imageLoaded':     'Image loaded: {filename}',
  'toast.sessionLoaded':   'Session loaded.',
  'toast.sessionSaved':    'Session saved.',
  'toast.csvExported':     'CSV exported successfully.',
  'toast.canvasExported':  'Canvas exported as PNG.',
  'toast.formatUnsupported': 'Unsupported file format. Please use PNG or JPEG.',
  'toast.loadError':       'Failed to load image.',

  // ── Error messages ────────────────────────────────────────
  'error.noImage':         'No image is loaded.',
  'error.noAnalysis':      'Please run the analysis first.',
  'error.loadFailed':      'Failed to load the file.',
  'error.invalidWidth':    'Please enter a valid positive number.',
};

export default en;
