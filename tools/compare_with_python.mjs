import fs from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
import JSZip from 'jszip';
import rawCv from '@techstark/opencv-js';
import {waitForOpenCV} from '../src/algorithms/opencvLoader.js';
import {runFissurePipelineV50} from '../js/pipeline/analysis_v50.js';
import {analyzePicture} from '../src/algorithms/analyzePicture.js';
import {V50_HEADERS as CSV_HEADERS, buildCsvRow, parseCsv, csvEscape} from '../src/io/csv.js';
import {fromPythonMetadata} from '../src/io/session.js';
import {inventory,stem} from '../src/io/batch.js';

// Decode only the first frame. Pass bytes via stdin, never a user path as an option.
function decode(input, format = 'png') {
  const pam = execFileSync('convert', [format+':-[0]', '-alpha','on','-depth','8',
    '-colorspace','sRGB','-type','TrueColorAlpha','pam:-'], {input,maxBuffer:512*1024*1024});
  const end = pam.indexOf('ENDHDR\n')+7;
  const header = pam.toString('ascii',0,end);
  const width = Number(header.match(/WIDTH (\d+)/)?.[1]);
  const height = Number(header.match(/HEIGHT (\d+)/)?.[1]);
  if (!width || !height || pam.length-end !== width*height*4) throw Error('Invalid image dimensions');
  return {width,height,data:new Uint8ClampedArray(pam.buffer,pam.byteOffset+end,pam.length-end)};
}

function jaccard(a,b) {
  if (!a || !b || a.length !== b.length) throw Error('Missing or incompatible masks');
  let intersection = 0, union = 0;
  for (let i=0;i<a.length;i++) {
    if (a[i] || b[i]) union++;
    if (a[i] && b[i]) intersection++;
  }
  return union ? intersection/union : 1;
}

function spines(fissures,ridges,scale) {
  const segments = [...Object.values(fissures).flat(),...ridges];
  let length = 0;
  for (const points of segments) {
    for (let i=1;i<points.length;i++) {
      length += Math.hypot(points[i][0]-points[i-1][0],points[i][1]-points[i-1][1]);
    }
  }
  return [segments.length,length/scale];
}

export function difference(field, python, web) {
  const a = String(python ?? ''), b = String(web ?? '');
  const numeric = a.trim() && b.trim() && Number.isFinite(+a) && Number.isFinite(+b);
  const delta = numeric ? Math.abs(+a - +b) : null;
  const percent = numeric && +a !== 0 ? 100*delta/Math.abs(+a) : delta === 0 ? 0 : null;
  let status = 'match';
  if (field.endsWith('_Jaccard')) status = +b < 0.95 ? 'unexpected' : +b === 1 ? 'match' : 'within tolerance';
  else if (a !== b && delta !== 0) {
    if (/^[VX]_Index(_Fissure|_Ridge)?$/.test(field)) status = delta !== null && delta <= 1 ? 'within tolerance' : 'unexpected';
    else if (field === 'Spine_Length_cm') status = percent !== null && percent <= 2 ? 'within tolerance' : 'unexpected';
    else status = percent !== null && percent <= 1 ? 'within tolerance' : 'review';
  }
  return [field,a,b,percent === null ? 'n/a' : percent.toFixed(5),status];
}

export async function compare(cv, imageData, session, reference, masks) {
  const s = session;
  const pxPerCm = s.current_pxcm;
  if (!(pxPerCm > 0) || !s.fissure_tone) throw Error('Missing scale or tone');
  const state = {
    imageData,pxPerCm,fissureTone:s.fissure_tone,
    imageInfo:{filename:s.original_path || reference[9]},
    metadata:fromPythonMetadata(s.extra_metadata),
    params:{kernelCm:s.slider_kernel,minAreaCm2:s.slider_area,minSpineLengthCm:s.slider_width,
      analyzeSides:s.analyze_sides,settings:s.spine_settings},
    analysis:{fissureDepths:s.fissure_depths,fissureDepthRecords:s.fissure_depth_records},
  };
  const start = performance.now();
  const result = await analyzePicture(state,(image,params)=>runFissurePipelineV50(cv,image,params));
  const seconds = (performance.now()-start)/1000;
  const row = result.fissureMetrics.length ? buildCsvRow({...state,analysis:result}) : [];
  const rows = CSV_HEADERS.map((key,i)=>difference(key,reference[i],row[i]));
  if (!row.length) rows.push(['Analysis','fissures','no fissures','n/a','unexpected']);
  for (const kind of ['fissure','ridge']) {
    rows.push(difference(kind+'_Jaccard',1,jaccard(masks[kind],result[kind+'Mask'].data)));
  }
  const py = spines(s.fissure_spine_pts,s.ridge_spine_pts,pxPerCm);
  const web = spines(result.fissureSpinePts,result.ridgeSpinePtsList,pxPerCm);
  rows.push(difference('Spine_Count',py[0],web[0]),difference('Spine_Length_cm',py[1],web[1]));
  return {rows,seconds};
}

async function readPair(cv,folder,name) {
  const base = path.join(folder,stem(name));
  const [headers,reference] = parseCsv(await fs.readFile(base+'.csv','utf8'));
  if (headers.join() !== CSV_HEADERS.join() || reference?.length !== 38) throw Error('Expected Python v50 CSV');
  const zip = await JSZip.loadAsync(await fs.readFile(base+'.bark'));
  const session = JSON.parse(await zip.file('session.json').async('string'));
  const embedded = zip.file('image.png');
  const image = embedded ? decode(await embedded.async('nodebuffer'))
    : decode(await fs.readFile(path.join(folder,name)),path.extname(name).slice(1).toLowerCase());
  const masks = {};
  for (const kind of ['fissure','ridge']) {
    const mask = decode(await zip.file(kind+'_mask.png').async('nodebuffer'));
    if (mask.width !== image.width || mask.height !== image.height) throw Error('Mask dimensions differ');
    masks[kind] = Uint8Array.from({length:mask.width*mask.height},(_,i)=>mask.data[4*i]);
  }
  return compare(cv,image,session,reference,masks);
}

export async function validate(folder, output = 'docs') {
  const {pictures,duplicates} = inventory((await fs.readdir(folder,{withFileTypes:true})).filter(f=>f.isFile()));
  if (!pictures.length || duplicates.size) throw Error('Provide pictures with unique stems and paired CSV and .bark files');
  const {cv} = await waitForOpenCV(rawCv);
  const date = new Date().toISOString().slice(0,10);
  const base = path.join(output,'validation_'+date);
  const header = ['Field','Python','Web','Absolute relative difference (%)','Assessment'];
  const csv = [['Picture',...header]];
  const md = ['# Python v50 comparison — '+date,'',
    'Small differences from K-means randomness and OpenCV versions are expected. Review other changes. Unexpected results include V or X differing by more than one, mask Jaccard below 0.95, or combined spine length differing by more than 2%. Jaccard is measured against Python (ideal 1). Relative differences with a zero baseline are undefined unless both values are zero.'];
  const escape = x => String(x).replaceAll('|','&#124;').replace(/[\r\n]/g,' ');
  let failures = 0;
  for (const {name} of pictures) {
    md.push('', '## '+escape(name),'');
    try {
      const {rows,seconds} = await readPair(cv,folder,name);
      md.push('Analysis time '+seconds.toFixed(3)+' s','',header.join(' | '),'--- | --- | --- | --- | ---');
      for (const row of rows) {
        csv.push([name,...row]);
        md.push(row.map(escape).join(' | '));
      }
    } catch (error) {
      failures++;
      md.push('Could not compare '+escape(error.message));
      csv.push([name,'Error','',error.message,'','error']);
    }
  }
  await fs.mkdir(output,{recursive:true});
  await fs.writeFile(base+'.md',md.join('\n')+'\n');
  await fs.writeFile(base+'.csv',csv.map(row=>row.map(csvEscape).join(',')).join('\r\n')+'\r\n');
  if (failures) throw Error(failures+' unreadable pair(s), see '+base+'.md');
  return base;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (!process.argv[2]) throw Error('Usage: node tools/compare_with_python.mjs FOLDER');
  console.log(await validate(process.argv[2]));
}
