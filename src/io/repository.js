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
  pattern: sampleFolder + '/MCS 26 (3).jpg',
};

// These original field photos still include the printed scales. Newly added
// quadrats are rectified irrespective of the extension or an _overlay suffix.
const originals = new Set([
  'test_images/35_1_KTT_D (2).jpg',
  'test_images/35_1_KTT_É (1).jpg',
  'test_images/35_2_CS_É (2).jpg',
  'test_images/35_40_CS_É.jpg',
  'test_images/IMG_20260922_1_CS_D.jpg',
]);

const patternSamples = new Set([
  demoPaths.pattern,
  'test_images/FNY 15 (2).jpg',
  'test_images/ecetfa 17 (2).jpg',
  'test_images/EH 15 (3).jpg',
  'test_images/B 26 (2).jpg',
]);
export const isPatternSample = path => patternSamples.has(path);

export function repositoryWidth(path) {
  if (path === demoPaths.analysis) return 10;
  return path.startsWith(sampleFolder + '/') && !originals.has(path) && imageFormat({ name: path })
    ? 10
    : null;
}

// Follow the workflow order, keeping the example used in the tour first within 4/b.
export function sampleGroups(files, folder) {
  const groups = { originals: [], rectifiedSamples: [], patterns: [], sessions: [] };
  for (const path of patternSamples) {
    const name = path.slice(sampleFolder.length + 1);
    if (folder === sampleFolder && files.includes(name)) groups.patterns.push(name);
  }
  for (const name of files) {
    const path = folder + '/' + name;
    if (isPatternSample(path)) continue;
    if (/\.bark$/i.test(name)) groups.sessions.push(name);
    else if (repositoryWidth(path)) groups.rectifiedSamples.push(name);
    else groups.originals.push(name);
  }
  return Object.entries(groups).filter(([, names]) => names.length);
}
