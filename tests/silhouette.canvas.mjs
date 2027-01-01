// Node用の実画像テスト。@napi-rs/canvas を使い、ブラウザなしで実行する。
import {createRequire} from 'node:module';
import {resolveObjectURL} from 'node:buffer';
import assert from 'node:assert/strict';
import {themeSheetImages} from '../js/theme-sheet.js';
import {createProject,IMAGE_SLOTS} from '../js/store.js';
import {generateSubmission} from '../js/submission-export.js';
const {createCanvas,Image,ImageData,loadImage}=createRequire(import.meta.url)('@napi-rs/canvas');
globalThis.ImageData=ImageData;
let download;
globalThis.document={createElement(tag){
 if(tag==='a')return {click(){download=this;}};
 assert.equal(tag,'canvas');
 const canvas=createCanvas(1,1);
 canvas.toBlob=callback=>callback(new Blob([canvas.toBuffer('image/png')],{type:'image/png'}));
 return canvas;
}};
globalThis.Image=class extends Image{
 set src(url){this.url=url;}
 async decode(){super.src=Buffer.from(await resolveObjectURL(this.url).arrayBuffer());await super.decode();}
 removeAttribute(){}
};

import {synchronize,sourceFor} from '../js/silhouette.js';
import {outputFiles} from '../js/export-spec.js';
import {submissionImages} from '../js/submission-images.js';
function sheet(n,r){
 const c=createCanvas(n*120,n*120),ctx=c.getContext('2d');
 ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height);
 for(let i=0;i<n*n;i++){
  ctx.beginPath();ctx.arc(i%n*120+60,Math.floor(i/n)*120+60,r+i,0,Math.PI*2);
  ctx.fillStyle='#773344';ctx.fill();ctx.fillStyle='#FFFFFE';
  ctx.fillRect(i%n*120+55,Math.floor(i/n)*120+55,10,10);
 }
 return new File([c.toBuffer('image/png')],'sheet.png',{type:'image/png'});
}
async function pixels(item){
 const image=await loadImage(Buffer.from(await item.blob.arrayBuffer()));
 const ctx=createCanvas(image.width,image.height).getContext('2d');
 ctx.drawImage(image,0,0);
 return ctx.getImageData(0,0,image.width,image.height).data;
}
async function check(on,off,color){
 const a=await pixels(on),b=await pixels(off);
 assert.equal(a.length,b.length);
 let count=0;
 for(let i=0;i<a.length;i+=4){
  assert.equal(a[i+3],b[i+3]);
  if(b[i+3]===255){
   count++;
   for(let j=0;j<3;j++)assert.equal(b[i+j],color[j]);
  }
 }
 assert.ok(count);
}
const base=createProject('寿司');
base.production.design={menuIconMode:'silhouette',silhouetteIcon:{color:'#123456'},passcodeSilhouette:{color:'#223344'},parts:{}};
const entries=await themeSheetImages('on',sheet(3,28),base);
assert.equal(entries.length,18);
const images=Object.fromEntries(entries);
for(const [id,item] of entries.slice(9))await check(images[id.replace('-off','-on')],item,[18,52,86]);
for(const mode of ['common','individual']){
 const p={...base,production:{...base.production,design:{...base.production.design,passcodeMode:mode}}};
 const pass=await themeSheetImages(mode==='common'?'details':'passcodeOn',sheet(2,33),p);
 const all={...images,...Object.fromEntries(pass)};
 const settings=Object.fromEntries(Object.keys(all).map(id=>[id,{scale:78,dx:3,dy:2,gScale:85,gdx:2,gdy:1}]));
 const next=await synchronize(base,{...p,images:all,exportSettings:{iconSettings:settings}});
 const files=outputFiles(next);
 for(const spec of files){
  const pair=sourceFor(p.production.design,spec.slot);
  if(!pair)continue;
  const on=files.find(f=>f.slot===pair.id&&f.width===spec.width);
  const render=async f=>(await submissionImages(next.images[f.slot].blob,[f],next.exportSettings,{iconMode:'box'}))[0];
  await check(await render(on),await render(spec),spec.kind==='icon'?[18,52,86]:[34,51,68]);
 }
 const id=entries[0][0],off=id.replace('-on','-off');
 const changed=await synchronize(next,{...next,images:{...next.images,[id]:entries[2][1]}});
 assert.notEqual(changed.images[off],next.images[off]);
 const recolored=await synchronize(changed,{...changed,production:{...p.production,design:{...p.production.design,silhouetteIcon:{color:'#345678'}}}});
 for(const [key] of entries.slice(9))await check(recolored.images[key.replace('-off','-on')],recolored.images[key],[52,86,120]);
 console.log(mode,'OK');
}

const {defineCollection}=await import('../js/store.js');
const {exportZip,importZip}=await import('../js/backup-zip.js');
const {scaleAllIcons}=await import('../js/icon-scale.js');
const allImages={...images,...Object.fromEntries(await themeSheetImages('details',sheet(2,32),base))};
for(const {id} of IMAGE_SLOTS)allImages[id]??={name:id+'.png',blob:sheet(1,22)};
const complete={...base,images:allImages};
const scaled=await synchronize(complete,{...complete,exportSettings:scaleAllIcons(undefined,false,-5)});
const archive=await exportZip(defineCollection([scaled],scaled.id),[scaled.skinId]);
const [restored]=(await importZip(archive,[scaled.skinId])).collection.projects;
assert.equal(restored.production.design.passcodeSilhouette.color,'#223344');
const files=await generateSubmission(restored);
const specs=outputFiles(restored);
for(const spec of specs.filter(s=>s.tint)){
 const on=specs.find(f=>f.slot===spec.placementSlot&&f.width===spec.width);
 const file=s=>files.find(f=>f.name===s.name);
 await check(file(on),file(spec),spec.kind==='icon'?[18,52,86]:[34,51,68]);
}
console.log('Backup, bulk scaling, submission OK',files.length);
