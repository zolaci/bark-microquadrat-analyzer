import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, basename, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { performance } from 'node:perf_hooks';
const base=resolve(process.env.BARK_REPO || './repo');
const expected='532df7f743e3231c0f7f3117c17ce66c69bf1334';
const git=(...args)=>execFileSync('git',['-C',base,...args],{encoding:'utf8'}).trim();
const sha=git('rev-parse','HEAD');
if(sha!==expected || git('status','--porcelain','--untracked-files=no'))throw Error('Incorrect or altered analyzer checkout: '+sha);
const src=p=>import(pathToFileURL(join(base,p)));
const { waitForOpenCV }=await src('src/algorithms/opencvLoader.js');
const { runV53 }=await src('js/v53/analysis.js');
const { resultRow }=await src('js/v53/result.js');
const { snapshotRun }=await src('src/algorithms/analyzePicture.js');
const { getState }=await src('src/state/AppState.js');
const { detectPatterns }=await src('src/pattern/detect.js');
const { newPattern, withDetections, defaultSettings }=await src('src/pattern/model.js');
const { patternResults }=await src('src/pattern/results.js');
const { samplingMask }=await src('src/pattern/area.js');
const { buildCsvString }=await src('src/io/csv.js');
const req=createRequire(join(base,'package.json'));
const { cv }=await waitForOpenCV(req('@techstark/opencv-js'));
const cvVersion='4.12.0-release.1';
const [manifestName,outName,split='0/1']=process.argv.slice(2);
if(!manifestName||!outName)throw Error('Usage: node run.mjs manifest.json output-directory [shard/number-of-shards]');
const manifest=resolve(manifestName), out=resolve(outName);
const [shard,nshards]=split.split('/').map(Number);
const entries=JSON.parse(readFileSync(manifest,'utf8'));
if(!Array.isArray(entries)||!Number.isInteger(shard)||!Number.isInteger(nshards)||shard<0||shard>=nshards) throw Error('Bad manifest or shard.');
mkdirSync(out,{recursive:true});
const env={...process.env,MAGICK_THREAD_LIMIT:'1',OMP_NUM_THREADS:'1'};
const mag=(args,input,maxBuffer)=>execFileSync('magick',['-limit','thread','1',...args],{input,maxBuffer,env,timeout:60000});
const savePng=(name,data,w,h,format='gray')=>mag(['-size',w+'x'+h,'-depth','8',format+':-','-strip',name],Buffer.from(data),128*1024);
const hash=x=>createHash('sha256').update(x).digest('hex');
const toneValues={mixed:'Mixed (Dark & Reddish-brown)',dark:'Dark',warm:'Reddish-brown',light:'Light'};
function readPicture(input){
  const decoded=mag([input+'[0]','-auto-orient','-colorspace','sRGB','-alpha','on','-depth','8','pam:-'],undefined,130*1024*1024);
  const marker=Buffer.from('ENDHDR\n');
  const stop=decoded.indexOf(marker);
  const header=decoded.subarray(0,stop).toString('ascii');
  const w=Number(header.match(/\bWIDTH (\d+)/)?.[1]),h=Number(header.match(/\bHEIGHT (\d+)/)?.[1]),depth=Number(header.match(/\bDEPTH (\d+)/)?.[1]);
  if(!w||!h||depth!==4||decoded.length-stop-marker.length!==w*h*4)throw Error('Invalid PAM RGBA raster: '+header);
  return {width:w,height:h,data:new Uint8ClampedArray(decoded.subarray(stop+marker.length))};
}
function overlay(image,masks){
  const {data,width,height}=image,n=width*height,rgba=Uint8Array.from(data);
  const f=masks.fissureMask?.data,s=masks.sideMask?.data;
  for(let i=0;i<n;++i){
    const c=f?.[i]?[255,100,35]:s?.[i]?[27,160,230]:null;
    if(!c)continue;
    for(let b=0;b<3;++b)rgba[i*4+b]=Math.round(rgba[i*4+b]*.48+c[b]*.52);
  }
  return rgba;
}
for(const [i,row] of entries.entries()){
 if(i%nshards!==shard)continue;
 const {id}=row;
 if(!/^[a-zA-Z0-9._-]+$/.test(id)||id==='.'||id==='..'){console.log(JSON.stringify({id,error:'invalid id'}));continue;}
 const dir=join(out,id);mkdirSync(dir,{recursive:true});
 const filename=resolve(dirname(manifest),row.path);
 const note={id,commit:sha,opencv:cvVersion,node:process.version,source_file:basename(filename),width_nominal_cm:row.nominalWidthCm??10};
 if(process.env.RESUME==='1'&&existsSync(join(dir,'result.json')))continue;
 try {
  const img=readPicture(filename),{width,height,data}=img;
  const pxPerCm=width/note.width_nominal_cm,imageInfo={filename:basename(filename),width,height};
  const metadata={id,...(row.species?{species:row.species}:{})};
  const params={...getState().params,...row.fissureSettings};
  const tone=row.fissureTone??'mixed';
  const fissureTone=toneValues[tone]??tone;
  const baseState={imageInfo,imageData:img,pxPerCm,params,metadata,fissureTone,overlays:getState().overlays};
  Object.assign(note,{input_sha256:hash(readFileSync(filename)),rgba_sha256:hash(Buffer.from(data)),width,height,pxPerCm});
  const modeA=row.runA!==false,modeB=row.runB!==false;
  let analysis,pattern;
  if(modeA)try{
   const t=performance.now();
   analysis=runV53(cv,img,snapshotRun(baseState));
   note.a={elapsed_ms:Math.round(performance.now()-t),status:analysis.status,parameters:analysis.paramsUsed,metrics:resultRow(analysis)};
   for(const name of ['fissureMask','ridgeMask','sideMask','fissureSkeleton','ridgeSkeleton'])if(analysis[name]?.data){
    const nd=analysis[name].data;
    savePng(join(dir,name+'.png'),nd.some(x=>x===255)?nd:nd.map(x=>x?255:0),width,height);
   }
   if(analysis.fissureMask?.data)savePng(join(dir,'4a-overlay.png'),overlay(img,analysis),width,height,'rgba');
   writeFileSync(join(dir,'4a-native.csv'),buildCsvString({...baseState,analysis}));
   writeFileSync(join(dir,'4a-lines.json'),JSON.stringify({fissureBottomPts:analysis.fissureBottomPts,ridgeTopPtsList:analysis.ridgeTopPtsList,vxRecords:analysis.vxRecords,fissureMetrics:analysis.fissureMetrics}));
  }catch(e){note.a={...(note.a??{}),error:String(e),stack:e.stack};}
  if(modeB)try{
   const settings={...defaultSettings,...row.patternSettings,...(row.patternTarget?{target:row.patternTarget}:{})};
   const t=performance.now();
   const raw=detectPatterns(img,pxPerCm,settings,[],()=>{},samplingMask(analysis,settings.area));
   pattern=withDetections(newPattern(settings),raw,width,height);
   const pstat=patternResults({...baseState,analysis,pattern});
   const objects=pstat.entries.map(({object,center,inside,edge,reportedShape,band})=>({...object,center,inside,edge,reportedShape,band}));
   note.b={elapsed_ms:Math.round(performance.now()-t),status:'ok',settings,run:pattern.run,raw_proposals:raw.objects.length,metrics:pstat.summary,objects};
   writeFileSync(join(dir,'4b-native.csv'),buildCsvString({...baseState,pattern}));
  }catch(e){note.b={...(note.b??{}),error:String(e),stack:e.stack};}
  if(analysis&&pattern)writeFileSync(join(dir,'combined-native.csv'),buildCsvString({...baseState,analysis,pattern}));
 }catch(e){note.error=String(e);note.stack=e.stack;}
 writeFileSync(join(dir,'result.json'),JSON.stringify(note,null,2));
 console.log(JSON.stringify({id,a:note.a?.status,b:note.b?.status,fa:note.a?.metrics?.Total_Fissures,cover:note.a?.metrics?.Fissure_Coverage_pct,pb:note.b?.objects?.length,aError:note.a?.error,bError:note.b?.error,error:note.error}));
}
