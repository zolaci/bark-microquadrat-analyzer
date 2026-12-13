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
  'btn.runAnalysis':       'Run analysis',
  'btn.addDepth':          '+ Add fissure depth (click)',
  'btn.metadata':          'Additional metadata…',
  'btn.clearAnalysis':     'Clear overlays & masks',
  'btn.setScale':          'Set image width (cm)…',
  'btn.retryOpenCV':       'Retry',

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
  'section.systemStatus': 'System & Processing',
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
  'status.analyzing':'Analyzing…',
  'status.complete': 'Analysis complete',
  'status.error':    'Error',

  // ── OpenCV engine status ──────────────────────────────────
  'engine.uninitialized': 'OpenCV.js: Idle',
  'engine.loading':       'OpenCV.js: Loading…',
  'engine.ready':         'OpenCV.js: Ready',
  'engine.error':         'OpenCV.js: Error',

  // ── Progress stages ───────────────────────────────────────
  'progress.segmentation': 'Segmenting fissure tones…',
  'progress.components':   'Identifying connected components…',
  'progress.spines':       'Extracting fissure spines…',
  'progress.skeleton':     'Computing skeleton & V-index…',
  'progress.smoothing':    'Smoothing fissure mask…',
  'progress.ridgeSide':    'Classifying ridge & side regions…',
  'progress.ridgeSpines':  'Extracting ridge spines & X-index…',
  'progress.complete':     'Analysis complete.',

  // ── Canvas area ───────────────────────────────────────────
  'canvas.ready':          'Ready. Load an image to begin.',
  'canvas.imageLoaded':    'Image loaded — use scroll to zoom, right-drag to pan.',
  'canvas.addDepthPrompt': 'ADD FISSURE DEPTH: Click on any blue fissure spine to enter its measured depth (mm). Press Esc to exit.',

  // ── Drop zone ─────────────────────────────────────────────
  'dropzone.title':   'Load an image to begin',
  'dropzone.hint':    'Click "Load image…" or drag a PNG / JPEG file here',
  'dropzone.formats': 'Supported: PNG, JPEG',
  'dropzone.dragActive': 'Drop to load image',

  // ── Overlay toggles ───────────────────────────────────────
  'overlay.fissures':       'Fissures',
  'overlay.ridge':          'Ridge',
  'overlay.side':           'Side',
  'overlay.fissureSpines':  'Fissure spines',
  'overlay.ridgeSpines':    'Ridge spines',
  'overlay.maskLayerLabel': 'Mask layer',
  'overlay.maskFinal':      'Final (smoothed)',
  'overlay.maskFused':      'Fused raw',
  'overlay.maskDark':       'Dark (K-means)',
  'overlay.maskReddishBrown': 'Reddish-brown',
  'overlay.maskLight':      'Light',

  // ── Analysis parameters ───────────────────────────────────
  'params.fissureTone':      'Fissure tone',
  'params.tonePlaceholder':  '-- Select fissure tone --',
  'params.toneDark':         'Dark',
  'params.toneReddishBrown': 'Reddish-brown',
  'params.toneMixed':        'Mixed (Dark & Reddish-brown)',
  'params.toneLight':        'Light',
  'params.kernelCm':         'Structuring kernel (cm)',
  'params.minAreaCm2':       'Minimum fissure area (cm²)',
  'params.minSpineLengthCm': 'Minimum spine length (cm)',
  'params.analyzeSides':     'Analyze sides (Ridge / Side)',
  'params.hint':             'Load an image, calibrate scale, and select a fissure tone to run analysis.',
  'params.hintNeedImage':    'Load an image first.',
  'params.hintNeedScale':    'Calibrate scale (set image width in cm) before running analysis.',
  'params.hintNeedTone':     'Select a fissure tone to enable analysis.',
  'params.hintNeedOpenCV':   'Waiting for OpenCV.js initialization…',
  'params.hintReady':        'Ready to run fissure analysis.',

  // ── Scale / calibration ───────────────────────────────────
  'scale.uncalibrated':   'Scale: Uncalibrated',
  'scale.calibrated':     'Scale: {value} px/cm',

  // ── Statistics ────────────────────────────────────────────
  'stats.noAnalysis':        'No analysis run yet.',
  'stats.patchInspector':    'Patch inspector',
  'stats.patchNone':         '-- Select a patch --',
  'stats.patchOption':       '#{id}: {area} cm², len {len} cm, w {width} cm',
  'stats.fileInfoHeader':    '── FILE INFO ──────────────────────',
  'stats.imageHeader':       '── IMAGE ──────────────────────────',
  'stats.fissuresHeader':    '── FISSURES ───────────────────────',
  'stats.ridgeHeader':       '── RIDGE ──────────────────────────',
  'stats.sideHeader':        '── SIDE ───────────────────────────',
  'stats.recon3dHeader':     '── 3D RECONSTRUCTION ──────────────',
  'stats.ecoHeader':         '── ECOLOGICAL INDICES ─────────────',
  'stats.scopeNoteHeader':   '── PHASE 2 SCOPE NOTE ─────────────',
  'stats.scopeNoteBody':     'Ridge/side classification, X-index, 3D geometry, and full ecological indices are scheduled for Phase 3+.',
  'stats.fileLabel':         'File',
  'stats.scaleLabel':        'Scale',
  'stats.metaIdLabel':       'ID',
  'stats.metaSpeciesLabel':  'Species',
  'stats.metaCircLabel':     'Circumference',
  'stats.metaDbhLabel':      'DBH',
  'stats.metaBarkLabel':     'Total bark thickness',
  'stats.metaInnerBarkLabel':'Inner bark thickness',
  'stats.metaOrientLabel':   'Orientation',
  'stats.metaCommentLabel':  'Comment',
  'stats.imageAreaLabel':    'Image Area',
  'stats.toneLabel':         'Fissure tone',
  'stats.countLabel':        'Fissure count',
  'stats.countM2Label':      'Fissure count/m²',
  'stats.totalAreaLabel':    'Total area',
  'stats.meanLengthLabel':   'Mean length',
  'stats.coverageLabel':     'Coverage',
  'stats.meanWidthLabel':    'Mean width',
  'stats.vertRatioLabel':    'Vertical ratio',
  'stats.vIndexLabel':       'V-index',
  'stats.vIndexM2Label':     'V-index/m²',
  'stats.ridgeAreaLabel':    'Ridge area',
  'stats.ridgeCoverageLabel':'Ridge coverage',
  'stats.xIndexLabel':       'X-index',
  'stats.xIndexM2Label':     'X-index/m²',
  'stats.sideAreaLabel':     'Side area (2D)',
  'stats.sideCoverageLabel': 'Side coverage',
  'stats.depthsMeasuredLabel': 'Depths measured',
  'stats.meanDepthLabel':    'Mean depth',
  'stats.est3dAreaLabel':    'Est. 3D side area',
  'stats.ratio3d2dLabel':    '3D/2D ratio',
  'stats.ratio3d2dNote':     'side 3D/2D, ≥1',
  'stats.riLabel':           'Rugosity Index (RI)',
  'stats.ovLabel':           'Orientation vector (σ)',
  'stats.dwLabel':           'Depth/Width ratio (D/W)',
  'stats.runtimeLabel':      'Runtime',
  'stats.patchCentroid':     'Centroid',
  'stats.patchArea':         'Area',
  'stats.patchLength':       'Spine length',
  'stats.patchMeanWidth':    'Mean width',
  'stats.patchMaxWidth':     'Max width',
  'stats.patchOrientation':  'Orientation',
  'stats.patchAspectRatio':  'Aspect ratio',
  'stats.patchSegments':     'Spine segments',

  // ── Placeholder text ──────────────────────────────────────
  'info.analysisPhase2':
    'Fissure segmentation, spine extraction, and fissure measurements are configured in the right-hand Analysis Parameters panel. Ridge/side classification and 3D indices will be added in later phases.',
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
  'modal.depth.title':           'Fissure Depth Measurement',
  'modal.depth.prompt':          'Enter measured depth for this spine fragment (mm):',
  'modal.depth.label':           'Depth (mm, 0.1–500.0)',
  'modal.metadata.title':        'Additional metadata',
  'modal.metadata.id':           'ID',
  'modal.metadata.species':      'Species',
  'modal.metadata.circumference':'Circumference (cm)',
  'modal.metadata.dbh':          'DBH (cm)',
  'modal.metadata.barkThickness':'Total bark thickness (mm)',
  'modal.metadata.orientation':  'Orientation',
  'modal.metadata.north':        'North',
  'modal.metadata.south':        'South',
  'modal.metadata.comment':      'Comment',
  'modal.save':                  'Save',
  'modal.ok':                    'OK',
  'modal.cancel':                'Cancel',
  'context.cancelDepth':         'Cancel depth measurement #{id} ({depthMm} mm)',

  // ── Toast messages ────────────────────────────────────────
  'toast.imageLoaded':     'Image loaded: {filename}',
  'toast.sessionLoaded':   'Session loaded.',
  'toast.sessionSaved':    'Session saved.',
  'toast.csvExported':     'CSV exported successfully.',
  'toast.canvasExported':  'Canvas exported as PNG.',
  'toast.formatUnsupported': 'Unsupported file format. Please use PNG or JPEG.',
  'toast.loadError':       'Failed to load image.',
  'toast.analysisDone':    'Analysis complete: {count} fissures detected (V-index: {vIndex}).',
  'toast.analysisCleared': 'Overlays and masks cleared.',
  'toast.scaleUpdated':    'Scale calibrated: {value} px/cm.',
  'toast.analysisError':   'Analysis failed: {message}',
  'toast.depthRecorded':   'Fissure #{fid}: Depth = {depthMm} mm (over {lenCm} cm). Total: {total}',
  'toast.depthRemoved':    'Depth measurement #{id} removed. Remaining: {remaining}',
  'toast.metadataSaved':   'Metadata saved.',

  // ── Error messages ────────────────────────────────────────
  'error.noImage':         'No image is loaded.',
  'error.noScale':         'Calibrated scale (px/cm) is required before running analysis.',
  'error.noTone':          'Please select a fissure tone first.',
  'error.opencvNotReady':  'OpenCV.js is not ready yet.',
  'error.noAnalysis':      'Please run the analysis first.',
  'error.loadFailed':      'Failed to load the file.',
  'error.invalidWidth':    'Please enter a valid positive number.',
};

export default en;
