import { kinds } from './model.js';
import { patternResults, patternSummaries } from './results.js';

// One record per quadrat. The main measurements include all pending
// proposals, matching Statistics. Keep reviewed measurements alongside them
// so a partially reviewed photograph is useful without a second CSV row.
const metrics = [
  'areaCm2', 'count', 'densityPer100Cm2', 'densityPerM2', 'coveragePct',
  'outlinedCount', 'centerOnlyCount', 'edgeCount',
  ...kinds.flatMap(k => [k + 'Count', k + 'DensityPer100Cm2', k + 'DensityPerM2']),
  'meanLengthMm', 'meanWidthMm', 'meanAreaMm2',
  'roundCount', 'ellipseCount', 'diamondCount', 'irregularCount', 'unknownShapeCount',
  'unknownShapePct', 'diamondPct', 'shapeDiversity', 'meanElongation', 'meanCircularity',
  'meanSolidity', 'meanFill', 'orientedCount', 'transversePct', 'axialPct', 'obliquePct',
  'directionBalance', 'orientationStrength', 'dispersionDeg',
  'stripeWidthMm', 'stripeDirectionDeg',
  'aggregationRatio', 'bandCount', 'bandMembershipPct', 'bandContinuityPct',
];

const options = [
  'version', 'imageWidthPx', 'imageHeightPx', 'area', 'target', 'tone', 'minMm', 'maxMm',
  'sensitivity', 'axisDeg', 'marginMm', 'useExamples', 'detectionRun', 'method',
  'detectionAxisDeg', 'truncated', 'examplesUsed', 'proposed', 'accepted', 'pending', 'rejected',
];

const column = key => 'Pattern_' + key.replace('unknownShape', 'otherShape');
export const PATTERN_HEADERS = [
  ...options.map(column),
  ...metrics.map(column),
  ...metrics.map(key => column('reviewed_' + key)),
];

export function patternValues(state) {
  const { pattern, imageInfo } = state;
  const { run, settings } = pattern;
  const { accepted, pending, rejected } = patternResults(state);
  const fields = {
    ...settings, version: pattern.version, area: settings.area ?? 'whole',
    imageWidthPx: imageInfo.width, imageHeightPx: imageInfo.height,
    detectionRun: !!run, method: run?.method, detectionAxisDeg: run?.axisDeg,
    truncated: run?.truncated ?? false, examplesUsed: run?.examples.length ?? 0,
    proposed: run?.found, accepted, pending, rejected,
  };
  const { inclusive, reviewed } = patternSummaries(state);
  return [
    ...options.map(key => fields[key]),
    ...metrics.map(key => inclusive[key]),
    ...metrics.map(key => reviewed[key]),
  ];
}
