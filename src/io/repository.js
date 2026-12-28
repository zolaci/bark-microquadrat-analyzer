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
};
export function repositoryWidth(path) {
  if (path === demoPaths.analysis) return 10;
  return path.startsWith(sampleFolder + '/') && /_overlay\.[^.]+$/i.test(path) && imageFormat({ name: path })
    ? 10
    : null;
}
