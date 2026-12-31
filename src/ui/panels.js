import { restricted } from '../pattern/area.js';
import { viewingPatterns } from '../pattern/view.js';
import {formatStats53} from './stats53.js';
import { updateGuide } from './guide.js';
import { getState, setState, subscribe } from '../state/AppState.js';
import { t, onLanguageChange }          from '../i18n/index.js';

/** @type {{ onRunAnalysis?: () => void, onSetScale?: () => void, onRetryOpenCV?: () => void }} */
let _callbacks = {};

// ─────────────────────────────────────────────────────────────────────────────
// Initialisation
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Initialise all panel behaviours.
 *
 * @param {{ onRunAnalysis?: () => void, onSetScale?: () => void, onRetryOpenCV?: () => void }} [callbacks]
 */
export function initPanels(callbacks = {}) {
  _callbacks = callbacks;
  _initCollapsibles();
  _initOverlayToggles();
  _initRectificationControls();
  _initCroppingControls();
  _initAnalysisControls();
  _subscribeToState();
  onLanguageChange(() => {
    _syncFromState(getState());
  });
}

function _initCollapsibles() {
  document.querySelectorAll('.collapsible-section').forEach((section) => {
    const header = section.querySelector('.section-header');
    const body   = section.querySelector('.section-body');
    const arrow  = header?.querySelector('.section-arrow');
    if (!header || !body) return;

    header.addEventListener('click', () => {
      const isExpanded = header.getAttribute('aria-expanded') === 'true';
      if (section.dataset.section === 'pattern' && isExpanded && getState().mode === 'PATTERN') {
        document.getElementById('pattern-done')?.click();
        if (getState().mode === 'PATTERN') return;
      }
      if (!isExpanded && !getState().batch && ['pattern', 'analysis'].includes(section.dataset.section)) {
        const other = section.dataset.section === 'pattern' ? 'analysis' : 'pattern';
        const open = document.querySelector('[data-section="' + other + '"] .section-header[aria-expanded=true]');
        open?.click();
        if (open?.getAttribute('aria-expanded') === 'true') return;
      }
      _setExpanded(header, body, arrow, !isExpanded);
      if (!isExpanded && ['pattern', 'analysis'].includes(section.dataset.section)) {
        const analysisView = section.dataset.section === 'pattern' ? 'pattern' : 'fissure';
        const { mode } = getState();
        setState({ analysisView, ...(['INSPECT', 'ADD_DEPTH'].includes(mode) ? { mode: null } : {}) });
      }
    });
  });
}

// Selecting a batch mode must reveal its controls even if a mobile
// browser still has the file picker or the native select open. Apply
// the panel state directly, without simulating a click on a hidden header.
export function setPanelExpanded(name, expanded) {
  const panel = document.querySelector('[data-section="' + name + '"]');
  const header = panel.querySelector('.section-header');
  _setExpanded(header, panel.querySelector('.section-body'), header.querySelector('.section-arrow'), expanded);
}

function _setExpanded(header, body, arrow, expand) {
  header.setAttribute('aria-expanded', String(expand));
  body.style.display = expand ? '' : 'none';
  if (arrow) arrow.textContent = expand ? '▼' : '►';
}

// ─────────────────────────────────────────────────────────────────────────────
// Overlay toggles & mask layer selector
// ─────────────────────────────────────────────────────────────────────────────

const overlayControls = {
  'toggle-fissures': 'fissures',
  'toggle-ridge': 'ridge',
  'toggle-side': 'side',
  'toggle-vx': 'vxSegments',
  'toggle-fissure-bottoms': 'fissureBottoms',
  'toggle-ridge-tops': 'ridgeTops',
};

// Availability, label and action must agree even after switching analyses.
// V / X annotations have their own independent visibility switch.
function overlayAction(state) {
  const field = viewingPatterns(state) ? 'patternLayers' : 'overlays';
  const layers = state[field];
  const keys = field === 'patternLayers' ? Object.keys(layers)
    : Object.entries(overlayControls)
        .filter(([id,key]) => key !== 'vxSegments' && !document.getElementById(id).parentElement.hidden)
        .map(([,key]) => key);
  return {field, keys, show: !keys.some(key => layers[key])};
}

function _initOverlayToggles() {
  for (const [id, key] of Object.entries(overlayControls)) {
    const el = document.getElementById(id);
    if (!el) continue;
    el.addEventListener('change', () => {
      setState({ overlays: { [key]: el.checked } });
    });
  }

  for (const analysisView of ['pattern', 'fissure']) {
    document.getElementById('view-' + analysisView).onclick = () => {
      if (getState().mode === 'PATTERN') return;
      setState({ analysisView, mode: null });
    };
  }
  document.getElementById('btn-toggle-all-overlays').onclick = () => {
    const state = getState();
    const {field, keys, show} = overlayAction(state);
    setState({ [field]: Object.fromEntries(keys.map(key => [key, show])) });
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Rectification & Cropping controls
// ─────────────────────────────────────────────────────────────────────────────

function _initRectificationControls() {
  document.getElementById('btn-rect-draw-line')
    ?.addEventListener('click', () => _callbacks.onStartPolyline?.());

  document.getElementById('slider-graduation-sensitivity')
    ?.addEventListener('input', (e) => {
      const val = parseInt(e.target.value, 10);
      setState({ rectification: { sensitivity: Number.isFinite(val) ? val : 70 } });
    });

  document.getElementById('btn-rect-edit-points')
    ?.addEventListener('click', () => _callbacks.onToggleEditPoints?.());

  document.getElementById('btn-rect-calibrate')
    ?.addEventListener('click', () => _callbacks.onStartCalibration?.());

  document.getElementById('btn-rect-clear-scale')
    ?.addEventListener('click', () => _callbacks.onClearActiveScale?.());

  document.getElementById('btn-rect-execute')
    ?.addEventListener('click', () => _callbacks.onExecuteRectification?.());
}

function _initCroppingControls() {
  document.getElementById('btn-crop-interactive')
    ?.addEventListener('click', () => _callbacks.onEnableInteractiveCrop?.());

  document.getElementById('input-crop-top')
    ?.addEventListener('input', (e) => {
      const val = parseFloat(e.target.value);
      setState({ crop: { topMarginMm: Number.isFinite(val) ? val : 0.0 } });
    });

  document.getElementById('input-crop-bottom')
    ?.addEventListener('input', (e) => {
      const val = parseFloat(e.target.value);
      setState({ crop: { botMarginMm: Number.isFinite(val) ? val : 0.0 } });
    });

  document.getElementById('btn-crop-margins')
    ?.addEventListener('click', () => {
      const topRaw = document.getElementById('input-crop-top')?.value ?? '0';
      const botRaw = document.getElementById('input-crop-bottom')?.value ?? '0';
      _callbacks.onCropMargins?.(topRaw, botRaw);
    });

  document.getElementById('btn-crop-undo')
    ?.addEventListener('click', () => _callbacks.onUndoCrop?.());
}

// ─────────────────────────────────────────────────────────────────────────────
// Analysis parameter controls
// ─────────────────────────────────────────────────────────────────────────────

function _initAnalysisControls() {
  document.getElementById('select-fissure-tone')
    ?.addEventListener('change', (e) => {
      setState({ fissureTone: e.target.value });
    });

  document.getElementById('slider-kernel')
    ?.addEventListener('input', (e) => {
      const val = parseFloat(e.target.value);
      setState({ params: { kernelCm: val } });
    });

  document.getElementById('slider-min-area')
    ?.addEventListener('input', (e) => {
      const val = parseFloat(e.target.value);
      setState({ params: { minAreaCm2: val } });
    });

  document.getElementById('slider-min-line')
    ?.addEventListener('input', (e) => {
      const val = parseFloat(e.target.value);
      setState({ params: { minLineLengthCm: val } });
    });

  document.getElementById('check-refine-channels')?.addEventListener('change', e =>
    setState({ params: { refineChannels: e.target.checked } }));

  document.getElementById('check-analyze-sides')
    ?.addEventListener('change', (e) => {
      setState({ params: { analyzeSides: e.target.checked } });
    });

  document.getElementById('btn-run-analysis')
    ?.addEventListener('click', () => _callbacks.onRunAnalysis?.());

  document.getElementById('btn-add-depth')
    ?.addEventListener('click', () => _callbacks.onAddDepth?.());

  document.getElementById('btn-metadata')
    ?.addEventListener('click', () => _callbacks.onOpenMetadata?.());


  document.getElementById('btn-set-scale')
    ?.addEventListener('click', () => _callbacks.onSetScale?.());

  document.getElementById('btn-retry-opencv')
    ?.addEventListener('click', () => _callbacks.onRetryOpenCV?.());

}
let previousStats;
export function updateStatsPanel(statsText, structured = false, ridgeFirst = false) {
  const empty   = document.getElementById('stats-empty');
  const content = document.getElementById('stats-content');
  if (!empty || !content) return;

  // Keep the reading order consistent with the displayed survey, including on session restore.
  const first = ridgeFirst ? document.getElementById('pattern-stats') : content;
  if (first?.previousElementSibling) content.parentElement.prepend(first);

  if (!statsText) {
    empty.classList.remove('hidden');
    content.classList.add('hidden');
    content.textContent = '';
  } else {
    empty.classList.add('hidden');
    content.classList.remove('hidden');
    if (previousStats !== statsText) {
      // Only the escaped markup from formatStats53 is interpreted as HTML.
      if (structured) content.innerHTML = statsText;
      else content.textContent = statsText;
    }
  }
  previousStats = statsText;
}

function _formatStatsText(state) {
  const { analysis, imageInfo, pxPerCm, fissureTone, metadata } = state;
  if (analysis?.status) return formatStats53(analysis);
  if (!analysis || !analysis.summary) return null;

  const s = analysis.summary;
  const fname = imageInfo?.filename ?? 'N/A';
  const pxcmVal = pxPerCm ? pxPerCm.toFixed(2) : '1.00';

  const depthVals = Object.values(analysis.fissureDepths || {});
  const measuredDepthCount = depthVals.length;
  const meanDepthCm = measuredDepthCount > 0
    ? depthVals.reduce((acc, v) => acc + v, 0) / measuredDepthCount
    : 0.0;
  const depthStr = measuredDepthCount > 0 ? `${meanDepthCm.toFixed(3)} cm` : 'N/A';

  const lines = [
    t('stats.fileInfoHeader'),
    `${t('stats.fileLabel')}: ${fname}`,
    `${t('stats.scaleLabel')}: ${pxcmVal} px/cm`,
  ];

  const meta = metadata || {};
  if (meta.id) lines.push(`${t('stats.metaIdLabel')}: ${meta.id}`);
  if (meta.species) lines.push(`${t('stats.metaSpeciesLabel')}: ${meta.species}`);
  if (meta.circumference_cm) lines.push(`${t('stats.metaCircLabel')}: ${meta.circumference_cm} cm`);
  if (meta.dbh_cm) lines.push(`${t('stats.metaDbhLabel')}: ${meta.dbh_cm} cm`);
  if (meta.bark_thickness_mm) {
    lines.push(`${t('stats.metaBarkLabel')}: ${meta.bark_thickness_mm} mm`);
    if (measuredDepthCount > 0) {
      const barkVal = Number(meta.bark_thickness_mm);
      if (Number.isFinite(barkVal)) {
        const innerMm = barkVal - (meanDepthCm * 10.0);
        lines.push(`${t('stats.metaInnerBarkLabel')}: ${innerMm.toFixed(2)} mm`);
      }
    }
  }
  if (meta.orientation) lines.push(`${t('stats.metaOrientLabel')}: ${meta.orientation}`);
  if (meta.comment) lines.push(`${t('stats.metaCommentLabel')}: ${meta.comment}`);

  lines.push(
    '',
    t('stats.imageHeader'),
    `${t('stats.imageAreaLabel')}: ${s.imgAreaCm2.toFixed(2)} cm²`,
    '',
    t('stats.fissuresHeader'),
    `${t('stats.toneLabel')}: ${_translateTone(fissureTone || analysis.paramsUsed?.fissureTone)}`,
    `${t('stats.countLabel')}: ${s.totalFissures}`,
  );

  if (s.imgAreaM2 > 0) {
    lines.push(`${t('stats.countM2Label')}: ${s.fissureCountPerM2.toFixed(1)}`);
  }

  const vFis = s.vIndexFissure ?? analysis.vIndexFissure ?? s.vIndex ?? 0;
  const xFis = s.xIndexFissure ?? analysis.xIndexFissure ?? 0;
  lines.push(
    `${t('stats.totalAreaLabel')}: ${s.totalFissureAreaCm2.toFixed(2)} cm²`,
    `${t('stats.meanLengthLabel')}: ${s.meanFissureLengthCm.toFixed(3)} cm`,
    `${t('stats.coverageLabel')}: ${s.fissureCoveragePct.toFixed(2)}%`,
    `${t('stats.meanWidthLabel')}: ${s.meanFissureWidthCm.toFixed(3)} cm`,
    `${t('stats.vertRatioLabel')}: ${s.verticalOrientationRatioPct.toFixed(1)}%`,
    `${t('stats.vIndexLabel')}: ${vFis}`,
    `${t('stats.xIndexLabel')}: ${xFis}`,
  );

  if (s.imgAreaM2 > 0) {
    lines.push(`${t('stats.vIndexM2Label')}: ${(vFis / s.imgAreaM2).toFixed(2)}`);
    lines.push(`${t('stats.xIndexM2Label')}: ${(xFis / s.imgAreaM2).toFixed(2)}`);
  }

  const vRid = s.vIndexRidge ?? analysis.vIndexRidge ?? 0;
  const xRid = s.xIndexRidge ?? analysis.xIndexRidge ?? s.xIndex ?? analysis.xIndex ?? 0;
  lines.push(
    '',
    t('stats.ridgeHeader'),
    `${t('stats.ridgeAreaLabel')}: ${(s.ridgeAreaCm2 ?? 0).toFixed(2)} cm²`,
    `${t('stats.ridgeCoverageLabel')}: ${(s.ridgeCoveragePct ?? 0).toFixed(2)}%`,
    `${t('stats.vIndexLabel')}: ${vRid}`,
    `${t('stats.xIndexLabel')}: ${xRid}`,
  );
  if (s.imgAreaM2 > 0) {
    lines.push(`${t('stats.vIndexM2Label')}: ${(vRid / s.imgAreaM2).toFixed(2)}`);
    lines.push(`${t('stats.xIndexM2Label')}: ${(xRid / s.imgAreaM2).toFixed(2)}`);
  }

  const sideArea2d = s.sideAreaCm2 ?? 0;
  lines.push(
    '',
    t('stats.sideHeader'),
    `${t('stats.sideAreaLabel')}: ${sideArea2d.toFixed(2)} cm²`,
    `${t('stats.sideCoverageLabel')}: ${(s.sideCoveragePct ?? 0).toFixed(2)}%`,
    `${t('stats.depthsMeasuredLabel')}: ${measuredDepthCount}`,
    `${t('stats.meanDepthLabel')}: ${depthStr}`,
  );

  const est3d = analysis.estimatedSideArea3dCm2;
  if (est3d !== null && est3d !== undefined) {
    const ratio3dVs2d = sideArea2d > 0 ? est3d / sideArea2d : 1.0;
    lines.push(
      '',
      t('stats.recon3dHeader'),
      `${t('stats.est3dAreaLabel')}: ${est3d.toFixed(2)} cm²`,
      `${t('stats.ratio3d2dLabel')}: ${ratio3dVs2d.toFixed(4)}x  (${t('stats.ratio3d2dNote')})`,
    );
  }

  const ri = analysis.rugosityIndex;
  const ov = analysis.fissureOrientationVector;
  const dw = analysis.depthToWidthRatio;
  lines.push(
    '',
    t('stats.ecoHeader'),
    `${t('stats.riLabel')}: ${ri !== null && ri !== undefined ? ri : 'N/A'}`,
    `${t('stats.ovLabel')}: ${ov !== null && ov !== undefined ? `${ov}°` : 'N/A'}`,
    `${t('stats.dwLabel')}: ${dw !== null && dw !== undefined ? dw : 'N/A'}`,
  );

  if (analysis.timingMs != null) {
    lines.push('', `${t('stats.runtimeLabel')}: ${analysis.timingMs} ms`);
  }

  return lines.join('\n');
}

function _translateTone(tone) {
  if (tone === 'Dark') return t('params.toneDark');
  if (tone === 'Reddish-brown') return t('params.toneReddishBrown');
  if (tone === 'Mixed (Dark & Reddish-brown)') return t('params.toneMixed');
  if (tone === 'Light') return t('params.toneLight');
  return tone || '—';
}

function _subscribeToState() {
  // Dragging and hovering only change the viewport. Keep panel text and focus intact.
  let previous = getState();
  const canvasOnly = new Set(['view', 'hoverVx', 'hoverDepthId', 'inspectedPatch', 'featurePreview']);
  subscribe((state) => {
    const changed = state.view.zoomBoxActive !== previous.view.zoomBoxActive ||
      Object.keys(state).some(key => !canvasOnly.has(key) && state[key] !== previous[key]);
    previous = state;
    if (changed) _syncFromState(state);
  });
}

function _syncFromState(state) {
  const patterns = viewingPatterns(state);
  const a = state.analysis;
  const fissures = !!a.fissureMask;
  const empty = !state.pattern && !fissures;
  document.getElementById('overlay-empty').hidden = !empty;
  document.getElementById('btn-toggle-all-overlays').hidden = empty;
  document.getElementById('overlay-view').hidden = !(state.pattern && fissures) || state.mode === 'PATTERN';
  document.getElementById('view-fissure').setAttribute('aria-pressed', String(!patterns));
  document.getElementById('view-pattern').setAttribute('aria-pressed', String(patterns));
  document.getElementById('pattern-layers').hidden = !patterns;
  document.getElementById('fissure-layers').hidden = patterns || !fissures;
  const available = { fissures, ridge: a.ridgeMask, side: a.sideMask,
    fissureBottoms: a.fissureSkeleton, ridgeTops: a.ridgeSkeleton, vxSegments: a.vxRecords?.length };
  for (const [id, key] of Object.entries(overlayControls)) {
    const el = document.getElementById(id);
    if (el) {
      el.checked = state.overlays[key];
      el.parentElement.hidden = !available[key];
    }
  }

  if (!empty) _setText('btn-toggle-all-overlays', t(overlayAction(state).show ? 'btn.showAllOverlays' : 'btn.hideAllOverlays'));

  // Tone & sliders
  const toneSelect = document.getElementById('select-fissure-tone');
  if (toneSelect) toneSelect.value = state.fissureTone || '';

  const kernelSlider = document.getElementById('slider-kernel');
  const minAreaSlider = document.getElementById('slider-min-area');
  const minLineSlider = document.getElementById('slider-min-line');

  if (kernelSlider) kernelSlider.value = String(state.params.kernelCm);
  if (minAreaSlider) minAreaSlider.value = String(state.params.minAreaCm2);
  if (minLineSlider) minLineSlider.value = String(state.params.minLineLengthCm);

  const channelCheck = document.getElementById('check-refine-channels');
  if (channelCheck) channelCheck.checked = Boolean(state.params.refineChannels);
  const analyzeSidesCheck = document.getElementById('check-analyze-sides');
  if (analyzeSidesCheck) analyzeSidesCheck.checked = Boolean(state.params.analyzeSides);

  _setText('val-kernel', `${Number(state.params.kernelCm).toFixed(2)} cm`);
  _setText('val-min-area', `${Number(state.params.minAreaCm2).toFixed(2)} cm²`);
  _setText('val-min-line', `${Number(state.params.minLineLengthCm).toFixed(2)} cm`);

  updateGuide(state);
  const clear = document.getElementById('btn-clear-image');
  clear.classList.toggle('hidden', !state.image && !state.batch);
  clear.textContent = t(state.batch ? 'batch.close' : 'btn.clearImage');
  // Progress bar
  const progWrap = document.getElementById('analysis-progress-wrap');
  const progBar  = document.getElementById('analysis-progress-bar');
  const progText = document.getElementById('analysis-progress-text');
  if (progWrap && progBar && progText) {
    if (state.busy) {
      progWrap.classList.remove('hidden');
      const pct = Math.max(0, Math.min(100, state.progress?.percent ?? 0));
      progBar.style.width = `${pct}%`;
      const msg = state.progress?.messageKey ? t(state.progress.messageKey) : t('status.analyzing');
      progText.textContent = `${msg} (${pct}%)`;
    } else {
      progWrap.classList.add('hidden');
    }
  }

  // Buttons & hint
  const hasImage = Boolean(state.image);
  const hasScale = Boolean(state.pxPerCm && state.pxPerCm > 0);
  const hasTone  = Boolean(state.fissureTone);
  const cvReady  = state.opencvStatus === 'ready';
  const canRun   = hasImage && hasScale && hasTone && cvReady && !state.busy;

  const runBtn = document.getElementById('btn-run-analysis');
  const job = state.batch;
  const single = document.getElementById('single-actions');
  const actions = document.getElementById('batch-actions');
  const mode = document.getElementById('batch-mode');
  single.classList.toggle('hidden', !!job);
  actions.classList.toggle('hidden', !job);
  document.getElementById('batch-options').classList.toggle('hidden', !job);
  const target = job ? actions : single;
  if (runBtn.parentElement !== target) target.prepend(runBtn);
  mode.value = job?.mode ?? 'fissure';
  mode.disabled = job?.phase !== 'ready';
  document.querySelector('[data-section="analysis"]').classList.toggle('hidden', job?.mode === 'pattern');
  document.querySelector('[data-section="pattern"]').classList.toggle('hidden', job?.mode === 'fissure');
  document.getElementById('btn-batch-download').classList.toggle('hidden', !job?.canDownload);
  document.getElementById('btn-metadata').disabled = !!job;
  if (runBtn) {
    runBtn.textContent = job ? t('batch.' + job.phase, job) : t('btn.runAnalysis');
    runBtn.disabled = !job ? !canRun : job.phase !== 'running' &&
      (!['ready','paused'].includes(job.phase) || (job.mode !== 'pattern' && (!hasTone || !cvReady)));
  }
  const openBatch = document.getElementById('btn-open-batch');
  if (openBatch) openBatch.disabled = state.busy || ['running','stopping','saving','finished'].includes(job?.phase);

  const hasFissureMetrics = Boolean(state.analysis?.fissureMetrics?.length);
  const addDepthBtn = document.getElementById('btn-add-depth');
  if (addDepthBtn) {
    addDepthBtn.disabled = !hasFissureMetrics || state.busy;
    addDepthBtn.classList.toggle('active', state.mode === 'ADD_DEPTH');
  }

  const setScaleBtn = document.getElementById('btn-set-scale');
  if (setScaleBtn) setScaleBtn.disabled = !hasImage || state.busy || !!job;

  // Rectification UI state machine (Python: update_rectification_ui_state + update_calstatus)
  _syncRectificationUI(state);

  // Cropping UI state
  _syncCroppingUI(state);

  // Statistics
  updateStatsPanel(_formatStatsText(state), !!state.analysis?.status, restricted(state.pattern?.settings.area));
}

function _syncRectificationUI(state) {
  const hasImage = Boolean(state.image);
  const rectState = state.rectification || {};
  const lines = rectState.lines || [];
  const currentLine = rectState.currentLine || null;
  const sensitivity = rectState.sensitivity ?? 70;
  const locked = Boolean(rectState.locked);
  const busy = Boolean(state.busy || state.batch);

  const sensSlider = document.getElementById('slider-graduation-sensitivity');
  if (sensSlider) sensSlider.value = String(sensitivity);
  _setText('val-graduation-sensitivity', `${sensitivity}%`);

  const lineBtn = document.getElementById('btn-rect-draw-line');
  const editPtsBtn = document.getElementById('btn-rect-edit-points');
  const calibBtn = document.getElementById('btn-rect-calibrate');
  const clearBtn = document.getElementById('btn-rect-clear-scale');
  const rectBtn = document.getElementById('btn-rect-execute');

  const tracing = state.mode === 'DRAW_POLYLINE';
  const paused = !tracing && rectState.tempPolyline?.length > 0;
  const single = lines.length === 1 && !currentLine && !tracing && !paused && !locked;
  document.getElementById('single-scale-warning').hidden = !hasImage || !rectState.singleScale;
  if (lineBtn && editPtsBtn && calibBtn && clearBtn && rectBtn) {
    rectBtn.dataset.i18n = single ? 'rect.single' : 'rect.execute';
    rectBtn.textContent = t(rectBtn.dataset.i18n);
    if (!hasImage) {
      lineBtn.disabled = true;
      lineBtn.textContent = t('rect.drawTop');
      editPtsBtn.disabled = true;
      editPtsBtn.textContent = t('rect.editPoints');
      editPtsBtn.classList.remove('active');
      calibBtn.disabled = true;
      clearBtn.disabled = true;
      rectBtn.disabled = true;
    } else if (locked) {
      lineBtn.disabled = true;
      lineBtn.textContent = t('rect.drawIdle');
      editPtsBtn.disabled = true;
      editPtsBtn.textContent = t('rect.editPoints');
      editPtsBtn.classList.remove('active');
      calibBtn.disabled = true;
      clearBtn.disabled = true;
      rectBtn.disabled = true;
    } else if (currentLine !== null) {
      lineBtn.disabled = true;
      lineBtn.textContent = t(lines.length ? 'rect.drawBottom' : 'rect.drawTop');
      clearBtn.disabled = busy;
      const ptsCount = (currentLine.points || []).length;
      if (state.mode === 'EDIT_POINTS') {
        editPtsBtn.disabled = busy;
        editPtsBtn.textContent = t('rect.finishEditPoints');
        editPtsBtn.classList.add('active');
      } else {
        editPtsBtn.disabled = busy;
        editPtsBtn.textContent = t('rect.editPoints');
        editPtsBtn.classList.remove('active');
      }
      calibBtn.disabled = busy || !(ptsCount >= 2 && state.mode !== 'DRAW_POLYLINE');
      calibBtn.classList.toggle('active', state.mode === 'CALIB_P1' || state.mode === 'CALIB_P2');
      rectBtn.disabled = true;
    } else {
      editPtsBtn.disabled = true;
      editPtsBtn.textContent = t('rect.editPoints');
      editPtsBtn.classList.remove('active');
      calibBtn.disabled = true;
      calibBtn.classList.remove('active');
      clearBtn.disabled = busy || !(lines.length || tracing || rectState.tempPolyline?.length);

      if (tracing) {
        lineBtn.disabled = busy || rectState.tempPolyline.length < 2;
        lineBtn.textContent = t('phone.finish');
        rectBtn.disabled = true;
      } else if (paused) {
        lineBtn.disabled = busy;
        lineBtn.textContent = t('rect.resume');
        rectBtn.disabled = true;
      } else if (lines.length === 0) {
        lineBtn.disabled = busy;
        lineBtn.textContent = t('rect.drawTop');
        rectBtn.disabled = true;
      } else if (lines.length === 1) {
        lineBtn.disabled = busy;
        lineBtn.textContent = t('rect.drawBottom');
        rectBtn.disabled = !single || busy || state.opencvStatus !== 'ready';
      } else {
        lineBtn.disabled = true;
        lineBtn.textContent = t('rect.drawDone');
        rectBtn.disabled = busy || state.opencvStatus !== 'ready';
      }
    }
    lineBtn.classList.toggle('active', state.mode === 'DRAW_POLYLINE');
  }

  // Calibration status & active points summary (Python: update_calstatus)
  const calStatusEl = document.getElementById('rect-cal-status');
  if (calStatusEl) {
    if (state.pxPerCm) {
      calStatusEl.textContent = t('rect.calStatusCalibrated', { value: state.pxPerCm.toFixed(2) });
    } else {
      calStatusEl.textContent = t('rect.calStatusCount', { count: lines.length });
    }
  }

  const ptListEl = document.getElementById('rect-pt-list');
  if (ptListEl) {
    const pts = currentLine?.points;
    if (pts && pts.length > 0) {
      const preview = pts
        .slice(0, 6)
        .map((p, i) => `P${i}:(${Math.trunc(p[0])},${Math.trunc(p[1])})`)
        .join(', ');
      const suffix = pts.length > 6 ? t('rect.pointsMore', { extra: pts.length - 6 }) : '';
      ptListEl.textContent = t('rect.pointsSummary', { count: pts.length, list: `${preview}${suffix}` });
    } else {
      ptListEl.textContent = t(single || rectState.singleScale ? 'rect.singleWarning' : 'rect.pointsNone');
    }
  }
}

function _syncCroppingUI(state) {
  const hasImage = Boolean(state.image);
  const busy = Boolean(state.busy || state.batch);
  const hasUndo = Boolean(state.crop?.undoImageData);

  const cropInterBtn = document.getElementById('btn-crop-interactive');
  if (cropInterBtn) {
    cropInterBtn.disabled = !hasImage || busy;
    cropInterBtn.classList.toggle('active', state.mode === 'CROP_START' || state.mode === 'CROP_DRAG');
  }

  for (const id of ['input-crop-top','input-crop-bottom']) {
    const field = document.getElementById(id);
    if (field) field.disabled = !hasImage || busy;
  }
  const cropMarginsBtn = document.getElementById('btn-crop-margins');
  if (cropMarginsBtn) cropMarginsBtn.disabled = !hasImage || busy;

  const cropUndoBtn = document.getElementById('btn-crop-undo');
  if (cropUndoBtn) cropUndoBtn.disabled = !hasImage || !hasUndo || busy;

}

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

function _setText(id, text) {
  const el = document.getElementById(id);
  if (el) el.textContent = text;
}
