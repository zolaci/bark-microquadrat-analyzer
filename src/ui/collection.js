import { t, onLanguageChange } from '../i18n/index.js';
import { getState, setState, subscribe } from '../state/AppState.js';
import { parkWorkspace, readWorkspace, releaseImage, sessionFile } from '../io/collection.js';
import { clearTransientPreviews, clearOverlayCache, render, setImage } from '../image/CanvasView.js';
import { patternFormValues } from '../pattern/controller.js';
import { setPanelExpanded } from './panels.js';
import { setStatusIndicator, setCanvasStatus } from './guide.js';
import { notify } from './toast.js';

const byId = id => document.getElementById(id);
let entries = [], index = -1, defaults, switching = false;
export const currentFiles = () => ({ entries, index, defaults });

function sync() {
  const state = getState();
  const many = entries.length > 1;
  byId('file-switcher').hidden = !many;
  if (many) {
    const number = byId('file-number');
    const caption = (index + 1) + ' / ' + entries.length;
    if (number.textContent !== caption) number.textContent = caption;
    number.title = entries[index].file.name;
    for (const direction of ['prev','next']) {
      const button = byId('file-' + direction);
      button.disabled = switching || state.busy;
      button.setAttribute('aria-label', t('files.' + direction));
    }
  }
}

export function initCollection() {
  byId('file-prev').onclick = () => navigate(-1);
  byId('file-next').onclick = () => navigate(1);
  subscribe(sync);
  onLanguageChange(() => {
    byId('file-switcher').setAttribute('aria-label', t('files.label'));
    sync();
  });
}

export function closeCollection() {
  if (switching || getState().busy || (entries.length > 1 && !confirm(t('files.replace')))) return false;
  entries = [];
  index = -1;
  defaults = null;
  return true;
}

export function openCollection(items) {
  if (byId('app-layout').inert || !items?.length || switching || getState().busy) return;
  if (entries.length > 1 && !confirm(t('files.replace'))) return;
  return change(items, 0, 1, { params: getState().params, overlays: getState().overlays });
}

function navigate(step) {
  if (switching || getState().busy || entries.length < 2) return;
  if (getState().mode === 'PATTERN') {
    byId('pattern-done')?.click();
    if (getState().mode === 'PATTERN') return;
  }
  return change(entries, index + step, step, defaults);
}

async function change(items, start, step, initial) {
  switching = true;
  sync();
  const previous = getState();
  setStatusIndicator('working', t('status.loading'));
  const layout = byId('app-layout');
  layout.inert = true;
  try {
    // Skip unreadable entries without throwing away the current workspace.
    for (let n = 0; n < items.length; n++) {
      const next = (start + n*step + items.length) % items.length;
      if (items === entries && next === index) break;
      const item = items[next];
      let state;
      try {
        state = await readWorkspace(item, initial);
      } catch (error) {
        const message = /\.hei[cf]$/i.test(item.file.name) ? t('toast.heicError')
          : t('files.failed', { name: item.file.name }) + ' ' + error.message;
        notify.error(message, 5000);
        continue;
      }
      if (items === entries) {
        try {
          entries[index].saved = { ...parkWorkspace(previous), patternDraft: patternFormValues() };
          entries[index].viewSize = canvasSize();
        } catch (error) {
          releaseImage(state);
          throw error;
        }
      }
      const revisiting = !!item.saved;
      if (items !== entries) byId('batch-combined').checked = false;
      entries = items;
      defaults = initial;
      index = next;
      delete item.saved;
      releaseImage(previous);
      clearOverlayCache();
      clearTransientPreviews();
      setState({ ...state, fileCount: entries.length,
        mode: state.rectification.tempPolyline?.length ? 'DRAW_POLYLINE' : null });
      const { imageInfo, pxPerCm, rectification, analysisView } = state;
      if (item.sample || revisiting || state.pattern || state.analysis.fissureMask) {
        setPanelExpanded('analysis', !!pxPerCm && analysisView === 'fissure');
        setPanelExpanded('pattern', !!pxPerCm && analysisView === 'pattern');
      }
      if (rectification.tempPolyline?.length || rectification.currentLine || rectification.lines.length)
        setPanelExpanded('rectification', true);
      for (const side of ['top','bottom']) {
        const value = state.crop[side === 'top' ? 'topMarginMm' : 'botMarginMm'];
        byId('input-crop-' + side).value = String(value ?? 0);
      }
      byId('main-canvas').classList.add('visible');
      byId('drop-zone').classList.add('hidden');
      setImage(state.image);
      if (revisiting && item.viewSize === canvasSize()) setState({ view: state.view });
      render();
      byId('btn-export-session').disabled = byId('btn-export-canvas').disabled = false;
      setStatusIndicator('ok', t('status.loaded'));
      const status = () => (sessionFile(item.file) ? t('toast.sessionLoaded') + ' · ' + item.file.name
        : t('toast.imageLoaded', { filename: imageInfo.filename })) +
        (pxPerCm ? ' · ' + t('scale.calibrated', {value:pxPerCm.toFixed(2)}) : '');
      setCanvasStatus(status);
      if (items.length === 1) notify.success(status(), 2500);
      return state.image;
    }
    setStatusIndicator('error', t('status.error'));
  } catch (error) {
    setStatusIndicator('error', t('status.error'));
    notify.error(error.message);
  } finally {
    layout.inert = false;
    switching = false;
    sync();
  }
}

function canvasSize() {
  const canvas = byId('main-canvas');
  return canvas.clientWidth + 'x' + canvas.clientHeight;
}
