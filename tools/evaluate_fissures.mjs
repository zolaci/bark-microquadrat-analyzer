// Offline checks from the project root. Requires ImageMagick. All photos
// are rectified and 10 cm wide. Pass filename fragments to limit the run.
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import rawCv from '@techstark/opencv-js';
import { waitForOpenCV } from '../src/algorithms/opencvLoader.js';
import { runV53 } from '../js/v53/analysis.js';
import { detectPatterns } from '../src/pattern/detect.js';
import { contains } from '../src/pattern/model.js';

const { cv } = await waitForOpenCV(rawCv);
const references = JSON.parse(readFileSync(new URL('./fissure_points.json',import.meta.url)));
const filters = process.argv.slice(2);
const samples = Object.entries(references).filter(([f]) => !filters.length || filters.some(s => f.includes(s)));
if (!samples.length) throw Error('No matching field photos. Pass filename fragments or omit the filters.');

function readPhoto(file) {
  const path = 'learn_images/' + file;
  const [width,height] = execFileSync('identify', ['-format','%w %h',path], {encoding:'utf8'}).split(' ').map(Number);
  const rgba = execFileSync('convert', [path,'-depth','8','rgba:-'], {maxBuffer:width*height*4});
  return {width, height, data:new Uint8ClampedArray(rgba)};
}

// A centre may fall inside or within 1 mm of the outline. Find a maximum
// matching so even a large merged patch can receive credit only once.
function near(points, [x,y], radius) {
  if (contains(points,[x,y])) return true;
  return points.some(([a,b], i) => {
    const [c,d] = points[(i+1)%points.length];
    const u = c-a, v = d-b;
    const t = Math.max(0, Math.min(1, ((x-a)*u+(y-b)*v)/(u*u+v*v || 1)));
    return Math.hypot(x-a-t*u,y-b-t*v) <= radius;
  });
}

function matched(centres,objects,radius) {
  const links = centres.map(p => objects.flatMap(({points},i) => near(points,p,radius) ? [i] : []));
  const owner = new Map();
  function pair(i,seen) {
    for (const j of links[i]) {
      if (seen.has(j)) continue;
      seen.add(j);
      if (!owner.has(j) || pair(owner.get(j),seen)) {
        owner.set(j,i);
        return true;
      }
    }
    return false;
  }
  for (let i=0; i<centres.length; i++) pair(i,new Set());
  return owner.size;
}

for (const [file, {settings,centres,...labels}] of samples) {
  const image = readPhoto(file);
  const {width,height} = image;
  const pxPerCm = width/10;
  if (settings.target) {
    const {objects} = detectPatterns(image,pxPerCm,settings);
    const marks = centres.map(([x,y]) => [x*width/100,y*height/100]);
    const hits = marks.length ? matched(marks,objects,width/100)+'/'+marks.length : 'unscored';
    console.log(file, '4/b', settings.target, 'outlines',objects.length,'matched',hits);
    continue;
  }
  const a = runV53(cv,image,{
    ...settings, pxPerCm, minLineLengthCm:.05, refineLines:true,
    snapshot:{width,height,metadata:{},filename:file},
  });
  if (a.status !== 'ok') throw Error(file+' '+a.status);
  const scores = Object.entries(labels).map(([label,points]) => {
    const hits = points.filter(([x,y]) => {
      const i = Math.round(y*height/100)*width + Math.round(x*width/100);
      return label === 'nonFissure' ? !a.fissureMask.data[i] : a[label+'Mask'].data[i];
    });
    return label+' '+hits.length+'/'+points.length;
  });
  console.log(file, '4/a', a.methodRevision, settings.fissureTone, 'sides',settings.analyzeSides,...scores);
}
