import { statRow } from '../ui/statistics.js';
import { t, getLanguage } from '../i18n/index.js';
import { kinds, shapes, structures } from './model.js';
import { patternResults } from './results.js';

export const label = (name, args) => t('pattern.' + name, args);
export const shapeLabel = shape => label(shape === 'unknown' ? 'otherShape' : shape);

function value(number, digits = 2) {
  if (!Number.isFinite(number)) return '—';
  return (number || 0).toLocaleString(getLanguage(), { maximumFractionDigits: digits });
}

const button = (action, disabled = false, style = '') =>
  `<button id="pattern-${action}" data-action="${action}" class="panel-btn ${style}" ${disabled ? 'disabled' : ''}>${label(action)}</button>`;

function select(name, options, selected, title) {
  // A legacy plate can still be inspected and reclassified.
  if (options === kinds) options = kinds.filter(kind => kind !== 'plate' || kind === selected);
  const values = options.map(key => `<option value="${key}" ${key === selected ? 'selected' : ''}>${name === 'shape' ? shapeLabel(key) : label(key)}</option>`);
  return `<label><span>${title}</span><select id="pattern-${name}" class="panel-select">${values.join('')}</select></label>`;
}

function measurements(entry) {
  const { object, lengthMm, widthMm, areaMm2, direction, angleDeg, reportedShape, inside } = entry;
  const lines = [
    object.points.length > 1
      ? value(lengthMm) + ' × ' + value(widthMm) + ' mm · ' + value(areaMm2) + ' mm²'
      : label('centerOnly'),
    angleDeg != null && label(direction) + ' · ' + value(angleDeg, 1) + '°',
    entry.edge && label('partial'),
    !inside && label('outside'),
  ].filter(Boolean);
  return `<div class="pattern-measures">${lines.join('<br>')}</div>
    <div class="pattern-pair">
      ${select('kind', kinds, object.kind, label('kind'))}
      ${object.points.length > 1 ? select('shape', ['auto', ...shapes], object.shapeOverride ?? 'auto',
        label('shape') + ' · ' + shapeLabel(reportedShape)) : ''}
    </div>`;
}

export function reviewHTML(state, canUndo) {
  const edit = state.patternEdit;
  const { tool, draft, selected } = edit;
  const results = state.pattern && patternResults(state);
  const entry = results?.entries.find(e => e.object.id === selected);
  const o = entry?.object;
  const n = results?.entries.length ?? 0;
  const counts = results ? label('counts', results) : label('manual');
  const cancel = button('cancel');
  let controls = '';
  if (tool !== 'review') {
    controls += `<p class="pattern-help" role="status">${label('hint.' + tool, { count: draft.length })}</p>`;
    if (tool === 'add' || tool === 'outline') {
      controls += select('new-kind', kinds, edit.kind, label('kind'));
    }
    if (tool === 'outline' || tool === 'redraw') {
      controls += button('finish', draft.length < 3, 'accent');
    }
    controls += `<div class="pattern-pair">${button('undo', !draft.length)}${cancel}</div>`;
  } else {
    if (entry) {
      controls += `<div class="pattern-selected">
        <strong class="status-${o.status}">#${o.id} · ${label(o.status)}</strong>
        <div>${button('focus')}${button('next', n < 2)}</div>
      </div>
      <div class="pattern-pair">
        ${button('accept', o.status === 'accepted')}${button('reject', o.status === 'rejected')}
      </div>
      ${measurements(entry)}
      <details class="pattern-refine">
        <summary>${label('edit')}</summary>
        <div class="pattern-pair">
          ${button('redraw')}${button('split', o.points.length === 1)}
          ${button('merge', n < 2)}${button('delete')}
        </div>
      </details>`;
    } else {
      controls += `<p class="pattern-help">${label(n ? 'pick' : 'empty')}</p>`;
      if (n) controls += button('next');
    }
    controls += `<div class="pattern-pair">${button('add')}${button('outline')}
      ${button('undo', !canUndo)}${button('all', !results?.pending)}</div>`;
  }
  return `<div class="pattern-head"><span>${counts}</span>${button('done', false, 'success')}</div>
    ${results && state.pattern.run?.truncated ? '<p class="pattern-warning">' + label('limit') + '</p>' : ''}
    ${controls}`;
}

export function statisticsHTML(state) {
  const { summary: s } = patternResults(state);
  const { settings: cfg, run } = state.pattern;
  const rows = (items) => items.map(([name, v]) => statRow(label(name), v)).join('');
  const n = (k, digits = 2) => value(s[k], digits);
  const pct = k => s[k] == null ? '—' : n(k, 1) + '%';
  const avg = (k, unit) => s[k] == null ? '—' : n(k) + ' ' + unit;
  return `<h3>${t('section.pattern')}</h3>
    ${run?.truncated ? '<p class="pattern-warning">' + label('limit') + '</p>' : ''}
    <dl>${rows([
      ['count', n('count')], ['density100', n('densityPer100Cm2')], ['densityM2', n('densityPerM2')],
      ['coverage', pct('coveragePct')], ['areaLabel', label(cfg.area ?? 'whole')], ['window', avg('areaCm2', 'cm²')],
      ...(s.stripeCount ? [['stripeWidth', avg('stripeWidthMm', 'mm')], ['stripeDirection', avg('stripeDirectionDeg', '°')]] : []),
      ['outlined', n('outlinedCount')], ['edges', n('edgeCount')],
      ...(s.centerOnlyCount ? [['centresOnly', n('centerOnlyCount')]] : []),
    ])}</dl>
    <h4>${label('byKind')}</h4>
    <dl>${rows(kinds.filter(kind => !structures.includes(kind) || s[kind + 'Count'] || cfg.target === kind).map(kind => [kind, n(kind + 'Count') + ' / ' + n(kind + 'DensityPer100Cm2')]))}</dl>
    <h4>${label('size')}</h4>
    <dl>${rows([['length', avg('meanLengthMm', 'mm')], ['width', avg('meanWidthMm', 'mm')], ['area', avg('meanAreaMm2', 'mm²')]])}</dl>
    <h4>${label('shape')}</h4>
    <dl>${rows([...shapes.map(k => [k === 'unknown' ? 'otherShape' : k, n(k === 'unknown' ? 'unknownShapeCount' : k + 'Count')]),
      ['unknownPct', pct('unknownShapePct')], ['diamonds', pct('diamondPct')], ['elongation', n('meanElongation')], ['circularity', n('meanCircularity')],
      ['solidity', n('meanSolidity')], ['fill', n('meanFill')], ['diversity', n('shapeDiversity')]])}</dl>
    <h4>${label('orientation')}</h4>
    <dl>${rows([['oriented', n('orientedCount')], ['transverse', pct('transversePct')],
      ['axial', pct('axialPct')], ['oblique', pct('obliquePct')], ['balance', n('directionBalance', 3)],
      ['strength', n('orientationStrength', 3)], ['dispersion', s.dispersionDeg == null ? '—' : n('dispersionDeg') + '°']])}</dl>
    <h4>${label('spacing')}</h4>
    <dl>${rows([['aggregation', n('aggregationRatio')],
      ['bands', n('bandCount')], ['membership', pct('bandMembershipPct')],
      ['continuity', pct('bandContinuityPct')]])}</dl>
    <h4>${label('options')}</h4>
    <dl>${rows([['method', run ? label(run.method) : label('manual')], ['target', label(cfg.target)], ['tone', label(cfg.tone)],
      ...(structures.includes(cfg.target) ? [] : [['range', value(cfg.minMm) + '–' + value(cfg.maxMm) + ' mm']]), ['sensitivity', cfg.sensitivity],
      ['axis', value(cfg.axisDeg) + '°'], ['margin', value(cfg.marginMm) + ' mm'],
      ['examplesCount', run?.examples.length ?? 0]])}</dl>`;
}
