import { restricted } from './pattern/area.js';
import { graduationProjection } from './algorithms/geometry.js';
import { inspectingFeatures, viewingPatterns } from './pattern/view.js';
import { downloadBlob } from './io/download.js';
import { initPatterns, openPatternPanel, enterReview } from './pattern/controller.js';
import { patternClick, editAction } from './pattern/editor.js';
import { defaultLayers } from './pattern/model.js';
import { APP_VERSION } from '../js/config/citation.js';
import { openDemo, runDemo } from './ui/demo.js';
import { takePhoto } from './ui/camera.js';
import { compactLayout, initMobile, removeGraduationActive } from './ui/mobile.js';
import {checkScale} from './algorithms/limits.js';
import {nearestDepth} from './image/annotations.js';
import {imageAccept} from './image/formats.js';
import {chooseRepositoryFile} from './ui/repository.js';
import { containsPixel, patchInput } from './ui/patch.js';
import { inspectInWorker } from './workers/workerClient.js';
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
import {withDepths} from '../js/v53/depth.js';
import {flagged} from '../js/v53/result.js';
import { analyzePicture, runGuard } from './algorithms/analyzePicture.js';
import { initBatch, leaveBatch } from './ui/batch.js';
import { t, browserLanguage, setLanguage, applyTranslationsToDOM, onLanguageChange } from './i18n/index.js';
import { getState, setState, resetState, subscribe }   from './state/AppState.js';
import { loadImageFile, isSupportedFormat }            from './image/ImageLoader.js';
import { initCanvasView, setImage, clearImage, clearOverlayCache,
         clearTransientPreviews, dismissPointer, togglePrecision,
         resetView, zoomIn, zoomOut, render } from './image/CanvasView.js';
import { extractImageData, imageDataToHtmlImage, encodeCanvasPng }      from './image/imageUtils.js';
import { computeInteractiveCropRect, computeMarginCropRows,
         cropRgbaBuffer }                              from './image/cropUtils.js';
import { initAnalysisWorker, retryAnalysisWorker, onOpenCVStatusChange,
         runAnalysisPipeline, detectGraduationsInWorker, rectifyImageInWorker,
         projectPointOnPolyline, extractSubsegment,
         sortPointsAlongPolyline, getNearestPointIndex, computeCalibratedCmCoords, singleScaleOptions,
         recalculate3dSideGeometry, computeEcologicalIndices } from './algorithms/index.js';
import { initPanels, setPanelExpanded } from './ui/panels.js';
import { initTopBar } from './ui/topbar.js';
import { instruction, setCanvasStatus, setStatusIndicator } from './ui/guide.js';
import { welcome, askImageWidthCm, askFissureDepthMm,
         askCalibrationDistanceCm, askSingleScaleSide,
         openMetadataDialog, showHelpModal,
         showAboutModal }                              from './ui/modals.js';
import { notify }                                      from './ui/toast.js';
import { resetAnalysisState, getInitialAnalysisState, getInitialMetadata } from './state/AppState.js';
import { saveBarkSession, loadBarkSession }            from './io/session.js';
import { exportCsv, mergeCsvFiles, canExportCsv }                    from './io/csv.js';
import { openFilePicker }                              from './utils/index.js';

// ─────────────────────────────────────────────────────────────────────────────
// Bootstrap
// ─────────────────────────────────────────────────────────────────────────────

document.addEventListener('DOMContentLoaded', async () => {
  const demo = window.frameElement?.id === 'demo-workspace';
  setLanguage(demo ? window.frameElement.lang : browserLanguage(navigator));
  _initI18n();
  document.title = 'Bark Microquadrat Analyzer ' + APP_VERSION;
  let launchDemo = false;
  if (!demo) {
    // The consent dialog precedes the workspace and must also respond to rotation.
    const viewport = compactLayout();
    const fit = () => document.documentElement.classList.toggle('compact', viewport.matches);
    fit();
    viewport.addEventListener('change', fit);
    launchDemo = (await welcome()) === 'demo';
    viewport.removeEventListener('change', fit);
  }
  _initUI();
  // The pattern tour uses a separate, lightweight detector in its iframe.
  if (!demo || window.frameElement.dataset.kind !== 'pattern') _initOpenCVWorker();
  if (!demo) {
    _initDropZone();
    _initFileInputs();
    _initKeyboardShortcuts();
  }
  _initStateReactions();
  _initPanelButtons();
  initPatterns();
  initMobile({
    resetView, dismissPointer, cancel: cancelTool, zoom: _handleToggleBoxZoom,
    finish: () => _handleCanvasRightClick(),
    removeDepth: () => _cancelFissureDepth(getState().hoverDepthId),
  });

  if (demo) runDemo({load: _loadImage, place: _handleCanvasLeftClick, finish: _handleCanvasRightClick});

  if (launchDemo) openDemo();
  console.info('[BarkAnalyzer] Initialised. Version ' + APP_VERSION);
});

// ─────────────────────────────────────────────────────────────────────────────
// 1. Internationalisation
// ─────────────────────────────────────────────────────────────────────────────

function _initI18n() {
  // Apply translations on language change
  onLanguageChange(lang => {
    document.documentElement.lang = lang;
    applyTranslationsToDOM();
    render();
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. UI Modules
// ─────────────────────────────────────────────────────────────────────────────

function _initUI() {
  // Top bar
  initTopBar({zoomIn, zoomOut, pointer:togglePrecision, inspect:_toggleInspector, demo:openDemo,
    help:showHelpModal, about:showAboutModal});

  // Panels (left & right)
  initPanels({
    onRunAnalysis: initBatch({
      single: _handleRunAnalysis,
      async load(file, width, tone) {
        if (getState().batch && getState().image) {
          clearImage();
          setState({image:null, imageData:null, mode:null, pattern:null, analysis:getInitialAnalysisState()});
        }
        const input = file.getFile ? await file.getFile() : file;
        const loaded = await _loadImage(input, width, tone);
        const state = getState();
        if (!loaded || loaded !== state.image) throw Error(t('batch.read'));
        return state;
      },
      async analyze(input) {
        const analysis = await analyzePicture(input, runAnalysisPipeline);
        if (!analysis.status && !analysis.fissureMetrics.length) throw new Error(t('batch.empty'));
        return {...input, analysis};
      },
      release() {
        _handleClearImage(true);
      },
    }),
    onSetScale:             _handleSetScale,
    onRetryOpenCV:          _handleRetryOpenCV,
    onAddDepth:             _handleEnableAddDepth,
    onOpenMetadata:         _handleOpenMetadata,
    onStartPolyline:        _handleStartPolyline,
    onToggleEditPoints:     _handleToggleEditPoints,
    onStartCalibration:     _handleStartCalibration,
    onClearActiveScale:     _handleClearActiveScale,
    onExecuteRectification: _handleExecuteRectification,
    onEnableInteractiveCrop:_handleEnableInteractiveCrop,
    onCropMargins:          _handleCropMargins,
    onUndoCrop:             _handleUndoCrop,

  });

  // Canvas view
  const canvas = document.getElementById('main-canvas');
  initCanvasView(canvas, {
    onLeftClick:    _handleCanvasLeftClick,
    removing:       removeGraduationActive,
    onInspectHover: _hoverPatch,
    onRightClick:   _handleCanvasRightClick,
    onCropComplete: _handleInteractiveCropComplete,
  });

  // Initial state
  setStatusIndicator('idle', t('status.idle'));
  setCanvasStatus('');
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. Drop Zone
// ─────────────────────────────────────────────────────────────────────────────

function _initDropZone() {
  const dropZone    = document.getElementById('drop-zone');
  const canvasWrap  = document.getElementById('canvas-wrapper');
  if (!dropZone || !canvasWrap) return;

  // Allow drop target on the whole canvas wrapper (not just drop-zone, which hides after load)
  document.getElementById('drop-zone-inner').onclick = _handleLoadRaw;
  for (const el of [canvasWrap]) {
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
      if (!file) return;
      if (/\.bark$/i.test(file.name)) _handleLoadSessionFile(file);
      else _loadImage(file);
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
  const csvMergeInput = document.getElementById('file-input-csv-merge');

  rawInput?.addEventListener('change', () => {
    const file = rawInput.files?.[0];
    if (file) _loadImage(file);
  });

  document.getElementById('btn-take-photo').onclick = async () => {
    const file = await takePhoto();
    if (file) _loadImage(file);
  };

  sessInput?.addEventListener('change', () => {
    const file = sessInput.files?.[0];
    if (file) _handleLoadSessionFile(file);
  });

  csvMergeInput?.addEventListener('change', () => {
    if (csvMergeInput.files?.length) {
      _handleMergeCsvFiles(csvMergeInput.files);
    }
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// 5. Keyboard shortcuts (Python: bind_shortcuts)
// ─────────────────────────────────────────────────────────────────────────────

function cancelTool() {
  const st = getState();
  if (st.mode === 'PATTERN') return editAction(st.patternEdit.tool === 'review' ? 'done' : 'cancel');
  if (st.mode === null && !st.view.zoomBoxActive) return;
  clearTransientPreviews();
  setState({
    mode: null, view: { zoomBoxActive: false },
    rectification: {
      // Cancelling a different tool (such as box zoom) must keep a paused trace.
      ...(st.mode === 'DRAW_POLYLINE' ? { tempPolyline: [] } : {}),
      calibRef1Idx: null, calibRef2Idx: null,
    },
  });
  setCanvasStatus(() => t('canvas.modeCanceled'));
}

function _initKeyboardShortcuts() {
  document.addEventListener('keydown', (e) => {
    if (document.querySelector('#demo-dialog') || ['running','stopping','saving'].includes(getState().batch?.phase)) return;
    if (document.querySelector('.modal-overlay')) return;
    // Skip if focus is in an input/textarea
    if (e.key!=='Escape' && ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;

    if (e.key === 'r' || e.key === 'R') {
      resetView();
    }

    if (e.key?.toLowerCase() === 'z' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.repeat) {
      _handleToggleBoxZoom();
    }

    if (e.key === '+' || e.key === '=') {
      zoomIn();
    }

    if (e.key === '-') {
      zoomOut();
    }

    if (e.key === 'Escape') cancelTool();
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// 6. Panel buttons (left panel duplicates of top bar buttons)
// ─────────────────────────────────────────────────────────────────────────────

function _initPanelButtons() {
  document.getElementById('btn-open-repo').onclick = async () => {
    const selection = await chooseRepositoryFile();
    if (!selection) return;
    if (/\.bark$/i.test(selection.file.name)) return _handleLoadSessionFile(selection.file);
    if (selection.widthCm) {
      const loaded = await _loadImage(selection.file, selection.widthCm);
      if (loaded && loaded === getState().image && selection.plan) {
        setState({ fissureTone: selection.plan.tone, params: { analyzeSides: selection.plan.sides }, samplePlan: selection.plan });
      }
      if (loaded && loaded === getState().image) {
        if (selection.patternSample) openPatternPanel();
        else document.querySelector('[data-section="analysis"] .section-header[aria-expanded=false]')?.click();
      }
      return;
    }
    return _loadImage(selection.file);
  };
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
  let pattern, edit, layers;

  subscribe((state) => {
    _setRightPanelButtonState('btn-export-csv-panel', !state.busy && !state.batch && canExportCsv(state));
    if (state.mode !== 'INSPECT' && !inspectingFeatures(state)) inspectionId++;
    // Trigger canvas redraw whenever overlay toggles, analysis masks,
    // selected patch, calibration scale, rectification lines, or view mode changes.
    const renderKey = [
      state.imageInfo?.width ?? 0,
      state.imageInfo?.height ?? 0,
      state.overlays.fissures,
      state.overlays.ridge,
      state.overlays.side,
      state.overlays.fissureBottoms,
      state.overlays.ridgeTops,
      state.overlays.vxSegments, state.hoverVx,

      state.inspectedPatch?.id, state.inspectedPatch?.kind, state.inspectedPatch?.preview,
      state.hoverDepthId,
      state.analysisView, state.patternInspector, state.featurePreview?.id, state.featurePreview?.pinned,
      state.mode,
      state.view.zoomBoxActive,
      state.pxPerCm,
      state.rectification?.lines?.length ?? 0,
      state.rectification?.currentLine?.points?.length ?? -1,
      state.rectification?.tempPolyline?.length ?? 0,
      state.rectification?.calibRef1Idx ?? -1,
      state.rectification?.calibRef2Idx ?? -1,
      state.analysis?.fissureMask?.data === undefined ? 0 : 1,
      state.analysis?.ridgeMask?.data === undefined ? 0 : 1,
      state.analysis?.fissureDepthRecords?.length ?? 0,
      state.analysis?.timingMs ?? 0,
    ].join('|');

    if (renderKey !== prevRenderKey || pattern !== state.pattern || edit !== state.patternEdit || layers !== state.patternLayers) {
      prevRenderKey = renderKey;
      pattern = state.pattern;
      edit = state.patternEdit;
      layers = state.patternLayers;
      if (state.image) render();
    }
  });
}

function _initOpenCVWorker() {
  onOpenCVStatusChange((status, error) => {
    setState({ opencvStatus: status, opencvError: error });
    if (status === 'error' && error) {
      notify.error(t('engine.failure'));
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
  rawInput.accept = imageAccept;
  rawInput.value  = '';
  rawInput.click();
  // Actual loading is handled in the 'change' event listener above
}

// ── Load pre-rectified image ───────────────────────────────

async function _handleLoadRectified() {
  // The raw picker has its own change handler, which would load twice on resume.
  const rawInput = document.createElement('input');
  rawInput.type = 'file';

  rawInput.accept = imageAccept;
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

  return _loadWithWidth(file);
}

async function _loadWithWidth(file) {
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
async function _loadImage(file, preRectifiedWidthCm = null, batchTone = null) {
  if (batchTone === null && !leaveBatch()) return;
  const request = ++imageRequest;
  if (!isSupportedFormat(file)) {
    notify.error(t('toast.formatUnsupported'));
    return;
  }

  setStatusIndicator('working', t('status.loading'));
  setCanvasStatus(() => t('status.loading'));

  let loaded;
  try {
    loaded = await loadImageFile(file);
    if (request!==imageRequest) {
      if (loaded.objectUrl) URL.revokeObjectURL(loaded.objectUrl);
      return;
    }
    const prevUrl = getState().imageObjectUrl;
    const imageData = loaded.imageData || extractImageData(loaded.element);

    // Compute pxPerCm if loading a pre-rectified image
    let pxPerCm = null;
    if (preRectifiedWidthCm !== null && preRectifiedWidthCm > 0) {
      pxPerCm = loaded.info.width / preRectifiedWidthCm;
      checkScale(loaded.info.width,pxPerCm);
    }
    if (prevUrl) URL.revokeObjectURL(prevUrl);

    clearOverlayCache();
    clearTransientPreviews();

    // Update state
    setState({
      busy:false,
      image:          loaded.element,
      samplePlan: null,
      imageInfo:      loaded.info,
      imageObjectUrl: loaded.objectUrl,
      imageData:      imageData,
      pattern: null,
      patternLayers: defaultLayers,
      analysisView: 'fissure',
      pxPerCm:        pxPerCm,
      inspectedPatch: null,
      hoverDepthId:   null,
      hoverVx:        null,
      mode:           null,
      view: {
        zoomBoxActive: false,
      },
      rectification: {
        sensitivity: 70,
        lines: [],
        currentLine: null,
        tempPolyline: [],
        calibRef1Idx: null,
        calibRef2Idx: null,
        singleScale: null,
        locked: pxPerCm !== null,
      },
      crop: {
        undoImageData: null, undo:null,
        topMarginMm: 0.0,
        botMarginMm: 0.0,
      },
      overlays: {
      },
      metadata: getInitialMetadata(),
      // Reset analysis state when new image loaded
      analysis: getInitialAnalysisState(),
      fissureTone: batchTone ?? '',
    });

    const topIn = document.getElementById('input-crop-top');
    const botIn = document.getElementById('input-crop-bottom');
    if (topIn) topIn.value = '0.0';
    if (botIn) botIn.value = '0.0';

    // Update canvas
    setImage(loaded.element);
    _showCanvas();

    // Update export buttons in right panel
    _setRightPanelButtonState('btn-export-session',  true);
    _setRightPanelButtonState('btn-export-canvas',   true);

    if (batchTone !== null) {
      setStatusIndicator('ok', t('status.loaded'));
      setCanvasStatus(file.name);
      return loaded.element;
    }
    // Status feedback
    const statusMsg = () => t('toast.imageLoaded',{filename:loaded.info.filename})+
      (pxPerCm ? ' · '+t('scale.calibrated',{value:pxPerCm.toFixed(2)}) : '');
    setStatusIndicator('ok', t('status.loaded'));
    setCanvasStatus(statusMsg);

    notify.success(t('toast.imageLoaded', { filename: loaded.info.filename }), 2500);
    return loaded.element;

  } catch (err) {
    if (loaded?.objectUrl && getState().imageObjectUrl !== loaded.objectUrl) URL.revokeObjectURL(loaded.objectUrl);
    if (request !== imageRequest) return;
    if (batchTone !== null) { setStatusIndicator('idle'); throw new Error(t('batch.read')); }
    console.error('[BarkAnalyzer] Image load error:', err);
    setStatusIndicator('error', t('status.error'));
    setCanvasStatus(err?.message || t('error.loadFailed'));
    notify.error(t(/\.hei[cf]$/i.test(file.name) ? 'toast.heicError' : 'toast.loadError'));
  }
}

// ── Clear image ────────────────────────────────────────────

function _handleClearImage(internal = false) {
  if (internal !== true && !leaveBatch()) return;
  const prevUrl = getState().imageObjectUrl;
  if (prevUrl) URL.revokeObjectURL(prevUrl);

  imageRequest++;
  resetState({ keepBatch: internal === true });
  clearImage();
  _hideCanvas();

  const topIn = document.getElementById('input-crop-top');
  const botIn = document.getElementById('input-crop-bottom');
  if (topIn) topIn.value = '0.0';
  if (botIn) botIn.value = '0.0';

  _setRightPanelButtonState('btn-export-session',  false);
  _setRightPanelButtonState('btn-export-canvas',   false);
  setStatusIndicator('idle', t('status.idle'));
  setCanvasStatus('');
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

  if (getState().imageInfo !== imageInfo || getState().busy) return;
  const pxPerCm = imageInfo.width / widthCm;
  try { checkScale(imageInfo.width, pxPerCm); }
  catch (error) { notify.error(error.message); return; }
  if ((getState().analysis.status !== 'not_run' || getState().pattern) && pxPerCm !== getState().pxPerCm) {
    if (!confirm(t('v53.scaleReset'))) return;
    setState({ pattern: null, mode: null });
    _handleClearAnalysis();
  }
  setState({ pxPerCm });
  setCanvasStatus(() => t('scale.calibrated', { value: pxPerCm.toFixed(2) }));
  notify.success(t('toast.scaleUpdated', { value: pxPerCm.toFixed(2) }), 2500);
}

// ── Phase 2 Quantitative Analysis ──────────────────────────

const beginRun = runGuard();
let imageRequest = 0;
const canExport = a => a.status ? a.status !== 'not_run' : !!a.fissureMetrics.length;
const hasDepths = a => a.fissureDepthRecords.length || a.excludedDepthRecords?.length;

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

  const resetRidge = restricted(state.pattern?.settings.area);
  const resetDepths = hasDepths(state.analysis) || state.analysis.snapshot;
  if (resetRidge || resetDepths) {
    const warning = resetRidge
      ? (resetDepths ? 'pattern.resetRidgeDepths' : 'pattern.resetRidge')
      : 'v53.rerun';
    if (!confirm(t(warning))) return;
  }
  const imageData = state.imageData || extractImageData(state.image);
  if (!state.imageData) {
    setState({ imageData });
  }

  const current = beginRun(getState());
  setState({
    busy: true, mode:null, view:{zoomBoxActive:false},
    progress: { stage: 'segmentation', percent: 5, messageKey: 'progress.segmentation' },
  });
  setStatusIndicator('working', t('status.analyzing'));
  setCanvasStatus(() => t('progress.segmentation'));

  try {
    const result = await analyzePicture({...state,imageData}, runAnalysisPipeline, (progress) => {
      if (!current(getState())) return;
      setState({ progress });
      setCanvasStatus(() => `${t(progress.messageKey)} (${progress.percent}%)`);
    });
    if (!current(getState())) return;
    clearOverlayCache();
    if (result.snapshot) result.snapshot = {...result.snapshot, metadata:{...getState().metadata}};
    setState({
      mode:null, busy: false,
      inspectedPatch: null,
      hoverDepthId: null,
      hoverVx: null,
      overlays: {
        fissures: true,
        fissureBottoms: true,
      },
      analysis: result,
      analysisView: 'fissure',
    });


    if (result.status && result.status !== 'ok') {
      const msg = () => t('v53.'+result.status);
      setStatusIndicator(flagged(result.status) ? 'error' : 'ok', msg());
      setCanvasStatus(msg);
      notify.warn(msg());
      return;
    }
    setStatusIndicator('ok', t('status.complete'));
    setCanvasStatus(() =>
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
    if (!current(getState())) return;
    console.error('[BarkAnalyzer] Analysis error:', err);
    setState({ busy: false });
    setStatusIndicator('error', t('status.error'));
    setCanvasStatus(err?.message || t('status.error'));
    notify.error(t('toast.analysisError', { message: err?.message || t('status.error') }), 5000);
  }
}

function _handleClearAnalysis() {
  if (restricted(getState().pattern?.settings.area) && !confirm(t('pattern.resetRidge'))) return;
  clearOverlayCache();
  resetAnalysisState();
  render();
  setStatusIndicator('ok', t('status.loaded'));
  setCanvasStatus(() => t('toast.analysisCleared'));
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
    setCanvasStatus(() => instruction('canvas.addDepthPrompt'));
  } else {
    setCanvasStatus(() => t('canvas.modeCanceled'));
  }
}

let inspectionId = 0;
function _toggleInspector() {
  const state=getState();
  if (state.mode === 'PATTERN') {
    setState({ patternInspector: !state.patternInspector, featurePreview: null });
    return;
  }
  if (viewingPatterns(state)) return enterReview();
  if (!state.analysis.fissureMask) return;
  clearTransientPreviews();
  const active=state.mode!=='INSPECT';
  setState({mode:active?'INSPECT':null, inspectedPatch:null, analysisView:'fissure'});
  if (!active) setCanvasStatus(() => t('note.off'));
}

// Keep at most one hover request in flight. Moving within the same component
// reuses its exact mask, even when its bounding box overlaps another patch.
let pendingPreview = false;
let hoverPoint = null;
let lastAttempt = null;

async function _hoverPatch(point) {
  hoverPoint = point;
  const state = getState();
  if (state.mode !== 'INSPECT' || state.busy) return;
  if (containsPixel(state.inspectedPatch, point)) return;
  if (state.inspectedPatch) setState({inspectedPatch:null});
  if (!point) { lastAttempt = null; return; }
  if (pendingPreview) return;
  const key = [inspectionId, ...point.map(Math.floor)].join('/');
  if (lastAttempt === key) return;
  lastAttempt = key;
  const input = patchInput(state.analysis, point, state.pxPerCm);
  if (!input) return;
  const id = inspectionId;
  pendingPreview = true;
  try {
    const patch = await inspectInWorker(input);
    if (id === inspectionId && state.analysis === getState().analysis && !getState().inspectedPatch && containsPixel(patch, hoverPoint))
      setState({inspectedPatch:{...patch,preview:true}});
  } catch (error) {
    console.error(error);
  } finally {
    pendingPreview = false;
    if (id === inspectionId) _hoverPatch(hoverPoint);
  }
}

async function _inspect(state,point) {
  const id = ++inspectionId;
  const input = patchInput(state.analysis,point,state.pxPerCm);
  if (!input) { setState({inspectedPatch:null}); setCanvasStatus(''); return; }
  const current = () => {
    const now = getState();
    return id === inspectionId && now.analysis === state.analysis && now.mode === state.mode &&
      (now.mode === 'INSPECT' || (inspectingFeatures(now) && now.patternEdit === state.patternEdit && !now.featurePreview));
  };
  try {
    // Re-evaluate the exact click for fused fissures with multiple measured IDs.
    const reuse = input.kind !== 'fissure' && containsPixel(state.inspectedPatch,point);
    const patch = reuse ? {...state.inspectedPatch,click:point,preview:false} : await inspectInWorker(input);
    if (!current()) return;
    setState({inspectedPatch:patch});
    render();
    setCanvasStatus(() => patch ? t('note.'+patch.kind)+' #'+patch.id : '');
  } catch (error) {
    console.error(error);
    if(current()) setCanvasStatus(() => t('note.error'));
  }
}

async function _handleCanvasLeftClick(imgX, imgY) {
  const state = getState();
  if (!state.image || state.busy || !state.mode) return;

  const p = [imgX, imgY];
  if (state.mode === 'PATTERN') return patternClick(p, _inspect);
  if (state.mode === 'INSPECT') return _inspect(state,p);

  if (state.mode === 'DRAW_POLYLINE') {
    const points = state.rectification.tempPolyline;
    const last = points.at(-1);
    if (last && last[0] === imgX && last[1] === imgY) return;
    const nextPoly = [...points, p];
    setState({ rectification: { tempPolyline: nextPoly } });
    return;
  }

  if (state.mode === 'EDIT_POINTS' && state.rectification.currentLine) {
    if (removeGraduationActive()) return _handleCanvasRightClick(imgX, imgY);
    const line = state.rectification.currentLine;
    const hit = graduationProjection(line, p, state.view.scale);
    if (!hit) return;
    const [x,y] = hit.projPt;
    // Double taps and repeated clicks past an endpoint project to the same
    // division. Counting it twice would distort all subsequent intervals.
    if (line.points.some(([u,v]) => Math.hypot(u-x, v-y) < 1e-6)) return;
    const points = sortPointsAlongPolyline([...line.points, hit.projPt], line.polyline);
    setState({ rectification: { currentLine: { ...line, points } } });
    return;
  }

  if (state.mode === 'CALIB_P1') {
    const pts = state.rectification.currentLine?.points || [];
    const idx = getNearestPointIndex(pts, p, state.view.scale);
    if (idx !== null) {
      setState({
        mode: 'CALIB_P2',
        rectification: { calibRef1Idx: idx },
      });
      setCanvasStatus(() => instruction('canvas.calibP2Prompt'));
    }
    return;
  }

  if (state.mode === 'CALIB_P2') {
    const pts = state.rectification.currentLine?.points || [];
    const idx = getNearestPointIndex(pts, p, state.view.scale);
    if (idx !== null) {
      if (idx === state.rectification.calibRef1Idx) {
        notify.error(t('error.sameCalibPoint'));
        return;
      }
      setState({ rectification: { calibRef2Idx: idx } });
      await _executeCalibration(state.rectification.calibRef1Idx, idx);
    }
    return;
  }

  if (state.mode !== 'ADD_DEPTH') return;
  if (imgX < 0 || imgX >= state.imageInfo.width || imgY < 0 || imgY >= state.imageInfo.height) return;
  const metrics = state.analysis?.fissureMetrics;
  if (!metrics || metrics.length === 0) return;

  const clickPt = p;
  let bestFid = null;
  let bestSegIdx = null;
  let bestDist = Infinity;

  for (const m of metrics) {
    const fid = m.id;
    const segs = state.analysis.fissureBottomPts?.[fid] || [];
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

  // Only accept if click is near a fissure bottom (within 35 canvas pixels)
  if (bestFid === null || (bestDist * state.view.scale) > 35) {
    if (compactLayout().matches) notify.warn(t('phone.aimDepth'));
    return;
  }

  let depthMm;
  try {
    depthMm = await askFissureDepthMm();
  } catch {
    return;
  }

  const latest = getState();
  if (latest.image !== state.image || latest.analysis !== state.analysis) return;
  if (latest.analysis.network) {
    const next = withDepths(latest.analysis,[...latest.analysis.fissureDepthRecords,
      {fid:bestFid,seg_idx:bestSegIdx,depth_mm:depthMm,click_pt:[imgX,imgY]}]);
    setState({analysis:next});
    if (next.fissureDepthRecords.length===latest.analysis.fissureDepthRecords.length) {
      notify.warn(t('v53.badWidth'));
      return;
    }
    const reading = next.fissureDepthRecords[next.fissureDepthRecords.length-1];
    const msg = () => t('v53.reading',{id:reading.id,fid:bestFid,depth:depthMm.toFixed(2),
      width:(10*reading.local_width_cm).toFixed(2),covered:next.measuredLength.toFixed(2)});
    setCanvasStatus(msg);
    notify.success(msg(),3000);
    return;
  }
  const pxcm = latest.pxPerCm ? latest.pxPerCm : 100.0;
  const halfLenPx = 1.0 * pxcm;
  const targetSeg = latest.analysis.fissureBottomPts?.[bestFid]?.[bestSegIdx];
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

  const msg = () => t('toast.depthRecorded', {
    fid: bestFid,
    depthMm: depthMm.toFixed(2),
    lenCm: actualLenCm.toFixed(2),
    total: nextRecords.length,
  });
  setCanvasStatus(msg);
  notify.success(msg(), 2500);
}

async function _handleCanvasRightClick(imgX, imgY, clientX, clientY) {
  const state = getState();
  if (!state.image || state.busy) return;
  if (state.mode === 'PATTERN') {
    if (['redraw', 'outline'].includes(state.patternEdit.tool)) editAction('finish');
    return;
  }

  if (state.mode === 'DRAW_POLYLINE') {
    const tempPoly = state.rectification.tempPolyline || [];
    if (tempPoly.length < 2) {
      notify.warn(t('error.needTwoPolylinePts'));
      return;
    }
    if (state.opencvStatus !== 'ready') {
      notify.warn(t('error.opencvNotReady'));
      return;
    }

    const imageData = state.imageData || extractImageData(state.image);
    if (!state.imageData) setState({ imageData });

    setState({ busy: true, progress: { stage: 'graduations', percent: 50, messageKey: 'status.detectingGraduations' } });
    setStatusIndicator('working', t('status.detectingGraduations'));

    try {
      const { points } = await detectGraduationsInWorker(
        imageData,
        tempPoly,
        state.rectification.sensitivity ?? 70,
      );
      if (getState().image !== state.image) return;
      clearTransientPreviews();
      const currentLine = {
        polyline: tempPoly.map((pt) => [pt[0], pt[1]]),
        points,
        cmCoords: [],
      };
      setState({
        busy: false,
        mode: null,
        rectification: {
          currentLine,
          tempPolyline: [],
          calibRef1Idx: null,
          calibRef2Idx: null,
        },
      });
      setStatusIndicator('ok', t('status.loaded'));
      const msg = () => t('toast.graduationsDetected', { count: points.length });
      setCanvasStatus(msg);
      notify.success(msg(), 3000);
    } catch (err) {
      if (getState().image !== state.image) return;
      console.error('[BarkAnalyzer] Graduation detection error:', err);
      setState({ busy: false });
      setStatusIndicator('error', t('status.error'));
      notify.error(t('error.graduations'));
    }
    return;
  }

  if (state.mode === 'EDIT_POINTS') {
    const curLine = state.rectification.currentLine;
    if (!curLine?.points?.length) return;
    const pts = curLine.points;
    let minIdx = 0;
    let minDist = Infinity;
    for (let i = 0; i < pts.length; i++) {
      const d = Math.hypot(pts[i][0] - imgX, pts[i][1] - imgY);
      if (d < minDist) {
        minDist = d;
        minIdx = i;
      }
    }
    const radius = removeGraduationActive() ? 30 : 25;
    if (minDist * state.view.scale < radius) {
      const updatedPts = pts.filter((_, i) => i !== minIdx);
      setState({
        rectification: {
          currentLine: { ...curLine, points: updatedPts },
        },
      });
    }
    return;
  }

  if (!state.overlays.fissureBottoms) return;
  const records = state.analysis?.fissureDepthRecords;
  if (!records || records.length === 0) return;

  const id = nearestDepth(records, [imgX,imgY], state.view.scale, 25);
  const bestRec = records.find(record => record.id === id);
  if (!bestRec) return;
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
  const bounds = menu.getBoundingClientRect();
  menu.style.left = Math.max(6, Math.min(clientX, window.innerWidth-bounds.width-6))+'px';
  menu.style.top = Math.max(6, Math.min(clientY, window.innerHeight-bounds.height-6))+'px';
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

  if (state.analysis.network) {
    setState({analysis:withDepths(state.analysis,nextRecords),hoverDepthId:null,hoverVx:null});
  } else _applyDepthUpdate(nextRecords, nextDepths, true);

  const msg = () => t('toast.depthRemoved', {
    id: recId,
    remaining: nextRecords.length,
  });
  setCanvasStatus(msg);
  notify.info(msg(), 2000);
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
  if (clearHover) {
    patch.hoverDepthId = null;
    patch.hoverVx = null;
  }
  setState(patch);
}

async function _handleOpenMetadata() {
  try {
    const {image, metadata} = getState();
    const updated = await openMetadataDialog(metadata);
    if (getState().image !== image) return;
    const {snapshot} = getState().analysis;
    const analysis = {verifyAspect:false};
    if (snapshot) analysis.snapshot = {...snapshot,metadata:{...updated}};
    setState({ metadata: updated, analysis });
    notify.success(t('toast.metadataSaved'), 2000);
  } catch {
    // User cancelled
  }
}

// ── Phase 4: Perspective Rectification, Cropping & Box Zoom ──────────────────

async function _applyTransformedWorkingImage(newImageData, extraState = {}) {
  const prevState = getState();
  const prevUrl = prevState.imageObjectUrl;

  setState({busy:true, mode:null, progress:{stage:'transform',percent:0,messageKey:'status.loading'}});
  let converted;
  try {
    converted = await imageDataToHtmlImage(newImageData);
  } catch (error) {
    if (getState().image !== prevState.image) return false;
    setState({busy:false});
    throw error;
  }
  const {element, objectUrl} = converted;
  if (getState().image !== prevState.image) {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    return false;
  }
  if (prevUrl) URL.revokeObjectURL(prevUrl);

  clearOverlayCache();
  clearTransientPreviews();

  setState({
    busy:false,
    image: element,
    imageObjectUrl: objectUrl,
    imageData: newImageData,
    pattern: null,
    imageInfo: prevState.imageInfo
      ? { ...prevState.imageInfo, width: newImageData.width, height: newImageData.height }
      : { filename: 'transformed.png', width: newImageData.width, height: newImageData.height, format: 'PNG', filesize: 0 },
    inspectedPatch: null,
    hoverDepthId: null,
    hoverVx: null,
    mode: null,
    analysis: getInitialAnalysisState(),
    ...extraState,
  });

  setImage(element);
  return true;
}

function _handleStartPolyline() {
  const state = getState();
  if (!state.image || state.busy || state.rectification.locked) return;
  if (state.mode === 'DRAW_POLYLINE') return _handleCanvasRightClick();

  clearTransientPreviews();
  const scaleTarget = state.rectification.lines.length === 0 ? 'rect.top' : 'rect.bottom';

  setState({
    mode: 'DRAW_POLYLINE',
    rectification: {
      currentLine: null,
      calibRef1Idx: null,
      calibRef2Idx: null,
    },
  });
  setCanvasStatus(() => instruction('canvas.drawPolylinePrompt', { target: t(scaleTarget) }));
}

function _handleToggleEditPoints() {
  const state = getState();
  if (!state.image || state.busy || !state.rectification.currentLine) return;

  if (state.mode === 'EDIT_POINTS') {
    clearTransientPreviews();
    setState({ mode: null });
    setCanvasStatus(() => t('canvas.editPointsDone'));
  } else {
    clearTransientPreviews();
    setState({ mode: 'EDIT_POINTS' });
    setCanvasStatus(() => instruction('canvas.editPointsPrompt'));
  }
}

function _handleStartCalibration() {
  const state = getState();
  if (!state.image || state.busy) return;
  const pts = state.rectification.currentLine?.points || [];
  if (pts.length < 2) {
    notify.warn(t('error.needTwoGraduations'));
    return;
  }

  clearTransientPreviews();
  setState({
    mode: 'CALIB_P1',
    rectification: { calibRef1Idx: null, calibRef2Idx: null },
  });
  setCanvasStatus(() => instruction('canvas.calibP1Prompt'));
}

async function _executeCalibration(idx1, idx2) {
  const state = getState();
  const curLine = state.rectification.currentLine;
  if (!curLine || !curLine.points || curLine.points.length < 2) return;

  const numIntervals = Math.abs(idx2 - idx1);
  if (numIntervals <= 0) return;

  let distCm;
  try {
    distCm = await askCalibrationDistanceCm(numIntervals);
  } catch {
    setState({
      mode: null,
      rectification: { calibRef1Idx: null, calibRef2Idx: null },
    });
    return;
  }

  const latest = getState();
  const latestLine = latest.rectification.currentLine;
  if (latestLine !== curLine || latest.image !== state.image) return;

  const cmCoords = computeCalibratedCmCoords(latestLine.points.length, idx1, idx2, distCm);
  const calibratedLine = {
    polyline: latestLine.polyline,
    points: latestLine.points,
    cmCoords,
  };
  const nextLines = [...latest.rectification.lines, calibratedLine];

  clearTransientPreviews();
  setState({
    mode: null,
    rectification: {
      lines: nextLines,
      currentLine: null,
      calibRef1Idx: null,
      calibRef2Idx: null,
    },
  });

  if (nextLines.length >= 2) {
    setCanvasStatus(() => t('toast.bothScalesCalibrated'));
    notify.success(t('toast.bothScalesCalibrated'), 3000);
  } else {
    setCanvasStatus(() => t('toast.upperScaleCalibrated'));
    notify.info(t('toast.upperScaleCalibrated'), 3000);
  }
}

function _handleClearActiveScale() {
  const state = getState();
  if (!state.image || state.busy) return;
  clearTransientPreviews();
  const {lines,currentLine,tempPolyline} = state.rectification;
  setState({
    mode: null,
    rectification: {
      lines: state.mode === 'DRAW_POLYLINE' || currentLine || tempPolyline.length ? lines : lines.slice(0,-1),
      currentLine: null,
      tempPolyline: [],
      calibRef1Idx: null,
      calibRef2Idx: null,
    },
  });
  setCanvasStatus(() => t('toast.scaleCleared'));
}

async function _handleExecuteRectification() {
  const state = getState();
  if (!state.image || state.busy) return;
  const { lines, currentLine, tempPolyline, locked } = state.rectification;
  if (locked || !lines.length || currentLine || tempPolyline.length || state.mode === 'DRAW_POLYLINE') return;

  if (state.opencvStatus !== 'ready') {
    notify.warn(t('error.opencvNotReady'));
    return;
  }

  const [lineA,lineB] = lines;
  let side = null;
  if (lineB) {
    if (lines.some(line => (line.points?.length ?? 0) < 2)) {
      notify.error(t('error.rectNeedTwoScales'));
      return;
    }
    const cmA = lineA.cmCoords || [];
    const cmB = lineB.cmCoords || [];
    const maxCm = Math.min(cmA[cmA.length - 1], cmB[cmB.length - 1]);
    const minCm = Math.max(cmA[0], cmB[0]);
    if (!(maxCm - minCm > 0)) {
      notify.error(t('error.rectInvalidRange'));
      return;
    }
  } else {
    try {
      const {sides} = singleScaleOptions(lineA,state.image.naturalWidth,state.image.naturalHeight);
      side = await askSingleScaleSide(sides);
    } catch {
      notify.error(t('rect.singleError'));
      return;
    }
    const latest = getState();
    if (!side || latest.image !== state.image || latest.busy ||
        latest.rectification.lines !== lines || latest.rectification.currentLine) return;
  }

  if (!confirmTransform(state)) return;
  const srcImageData = state.imageData || extractImageData(state.image);
  setState({ busy: true, progress: { stage: 'rectify', percent: 50, messageKey: 'status.rectifying' } });
  setStatusIndicator('working', t('status.rectifying'));
  setCanvasStatus(() => t('status.rectifying'));

  try {
    const res = await rectifyImageInWorker(srcImageData, lineA, lineB, side);
    if (state.image !== getState().image) return;
    const newImageData = new ImageData(new Uint8ClampedArray(res.rgbaBuffer), res.width, res.height);

    if (!await _applyTransformedWorkingImage(newImageData, {
      busy: false,
      pxPerCm: res.pxPerCm,
      rectification: {
        lines: [],
        currentLine: null,
        tempPolyline: [],
        calibRef1Idx: null,
        calibRef2Idx: null,
        singleScale: side,
        locked: true,
      },
      crop: {
        undoImageData: null, undo:null,
      },
    })) return;

    setStatusIndicator('ok', t('status.loaded'));
    const msg = () => t('toast.rectified', {
      w: res.width,
      h: res.height,
      scale: res.pxPerCm.toFixed(2),
    });
    setCanvasStatus(msg);
    notify.success(msg(), 3500);
  } catch (err) {
    if (state.image !== getState().image) return;
    console.error('[BarkAnalyzer] Rectification error:', err);
    setState({ busy: false });
    setStatusIndicator('error', t('status.error'));
    notify.error(t(side ? 'rect.singleError' : 'error.rect'));
  }
}

function confirmTransform(state) {
  return !(state.pattern || canExport(state.analysis) || hasDepths(state.analysis)) || confirm(t('crop.reset'));
}

async function applyCrop(state, src, cropped) {
  if (src.width === cropped.width && src.height === cropped.height) {
    setState({mode:null});
    return false;
  }
  const {analysis, rectification, pxPerCm, params, fissureTone} = state;
  if (!confirmTransform(state)) {
    setState({mode:null});
    return false;
  }
  return _applyTransformedWorkingImage(new ImageData(cropped.data, cropped.width, cropped.height), {
    crop: {undoImageData:src, undo:{analysis, rectification, pxPerCm, params, fissureTone,
      pattern:state.pattern, patternLayers:state.patternLayers, analysisView:state.analysisView,
      overlays:state.overlays, samplePlan:state.samplePlan}},
    rectification: {lines:[], currentLine:null, tempPolyline:[], calibRef1Idx:null, calibRef2Idx:null},
  });
}

function _handleEnableInteractiveCrop() {
  const state = getState();
  if (!state.image || state.busy) return;
  clearTransientPreviews();
  setState({ mode: 'CROP_START' });
  setCanvasStatus(() => instruction('canvas.cropPrompt'));
}

async function _handleInteractiveCropComplete(startPt, endPt) {
  const state = getState();
  if (!state.image || state.busy) return;

  const src = state.imageData || extractImageData(state.image);
  const rect = computeInteractiveCropRect(startPt, endPt, src.width, src.height);
  if (!rect.valid) {
    setState({ mode: null });
    render();
    notify.warn(t('error.cropTooSmall'), 2500);
    return;
  }

  const cropped = cropRgbaBuffer(src.data, src.width, src.height, rect.xMin, rect.yMin, rect.xMax, rect.yMax);
  try {
    if (!await applyCrop(state, src, cropped)) return;
    const msg = () => t('toast.croppedInteractive', { w: cropped.width, h: cropped.height });
    setCanvasStatus(msg);
    notify.success(msg(), 2500);
  } catch (err) {
    console.error('[BarkAnalyzer] Interactive crop error:', err);
    setState({ mode: null });
    notify.error(t('error.crop'));
  }
}

async function _handleCropMargins(topRaw, botRaw) {
  const state = getState();
  if (!state.image || state.busy) return;

  const src = state.imageData || extractImageData(state.image);
  const topMm = parseFloat(topRaw);
  const botMm = parseFloat(botRaw);
  const res = computeMarginCropRows(topMm, botMm, state.pxPerCm, src.height);

  if (!res.valid) {
    if (res.reason === 'no-scale') notify.error(t('error.cropNeedScale'));
    else if (res.reason === 'invalid-number') notify.error(t('error.cropInvalidMargins'));
    else if (res.reason === 'exceeds-height') notify.error(t('error.cropExceedsHeight'));
    return;
  }

  if (!res.topPx && !res.botPx) return;
  const cropped = cropRgbaBuffer(src.data, src.width, src.height, 0, res.topPx, src.width, src.height - res.botPx);
  try {
    if (!await applyCrop(state, src, cropped)) return;
    const msg = () => t('toast.croppedMargins', { w: cropped.width, h: cropped.height });
    setCanvasStatus(msg);
    notify.success(msg(), 2500);
  } catch (err) {
    console.error('[BarkAnalyzer] Margin crop error:', err);
    notify.error(t('error.crop'));
  }
}

async function _handleUndoCrop() {
  const state = getState();
  const undoData = state.crop?.undoImageData;
  if (!state.image || !undoData || state.busy) return;

  try {
    if (!confirmTransform(state)) return;
    const undo = state.crop.undo;
    const analysis = {...undo.analysis};
    if (analysis.snapshot) analysis.snapshot = {...analysis.snapshot, metadata:{...state.metadata}};
    if (!await _applyTransformedWorkingImage(undoData, {
      ...undo, analysis, crop: { undoImageData: null, undo:null },
    })) return;
    const msg = () => t('toast.cropUndone', { w: undoData.width, h: undoData.height });
    setCanvasStatus(msg);
    notify.info(msg(), 2500);
  } catch (err) {
    console.error('[BarkAnalyzer] Undo crop error:', err);
    notify.error(t('error.crop'));
  }
}

function _handleToggleBoxZoom() {
  const state = getState();
  if (!state.image) return;
  const next = !state.view.zoomBoxActive;
  clearTransientPreviews();
  setState({ mode:null, view: { zoomBoxActive: next } });
  setCanvasStatus(() => next ? instruction('canvas.zoomBoxPrompt') : t('canvas.zoomBoxDisabled'));
}

// ── Session ────────────────────────────────────────────────

function _handleLoadSession() {
  const sessInput = document.getElementById('file-input-session');
  if (!sessInput) return;
  // Mobile file pickers can grey out unknown extensions such as .bark.
  sessInput.accept = matchMedia('(pointer: coarse)').matches ? '' : '.bark';
  sessInput.value = '';
  sessInput.click();
}

async function _handleLoadSessionFile(file) {
  if (!leaveBatch()) return;
  setStatusIndicator('working', t('status.loading'));
  setCanvasStatus(() => t('status.loading'));

  const request = ++imageRequest;
  try {
    const restored = await loadBarkSession(file);
    if (request !== imageRequest) {
      if (restored.imageObjectUrl) URL.revokeObjectURL(restored.imageObjectUrl);
      return;
    }
    const prevUrl = getState().imageObjectUrl;
    if (prevUrl) URL.revokeObjectURL(prevUrl);

    clearOverlayCache();
    clearTransientPreviews();


    setState({
      busy:false,
      image: restored.image,
      imageInfo: restored.imageInfo,
      imageObjectUrl: restored.imageObjectUrl,
      imageData: restored.imageData,
      pxPerCm: restored.pxPerCm,
      fissureTone: restored.fissureTone,
      params: restored.params,
      overlays: restored.overlays,
      metadata: restored.metadata,
      analysis: restored.analysis,
      pattern: restored.pattern,
      patternLayers: restored.patternLayers,
      analysisView: restored.analysisView,
      inspectedPatch: null,
      hoverDepthId: null,
      hoverVx: null,
      mode: restored.rectification?.tempPolyline?.length ? 'DRAW_POLYLINE' : null,
      view: { zoomBoxActive: false },
      crop: { undoImageData: null, undo:null, topMarginMm:0, botMarginMm:0 },
      rectification: {
        lines: [],
        currentLine: null,
        tempPolyline: [],
        calibRef1Idx: null,
        calibRef2Idx: null,
        locked: !!restored.pxPerCm, sensitivity:70, singleScale:null,
        ...restored.rectification,
      },
    });

    for (const id of ['input-crop-top','input-crop-bottom']) document.getElementById(id).value = '0.0';
    if (restored.pattern || restored.analysis.fissureMask) {
      setPanelExpanded('analysis', restored.analysisView === 'fissure');
      setPanelExpanded('pattern', restored.analysisView === 'pattern');
    }
    const scale = restored.rectification;
    if (scale?.tempPolyline.length || scale?.currentLine || scale?.lines.length) {
      setPanelExpanded('rectification', true);
    }
    setImage(restored.image);
    _showCanvas();
    render();

    _setRightPanelButtonState('btn-export-session', true);
    _setRightPanelButtonState('btn-export-canvas', true);


    setStatusIndicator('ok', t('status.loaded'));
    const scaleInfo = restored.pxPerCm ? ` | ${restored.pxPerCm.toFixed(2)} px/cm` : '';
    setCanvasStatus(() => `${t('toast.sessionLoaded')} (${restored.imageInfo.width}×${restored.imageInfo.height} px${scaleInfo})`);
    notify.success(t('toast.sessionLoaded'), 3000);
  } catch (err) {
    if (request !== imageRequest) return;
    console.error('[BarkAnalyzer] Session load error:', err);
    setStatusIndicator('error', t('status.error'));
    setCanvasStatus(err?.message || t('error.loadFailed'));
    notify.error(err?.message || t('error.loadFailed'), 5000);
  }
}

async function _handleSaveSession() {
  const state = getState();
  if (!state.image) {
    notify.warn(t('error.noImage'));
    return;
  }
  try {
    const imageData = state.imageData || extractImageData(state.image);
    if (!state.imageData) setState({ imageData });
    const filename = await saveBarkSession({ ...getState(), imageData });
    setCanvasStatus(() => `${t('toast.sessionSaved')} (${filename})`);
    notify.success(`${t('toast.sessionSaved')} (${filename})`, 3000);
  } catch (err) {
    console.error('[BarkAnalyzer] Session save error:', err);
    notify.error(t('error.save'), 5000);
  }
}

// ── Export ─────────────────────────────────────────────────

async function _handleExportCsv() {
  const state = getState();
  if (!canExportCsv(state)) {
    notify.warn(t('error.noAnalysis'));
    return;
  }
  try {
    const filename = await exportCsv(state);
    setCanvasStatus(() => `${t('toast.csvExported')} (${filename})`);
    notify.success(`${t('toast.csvExported')} (${filename})`, 3000);
  } catch (err) {
    console.error('[BarkAnalyzer] CSV export error:', err);
    notify.error(t('error.csv'), 5000);
  }
}

function _handleExportCanvas() {
  if (!getState().image) {
    notify.warn(t('error.noImage'));
    return;
  }
  _exportCanvasAsPng();
}

function _handleMergeCsv() {
  const csvMergeInput = document.getElementById('file-input-csv-merge');
  if (!csvMergeInput) return;
  csvMergeInput.value = '';
  csvMergeInput.click();
}

async function _handleMergeCsvFiles(fileList) {
  try {
    const res = await mergeCsvFiles(fileList);
    if (res.headerMismatchFiles.length > 0) {
      notify.warn(
        t('toast.csvMergedMismatch', {
          files: res.fileCount,
          rows: res.rowCount,
          mismatched: res.headerMismatchFiles.join(', '),
        }),
        5000,
      );
    } else {
      notify.success(t('toast.csvMerged', { files: res.fileCount, rows: res.rowCount }), 3500);
    }
    setCanvasStatus(() => t('toast.csvMerged', { files: res.fileCount, rows: res.rowCount }));
  } catch (err) {
    console.error('[BarkAnalyzer] CSV merge error:', err);
    notify.error(t('error.merge'), 5000);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Canvas PNG export
// ─────────────────────────────────────────────────────────────────────────────

async function _exportCanvasAsPng() {
  const canvas = document.getElementById('main-canvas');
  if (!canvas) return;

  try {
    // Composite over #111820 background matching Python export_canvas_image
    const out = document.createElement('canvas');
    out.width = canvas.width;
    out.height = canvas.height;
    const ctx = out.getContext('2d', {willReadFrequently:true});
    if (!ctx) throw new Error('Failed to create 2D context for PNG export.');
    ctx.fillStyle = '#111820';
    ctx.fillRect(0, 0, out.width, out.height);
    try { render(true); ctx.drawImage(canvas, 0, 0); } finally { render(); }

    const {imageInfo} = getState();
    const basename = (imageInfo?.filename || 'bark_analysis').replace(/\.[^.]+$/, '');
    const blob = await encodeCanvasPng(out);
    downloadBlob(blob, `${basename}_canvas.png`);
    notify.success(t('toast.canvasExported'));
  } catch (err) {
    console.error('[BarkAnalyzer] Canvas export error:', err);
    notify.error(t('error.png') + ' ' + err.message);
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

function _setRightPanelButtonState(id, enabled) {
  const el = document.getElementById(id);
  if (el) el.disabled = !enabled;
}
