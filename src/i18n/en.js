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
  'v53.quadrat': "QUADRAT",
  'v53.ok': "Analysis complete.",
  'v53.zero_detected': "No qualifying fissures. Check the overlay before treating this as smooth bark.",
  'v53.low_contrast': "Too little colour variation. Check lighting, exposure and crop.",
  'v53.mask_saturated': "The fissure mask fills the image. Check the tone and crop.",
  'v53.incomplete': "Missing or inconsistent masks or spines. Run the analysis again.",
  'v53.Sample_ID': "ID",
  'v53.Species': "Species",
  'v53.Circumference_cm': "Circumference (cm)",
  'v53.DBH_cm': "DBH (cm)",
  'v53.Bark_thickness_mm': "Bark thickness (mm)",
  'v53.Orientation': "Aspect",
  'v53.Comment': "Comment",
  'v53.tone': "Tone",
  'v53.scale': "Scale",
  'v53.area': "Area",
  'v53.source': "Saved segmentation",
  'v53.verify': "Verify the inherited North aspect in Metadata.",
  'v53.eco': "ECOLOGICAL INDICES",
  'v53.ri': "Rugosity Index (RI)",
  'v53.sigma': "Orientation vector (σ)",
  'v53.dw': "Depth/Width ratio (D/W)",
  'v53.pattern': "Fissure pattern",
  'v53.Longitudinal': "Longitudinal",
  'v53.Tessellated': "Tessellated",
  'v53.Irregular': "Irregular",
  'v53.edge': "Fissure edge density",
  'v53.fb': "Fissure branching intensity",
  'v53.rb': "Ridge branching intensity",
  'v53.volume': "Fissure volume density",
  'v53.enclosed': "Enclosed ridge patch density",
  'v53.noAxis': "σ is undefined without a preferred axis.",
  'v53.noFissure': "RI requires a detected fissure.",
  'v53.noSides': "For RI, enable side analysis and rerun.",
  'v53.noArea': "RI unavailable. No side area mapped.",
  'v53.noDepth': "For RI, add a fissure depth.",
  'v53.fissures': "FISSURES",
  'v53.count': "Count",
  'v53.density': "Density",
  'v53.cover': "Cover",
  'v53.length': "Total length",
  'v53.meanLength': "Mean length",
  'v53.width': "Mean width",
  'v53.widthSd': "Width SD",
  'v53.vertical': "Vertical length",
  'v53.V': "V-index",
  'v53.X': "X-index",
  'v53.Vdensity': "V-index density",
  'v53.Xdensity': "X-index density",
  'v53.ridges': "RIDGES",
  'v53.patches': "Enclosed patches",
  'v53.sidesOff': "Sides off. Ridge includes all non-fissure pixels.",
  'v53.depths': "DEPTHS",
  'v53.readings': "Measurements",
  'v53.depth': "Mean depth",
  'v53.depthSd': "Depth SD",
  'v53.unique': "Unique length sampled",
  'v53.sampled': "Length sampled",
  'v53.excluded': "Excluded readings",
  'v53.surface': "SIDE AND SURFACE",
  'v53.projected': "Projected side area",
  'v53.sideCover': "Side cover",
  'v53.estimated': "Estimated side surface",
  'v53.ratio': "Side surface / projected",
  'v53.fallback': "Fallback side widths",
  'v53.scaleReset': "Changing calibration clears the saved analysis and depth readings. Continue?",
  'v53.rerun': "Replace the segmentation and clear all depth readings? Cancel to save a session first.",
  'v53.clear': "Clear analysis and depth readings?",
  'v53.badWidth': "No usable width here. Choose a point inside the fissure.",
  'v53.reading': "Fissure #{fid}, reading #{id} · {depth} mm deep · {width} mm wide · {covered} cm covered",
  'v53.review': "Saved for review ({n})",
  'batch.open': "Open folder for batch analysis",
  'batch.ready': "Run batch analysis ({total} pictures)",
  'batch.running': "Stop batch analysis ({done} of {total} done)",
  'batch.stopping': "Stopping... (finishing this picture)",
  'batch.paused': "Continue batch analysis ({done} of {total} done)",
  'batch.finished': "Batch analysis finished. Analysed and saved (.bark + .csv): {saved} of {total}",
  'batch.failed': "Pictures not saved:",
  'batch.more': "… and {n} more",
  'batch.none': "No supported pictures found.",
  'batch.width': "Enter the width in cm shared by all {n} pictures (0.1–1000).",
  'batch.invalid': "Width must be between 0.1 and 1000 cm.",
  'batch.duplicate': "Names with different extensions (e.g. {name}) will overwrite each other’s results. Continue?",
  'batch.exists': "{n} pictures already have both files. Enter 1 to overwrite all, 2 to skip those, or cancel.",
  'batch.all': "All pictures already have results.",
  'batch.preview': "Cannot preview the first picture. Choose a tone to run the batch.",
  'batch.zip': "Select pictures. Results will download together in one ZIP when finished. Existing results cannot be checked.",
  'batch.leave': 'Leave the paused batch ({done}/{total})? Saved files will be kept.',
  'batch.leaveZip': "Leave the paused batch ({done}/{total})? Pending ZIP results will be lost.",
  'batch.error': "Batch error: {reason}",
  'batch.read': "Could not read the picture.",
  'batch.empty': "No fissures found.",
  'btn.loadRaw':          'Load image…',
  'btn.loadRectified':    'Load pre-rectified…',
  'btn.loadSession':      'Open .bark session…',
  'btn.saveSession':      'Save .bark session…',
  'btn.exportCsv':        'Export CSV…',
  'btn.exportCanvas':     'Save canvas as PNG…',
  'btn.mergeCsv':         'CSV merger…',
  'btn.help':             'Help',
  'btn.about':            'About',
  'btn.clearImage':       'Clear image',
  'btn.resetView':        'Reset',
  'btn.zoom':             'Zoom',
  'btn.zoomActive':       'Zoom (Active)',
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
  'status.detectingTicks': 'Detecting ticks…',
  'status.rectifying': 'Rectifying…',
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
  'canvas.drawPolylinePrompt': 'DRAWING {target} RULER (#{num}): Left-click to add points along ruler path. Right-click to finalize.',
  'canvas.editPointsPrompt': 'EDIT TICK MARKS: Hover over ruler to preview • Left-click: add tick • Right-click: delete nearby tick.',
  'canvas.editPointsDone':   'Tick point editing finished. Click "Calibrate scale (2 points)" when ready.',
  'canvas.calibP1Prompt':    'CALIBRATION — POINT 1: Click on the 1st reference tick mark.',
  'canvas.calibP2Prompt':    'CALIBRATION — POINT 2: Click on the 2nd reference tick mark.',
  'canvas.cropPrompt':       'INTERACTIVE CROP: Click and drag on the image to draw a crop rectangle.',
  'canvas.zoomBoxPrompt':    'ZOOM AREA: Click and drag a rectangle on the canvas to zoom in. Click Zoom again to disable.',
  'canvas.zoomBoxDisabled':  'Zoom mode disabled.',
  'canvas.modeCanceled':     'Active mode canceled.',

  // ── Drop zone ─────────────────────────────────────────────
  'dropzone.title':   'Load an image to begin',
  'dropzone.hint':    'Click "Load image…" or drag a PNG / JPEG / TIFF / BMP file here',
  'dropzone.formats': 'Supported: PNG, JPEG, TIFF, BMP',
  'dropzone.dragActive': 'Drop to load image',

  // ── Overlay toggles ───────────────────────────────────────
  'overlay.fissures':       'Fissures',
  'overlay.ridge':          'Ridge',
  'overlay.side':           'Side',
  'overlay.fissureSpines':  'Fissure spines',
  'overlay.ridgeSpines':    'Ridge spines',
  'overlay.vxFissure': 'Fissure',
  'overlay.vxSegments': 'V / X spine segments',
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

  // ── Rectification & Cropping ──────────────────────────────
  'rect.drawTop':          '1. Draw ruler path (TOP)',
  'rect.drawBottom':       '1. Draw ruler path (BOTTOM)',
  'rect.drawDone':         '1. Draw ruler path (Done)',
  'rect.drawIdle':         '1. Draw ruler path',
  'rect.sensitivity':      'Tick detection sensitivity (%)',
  'rect.editPoints':       'Edit tick marks (+/- points)',
  'rect.finishEditPoints': 'Finish editing tick marks',
  'rect.calibrate':        'Calibrate scale (2 points)',
  'rect.clearRuler':       'Clear active ruler',
  'rect.execute':          '2. Execute rectification',
  'rect.calStatusDefault': 'Calibration: 0 / 2 Rulers Set',
  'rect.calStatusCount':   'Calibration: {count} / 2 Rulers Set',
  'rect.calStatusCalibrated': 'Scale: {value} px/cm (Calibrated)',
  'rect.pointsNone':       'Active Points: None',
  'rect.pointsSummary':    'Active Points ({count}): {list}',
  'rect.pointsMore':       '… (+{extra} more)',
  'crop.drawRect':         'Draw crop rectangle',
  'crop.topMargin':        'Top margin (mm):',
  'crop.bottomMargin':     'Bottom margin (mm):',
  'crop.applyMargins':     'Crop by margins',
  'crop.undo':             'Undo last crop',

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
  'modal.metadata.orientation':  'Aspect',
  'modal.metadata.north':        'North',
  'modal.metadata.south':        'South',
  'modal.metadata.comment':      'Comment',
  'modal.calib.title':           'Scale Calibration',
  'modal.calib.prompt':          'Enter physical distance between selected points (cm) ({intervals} interval(s) selected):',
  'modal.calib.label':           'Distance (cm)',
  'modal.save':                  'Save',
  'modal.ok':                    'OK',
  'modal.cancel':                'Cancel',
  'modal.help.title':            'User manual',
  'modal.help.body':
    'BARK MICROQUADRAT QUANTITATIVE ANALYZER v53\n' +
    '=============================================\n\n' +
    '1. RECTIFICATION & CROPPING:\n' +
    '   - Load field image (PNG, JPEG, TIFF, BMP), draw ruler paths on top and bottom rulers.\n' +
    '   - Point index numbers (1, 2, 3...) appear next to points.\n' +
    '   - Calibrate scale using 2 points (cm) and execute perspective rectification.\n' +
    '   - Interactive and margin crop tools (mm) are available with 1-level Undo.\n\n' +
    '2. DIRECT PRE-RECTIFIED ANALYSIS:\n' +
    '   - Click "Load pre-rectified…" and enter image width in cm.\n\n' +
    '3. QUANTITATIVE SEGMENTATION (RIDGE & SIDE):\n' +
    '   - Run pipeline to extract fissures (Red) and central spines (Blue).\n' +
    '   - Fissure and ridge statistics show V and X counts and densities per square metre.\n' +
    '   - If "Analyze sides" is ON: Uses 6-score ensemble + K-means to distinguish Ridge (Green) and Side (Magenta).\n\n' +
    '4. INTERACTIVE FISSURE DEPTH & 3D SIDE AREA:\n' +
    '   - Click "+ Add fissure depth (click)" and select any blue fissure spine.\n' +
    '   - Enter measured depth in mm. Computes hypotenuse geometry over <= 2 cm sub-segments for 3D Side area, RI, and D/W.\n\n' +
    '5. SESSIONS, EXPORT & CSV MERGER:\n' +
    '   - Save/load .bark ZIP sessions, export 70-column UTF-8 CSV, merge multiple CSVs, or save canvas PNG.' +
    "\n" +
    "\n" +
    "6. V AND X POINTS\n" +
    "Tick V / X spine segments to show yellow V and cyan X labels on the canvas and in exported PNGs. Hover near a point to identify it even with the box off.\n" +
    "V_Index and X_Index are totals. The class columns are V_Index_Fissure, X_Index_Fissure, V_Index_Ridge and X_Index_Ridge. A .bark file records the method (analysis_version) and spine parameters (spine_settings).\n" +
    "\n" +
    "7. BATCH ANALYSIS\n" +
    "Open a folder of pre-rectified pictures, enter their common width in cm, choose a tone and run. Stop finishes the current picture. Continue applies current settings to remaining pictures. Results (.bark and .csv) go beside each picture. If the browser offers file selection instead, choose multiple pictures and wait for one ZIP download.",
  'modal.about.title':           'About',
  'modal.about.author':          'Author: László Zoltán\nEötvös Loránd University\nDepartment of Plant Systematics, Ecology and Theoretical Biology.',
  'context.cancelDepth':         'Cancel depth measurement #{id} ({depthMm} mm)',

  // ── Toast messages ────────────────────────────────────────
  'toast.imageLoaded':     'Image loaded: {filename}',
  'toast.sessionLoaded':   'Session loaded.',
  'toast.sessionSaved':    'Session saved.',
  'toast.csvExported':     'CSV exported successfully.',
  'toast.csvMerged':       '{files} CSV file(s) merged ({rows} rows).',
  'toast.csvMergedMismatch': '{files} CSV file(s) merged ({rows} rows). Header mismatch in: {mismatched}',
  'toast.canvasExported':  'Canvas exported as PNG.',
  'toast.formatUnsupported': 'Unsupported file format. Please use PNG, JPEG, TIFF, or BMP.',
  'toast.loadError':       'Failed to load image.',
  'toast.analysisDone':    'Analysis complete: {count} fissures detected (V-index: {vIndex}).',
  'toast.analysisCleared': 'Overlays and masks cleared.',
  'toast.scaleUpdated':    'Scale calibrated: {value} px/cm.',
  'toast.analysisError':   'Analysis failed: {message}',
  'toast.depthRecorded':   'Fissure #{fid}: Depth = {depthMm} mm (over {lenCm} cm). Total: {total}',
  'toast.depthRemoved':    'Depth measurement #{id} removed. Remaining: {remaining}',
  'toast.metadataSaved':   'Metadata saved.',
  'toast.ticksDetected':   'Ruler: {count} tick marks detected. Edit points if needed, then click "Calibrate scale (2 points)".',
  'toast.rulerTopCalibrated': 'Top ruler calibrated! Draw the opposite (BOTTOM) ruler next.',
  'toast.bothRulersCalibrated': 'Both rulers calibrated! Click "2. Execute rectification".',
  'toast.rulerCleared':    'Active ruler cleared.',
  'toast.rectified':       'Rectification successful! Size: {w}×{h} px, Scale: {scale} px/cm.',
  'toast.croppedInteractive': 'Image cropped interactively ({w}×{h} px).',
  'toast.croppedMargins':  'Crop margins applied ({w}×{h} px).',
  'toast.cropUndone':      'Crop undone. Restored dimensions: {w}×{h} px.',

  // ── Error messages ────────────────────────────────────────
  'error.noImage':         'No image is loaded.',
  'error.noScale':         'Calibrated scale (px/cm) is required before running analysis.',
  'error.noTone':          'Please select a fissure tone first.',
  'error.opencvNotReady':  'OpenCV.js is not ready yet.',
  'error.noAnalysis':      'Please run the analysis first.',
  'error.loadFailed':      'Failed to load the file.',
  'error.invalidWidth':    'Please enter a valid positive number.',
  'error.needTwoPolylinePts': 'At least 2 points are required for a ruler path!',
  'error.needTwoTicks':    'At least 2 detected points are required for calibration!',
  'error.sameCalibPoint':  'Cannot select the same point twice!',
  'error.rectNeedTwoRulers': 'Both rulers need at least 2 calibrated points.',
  'error.rectInvalidRange': 'Invalid overlapping ruler range.',
  'error.cropNeedScale':   'Calibrate scale first to crop using physical measurements (mm)!',
  'error.cropInvalidMargins': 'Invalid margin entry. Please enter valid non-negative numbers (in mm).',
  'error.cropExceedsHeight': 'Margins exceed available image height!',
  'error.cropTooSmall':    'Crop selection must be at least 10 × 10 pixels.',
};

export default en;
