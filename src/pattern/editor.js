import { restricted, samplingMask, inSamplingMask } from './area.js';
import { measureObject } from './geometry.js';
import { getState, setState } from '../state/AppState.js';
import { notify } from '../ui/toast.js';
import { setCanvasStatus } from '../ui/guide.js';
import { label } from './presentation.js';
import { patternResults } from './results.js';
import { pickFeature } from './overlay.js';
import { newEdit, appendObjects, validOutline, splitOutline, hull, MAX_OBJECTS, MAX_VERTICES } from './model.js';

// Keep a small immutable undo stack per working image. Draft vertices are
// undone first and never enter a saved session until an outline is complete.
const history = [];
export const hasHistory = () => history.length > 0;
export const resetHistory = () => { history.length = 0; };

export function startReview(pattern, edit) {
  const { patternLayers, mode, patternInspector } = getState();
  setState({ pattern, mode: 'PATTERN', patternEdit: edit, busy: false,
    analysisView: 'pattern', patternInspector: mode === 'PATTERN' ? patternInspector : true,
    patternLayers: mode === 'PATTERN' ? patternLayers : { ...patternLayers, show: true, added: true },
    hoverVx: null, hoverDepthId: null,
    view: { zoomBoxActive: false } });
}

function update(pattern, selected, tool = 'review', kind = getState().patternEdit.kind) {
  const { pattern: old, patternEdit } = getState();
  if (pattern.objects.length > MAX_OBJECTS) return notify.warn(label('limit'));
  if (restricted(pattern.settings.area)) {
    const unchanged = new Set(old.objects);
    const { analysis, pxPerCm } = getState();
    for (const object of pattern.objects) {
      if (unchanged.has(object)) continue;
      const { center } = measureObject(object.points, pxPerCm);
      if (!inSamplingMask(samplingMask(analysis, pattern.settings.area), ...center)) return notify.warn(label('outsideRidge'));
    }
  }
  history.push({ pattern: old, edit: newEdit('review', patternEdit.selected, patternEdit.kind) });
  if (history.length > 24) history.shift();
  startReview(pattern, newEdit(tool, selected, kind));
}

export function editAction(action, value) {
  const state = getState();
  if (state.mode !== 'PATTERN' || state.busy) return;
  const { pattern, patternEdit: edit } = state;
  const { tool, draft, kind, selected } = edit;
  const { objects } = pattern;
  const o = objects.find(item => item.id === selected);
  const replace = (patch, id = selected) => update({ ...pattern,
    objects: objects.map(item => item === o ? { ...o, ...patch } : item) }, id);
  const change = patch => setState({ patternEdit: { ...edit, ...patch } });
  const upcoming = (pendingOnly) => {
    const index = objects.indexOf(o);
    const rest = [...objects.slice(index + 1), ...objects.slice(0, Math.max(0, index))];
    return rest.find(a => a.status === 'pending') ??
      (pendingOnly ? null : rest.find(a => a.status !== 'rejected' || state.patternLayers.rejected));
  };
  if (action === 'done') {
    if (draft.length && !confirm(label('discard'))) return;
    setState({ mode: null, patternEdit: null });
    setCanvasStatus(() => label('reviewDone'));
  } else if (action === 'cancel') {
    change({ tool: 'review', draft: [] });
  } else if (action === 'undo') {
    if (draft.length) return change({ draft: draft.slice(0, -1) });
    const undo = history.pop();
    if (undo) startReview({ ...undo.pattern, settings: pattern.settings }, undo.edit);
  } else if (action === 'all') {
    if (confirm(label('confirmAll'))) update({ ...pattern,
      objects: objects.map(a => a.status === 'pending' ? { ...a, status: 'accepted' } : a) }, selected);
  } else if (action === 'add' || action === 'outline') {
    if (objects.length >= MAX_OBJECTS) return notify.warn(label('limit'));
    change({ tool: action, selected: null, draft: [] });
  } else if (action === 'new-kind') {
    change({ kind: value });
  } else if (action === 'finish' && (tool === 'outline' || tool === 'redraw')) {
    if (draft.length < 3 || !validOutline(draft, state.imageInfo.width, state.imageInfo.height))
      return notify.warn(label('invalidOutline'));
    if (tool === 'redraw') replace({ points: draft, shapeOverride: null, status: 'accepted' });
    else update(appendObjects(pattern, [{ points: draft, kind, status: 'accepted', source: 'manual' }]), pattern.nextId);
  } else if (action === 'next' || action === 'focus') {
    const target = action === 'next' ? upcoming(false) : o;
    if (!target) return notify.info(label('noMore'));
    focusFeature(state, target, action === 'focus');
  } else if (o) {
    if (action === 'kind') replace({ kind: value });
    if (action === 'shape') replace({ shapeOverride: value === 'auto' ? null : value });
    if (action === 'accept' || action === 'reject') {
      const next = upcoming(true);
      replace({ status: action === 'accept' ? 'accepted' : 'rejected' },
        next?.id ?? (action === 'accept' || state.patternLayers.rejected ? o.id : null));
      if (next) focusFeature(getState(), next, false);
    }
    if (action === 'delete') {
      update({ ...pattern, objects: objects.filter(a => a !== o) }, upcoming(false)?.id ?? null);
    }
    if (['redraw', 'split', 'merge'].includes(action)) change({ tool: action, draft: [] });
  }
}

function focusFeature(state, target, magnify) {
  const { center: [x, y], lengthMm } = patternResults(state).entries.find(e => e.object === target);
  const { clientWidth: w, clientHeight: h } = document.getElementById('main-canvas');
  const current = state.view;
  const scale = magnify ? Math.min(50, Math.max(current.scale,
    Math.min(w, h) * 0.35 / Math.max(5, (lengthMm || 2) * state.pxPerCm / 10))) : current.scale;
  const cx = x * scale + current.panX, cy = y * scale + current.panY;
  const pan = magnify || cx < 18 || cy < 18 || cx > w - 18 || cy > h - 18;
  setState({ patternEdit: { ...state.patternEdit, selected: target.id },
    ...(pan && { view: { scale, panX: w/2 - x*scale, panY: h/2 - y*scale } }) });
}

export function patternClick(point, inspectPatch) {
  const state = getState();
  const { pattern, patternEdit: edit, imageInfo: { width, height } } = state;
  if (!edit || state.mode !== 'PATTERN' || state.busy || point[0] < 0 || point[0] >= width ||
      point[1] < 0 || point[1] >= height) return;
  const { objects } = pattern;
  const { selected, tool, draft, kind } = edit;
  const current = objects.find(o => o.id === selected);
  if (tool === 'add') {
    if (objects.length >= MAX_OBJECTS) return notify.warn(label('limit'));
    const record = { points: [point], kind, status: 'accepted', source: 'manual' };
    update(appendObjects(pattern, [record]), pattern.nextId);
    return;
  }
  if (tool === 'outline' || tool === 'redraw' || (tool === 'split' && !draft.length)) {
    if (draft.length >= MAX_VERTICES) return notify.warn(label('vertices'));
    if (draft.length && Math.hypot(point[0]-draft.at(-1)[0], point[1]-draft.at(-1)[1]) < 0.5) return;
    setState({ patternEdit: { ...edit, draft: [...draft, point] } });
    return;
  }
  if (tool === 'split') {
    if (objects.length >= MAX_OBJECTS) return notify.warn(label('limit'));
    const pieces = splitOutline(current.points, draft[0], point);
    if (!pieces?.every(points => validOutline(points, width, height))) {
      setState({ patternEdit: { ...edit, draft: [] } });
      return notify.warn(label('invalidSplit'));
    }
    update(appendObjects({ ...pattern, objects: objects.filter(o => o !== current) },
      pieces.map(points => ({ points, kind: current.kind, status: 'accepted', source: 'split' }))), pattern.nextId);
    return;
  }
  const compact = document.documentElement.classList.contains('compact');
  const hit = pickFeature(state, point, compact);
  if (tool === 'merge') {
    if (!hit || hit === current) return notify.warn(label('hint.merge'));
    const points = hull([...current.points, ...hit.points]);
    if (!validOutline(points, width, height)) return notify.warn(label('invalidMerge'));
    const merged = { points, kind: current.kind === hit.kind ? current.kind : 'unknown',
      status: 'accepted', source: 'merge' };
    update(appendObjects({ ...pattern, objects: objects.filter(o => o !== current && o !== hit) },
      [merged]), pattern.nextId);
    return;
  }
  if (hit) {
    setState({ patternEdit: { ...edit, selected: hit.id }, inspectedPatch: null,
      featurePreview: state.patternInspector ? { id: hit.id, pinned: true } : null });
  } else if (state.patternInspector && state.analysis.fissureMask && inspectPatch) {
    setState({ featurePreview: null });
    inspectPatch(state, point);
  } else {
    setState({ featurePreview: null });
    notify.info(label(state.patternLayers.show || state.patternLayers.added ? 'pick' : 'showFirst'));
  }
}
