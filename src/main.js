/**
 * main.js — Application entry point
 *
 * Bootstraps the entire browser-based Bark Microquadrat Analyzer.
 *
 * Responsibilities:
 *  1. Initialise the i18n system (default: English).
 *  2. Initialise all UI modules (top bar, panels, canvas view).
 *  3. Wire up all user actions to their handlers.
 *  4. Subscribe to application state changes to keep the UI reactive.
 *
 * This file intentionally contains only orchestration code.
 * All business logic lives in dedicated modules under src/.
 */

// ── Modules ──────────────────────────────────────────────────────────────────
import { t, applyTranslationsToDOM, onLanguageChange } from './i18n/index.js';
import { getState, setState, resetState, subscribe }   from './state/AppState.js';
import { loadImageFile, isSupportedFormat }            from './image/ImageLoader.js';
import { initCanvasView, setImage, clearImage, clearOverlayCache,
         resetView, zoomIn, zoomOut, render,
         getZoomPercent }                              from './image/CanvasView.js';
import { extractImageData }                            from './image/imageUtils.js';
import { initAnalysisWorker, retryAnalysisWorker, onOpenCVStatusChange,
         runAnalysisPipeline, projectPointOnPolyline, extractSubsegment,
         recalculate3dSideGeometry, computeEcologicalIndices } from './algorithms/index.js';
import { initPanels, updateImageInfo, setActiveStep,
         setEnabledSteps }                             from './ui/panels.js';
import { initTopBar, setStatusIndicator,
         setZoomDisplay, setCursorDisplay,
         setZoomControlsEnabled, setTopBarButtonStates,
         setCanvasStatus }                             from './ui/topbar.js';
import { askImageWidthCm, askFissureDepthMm,
         openMetadataDialog }                          from './ui/modals.js';
import { notify }                                      from './ui/toast.js';
import { resetAnalysisState }                          from './state/AppState.js';
import { openFilePicker }                              from './utils/index.js';

// ─────────────────────────────────────────────────────────────────────────────
// Bootstrap
// ─────────────────────────────────────────────────────────────────────────────

document.addEventListener('DOMContentLoaded', () => {
  _initI18n();
  _initUI();
  _initOpenCVWorker();
  _initDropZone();
  _initFileInputs();
  _initKeyboardShortcuts();
  _initStateReactions();
  _initPanelButtons();

  console.info('[BarkAnalyzer] Initialised. Version 37.0 (Browser Edition)');
});

// ─────────────────────────────────────────────────────────────────────────────
// 1. Internationalisation
// ─────────────────────────────────────────────────────────────────────────────

function _initI18n() {
  // Apply translations on language change
  onLanguageChange(() => {
    applyTranslationsToDOM();
  });
  applyTranslationsToDOM();
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. UI Modules
// ─────────────────────────────────────────────────────────────────────────────

function _initUI() {
  // Top bar
  initTopBar({
    onLoadRaw:       _handleLoadRaw,
    onLoadRectified: _handleLoadRectified,
    onLoadSession:   _handleLoadSession,
    onSaveSession:   _handleSaveSession,
    onExportCsv:     _handleExportCsv,
    onExportCanvas:  _handleExportCanvas,
    onMergeCsv:      _handleMergeCsv,
  });

  // Panels (left & right)
  initPanels({
    onRunAnalysis:   _handleRunAnalysis,
    onClearAnalysis: _handleClearAnalysis,
    onSetScale:      _handleSetScale,
    onRetryOpenCV:   _handleRetryOpenCV,
    onAddDepth:      _handleEnableAddDepth,
    onOpenMetadata:  _handleOpenMetadata,
  });

  // Canvas view
  const canvas = document.getElementById('main-canvas');
  initCanvasView(canvas, {
    onCursorMove: (imgX, imgY) => {
      setCursorDisplay(imgX, imgY);
    },
    onLeftClick:  _handleCanvasLeftClick,
    onRightClick: _handleCanvasRightClick,
  });

  // Zoom toolbar buttons
  document.getElementById('btn-zoom-in')?.addEventListener('click',    () => { zoomIn();    _updateZoomDisplay(); });
  document.getElementById('btn-zoom-out')?.addEventListener('click',   () => { zoomOut();   _updateZoomDisplay(); });
  document.getElementById('btn-zoom-reset')?.addEventListener('click', () => { resetView(); _updateZoomDisplay(); });

  // Initial state
  setStatusIndicator('idle', t('status.idle'));
  setZoomControlsEnabled(false);
  setCanvasStatus(t('canvas.ready'));
  setEnabledSteps(['import']);
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. Drop Zone
// ─────────────────────────────────────────────────────────────────────────────

function _initDropZone() {
  const dropZone    = document.getElementById('drop-zone');
  const canvasWrap  = document.getElementById('canvas-wrapper');
  if (!dropZone || !canvasWrap) return;

  // Allow drop target on the whole canvas wrapper (not just drop-zone, which hides after load)
  for (const el of [dropZone, canvasWrap]) {
    el.addEventListener('dragover', (e) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
      dropZone.classList.add('drag-over');
      _updateDropZoneText(true);
    });

    el.addEventListener('dragleave', (e) => {
      // Only trigger if leaving the wrapper entirely
      if (!canvasWrap.contains(e.relatedTarget)) {
        dropZone.classList.remove('drag-over');
        _updateDropZoneText(false);
      }
    });

    el.addEventListener('drop', (e) => {
      e.preventDefault();
      dropZone.classList.remove('drag-over');
      _updateDropZoneText(false);

      const file = e.dataTransfer?.files?.[0];
      if (file) _loadImage(file);
    });
  }
}

function _updateDropZoneText(isDragging) {
  const hintEl = document.querySelector('.drop-hint');
  const titleEl = document.querySelector('.drop-title');
  if (isDragging) {
    if (hintEl)  hintEl.textContent  = t('dropzone.dragActive');
    if (titleEl) titleEl.textContent = t('dropzone.dragActive');
  } else {
    if (hintEl)  hintEl.textContent  = t('dropzone.hint');
    if (titleEl) titleEl.textContent = t('dropzone.title');
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// 4. File inputs
// ─────────────────────────────────────────────────────────────────────────────

function _initFileInputs() {
  // Raw image file input
  const rawInput  = document.getElementById('file-input');
  const sessInput = document.getElementById('file-input-session');

  rawInput?.addEventListener('change', () => {
    const file = rawInput.files?.[0];
    if (file) _loadImage(file);
  });

  sessInput?.addEventListener('change', () => {
    const file = sessInput.files?.[0];
    if (file) _handleLoadSessionFile(file);
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// 5. Keyboard shortcuts (Python: bind_shortcuts)
// ─────────────────────────────────────────────────────────────────────────────

function _initKeyboardShortcuts() {
  document.addEventListener('keydown', (e) => {
    // Skip if focus is in an input/textarea
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;

    if (e.key === 'r' || e.key === 'R') {
      resetView();
      _updateZoomDisplay();
    }

    if (e.key === '+' || e.key === '=') {
      zoomIn();
      _updateZoomDisplay();
    }

    if (e.key === '-') {
      zoomOut();
      _updateZoomDisplay();
    }

    if (e.key === 'Escape' && getState().mode === 'ADD_DEPTH') {
      setState({ mode: null });
      setCanvasStatus(t('canvas.ready'));
    }
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// 6. Panel buttons (left panel duplicates of top bar buttons)
// ─────────────────────────────────────────────────────────────────────────────

function _initPanelButtons() {
  document.getElementById('btn-load-raw-panel')?.addEventListener('click',       _handleLoadRaw);
  document.getElementById('btn-load-rectified-panel')?.addEventListener('click', _handleLoadRectified);
  document.getElementById('btn-load-session-panel')?.addEventListener('click',   _handleLoadSession);
  document.getElementById('btn-clear-image')?.addEventListener('click',          _handleClearImage);

  // Right panel export buttons
  document.getElementById('btn-export-session')?.addEventListener('click',  _handleSaveSession);
  document.getElementById('btn-export-csv-panel')?.addEventListener('click', _handleExportCsv);
  document.getElementById('btn-export-canvas')?.addEventListener('click',    _handleExportCanvas);
  document.getElementById('btn-merge-csv')?.addEventListener('click',        _handleMergeCsv);
}

// ─────────────────────────────────────────────────────────────────────────────
// 7. State reactions (keep UI in sync with state changes)
// ─────────────────────────────────────────────────────────────────────────────

function _initStateReactions() {
  let prevRenderKey = null;

  subscribe((state) => {
    if (state.image) {
      setZoomDisplay(`${Math.round(state.view.scale * 100)}%`);
    }

    // Trigger canvas redraw whenever overlay toggles, mask layer, analysis masks,
    // selected patch, or calibration scale changes.
    const renderKey = [
      state.overlays.fissures,
      state.overlays.ridge,
      state.overlays.side,
      state.overlays.spines,
      state.overlays.ridgeSpines,
      state.overlays.maskLayer,
      state.selectedFissureId,
      state.hoverDepthId,
      state.mode,
      state.pxPerCm,
      state.analysis?.fissureMask?.data === undefined ? 0 : 1,
      state.analysis?.ridgeMask?.data === undefined ? 0 : 1,
      state.analysis?.fissureDepthRecords?.length ?? 0,
      state.analysis?.timingMs ?? 0,
    ].join('|');

    if (renderKey !== prevRenderKey) {
      prevRenderKey = renderKey;
      if (state.image) render();
    }
  });
}

function _initOpenCVWorker() {
  onOpenCVStatusChange((status, error) => {
    setState({ opencvStatus: status, opencvError: error });
    if (status === 'error' && error) {
      notify.error(`OpenCV.js: ${error}`);
    }
  });

  initAnalysisWorker().catch((err) => {
    console.error('[BarkAnalyzer] OpenCV.js worker init failed:', err);
  });
}

function _handleRetryOpenCV() {
  retryAnalysisWorker().catch((err) => {
    console.error('[BarkAnalyzer] OpenCV.js worker retry failed:', err);
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Action handlers
// ─────────────────────────────────────────────────────────────────────────────

// ── Load raw image ─────────────────────────────────────────

async function _handleLoadRaw() {
  const rawInput = document.getElementById('file-input');
  if (!rawInput) return;
  rawInput.accept = '.png,.jpg,.jpeg,.PNG,.JPG,.JPEG';
  rawInput.value  = '';
  rawInput.click();
  // Actual loading is handled in the 'change' event listener above
}

// ── Load pre-rectified image ───────────────────────────────

async function _handleLoadRectified() {
  const rawInput = document.getElementById('file-input');
  if (!rawInput) return;

  rawInput.accept = '.png,.jpg,.jpeg,.PNG,.JPG,.JPEG';
  rawInput.value  = '';

  // We need to know the width before proceeding, so listen for file selection:
  const file = await new Promise((resolve) => {
    const onChange = () => {
      rawInput.removeEventListener('change', onChange);
      resolve(rawInput.files?.[0] ?? null);
    };
    rawInput.addEventListener('change', onChange);
    rawInput.click();
  });

  if (!file) return;

  // Ask for image width in cm
  let widthCm;
  try {
    widthCm = await askImageWidthCm();
  } catch {
    return; // User cancelled
  }

  await _loadImage(file, widthCm);
}

// ── Core image load logic ──────────────────────────────────

/**
 * Load an image file and update application state.
 *
 * @param {File}        file
 * @param {number|null} [preRectifiedWidthCm] - If provided, sets pxPerCm from image width / this value.
 */
async function _loadImage(file, preRectifiedWidthCm = null) {
  if (!isSupportedFormat(file)) {
    notify.error(t('toast.formatUnsupported'));
    return;
  }

  setStatusIndicator('working', t('status.loading'));
  setCanvasStatus(t('status.loading'));

  try {
    // Revoke previous object URL if any
    const prevUrl = getState().imageObjectUrl;
    if (prevUrl) URL.revokeObjectURL(prevUrl);

    const loaded = await loadImageFile(file);
    const imageData = extractImageData(loaded.element);

    // Compute pxPerCm if loading a pre-rectified image
    let pxPerCm = null;
    if (preRectifiedWidthCm !== null && preRectifiedWidthCm > 0) {
      pxPerCm = loaded.info.width / preRectifiedWidthCm;
    }

    clearOverlayCache();

    // Update state
    setState({
      image:          loaded.element,
      imageInfo:      loaded.info,
      imageObjectUrl: loaded.objectUrl,
      imageData:      imageData,
      pxPerCm:        pxPerCm,
      selectedFissureId: null,
      overlays: {
        maskLayer: 'final',
      },
      // Reset analysis state when new image loaded
      analysis: {
        fissureMask:              null,
        ridgeMask:                null,
        sideMask:                 null,
        fissureSkeleton:          null,
        intermediateMasks:        null,
        fissureSpinePts:          {},
        fissureMetrics:           [],
        fissureDepths:            {},
        fissureDepthRecords:      [],
        estimatedSideArea3dCm2:   null,
        xIndex:                   0,
        vIndex:                   0,
        reddishBrownDetected:     false,
        summary:                  null,
        paramsUsed:               null,
        timingMs:                 null,
        rugosityIndex:            null,
        fissureOrientationVector: null,
        depthToWidthRatio:        null,
      },
      fissureTone: '',
    });

    // Update canvas
    setImage(loaded.element);
    _showCanvas();
    _updateZoomDisplay();

    // Update toolbar controls
    setZoomControlsEnabled(true);
    setTopBarButtonStates({ saveSession: true, exportCsv: false });

    // Update export buttons in right panel
    _setRightPanelButtonState('btn-export-session',  true);
    _setRightPanelButtonState('btn-export-canvas',   true);
    _setRightPanelButtonState('btn-export-csv-panel', false);

    // Update workflow steps
    setEnabledSteps(['import', 'rectification', 'cropping', 'analysis', 'export']);
    setActiveStep('import');

    // Status feedback
    const statusMsg = pxPerCm
      ? `Pre-rectified image loaded (${loaded.info.width}×${loaded.info.height} px). Scale: ${pxPerCm.toFixed(2)} px/cm.`
      : `Image loaded (${loaded.info.width}×${loaded.info.height} px).`;
    setStatusIndicator('ok', t('status.loaded'));
    setCanvasStatus(statusMsg);

    notify.success(t('toast.imageLoaded', { filename: loaded.info.filename }), 2500);

  } catch (err) {
    console.error('[BarkAnalyzer] Image load error:', err);
    setStatusIndicator('error', t('status.error'));
    setCanvasStatus(err.message || t('error.loadFailed'));
    notify.error(t('toast.loadError'));
  }
}

// ── Clear image ────────────────────────────────────────────

function _handleClearImage() {
  const prevUrl = getState().imageObjectUrl;
  if (prevUrl) URL.revokeObjectURL(prevUrl);

  resetState();
  clearImage();
  _hideCanvas();

  updateImageInfo(null);
  setZoomControlsEnabled(false);
  setTopBarButtonStates({ saveSession: false, exportCsv: false });
  _setRightPanelButtonState('btn-export-session',  false);
  _setRightPanelButtonState('btn-export-canvas',   false);
  _setRightPanelButtonState('btn-export-csv-panel', false);
  setEnabledSteps(['import']);
  setActiveStep('import');
  setStatusIndicator('idle', t('status.idle'));
  setCanvasStatus(t('canvas.ready'));
  setZoomDisplay('—');
  setCursorDisplay(null, null);
}

// ── Scale calibration (quick width in cm) ──────────────────

async function _handleSetScale() {
  const { image, imageInfo } = getState();
  if (!image || !imageInfo) {
    notify.warn(t('error.noImage'));
    return;
  }

  let widthCm;
  try {
    widthCm = await askImageWidthCm();
  } catch {
    return;
  }

  const pxPerCm = imageInfo.width / widthCm;
  setState({ pxPerCm });
  setCanvasStatus(t('scale.calibrated', { value: pxPerCm.toFixed(2) }));
  notify.success(t('toast.scaleUpdated', { value: pxPerCm.toFixed(2) }), 2500);
}

// ── Phase 2 Quantitative Analysis ──────────────────────────

async function _handleRunAnalysis() {
  const state = getState();
  if (state.busy) return;

  if (!state.image) {
    notify.warn(t('error.noImage'));
    return;
  }
  if (!state.pxPerCm || state.pxPerCm <= 0) {
    notify.warn(t('error.noScale'));
    return;
  }
  if (!state.fissureTone) {
    notify.warn(t('error.noTone'));
    return;
  }
  if (state.opencvStatus !== 'ready') {
    notify.warn(t('error.opencvNotReady'));
    return;
  }

  const imageData = state.imageData || extractImageData(state.image);
  if (!state.imageData) {
    setState({ imageData });
  }

  setState({
    busy: true,
    progress: { stage: 'segmentation', percent: 5, messageKey: 'progress.segmentation' },
  });
  setStatusIndicator('working', t('status.analyzing'));
  setCanvasStatus(t('progress.segmentation'));
  setActiveStep('analysis');

  try {
    const result = await runAnalysisPipeline(
      imageData,
      {
        pxPerCm:          state.pxPerCm,
        fissureTone:      state.fissureTone,
        kernelCm:         state.params.kernelCm,
        minAreaCm2:       state.params.minAreaCm2,
        minSpineLengthCm: state.params.minSpineLengthCm,
        analyzeSides:     state.params.analyzeSides,
        includeIntermediateMasks: true,
      },
      (progress) => {
        setState({ progress });
        setCanvasStatus(`${t(progress.messageKey)} (${progress.percent}%)`);
      },
    );

    clearOverlayCache();

    const prevDepths = state.analysis.fissureDepths || {};
    const prevDepthRecords = state.analysis.fissureDepthRecords || [];
    const estimatedSideArea3dCm2 = recalculate3dSideGeometry({
      analyzeSides: Boolean(result.paramsUsed?.analyzeSides),
      sideMaskData: result.sideMask,
      fissureMetrics: result.fissureMetrics,
      fissureDepthRecords: prevDepthRecords,
      pxPerCm: state.pxPerCm,
    });
    const eco = computeEcologicalIndices({
      ridgeMaskData: result.ridgeMask,
      estimatedSideArea3dCm2,
      fissureMetrics: result.fissureMetrics,
      fissureDepths: prevDepths,
      imgWidth: result.width,
      imgHeight: result.height,
      pxPerCm: state.pxPerCm,
    });

    setState({
      busy: false,
      selectedFissureId: null,
      hoverDepthId: null,
      overlays: {
        fissures: true,
        spines: true,
        maskLayer: 'final',
      },
      analysis: {
        fissureMask:          { data: result.fissureMask, width: result.width, height: result.height },
        ridgeMask:            result.ridgeMask
          ? { data: result.ridgeMask, width: result.width, height: result.height }
          : null,
        sideMask:             result.sideMask
          ? { data: result.sideMask, width: result.width, height: result.height }
          : null,
        fissureSkeleton:      { data: result.fissureSkeleton, width: result.width, height: result.height },
        ridgeSkeleton:        result.ridgeSkeleton
          ? { data: result.ridgeSkeleton, width: result.width, height: result.height }
          : null,
        ridgeSpinePtsList:    result.ridgeSpinePtsList || [],
        intermediateMasks:    result.intermediateMasks
          ? { ...result.intermediateMasks, width: result.width, height: result.height }
          : null,
        fissureSpinePts:      result.fissureSpinePts,
        fissureMetrics:       result.fissureMetrics,
        fissureDepths:        prevDepths,
        fissureDepthRecords:  prevDepthRecords,
        estimatedSideArea3dCm2,
        vIndex:               result.vIndex,
        xIndex:               result.xIndex ?? 0,
        reddishBrownDetected: result.reddishBrownDetected,
        rugosityIndex:            eco.rugosityIndex,
        fissureOrientationVector: eco.fissureOrientationVector,
        depthToWidthRatio:        eco.depthToWidthRatio,
        summary:              result.summary,
        paramsUsed:           result.paramsUsed,
        timingMs:             result.timingMs,
      },
    });

    setStatusIndicator('ok', t('status.complete'));
    setCanvasStatus(
      t('toast.analysisDone', {
        count: result.fissureMetrics.length,
        vIndex: result.vIndex,
      }),
    );
    notify.success(
      t('toast.analysisDone', {
        count: result.fissureMetrics.length,
        vIndex: result.vIndex,
      }),
      3500,
    );
  } catch (err) {
    console.error('[BarkAnalyzer] Analysis error:', err);
    setState({ busy: false });
    setStatusIndicator('error', t('status.error'));
    setCanvasStatus(err?.message || t('status.error'));
    notify.error(t('toast.analysisError', { message: err?.message || 'Unknown error' }), 5000);
  }
}

function _handleClearAnalysis() {
  clearOverlayCache();
  resetAnalysisState();
  render();
  setStatusIndicator('ok', t('status.loaded'));
  setCanvasStatus(t('toast.analysisCleared'));
  notify.info(t('toast.analysisCleared'), 2000);
}

// ── Step 2: Depth Measurement, 3D Side Geometry & Metadata ──

function _handleEnableAddDepth() {
  const state = getState();
  if (!state.analysis?.fissureMetrics?.length) {
    notify.warn(t('error.noAnalysis'));
    return;
  }
  const nextMode = state.mode === 'ADD_DEPTH' ? null : 'ADD_DEPTH';
  setState({ mode: nextMode });
  if (nextMode === 'ADD_DEPTH') {
    setCanvasStatus(t('canvas.addDepthPrompt'));
  } else {
    setCanvasStatus(t('canvas.ready'));
  }
}

async function _handleCanvasLeftClick(imgX, imgY) {
  const state = getState();
  if (state.mode !== 'ADD_DEPTH') return;
  const metrics = state.analysis?.fissureMetrics;
  if (!metrics || metrics.length === 0) return;

  const clickPt = [imgX, imgY];
  let bestFid = null;
  let bestSegIdx = null;
  let bestDist = Infinity;

  for (const m of metrics) {
    const fid = m.id;
    const segs = state.analysis.fissureSpinePts?.[fid] || [];
    for (let sIdx = 0; sIdx < segs.length; sIdx++) {
      const seg = segs[sIdx];
      if (!seg || seg.length < 2) continue;
      const { dist } = projectPointOnPolyline(seg, clickPt);
      if (dist < bestDist) {
        bestDist = dist;
        bestFid = fid;
        bestSegIdx = sIdx;
      }
    }
  }

  // Only accept if click is near a spine (within 35 canvas pixels)
  if (bestFid === null || (bestDist * state.view.scale) > 35) {
    return;
  }

  let depthMm;
  try {
    depthMm = await askFissureDepthMm();
  } catch {
    return;
  }

  const latest = getState();
  const pxcm = latest.pxPerCm ? latest.pxPerCm : 100.0;
  const halfLenPx = 1.0 * pxcm;
  const targetSeg = latest.analysis.fissureSpinePts?.[bestFid]?.[bestSegIdx];
  if (!targetSeg) return;

  const { subPts, actualLenPx } = extractSubsegment(targetSeg, clickPt, halfLenPx);
  const actualLenCm = actualLenPx / (latest.pxPerCm ? latest.pxPerCm : 1.0);

  const prevRecords = latest.analysis.fissureDepthRecords || [];
  // Reproduce Python v37 exact rec_id assignment (len(records) + 1)
  const recId = prevRecords.length + 1;
  const rec = {
    id: recId,
    fid: bestFid,
    seg_idx: bestSegIdx,
    depth_mm: Number(depthMm),
    depth_cm: Number(depthMm) / 10.0,
    click_pt: [Number(imgX), Number(imgY)],
    sub_seg: subPts,
    length_cm: Number(actualLenCm),
  };

  const nextRecords = [...prevRecords, rec];
  const nextDepths = { ...(latest.analysis.fissureDepths || {}), [recId]: rec.depth_cm };

  _applyDepthUpdate(nextRecords, nextDepths);

  const msg = t('toast.depthRecorded', {
    fid: bestFid,
    depthMm: depthMm.toFixed(2),
    lenCm: actualLenCm.toFixed(2),
    total: nextRecords.length,
  });
  setCanvasStatus(msg);
  notify.success(msg, 2500);
}

function _handleCanvasRightClick(imgX, imgY, clientX, clientY) {
  const state = getState();
  if (!state.overlays.spines || !state.image) return;
  const records = state.analysis?.fissureDepthRecords;
  if (!records || records.length === 0) return;

  let bestRec = null;
  let bestDist = Infinity;
  for (const rec of records) {
    for (const sp of rec.sub_seg || []) {
      const d = Math.hypot(sp[0] - imgX, sp[1] - imgY);
      if (d < bestDist) {
        bestDist = d;
        bestRec = rec;
      }
    }
  }

  if (!bestRec || (bestDist * state.view.scale) > 25) return;

  _showDepthContextMenu(bestRec, clientX, clientY);
}

let _activeContextMenu = null;

function _closeDepthContextMenu() {
  if (_activeContextMenu) {
    _activeContextMenu.remove();
    _activeContextMenu = null;
  }
}

function _showDepthContextMenu(rec, clientX, clientY) {
  _closeDepthContextMenu();

  const menu = document.createElement('div');
  menu.className = 'depth-context-menu';
  menu.style.left = `${clientX}px`;
  menu.style.top = `${clientY}px`;

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'depth-context-item';
  btn.textContent = t('context.cancelDepth', {
    id: rec.id,
    depthMm: rec.depth_mm.toFixed(1),
  });
  btn.addEventListener('click', () => {
    _closeDepthContextMenu();
    _cancelFissureDepth(rec.id);
  });

  menu.appendChild(btn);
  document.body.appendChild(menu);
  _activeContextMenu = menu;

  const dismiss = (ev) => {
    if (!menu.contains(ev.target)) {
      _closeDepthContextMenu();
      cleanup();
    }
  };
  const onKey = (ev) => {
    if (ev.key === 'Escape') {
      _closeDepthContextMenu();
      cleanup();
    }
  };
  const cleanup = () => {
    document.removeEventListener('mousedown', dismiss);
    document.removeEventListener('keydown', onKey);
    window.removeEventListener('wheel', _closeDepthContextMenu);
  };

  setTimeout(() => {
    document.addEventListener('mousedown', dismiss);
    document.addEventListener('keydown', onKey);
    window.addEventListener('wheel', _closeDepthContextMenu, { once: true });
  }, 0);
}

function _cancelFissureDepth(recId) {
  const state = getState();
  const prevRecords = state.analysis?.fissureDepthRecords || [];
  const nextRecords = prevRecords.filter((r) => r.id !== recId);
  const nextDepths = {};
  for (const r of nextRecords) {
    nextDepths[r.id] = r.depth_cm;
  }

  _applyDepthUpdate(nextRecords, nextDepths, true);

  const msg = t('toast.depthRemoved', {
    id: recId,
    remaining: nextRecords.length,
  });
  setCanvasStatus(msg);
  notify.info(msg, 2000);
}

function _applyDepthUpdate(nextRecords, nextDepths, clearHover = false) {
  const state = getState();
  const analysis = state.analysis;
  const analyzeSides = Boolean(analysis.paramsUsed?.analyzeSides ?? state.params.analyzeSides);

  const estimatedSideArea3dCm2 = recalculate3dSideGeometry({
    analyzeSides,
    sideMaskData: analysis.sideMask?.data || null,
    fissureMetrics: analysis.fissureMetrics || [],
    fissureDepthRecords: nextRecords,
    pxPerCm: state.pxPerCm,
  });

  const eco = computeEcologicalIndices({
    ridgeMaskData: analysis.ridgeMask?.data || null,
    estimatedSideArea3dCm2,
    fissureMetrics: analysis.fissureMetrics || [],
    fissureDepths: nextDepths,
    imgWidth: analysis.fissureMask?.width || state.imageInfo?.width || 0,
    imgHeight: analysis.fissureMask?.height || state.imageInfo?.height || 0,
    pxPerCm: state.pxPerCm,
  });

  const patch = {
    analysis: {
      fissureDepthRecords: nextRecords,
      fissureDepths: nextDepths,
      estimatedSideArea3dCm2,
      rugosityIndex: eco.rugosityIndex,
      fissureOrientationVector: eco.fissureOrientationVector,
      depthToWidthRatio: eco.depthToWidthRatio,
    },
  };
  if (clearHover) patch.hoverDepthId = null;
  setState(patch);
}

async function _handleOpenMetadata() {
  try {
    const updated = await openMetadataDialog(getState().metadata);
    setState({ metadata: updated });
    notify.success(t('toast.metadataSaved'), 2000);
  } catch {
    // User cancelled
  }
}

// ── Session ────────────────────────────────────────────────

function _handleLoadSession() {
  const sessInput = document.getElementById('file-input-session');
  if (!sessInput) return;
  sessInput.value = '';
  sessInput.click();
}

async function _handleLoadSessionFile(file) {
  notify.warn('.bark session loading is not yet implemented.', 4000);
  console.info('[BarkAnalyzer] Session load requested:', file.name);
}

function _handleSaveSession() {
  if (!getState().image) {
    notify.warn(t('error.noImage'));
    return;
  }
  notify.warn('.bark session saving is not yet implemented.', 4000);
}

// ── Export ─────────────────────────────────────────────────

function _handleExportCsv() {
  if (!getState().analysis.fissureMetrics.length) {
    notify.warn(t('error.noAnalysis'));
    return;
  }
  notify.warn('CSV export is not yet implemented.', 4000);
}

function _handleExportCanvas() {
  if (!getState().image) {
    notify.warn(t('error.noImage'));
    return;
  }
  _exportCanvasAsPng();
}

function _handleMergeCsv() {
  notify.warn('CSV merger is not yet implemented.', 4000);
}

// ─────────────────────────────────────────────────────────────────────────────
// Canvas PNG export
// ─────────────────────────────────────────────────────────────────────────────

function _exportCanvasAsPng() {
  const canvas = document.getElementById('main-canvas');
  if (!canvas) return;

  try {
    const dataUrl = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    const { imageInfo } = getState();
    const basename = (imageInfo?.filename ?? 'bark_analysis').replace(/\.[^.]+$/, '');
    a.href     = dataUrl;
    a.download = `${basename}_canvas.png`;
    a.click();
    notify.success(t('toast.canvasExported'));
  } catch (err) {
    console.error('[BarkAnalyzer] Canvas export error:', err);
    notify.error('Failed to export canvas: ' + err.message);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Canvas show/hide helpers
// ─────────────────────────────────────────────────────────────────────────────

function _showCanvas() {
  const canvas   = document.getElementById('main-canvas');
  const dropZone = document.getElementById('drop-zone');
  canvas?.classList.add('visible');
  dropZone?.classList.add('hidden');
}

function _hideCanvas() {
  const canvas   = document.getElementById('main-canvas');
  const dropZone = document.getElementById('drop-zone');
  canvas?.classList.remove('visible');
  dropZone?.classList.remove('hidden');
}

// ─────────────────────────────────────────────────────────────────────────────
// UI helpers
// ─────────────────────────────────────────────────────────────────────────────

function _updateZoomDisplay() {
  setZoomDisplay(getZoomPercent());
}

function _setRightPanelButtonState(id, enabled) {
  const el = document.getElementById(id);
  if (el) el.disabled = !enabled;
}
