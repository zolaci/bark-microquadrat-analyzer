import { imageFormat } from '../image/formats.js';

const project = 'zolaci/bark-microquadrat-analyzer';
export const treeUrl = 'https://api.github.com/repos/' + project + '/git/trees/main?recursive=1';
export function rawUrl(path) {
  return (
    'https://raw.githubusercontent.com/' +
    project +
    '/main/' +
    path.split('/').map(encodeURIComponent).join('/')
  );
}

export function supportedPaths(tree) {
  return tree
    .filter(
      ({ type, path }) =>
        type === 'blob' &&
        !/^(?:node_modules|dist|public)\//.test(path) &&
        !path.split('/').some((part) => !part || part.startsWith('.')) &&
        (/\.bark$/i.test(path) || imageFormat({ name: path })),
    )
    .map((entry) => entry.path);
}

// Only show folders containing files the analyzer can open.
export function listing(paths, folder) {
  const prefix = folder ? folder + '/' : '';
  const dirs = new Set(),
    files = [];
  for (const path of paths) {
    if (!path.startsWith(prefix)) continue;
    const [name, child] = path.slice(prefix.length).split('/');
    if (child) dirs.add(name);
    else files.push(name);
  }
  return { folders: [...dirs].sort(), files: files.sort() };
}

// This calibration belongs to the repository path, never to a local filename.
export const sampleFolder = 'test_images';
export const demoFolder = 'demo';
export const demoPaths = {
  rectification: demoFolder + '/for_rectification.jpg',
  analysis: demoFolder + '/for_analysis.png',
  pattern: demoFolder + '/for_pattern_analysis.jpg',
};

const inSamples = path => path.startsWith(sampleFolder + '/') && !!imageFormat({ name: path });
export const isPatternSample = path => path === demoPaths.pattern ||
  (inSamples(path) && /_pattern\.[^.]+$/i.test(path));
export const isCombinedSample = path => inSamples(path) && /_fissure\+pattern\.[^.]+$/i.test(path);

// The 46 cm oak file still contains the entire measuring frame. Keep the
// suffix grouping but avoid applying a false calibration to this photograph.
const framedOak = 'test_images/Quercus_pubescens_DBH_46_fissure.jpg';
export function repositoryWidth(path) {
  if (path === demoPaths.analysis || path === demoPaths.pattern) return 10;
  if (!inSamples(path) || path === framedOak || /_rectification\.[^.]+$/i.test(path)) return null;
  return 10;
}

// Suggested starting settings are confined to the repository picker. Neither
// classification nor local imports infer a species from the filename.
export function samplePlan(path) {
  if (!inSamples(path)) return null;
  const name = path.split('/').pop();
  if (isCombinedSample(path)) {
    const grooves = /^Broussonetia_papyrifera_/i.test(name);
    return { tone: 'Reddish-brown (combined bark)', sides: !grooves,
      area: grooves ? 'fissure' : 'ridge', target: grooves ? 'warmLenticel' : 'acrossLenticel' };
  }
  return /^(Gingko|Ginkgo)_biloba_/i.test(name) ? { tone: 'Light', sides: false } : null;
}

export function sampleGroups(files, folder) {
  const groups = { originals: [], rectifiedSamples: [], patterns: [], combined: [], sessions: [] };
  for (const name of files) {
    const path = folder + '/' + name;
    if (/\.bark$/i.test(name)) groups.sessions.push(name);
    else if (isCombinedSample(path)) groups.combined.push(name);
    else if (isPatternSample(path)) groups.patterns.push(name);
    else if (repositoryWidth(path) || path === framedOak) groups.rectifiedSamples.push(name);
    else groups.originals.push(name);
  }
  return Object.entries(groups).filter(([, names]) => names.length);
}
