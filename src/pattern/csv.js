import { csvEscape, downloadCsv } from '../io/csv.js';
import { APP_VERSION } from '../../js/config/citation.js';
import { patternResults, patternSummaries } from './results.js';

function csv(headers, records) {
  const field = v => csvEscape(typeof v === 'string' && /^\s*[=+@-]/.test(v) ? "'" + v : v);
  return [headers, ...records.map(row => headers.map(k => row[k]))]
    .map(values => values.map(field).join(',')).join('\r\n') + '\r\n';
}

export function patternCSV(state, objects = false) {
  const { pattern, metadata = {}, imageInfo, pxPerCm } = state;
  const { run, settings } = pattern;
  const results = patternResults(state);
  const common = {
    image: imageInfo.filename, sampleId: metadata.id, species: metadata.species,
    aspect: metadata.orientation, dbhCm: metadata.dbh_cm, circumferenceCm: metadata.circumference_cm,
    barkThicknessMm: metadata.bark_thickness_mm, comment: metadata.comment,
    version: APP_VERSION, patternVersion: pattern.version,
    imageWidthPx: imageInfo.width, imageHeightPx: imageInfo.height, pxPerCm,
    ...settings, detectionRun: !!run, method: run?.method, detectionAxisDeg: run?.axisDeg, truncated: run?.truncated ?? false,
    examplesUsed: run?.examples.length ?? 0, proposed: run?.found ?? null,
    accepted: results.accepted, pending: results.pending, rejected: results.rejected,
  };
  if (!objects) {
    const sets = patternSummaries(state);
    const rows = Object.entries(sets).map(([scope, summary]) => ({ ...common, scope, ...summary }));
    return csv(Object.keys(rows[0]), rows);
  }
  const metrics = ['lengthMm', 'widthMm', 'areaMm2', 'perimeterMm', 'elongation', 'fill',
    'circularity', 'solidity', 'angleDeg', 'direction'];
  const headers = [...Object.keys(common), 'id', 'status', 'source', 'kind', 'suggestedKind',
    'score', 'measuredShape', 'shape', 'shapeOverride', 'centerXmm', 'centerYmm', 'inFrame',
    'edge', 'inclusiveBand', ...metrics];
  const rows = results.entries.map(({ object, center, shape, inside, band, ...m }) => ({
    ...common, id: object.id, status: object.status, source: object.source, kind: object.kind,
    suggestedKind: object.proposal?.kind, score: object.score, measuredShape: shape,
    shape: object.shapeOverride ?? shape, shapeOverride: object.shapeOverride,
    centerXmm: center[0] * 10 / pxPerCm, centerYmm: center[1] * 10 / pxPerCm,
    inFrame: inside, inclusiveBand: band, ...m,
  }));
  return csv(headers, rows);
}

export function exportPatterns(state, objects) {
  const name = state.imageInfo.filename.replace(/\.[^.]+$/, '');
  downloadCsv(patternCSV(state, objects), name + (objects ? '_pattern_objects.csv' : '_pattern_summary.csv'));
}
