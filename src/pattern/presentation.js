import { t, getLanguage } from '../i18n/index.js';
import { kinds, shapes } from './model.js';
import { patternResults } from './results.js';

export const label = (name, args) => t('pattern.' + name, args);

function value(number, digits = 2) {
  if (!Number.isFinite(number)) return '—';
  return (number || 0).toLocaleString(getLanguage(), { maximumFractionDigits: digits });
}

const button = (action, disabled = false, style = '') =>
  `<button id="pattern-${action}" data-action="${action}" class="panel-btn ${style}" ${disabled ? 'disabled' : ''}>${label(action)}</button>`;

function select(name, options, selected, title) {
  const values = options.map(key => `<option value="${key}" ${key === selected ? 'selected' : ''}>${label(key)}</option>`);
  return `<label><span>${title}</span><select id="pattern-${name}" class="panel-select">${values.join('')}</select></label>`;
}

function measurements(entry) {
  const { object, lengthMm, widthMm, areaMm2, direction, angleDeg, shape, inside } = entry;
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
        label('shape') + ' · ' + label(shape)) : ''}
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
        ${button('accept', o.status === 'accepted', 'success')}${button('reject', o.status === 'rejected')}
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
  return `<div class="pattern-head"><span>${counts}</span>${button('done')}</div>
    ${results && state.pattern.run?.truncated ? '<p class="pattern-warning">' + label('limit') + '</p>' : ''}
    ${controls}`;
}

function row(title, detail) {
  return `<div><dt>${title}</dt><dd>${detail}</dd></div>`;
}

export function statisticsHTML(state) {
  const { summary: s, accepted, pending, rejected } = patternResults(state);
  const { settings: cfg, run } = state.pattern;
  const rows = (items) => items.map(([name, v]) => row(label(name), v)).join('');
  const n = (k, digits = 2) => value(s[k], digits);
  const pct = k => s[k] == null ? '—' : n(k, 1) + '%';
  const mm = k => s[k] == null ? '—' : n(k) + ' mm';
  const avg = (k, unit) => s['mean' + k] == null ? '—' :
    ['mean', 'median', 'iqr'].map(prefix => n(prefix + k)).join(' / ') + ' ' + unit;
  return `<h3>${t('section.pattern')}</h3>
    <p class="pattern-help">${label('counts', { accepted, pending, rejected })}</p>
    ${pending ? '<p class="pattern-warning">' + label('provisional') + '</p>' : ''}
    ${run?.truncated ? '<p class="pattern-warning">' + label('limit') + '</p>' : ''}
    <div class="pattern-totals">
      <div><b>${n('count')}</b>${label('count')}</div>
      <div><b>${n('densityPer100Cm2')}</b>/ 100 cm²</div>
      <div><b>${pct('coveragePct')}</b>${label('coverage')}</div>
    </div>
    ${s.centerOnlyCount ? '<p class="pattern-warning">' + label('incomplete') + '</p>' : ''}
    <dl>${rows([['window', n('areaCm2') + ' cm²'], ['densityM2', n('densityPerM2')],
      ['outlined', n('outlinedCount')], ['edges', n('edgeCount')]])}</dl>
    <h4>${label('byKind')}</h4>
    <dl>${rows(kinds.map(kind => [kind, n(kind + 'Count') + ' / ' + n(kind + 'DensityPer100Cm2')]))}</dl>
    <h4>${label('size')}</h4>
    <dl>${rows([['length', avg('LengthMm', 'mm')], ['width', avg('WidthMm', 'mm')], ['area', avg('AreaMm2', 'mm²')]])}</dl>
    <h4>${label('shape')}</h4>
    <dl>${rows([...shapes.map(k => [k, n(k === 'unknown' ? 'unknownShapeCount' : k + 'Count')]),
      ['unknownPct', pct('unknownShapePct')], ['diamonds', pct('diamondPct')], ['elongation', n('meanElongation')], ['circularity', n('meanCircularity')],
      ['solidity', n('meanSolidity')], ['fill', n('meanFill')], ['diversity', n('shapeDiversity')]])}</dl>
    <h4>${label('orientation')}</h4>
    <dl>${rows([['oriented', n('orientedCount')], ['transverse', pct('transversePct')],
      ['axial', pct('axialPct')], ['oblique', pct('obliquePct')], ['balance', n('directionBalance', 3)],
      ['strength', n('orientationStrength', 3)], ['dispersion', s.dispersionDeg == null ? '—' : n('dispersionDeg') + '°']])}</dl>
    <h4>${label('spacing')}</h4>
    <dl>${rows([['nearest', mm('nearestNeighborMm')], ['aggregation', n('aggregationRatio')],
      ['bands', n('bandCount')], ['membership', pct('bandMembershipPct')],
      ['distance', mm('bandSpacingMm')], ['continuity', pct('bandContinuityPct')]])}</dl>
    <h4>${label('options')}</h4>
    <dl>${rows([['method', run ? label(run.method) : label('manual')], ['target', label(cfg.target)], ['tone', label(cfg.tone)],
      ['range', value(cfg.minMm) + '–' + value(cfg.maxMm) + ' mm'], ['sensitivity', cfg.sensitivity],
      ['axis', value(cfg.axisDeg) + '°'], ['margin', value(cfg.marginMm)],
      ['examplesCount', run?.examples.length ?? 0]])}</dl>
    <p class="pattern-help">${label('scope')}</p>`;
}
