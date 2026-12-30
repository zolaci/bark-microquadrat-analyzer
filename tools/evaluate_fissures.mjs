// Offline development audit. Run from the project root with ImageMagick installed.
// Coordinates are visual estimates in percent of width and height from top left.
// Each image has 12 fissure and 12 ridge points, no independent side labels.
// Only the fit split supplies threshold estimates. No application files are written.
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import rawCv from '@techstark/opencv-js';
import { waitForOpenCV } from '../src/algorithms/opencvLoader.js';
import { runV53 } from '../js/v53/analysis.js';

const { cv } = await waitForOpenCV(rawCv);
const references = JSON.parse(readFileSync(new URL('./fissure_points.json',import.meta.url)));
const fit = process.argv.includes('--fit');
const training = [];

function readPhoto(file) {
  const path = 'learn_images/' + file;
  const bytes = readFileSync(path);
  const width = bytes.readUInt32BE(16), height = bytes.readUInt32BE(20);
  const rgba = execFileSync('convert', [path, '-depth', '8', 'rgba:-'], {maxBuffer:width*height*4});
  return {width, height, data:new Uint8ClampedArray(rgba)};
}

function collect({width, height, data}, points) {
  const mm = width / 100;
  const odd = x => Math.round(mm*x/2)*2+1;
  const radius = Math.round(mm);
  const plane = new cv.Mat(height,width,cv.CV_32FC1), temp = new cv.Mat();
  function mean(x,y) {
    cv.blur(plane, temp, new cv.Size(odd(x),odd(y)));
    return Uint8ClampedArray.from(temp.data32F);
  }
  try {
    let a = plane.data32F;
    for (let i=0; i<a.length; i++) a[i] = data[4*i+1];
    const background = mean(16,6), sides = mean(1.3,2.4), dark = mean(.6,.6);
    a = plane.data32F;
    for (let i=0; i<a.length; i++) a[i] = data[4*i]-data[4*i+1];
    const warm = mean(1,3.2);
    for (const {index, fissure} of points) {
      // Allow for uncertainty in locating the centre of a fine groove.
      const contrasts = [];
      let peak = 0;
      for (let y=-radius; y<=radius; y++) for (let x=-radius; x<=radius; x++) {
        const pos = index + y*width+x;
        peak = Math.max(peak,warm[pos]);
        contrasts.push(dark[pos] / Math.max(1,background[pos]));
      }
      contrasts.sort((a,b) => a-b);
      training.push({fissure, side:sides[index]/Math.max(1,background[index]),
        dark:peak < 18 ? contrasts[Math.floor(.1*contrasts.length)] : null});
    }
  } finally {
    plane.delete();
    temp.delete();
  }
}

function threshold(key) {
  const positives = training.filter(p => p.fissure && p[key] !== null);
  const negatives = training.filter(p => !p.fissure && p[key] !== null);
  let best;
  for (let t=25; t<=100; t+=5) {
    const limit = t/100;
    const sensitivity = positives.filter(p => p[key] < limit).length/positives.length;
    const specificity = negatives.filter(p => p[key] >= limit).length/negatives.length;
    const score = (sensitivity+specificity)/2;
    if (!best || score > best.score) best = {limit,score};
  }
  console.log(key, 'ratio', best.limit, 'calibration points', positives.length + negatives.length);
}

for (const [file, sample] of Object.entries(references)) {
  if (fit && sample.split !== 'fit') continue;
  const image = readPhoto(file);
  const {width,height} = image;
  const points = ['fissure','ridge'].flatMap(label => sample[label].map(([x,y]) => ({
    index: Math.round(y*height/100)*width + Math.round(x*width/100), fissure:label === 'fissure',
  })));
  if (fit) {
    collect(image,points);
    continue;
  }
  const a = runV53(cv,image,{
    pxPerCm:width/10, fissureTone:'Mixed (Dark & Reddish-brown)', analyzeSides:true,
    kernelCm:.05, minAreaCm2:.15, minLineLengthCm:.05, refineLines:true,
    snapshot:{width,height,metadata:{},filename:file},
  });
  if (a.status !== 'ok') throw Error(file+' '+a.status);
  const hits = points.filter(({index,fissure}) => (fissure ? a.fissureMask : a.ridgeMask).data[index]);
  console.log(sample.split, file, a.methodRevision, 'fissure', hits.filter(p => p.fissure).length,
    'ridge', hits.filter(p => !p.fissure).length, 'of 12 each');
}
if (fit) {
  threshold('dark');
  threshold('side');
}
