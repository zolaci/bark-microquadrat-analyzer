// Opt-in only. Keep both paths outside Git. Requires ImageMagick 6.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, realpathSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import rawCv from '@techstark/opencv-js';
import { waitForOpenCV } from '../src/algorithms/opencvLoader.js';
import { runV53 } from '../js/v53/analysis.js';
import { detectPatterns } from '../src/pattern/detect.js';
import { defaultSettings } from '../src/pattern/model.js';
import { samplePlan } from '../src/io/repository.js';

const [root, out, scope='all'] = process.argv.slice(2);
if (!root || !out || !['all','B','V','C','scale'].includes(scope))
  throw Error('node tools/replay_focus.mjs /private/fixture-dir /private/output-dir [all|B|V|C|scale]');
const repo = realpathSync(process.cwd());
function external(path) {
  let parent=resolve(path);
  while (!existsSync(parent)) parent=resolve(parent,'..');
  const actual=realpathSync(parent);
  return actual!==repo && !actual.startsWith(repo+'/');
}
if (!external(root) || !external(out)) throw Error('Use private input and output directories outside this checkout.');
const manifest = JSON.parse(readFileSync(join(root, 'manifest.json')));
const hash = data => createHash('sha256').update(data).digest('hex');
const tones = { mixed:'Mixed (Dark & Reddish-brown)', dark:'Dark', light:'Light' };
const expected = new Set('B025 B026 B027 B028 B030 B031 B035 B039 B040 B057 B060 B061 V051 V052 V053 V054 V055 V071 V072 V073 V074'.split(' '));
const problems = [];
const cases = manifest.map(m => {
  if (!expected.delete(m.id) || m.nominalWidthCm!==10) throw Error('Invalid or duplicate case '+m.id);
  const path = join(root, 'images', m.id+'.jpg');
  if (!existsSync(path)) problems.push('Missing '+m.id);
  else if (hash(readFileSync(path)) !== m.input_sha256) problems.push('Input mismatch '+m.id);
  return {id:m.id,path,cm:m.nominalWidthCm,tone:tones[m.fissureTone],
    pattern:{target:m.patternTarget,...m.patternSettings}};
});
if (expected.size) problems.push('Missing manifest entries '+[...expected].join(', '));
if (problems.length) throw Error(problems.join('\n'));
for (const name of readdirSync('test_images').filter(n => /_(fissure|pattern|fissure\+pattern)\.(jpg|png)$/i.test(n))) {
  const path = join('test_images',name), plan = samplePlan(path);
  cases.push({id:'C-'+name.split('_DBH')[0]+'-'+name.split('_')[3],path,cm:10,tone:plan?.tone ?? tones.mixed,
    sides:plan?.sides ?? false, pattern:{target:plan?.target ?? 'lenticel',tone:'light'}});
}
const {cv} = await waitForOpenCV(rawCv);
mkdirSync(out,{recursive:true});
for (const {id,path,cm,tone,sides=false,pattern} of cases) {
  if (!['all','scale'].includes(scope) && !id.startsWith(scope)) continue;
  const [width,height] = execFileSync('identify',['-format','%w %h',path]).toString().split(' ').map(Number);
  const data = new Uint8ClampedArray(execFileSync('convert',[path,'-depth','8','rgba:-'],{maxBuffer:128<<20}));
  const image = {width,height,data}, pxPerCm=width/cm;
  const settings = {kernelCm:0.05,minAreaCm2:0.15,minLineLengthCm:0.05,analyzeSides:sides,
    refineLines:true,pxPerCm,fissureTone:tone};
  const config = {...defaultSettings,...pattern};
  const output = {id,width,height,input:hash(readFileSync(path)),settings,config};
  const file=join(out,id);
  if (existsSync(file+'.json') || existsSync(file+'.mask')) throw Error('Use a fresh output directory for '+id);
  if (scope!=='scale' && !id.startsWith('V')) {
    const a=runV53(cv,image,settings);
    const mask=a.fissureMask?.data ?? new Uint8Array(width*height);
    output.cover=mask.reduce((n,v)=>n+Number(!!v),0)/mask.length;
    output.status=a.status;
    output.maskHash=hash(mask);
    output.bottomHash=hash(a.fissureSkeleton?.data ?? new Uint8Array());
    writeFileSync(file+'.mask',mask);
  }
  if (scope!=='scale' && !id.startsWith('B')) {
    output.result=detectPatterns(image,pxPerCm,config);
    output.patternHash=hash(JSON.stringify(output.result));
  }
  output.scale=detectPatterns(image,pxPerCm,{...defaultSettings,target:'scale',tone:'both'});
  writeFileSync(file+'.json',JSON.stringify(output));
  console.log(id, width,height,output.status ?? '-',output.cover?.toFixed(4) ?? '-',output.result?.method ?? '-',output.result?.objects.length ?? '-',output.scale.objects.length);
}
