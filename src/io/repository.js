import { imageFormat } from '../image/formats.js';

// Only bundled files receive automatic calibration.
export const sampleFolder = 'test_images';
const demoFolder = 'demo';
export const demoPaths = {
  rectification: demoFolder + '/for_rectification.jpg',
  analysis: demoFolder + '/for_analysis.png',
  combined: demoFolder + '/for_combined_analysis.jpg',
  pattern: demoFolder + '/for_pattern_analysis.jpg',
};

const flatName = name => !!name && !name.startsWith('.') && !/[/\\]/.test(name);
const inSamples = path => path.startsWith(sampleFolder + '/') &&
  flatName(path.slice(sampleFolder.length + 1)) && !!imageFormat({ name: path });
export const isPatternSample = path => path === demoPaths.pattern ||
  (inSamples(path) && /_pattern\.[^.]+$/i.test(path));
export const isCombinedSample = path => inSamples(path) && /_fissure\+pattern\.[^.]+$/i.test(path);

export function repositoryWidth(path) {
  if (path === demoPaths.analysis || path === demoPaths.pattern || path === demoPaths.combined) return 10;
  if (!inSamples(path) || /_rectification\.[^.]+$/i.test(path)) return null;
  return 10;
}

// Suggested starting settings are confined to the sample picker. Neither
// classification nor local imports infer a species from the filename.
export function samplePlan(path) {
  if (!inSamples(path)) return null;
  const name = path.split('/').pop();
  if (isCombinedSample(path)) {
    const grooves = /^Broussonetia_papyrifera_/i.test(name);
    return { tone: 'Reddish-brown', sides: !grooves,
      area: grooves ? 'fissure' : 'ridge', target: grooves ? 'warmLenticel' : 'acrossLenticel' };
  }
  return /^(Gingko|Ginkgo)_biloba_/i.test(name) ? { tone: 'Light', sides: false } : null;
}

export function sampleLabel(name) {
  const title = name.replace(/\.[^.]+$/, '')
    .replace(/_(?:rectification|fissure(?:\+pattern)?|pattern)$/i, '')
    .replace(/_DBH_?(\d+(?:[.,]\d+)?)$/i, ', DBH=$1 cm')
    .replaceAll('_', ' ');
  return title.replace(/^Gingko /, 'Ginkgo ');
}

export function sampleGroups(files) {
  const groups = { originals: [], rectifiedSamples: [], patterns: [], combined: [], sessions: [] };
  for (const name of files) {
    if (!flatName(name)) continue;
    const path = sampleFolder + '/' + name;
    if (/\.bark$/i.test(name)) groups.sessions.push(name);
    else if (!inSamples(path)) continue;
    else if (isCombinedSample(path)) groups.combined.push(name);
    else if (isPatternSample(path)) groups.patterns.push(name);
    else if (repositoryWidth(path)) groups.rectifiedSamples.push(name);
    else groups.originals.push(name);
  }
  return Object.entries(groups).filter(([, names]) => names.length);
}
