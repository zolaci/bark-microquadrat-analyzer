import {formatStats53} from './stats53.js';
/**
 * ui/panels.js — Left and right panel UI controllers
 *
 * Handles:
 *  - Collapsible section open/close behaviour.
 *  - Overlay toggle checkboxes & debug mask layer selector.
 *  - Analysis parameter controls (tone, kernel, min area, min spine length).
 *  - OpenCV.js status badge, progress bar, and run/clear controls.
 *  - Image info display & scale status / quick calibration button.
 *  - Workflow step navigation highlighting.
 *  - Statistics panel formatting & per-patch inspector.
 *
 * @module ui/panels
 */

import { getState, setState, subscribe } from '../state/AppState.js';
import { t, onLanguageChange }          from '../i18n/index.js';
import { formatFileSize }                from '../image/ImageLoader.js';

/** @type {{ onRunAnalysis?: () => void, onClearAnalysis?: () => void, onSetScale?: () => void, onRetryOpenCV?: () => void }} */
let _callbacks = {};

// ─────────────────────────────────────────────────────────────────────────────
// Initialisation
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Initialise all panel behaviours.
 *
 * @param {{ onRunAnalysis?: () => void, onClearAnalysis?: () => void, onSetScale?: () => void, onRetryOpenCV?: () => void }} [callbacks]
 */
export function initPanels(callbacks = {}) {
  _callbacks = callbacks;
  _initCollapsibles();
  _initWorkflowNav();
  _initOverlayToggles();
  _initRectificationControls();
  _initCroppingControls();
  _initAnalysisControls();
  _subscribeToState();
  onLanguageChange(() => {
    _syncFromState(getState());
  });
}

function _initWorkflowNav() {
  const stepToSection = {
    import: 'image-info',
    rectification: 'rectification',
    cropping: 'cropping',
    analysis: 'analysis',
    export: 'export',
  };

  document.querySelectorAll('.nav-step').forEach((el) => {
    el.addEventListener('click', () => {
      if (el.classList.contains('disabled')) return;
      const step = el.dataset.step;
      if (!step) return;
      setActiveStep(step);
      const secKey = stepToSection[step];
      if (!secKey) return;
      const section = document.querySelector(`.collapsible-section[data-section="${secKey}"]`);
      if (!section) return;
      const header = section.querySelector('.section-header');
      const body = section.querySelector('.section-body');
      const arrow = header?.querySelector('.section-arrow');
      if (header && body) {
        _setExpanded(header, body, arrow, true);
      }
      section.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Collapsible sections
// ─────────────────────────────────────────────────────────────────────────────

function _initCollapsibles() {
  document.querySelectorAll('.collapsible-section').forEach((section) => {
    const header = section.querySelector('.section-header');
    const body   = section.querySelector('.section-body');
    const arrow  = header?.querySelector('.section-arrow');
    if (!header || !body) return;

    header.addEventListener('click', () => {
      const isExpanded = header.getAttribute('aria-expanded') === 'true';
      _setExpanded(header, body, arrow, !isExpanded);
    });
  });
}

function _setExpanded(header, body, arrow, expand) {
  header.setAttribute('aria-expanded', String(expand));
  body.style.display = expand ? '' : 'none';
  if (arrow) arrow.textContent = expand ? '▼' : '►';
}

// ─────────────────────────────────────────────────────────────────────────────
// Overlay toggles & mask layer selector
// ─────────────────────────────────────────────────────────────────────────────

function _initOverlayToggles() {
  const mapping = {
    'toggle-fissures':     'fissures',
    'toggle-ridge':        'ridge',
    'toggle-side':         'side',
    'toggle-spines':       'spines',
    'toggle-ridge-spines': 'ridgeSpines',
    'toggle-vx': 'vxSegments',
  };

  for (const [id, key] of Object.entries(mapping)) {
    const el = document.getElementById(id);
    if (!el) continue;
    el.addEventListener('change', () => {
      setState({ overlays: { [key]: el.checked } });
    });
  }

  document.getElementById('select-mask-layer')
    ?.addEventListener('change', (e) => {
      setState({ overlays: { maskLayer: e.target.value } });
    });

  document.getElementById('btn-toggle-all-overlays')
    ?.addEventListener('click', () => {
      const { overlays } = getState();
      const anyOn = Boolean(
        overlays.fissures || overlays.ridge || overlays.side || overlays.spines || overlays.ridgeSpines,
      );
      const newVal = !anyOn;
      setState({
        overlays: {
          fissures:    newVal,
          ridge:       newVal,
          side:        newVal,
          spines:      newVal,
          ridgeSpines: newVal,
        },
      });
    });

  document.getElementById('btn-zoom-box-panel')
    ?.addEventListener('click', () => _callbacks.onToggleBoxZoom?.());
}

// ─────────────────────────────────────────────────────────────────────────────
// Rectification & Cropping controls
// ─────────────────────────────────────────────────────────────────────────────

function _initRectificationControls() {
  document.getElementById('btn-rect-draw-line')
    ?.addEventListener('click', () => _callbacks.onStartPolyline?.());

  document.getElementById('slider-tick-sensitivity')
    ?.addEventListener('input', (e) => {
      const val = parseInt(e.target.value, 10);
      setState({ rectification: { sensitivity: Number.isFinite(val) ? val : 70 } });
    });

  document.getElementById('btn-rect-edit-points')
    ?.addEventListener('click', () => _callbacks.onToggleEditPoints?.());

  document.getElementById('btn-rect-calibrate')
    ?.addEventListener('click', () => _callbacks.onStartCalibration?.());

  document.getElementById('btn-rect-clear-ruler')
    ?.addEventListener('click', () => _callbacks.onClearActiveRuler?.());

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
// Analysis parameter controls & Patch inspector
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

  document.getElementById('slider-min-spine')
    ?.addEventListener('input', (e) => {
      const val = parseFloat(e.target.value);
      setState({ params: { minSpineLengthCm: val } });
    });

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

  document.getElementById('btn-clear-analysis')
    ?.addEventListener('click', () => _callbacks.onClearAnalysis?.());

  document.getElementById('btn-set-scale')
    ?.addEventListener('click', () => _callbacks.onSetScale?.());

  document.getElementById('btn-retry-opencv')
    ?.addEventListener('click', () => _callbacks.onRetryOpenCV?.());

  document.getElementById('select-patch-inspect')
    ?.addEventListener('change', (e) => {
      const raw = e.target.value;
      const parsed = raw ? parseInt(raw, 10) : null;
      setState({ selectedFissureId: Number.isFinite(parsed) ? parsed : null });
    });
}

// ─────────────────────────────────────────────────────────────────────────────
// Image info panel
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Update the image info block in the left panel.
 *
 * @param {import('../image/ImageLoader').ImageInfo|null} info
 */
export function updateImageInfo(info) {
  const empty = document.getElementById('image-info-empty');
  const list  = document.getElementById('image-info-list');
  const clearBtn = document.getElementById('btn-clear-image');

  if (!info) {
    empty?.classList.remove('hidden');
    list?.classList.add('hidden');
    clearBtn?.classList.add('hidden');
    return;
  }

  empty?.classList.add('hidden');
  list?.classList.remove('hidden');
  clearBtn?.classList.remove('hidden');

  _setText('info-filename',   info.filename);
  _setText('info-dimensions', `${info.width} × ${info.height} px`);
  _setText('info-format',     info.format);
  _setText('info-filesize',   formatFileSize(info.filesize));
}

// ─────────────────────────────────────────────────────────────────────────────
// Scale / calibration status
// ─────────────────────────────────────────────────────────────────────────────

export function updateScaleStatus(pxPerCm) {
  const el = document.getElementById('scale-status-text');
  if (!el) return;

  if (pxPerCm === null) {
    el.textContent = t('scale.uncalibrated');
    el.className   = 'scale-uncal';
  } else {
    el.textContent = t('scale.calibrated', { value: pxPerCm.toFixed(2) });
    el.className   = 'scale-cal';
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Statistics panel & Patch Inspector
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Update the statistics panel in the right panel.
 *
 * @param {string|null} statsText
 */
export function updateStatsPanel(statsText) {
  const empty   = document.getElementById('stats-empty');
  const content = document.getElementById('stats-content');
  if (!empty || !content) return;

  if (!statsText) {
    empty.classList.remove('hidden');
    content.classList.add('hidden');
    content.textContent = '';
  } else {
    empty.classList.add('hidden');
    content.classList.remove('hidden');
    content.textContent = statsText;
  }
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

function _updatePatchInspector(state) {
  const wrap = document.getElementById('patch-inspector');
  const select = document.getElementById('select-patch-inspect');
  const detailBox = document.getElementById('patch-detail-box');
  if (!wrap || !select || !detailBox) return;

  const metrics = state.analysis?.fissureMetrics || [];
  if (metrics.length === 0) {
    wrap.classList.add('hidden');
    select.innerHTML = '';
    detailBox.classList.add('hidden');
    detailBox.textContent = '';
    return;
  }

  wrap.classList.remove('hidden');

  // Rebuild options only when metrics array changes or language updates
  const currentSignature = `${state.language}:${metrics.length}:${metrics[0]?.id ?? ''}:${metrics[metrics.length - 1]?.id ?? ''}`;
  if (select.dataset.sig !== currentSignature) {
    select.innerHTML = '';
    const emptyOpt = document.createElement('option');
    emptyOpt.value = '';
    emptyOpt.textContent = t('stats.patchNone');
    select.appendChild(emptyOpt);

    for (const m of metrics) {
      const opt = document.createElement('option');
      opt.value = String(m.id);
      opt.textContent = t('stats.patchOption', {
        id: m.id,
        area: (m.area_cm2?.toFixed(2) ?? 'N/A'),
        len: (m.length_cm?.toFixed(2) ?? 'N/A'),
        width: (m.mean_width_cm?.toFixed(2) ?? 'N/A'),
      });
      select.appendChild(opt);
    }
    select.dataset.sig = currentSignature;
  }

  const selId = state.selectedFissureId;
  select.value = selId != null ? String(selId) : '';

  const chosen = selId != null ? metrics.find((m) => m.id === selId) : null;
  if (!chosen) {
    detailBox.classList.add('hidden');
    detailBox.textContent = '';
    return;
  }

  const segs = state.analysis?.fissureSpinePts?.[chosen.id] || [];
  detailBox.classList.remove('hidden');
  detailBox.textContent = [
    `${t('stats.patchCentroid')}: (${chosen.cx_px}, ${chosen.cy_px}) px`,
    `${t('stats.patchArea')}: ${(chosen.area_cm2?.toFixed(2) ?? 'N/A')} cm²`,
    `${t('stats.patchLength')}: ${(chosen.length_cm?.toFixed(2) ?? 'N/A')} cm`,
    `${t('stats.patchMeanWidth')}: ${(chosen.mean_width_cm?.toFixed(2) ?? 'N/A')} cm`,
    `${t('stats.patchMaxWidth')}: ${(chosen.max_width_cm?.toFixed(2) ?? 'N/A')} cm`,
    `${t('stats.patchOrientation')}: ${(chosen.orientation_deg?.toFixed(1) ?? 'N/A')}°`,
    `${t('stats.patchAspectRatio')}: ${(chosen.aspect_ratio?.toFixed(2) ?? 'N/A')}`,
    `${t('stats.patchSegments')}: ${segs.length}`,
  ].join('\n');
}

// ─────────────────────────────────────────────────────────────────────────────
// Workflow navigation
// ─────────────────────────────────────────────────────────────────────────────

export function setActiveStep(stepKey) {
  document.querySelectorAll('.nav-step').forEach((el) => {
    const isActive = el.dataset.step === stepKey;
    el.classList.toggle('active', isActive);
  });
}

export function setEnabledSteps(enabled) {
  document.querySelectorAll('.nav-step').forEach((el) => {
    el.classList.toggle('disabled', !enabled.includes(el.dataset.step));
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// State subscription (react to state changes)
// ─────────────────────────────────────────────────────────────────────────────

function _subscribeToState() {
  subscribe((state) => {
    _syncFromState(state);
  });
}

function _syncFromState(state) {
  // Overlay checkboxes
  const mapping = {
    'toggle-fissures':     'fissures',
    'toggle-ridge':        'ridge',
    'toggle-side':         'side',
    'toggle-spines':       'spines',
    'toggle-ridge-spines': 'ridgeSpines',
    'toggle-vx': 'vxSegments',
  };
  for (const [id, key] of Object.entries(mapping)) {
    const el = document.getElementById(id);
    if (el) el.checked = state.overlays[key];
  }

  const maskSelect = document.getElementById('select-mask-layer');
  if (maskSelect) {
    maskSelect.value = state.overlays.maskLayer || 'final';
  }

  // Tone & sliders
  const toneSelect = document.getElementById('select-fissure-tone');
  if (toneSelect) toneSelect.value = state.fissureTone || '';

  const kernelSlider = document.getElementById('slider-kernel');
  const minAreaSlider = document.getElementById('slider-min-area');
  const minSpineSlider = document.getElementById('slider-min-spine');

  if (kernelSlider) kernelSlider.value = String(state.params.kernelCm);
  if (minAreaSlider) minAreaSlider.value = String(state.params.minAreaCm2);
  if (minSpineSlider) minSpineSlider.value = String(state.params.minSpineLengthCm);

  const analyzeSidesCheck = document.getElementById('check-analyze-sides');
  if (analyzeSidesCheck) analyzeSidesCheck.checked = Boolean(state.params.analyzeSides);

  _setText('val-kernel', `${Number(state.params.kernelCm).toFixed(2)} cm`);
  _setText('val-min-area', `${Number(state.params.minAreaCm2).toFixed(2)} cm²`);
  _setText('val-min-spine', `${Number(state.params.minSpineLengthCm).toFixed(2)} cm`);

  // OpenCV status badge & retry / error detail
  const cvDot = document.getElementById('opencv-status-dot');
  const cvText = document.getElementById('opencv-status-text');
  const cvRetryBtn = document.getElementById('btn-retry-opencv');
  const cvErrDetail = document.getElementById('opencv-error-detail');
  if (cvDot && cvText) {
    const mapDot = {
      uninitialized: 'dot-idle',
      loading:       'dot-working',
      ready:         'dot-ok',
      error:         'dot-error',
    };
    cvDot.className = `dot ${mapDot[state.opencvStatus] || 'dot-idle'}`;
    cvText.textContent = t(`engine.${state.opencvStatus || 'uninitialized'}`);
  }
  if (cvRetryBtn) {
    cvRetryBtn.classList.toggle('hidden', state.opencvStatus !== 'error');
  }
  if (cvErrDetail) {
    if (state.opencvStatus === 'error' && state.opencvError) {
      cvErrDetail.textContent = state.opencvError;
      cvErrDetail.classList.remove('hidden');
    } else {
      cvErrDetail.textContent = '';
      cvErrDetail.classList.add('hidden');
    }
  }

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
  if (runBtn) {
    runBtn.textContent = job ? t('batch.' + job.phase, job) : t('btn.runAnalysis');
    runBtn.disabled = !job ? !canRun : job.phase !== 'running' &&
      (!hasTone || !cvReady || !['ready','paused'].includes(job.phase));
  }
  const openBatch = document.getElementById('btn-open-batch');
  if (openBatch) openBatch.disabled = state.busy || ['running','stopping','finished'].includes(job?.phase);

  const hasResults = Boolean((state.analysis.status && state.analysis.status!=='not_run') || state.analysis?.fissureMask || state.analysis?.intermediateMasks);
  const clearBtn = document.getElementById('btn-clear-analysis');
  if (clearBtn) clearBtn.disabled = !hasResults || state.busy;

  const hasFissureMetrics = Boolean(state.analysis?.fissureMetrics?.length);
  const addDepthBtn = document.getElementById('btn-add-depth');
  if (addDepthBtn) {
    addDepthBtn.disabled = !hasFissureMetrics || state.busy;
    addDepthBtn.classList.toggle('active', state.mode === 'ADD_DEPTH');
  }

  const setScaleBtn = document.getElementById('btn-set-scale');
  if (setScaleBtn) setScaleBtn.disabled = !hasImage || state.busy;

  const hintEl = document.getElementById('analysis-requirements-hint');
  if (hintEl) {
    if (!hasImage && !job) hintEl.textContent = t('params.hintNeedImage');
    else if (!hasScale && !job) hintEl.textContent = t('params.hintNeedScale');
    else if (!hasTone) hintEl.textContent = t('params.hintNeedTone');
    else if (!cvReady) hintEl.textContent = state.opencvError || t('params.hintNeedOpenCV');
    else hintEl.textContent = t('params.hintReady');
  }

  // Scale & Image info
  updateScaleStatus(state.pxPerCm);
  updateImageInfo(state.imageInfo);

  // Rectification UI state machine (Python: update_rectification_ui_state + update_calstatus)
  _syncRectificationUI(state);

  // Cropping & Box Zoom UI state
  _syncCroppingAndZoomUI(state);

  // Statistics & Patch Inspector
  updateStatsPanel(_formatStatsText(state));
  _updatePatchInspector(state);
}

function _syncRectificationUI(state) {
  const hasImage = Boolean(state.image);
  const rectState = state.rectification || {};
  const lines = rectState.lines || [];
  const currentLine = rectState.currentLine || null;
  const sensitivity = rectState.sensitivity ?? 70;
  const locked = Boolean(rectState.locked);
  const busy = Boolean(state.busy);

  const sensSlider = document.getElementById('slider-tick-sensitivity');
  if (sensSlider) sensSlider.value = String(sensitivity);
  _setText('val-tick-sensitivity', `${sensitivity}%`);

  const lineBtn = document.getElementById('btn-rect-draw-line');
  const editPtsBtn = document.getElementById('btn-rect-edit-points');
  const calibBtn = document.getElementById('btn-rect-calibrate');
  const clearBtn = document.getElementById('btn-rect-clear-ruler');
  const rectBtn = document.getElementById('btn-rect-execute');

  if (lineBtn && editPtsBtn && calibBtn && clearBtn && rectBtn) {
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
      clearBtn.disabled = true;

      if (lines.length === 0) {
        lineBtn.disabled = busy;
        lineBtn.textContent = t('rect.drawTop');
        rectBtn.disabled = true;
      } else if (lines.length === 1) {
        lineBtn.disabled = busy;
        lineBtn.textContent = t('rect.drawBottom');
        rectBtn.disabled = true;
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
        .map((p, i) => `P${i + 1}:(${Math.trunc(p[0])},${Math.trunc(p[1])})`)
        .join(', ');
      const suffix = pts.length > 6 ? t('rect.pointsMore', { extra: pts.length - 6 }) : '';
      ptListEl.textContent = t('rect.pointsSummary', { count: pts.length, list: `${preview}${suffix}` });
    } else {
      ptListEl.textContent = t('rect.pointsNone');
    }
  }
}

function _syncCroppingAndZoomUI(state) {
  const hasImage = Boolean(state.image);
  const busy = Boolean(state.busy);
  const hasUndo = Boolean(state.crop?.undoImageData);

  const cropInterBtn = document.getElementById('btn-crop-interactive');
  if (cropInterBtn) {
    cropInterBtn.disabled = !hasImage || busy;
    cropInterBtn.classList.toggle('active', state.mode === 'CROP_START' || state.mode === 'CROP_DRAG');
  }

  const cropMarginsBtn = document.getElementById('btn-crop-margins');
  if (cropMarginsBtn) cropMarginsBtn.disabled = !hasImage || busy;

  const cropUndoBtn = document.getElementById('btn-crop-undo');
  if (cropUndoBtn) cropUndoBtn.disabled = !hasImage || !hasUndo || busy;

  const zoomActive = Boolean(state.view?.zoomBoxActive);
  for (const id of ['btn-zoom-box', 'btn-zoom-box-panel']) {
    const btn = document.getElementById(id);
    if (!btn) continue;
    btn.disabled = !hasImage;
    btn.classList.toggle('active', zoomActive);
    btn.textContent = zoomActive ? t('btn.zoomActive') : t('btn.zoom');
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

function _setText(id, text) {
  const el = document.getElementById(id);
  if (el) el.textContent = text;
}
