// Node用の実画像テスト。@napi-rs/canvas を使い、ブラウザなしで実行する。
import {createRequire} from 'node:module';
import {resolveObjectURL} from 'node:buffer';
import assert from 'node:assert/strict';
import {reviewGroups,reviewText} from '../js/sheet-review.js';
import {themeSheetImages} from '../js/theme-sheet.js';
import {createProject,IMAGE_SLOTS} from '../js/store.js';
import {generateSubmission} from '../js/submission-export.js';
import {writeZip} from '../js/zip.js';
import {setupGuideButton} from '../js/background-guide.js';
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

for(const position of ['左下','中央下','右下','メニュー']){
 const link={};
 setupGuideButton(link,position==='メニュー'?'menuBackground':'talkBackground',position);
 download=null;
 await link.onclick();
 const image=await loadImage(download.href);
 if(position!=='メニュー'){
  const ctx=createCanvas(1024,1536).getContext('2d');
  ctx.drawImage(image,0,0);
  const pixel=(x,y)=>Array.from(ctx.getImageData(x,y,1,1).data);
  assert.deepEqual(pixel(0,0),[255,255,255,255]);
  for(const [x,y] of [[256,717],[767,1535]])assert.deepEqual(pixel(x,y),[0,0,255,255]);

 }
 const expected=download;
 download=null;
 navigator.canShare=({files})=>files[0].type==='image/png';
 let shared;
 navigator.share=async({files})=>{shared=files[0];};
 await link.onclick();
 assert.equal(shared.name,expected.download);
 assert.equal(Buffer.from(await shared.arrayBuffer()).toString('base64'),expected.href.split(',')[1]);
 navigator.share=async()=>{throw new DOMException('cancel','AbortError');};
 await link.onclick();
 assert.equal(download,null);
 navigator.canShare=()=>false;
 await link.onclick();
 assert.equal(download.href,expected.href);
 delete navigator.canShare;
 delete navigator.share;
 assert.deepEqual([image.width,image.height],position==='メニュー'?[1536,512]:[1024,1536]);
}
function source(w,h,color,points){
 const canvas=createCanvas(w,h),ctx=canvas.getContext('2d');
 ctx.fillStyle=color;
 ctx.fillRect(0,0,w,h);
 ctx.fillStyle='#2c5375';
 for(const [x,y] of points)ctx.fillRect(x,y,60,60);
 return new File([canvas.toBuffer('image/png')],'test.png',{type:'image/png'});
}
const project=createProject('喫茶');
const original=source(600,900,'white',[[270,450]]);
for(const {id} of IMAGE_SLOTS)if(id!=='menuBackground')project.images[id]={blob:original};
const sheet=source(600,600,'white',[[120,120],[420,120],[120,420],[420,420]]);
const details=await themeSheetImages('details',sheet,project);
assert.equal(details.length,4);
const menuSheet=source(900,900,'white',Array.from({length:9},(_,i)=>[120+i%3*300,120+Math.floor(i/3)*300]));
const on=await themeSheetImages('on',menuSheet,project);
const off=await themeSheetImages('off',menuSheet,project);
const items=Object.fromEntries([...on,...off,...details]);
assert.deepEqual(reviewGroups(items).map(group=>group.ids.length),[9,9,4]);
assert.match(reviewText(project.name,items),/喫茶.*22枚[\s\S]*メニューアイコン9組[\s\S]*2列×2行/);
Object.assign(project.images,Object.fromEntries(details));
assert.equal(project.images.mainImage.blob,original);
const short=source(600,400,'#e9cca5',[[270,190]]);
Object.assign(project.images,Object.fromEntries(await themeSheetImages('mainImage',short,project)));
const files=await generateSubmission(project);
assert.equal(files.length,61);
assert.deepEqual(files.flatMap(file=>file.errors),[]);
for(const file of files.filter(file=>file.name.includes('thumbnail'))){
 const img=await loadImage(Buffer.from(await file.blob.arrayBuffer()));
 const ctx=createCanvas(img.width,img.height).getContext('2d');
 ctx.drawImage(img,0,0);
 for(const y of [0,img.height-1])assert.deepEqual([...ctx.getImageData(0,y,1,1).data],[233,204,165,255]);
}
const zip=await writeZip(files.map(({name,blob})=>({name,data:blob})));
assert.ok(zip.size>0);
console.log(files.length,'PNGs, ZIP bytes',zip.size);

// Exercise the entire import including PNG encoding, not just the ownership mask.
const {sheetWarning}=await import('../js/sheet-artwork.js');
const {importProfile}=await import('../js/theme-sheet.js');
function fixture(side,paint){
 const canvas=createCanvas(side,side),ctx=canvas.getContext('2d');
 ctx.fillStyle='#fff';
 ctx.fillRect(0,0,side,side);
 ctx.fillStyle='#184773';
 paint(ctx);
 return new File([canvas.toBuffer('image/png')],'art.png',{type:'image/png'});
}
async function measure(item){
 const image=await loadImage(Buffer.from(await item.blob.arrayBuffer()));
 const side=image.width,ctx=createCanvas(side,side).getContext('2d');
 ctx.drawImage(image,0,0);
 const {data}=ctx.getImageData(0,0,side,side);
 let left=side,right=-1,top=side,bottom=-1;
 for(let y=0;y<side;y++)for(let x=0;x<side;x++){
  if(data[(y*side+x)*4+3]<128)continue;
  left=Math.min(left,x);right=Math.max(right,x);
  top=Math.min(top,y);bottom=Math.max(bottom,y);
 }
 assert.ok(Math.abs(left+right+1-side)<=1);
 assert.ok(Math.abs(top+bottom+1-side)<=1);
 return {side,width:right-left+1,height:bottom-top+1,data};
}
const crossing=fixture(900,ctx=>{
 ctx.fillRect(0,100,344,50);
 for(let i=1;i<9;i++)ctx.fillRect((i%3)*300+120,Math.floor(i/3)*300+120,60,60);
});
for(const state of ['on','off']){
 const entries=await themeSheetImages(state,crossing,project);
 const large=await measure(entries[0][1]),small=await measure(entries[1][1]);
 assert.equal(large.width,240);
 assert.equal(small.width,60);
 assert.equal(small.height,60);
 assert.deepEqual([...small.data.slice((120*300+120)*4,(120*300+120)*4+4)],[24,71,115,255]);
 assert.match(sheetWarning(entries[0][1].blob),/端が切れている/);
 assert.equal(sheetWarning(entries[1][1].blob),undefined);
}
const joined=fixture(900,ctx=>{
 ctx.fillRect(90,110,420,85);
 for(let i=2;i<9;i++)ctx.fillRect((i%3)*300+120,Math.floor(i/3)*300+120,60,60);
});
const fallback=await themeSheetImages('on',joined,project);
for(const [,item] of fallback.slice(0,2))assert.match(sheetWarning(item.blob),/くっついて/);
await assert.rejects(themeSheetImages('on',fixture(900,()=>{}),project),/絵柄が見つかりません/);
const pass=await themeSheetImages('details',fixture(600,ctx=>{
 ctx.fillRect(40,90,300,60);
 ctx.fillRect(430,90,50,100);
 ctx.fillRect(120,420,60,60);
 ctx.fillRect(420,420,60,60);
}),project);
const first=await measure(pass[0][1]),second=await measure(pass[1][1]);
assert.equal(first.side,270);
assert.ok(Math.abs(first.width-270*.78)<=1);
assert.ok(Math.abs(second.height-270*.78)<=1);
assert.ok(Math.abs(second.width/second.height-.5)<.02);
const single=await importProfile(fixture(300,ctx=>{
 for(let y=0;y<300;y++){
  ctx.fillStyle='rgb('+(228+y%6)+',206,170)';
  ctx.fillRect(0,y,300,1);
 }
 ctx.fillStyle='#17482f';ctx.fillRect(100,90,50,110);
}));
const singlePixels=(await measure(single)).data;
assert.deepEqual([...singlePixels.slice(0,4)],[...singlePixels.slice(-4)]);
assert.deepEqual([...singlePixels.slice(4*(100*300+100),4*(100*300+101))],[23,72,47,255]);
const largeSheet=fixture(2048,ctx=>{
 for(let i=0;i<9;i++)ctx.fillRect(120+(i%3)*683,120+Math.floor(i/3)*683,420,420);
});
const start=performance.now();
const big=await themeSheetImages('on',largeSheet,project);
console.log('2048x2048 ON import ms',Math.round(performance.now()-start));
assert.equal(big.length,9);
const derived=await themeSheetImages('on',crossing,{...project,production:{...project.production,design:{menuIconMode:'derived',offTonePercent:55}}});
assert.equal(derived.length,18);
assert.equal((await measure(derived[9][1])).width,240);
assert.equal(derived[9][0],derived[0][0].replace(/-on$/,'-off'));

const {defineCollection}=await import('../js/store.js');
const {exportZip,importZip}=await import('../js/backup-zip.js');
const {readZipDirectory,readZipEntryBytes}=await import('../js/zip.js');
const backupProject=createProject('保存テスト');
backupProject.images.profilePersonal=single;
const backup=await exportZip(defineCollection([backupProject],backupProject.id),[backupProject.skinId]);
const directory=await readZipDirectory(backup);
const meta=JSON.parse(new TextDecoder().decode(await readZipEntryBytes(backup,directory.get('project.json'))));
assert.equal(meta.version,5);
for(const version of [2,3,4,5]){
 const manifest=structuredClone(meta);
 manifest.version=version;
 if(version<3)delete manifest.projects[0].production;
 if(version<4)delete manifest.projects[0].sales;
 const legacy=version===5?backup:await writeZip([
  {name:'project.json',data:new Blob([JSON.stringify(manifest)])},
  {name:'images/0/profilePersonal.png',data:single.blob}
 ]);
 const {collection}=await importZip(legacy,[backupProject.skinId]);
 const restored=collection.projects[0].images.profilePersonal;
 assert.deepEqual(await restored.blob.arrayBuffer(),await single.blob.arrayBuffer());
}
console.log('Backup v2–v5 OK');

const [[,talkOriginal]]=await themeSheetImages('talkBackground',original,project);
assert.equal(talkOriginal.blob,original);
const [[,band]]=await themeSheetImages('menuBackground',short,project);
const bandImage=await loadImage(Buffer.from(await band.blob.arrayBuffer()));
assert.deepEqual([bandImage.width,bandImage.height],[1472,150]);

// 2×2シートから書き出したPNGで中心・半径・色を測る。
const darkSheet=fixture(600,ctx=>{
 ctx.fillRect(80,80,140,140);
 ctx.fillRect(380,80,140,140);
 ctx.fillStyle='#0c1824';
 ctx.fillRect(0,300,600,300);
 ctx.fillStyle='#fff5b4';
 ctx.beginPath();
 ctx.arc(145,460,90,0,2*Math.PI);
 ctx.fill();
 ctx.fillRect(370,365,180,120);
});
const darkEntries=await themeSheetImages('details',darkSheet,project);
for(const [id,item] of darkEntries.slice(2)){
 const {data,side}=await measure(item);
 assert.equal(side,300);
 let left=side,right=0,top=side,bottom=0,radius=0;
 for(let y=0;y<side;y++)for(let x=0;x<side;x++){
  const i=(y*side+x)*4;
  if(data[i]===12){
   assert.equal(data[i+1],24);
   assert.equal(data[i+2],36);
   continue;
  }
  radius=Math.max(radius,Math.hypot(x+.5-150,y+.5-150));
  left=Math.min(left,x);right=Math.max(right,x);
  top=Math.min(top,y);bottom=Math.max(bottom,y);
 }
 const center=(side/2*side+side/2)*4;
 assert.deepEqual([...data.slice(center,center+4)],[255,245,180,255]);
 assert.ok(radius<=97.5,id+' radius '+radius);
 assert.ok(Math.abs(left+right+1-side)<=2);
 assert.ok(Math.abs(top+bottom+1-side)<=2);
 if(id==='profilePersonal')assert.equal(right-left+1,180);
 else assert.ok(Math.abs((right-left+1)/(bottom-top+1)-1.5)<.03);
 console.log(id,{radius,left,right,top,bottom});
}

// JPEG compression, uneven dark lighting, and a broad glow around both motifs.
const jpegCanvas=createCanvas(600,600);
const jpegCtx=jpegCanvas.getContext('2d');
jpegCtx.fillStyle='#fff';
jpegCtx.fillRect(0,0,600,600);
jpegCtx.fillStyle='#184773';
jpegCtx.fillRect(80,80,140,140);
jpegCtx.fillRect(380,80,140,140);
const texture=jpegCtx.createImageData(600,300);
for(let y=0;y<300;y++)for(let x=0;x<600;x++){
 const dx=x%300-150,dy=y-150;
 const glow=42*Math.exp(-(dx*dx+dy*dy)/18000);
 const grain=(x*17+y*31)%11-5;
 const wash=12*Math.sin(x/29)*Math.cos(y/41);
 texture.data.set([16+glow+grain+wash,22+glow+grain,35+glow+grain-wash],(y*600+x)*4);
 texture.data[(y*600+x)*4+3]=255;
}
jpegCtx.putImageData(texture,0,300);
jpegCtx.fillStyle='#f7e9b1';
jpegCtx.beginPath();
jpegCtx.arc(140,448,90,0,2*Math.PI);
jpegCtx.fill();
jpegCtx.fillRect(358,415,180,68);
// Pure-white divider with a softer border after generation and JPEG encoding.
jpegCtx.fillStyle='#c6c6c6';
jpegCtx.fillRect(293,300,14,300);
jpegCtx.fillStyle='#fff';
jpegCtx.fillRect(296,300,8,300);
jpegCtx.fillRect(0,300,600,4);
const jpegSheet=new File([jpegCanvas.toBuffer('image/jpeg',.82)],'glow.jpg',{type:'image/jpeg'});
const jpegEntries=await themeSheetImages('details',jpegSheet,project);
for(const [id,item] of jpegEntries.slice(2)){
 const {data,side}=await measure(item);
 let left=side,right=0,top=side,bottom=0;
 for(let y=0;y<side;y++)for(let x=0;x<side;x++){
  const i=(y*side+x)*4;
  const r=data[i];
  if(x<50||x>=250||y<50||y>=250)assert.ok(r<90,id+' divider at '+x+','+y);
  if(r<160)continue;
  left=Math.min(left,x);right=Math.max(right,x);
  top=Math.min(top,y);bottom=Math.max(bottom,y);
 }
 assert.ok(Math.abs(right-left+1-180)<=2,id+' width '+(right-left+1));
 assert.ok(Math.abs(left+right+1-side)<=2);
 assert.ok(Math.abs(top+bottom+1-side)<=2);
}

// Two 2×2 sheets with a unique centre colour for every state and digit.
const separate={...project,images:{...project.images},production:{...project.production,design:{passcodeMode:'individual',parts:{}}}};
for(const [state,key] of ['passcodeOff','passcodeOn'].entries()){
 const src=fixture(400,ctx=>{
  for(let n=0;n<4;n++){
   ctx.fillStyle='rgb('+(20+n*50)+','+(50+state*80)+',80)';
   ctx.fillRect(60+n%2*200,60+Math.floor(n/2)*200,80,80);
  }
 });
 const entries=await themeSheetImages(key,src,separate);
 assert.deepEqual(entries.map(([id])=>id),[1,2,3,4].map(n=>key+n));
 Object.assign(separate.images,Object.fromEntries(entries));
}
assert.deepEqual((await themeSheetImages('details',sheet,separate)).map(([id])=>id),['profilePersonal','profileGroup']);
const digitFiles=await generateSubmission(separate);
assert.equal(digitFiles.length,files.length);
for(const prefix of ['i','a'])for(let i=0;i<8;i++){
 const name=prefix+'_'+(12+i)+'.png';
 const {data,side}=await measure(digitFiles.find(file=>file.name===name));
 const centre=(side+1)*side*2;
 assert.deepEqual([...data.slice(centre,centre+4)],[20+Math.floor(i/2)*50,50+i%2*80,80,255],name);
}
console.log('Individual passcode sheets and 16 PNGs OK');

const saved=createProject('4桁');
saved.production.design=separate.production.design;
saved.exportSettings={iconSettings:{passcodeOff2:{scale:60,dx:8,dy:-5}}};
for(const [id,item] of Object.entries(separate.images)){
 if(/^passcode(Off|On)[1-4]$/.test(id))saved.images[id]=item;
}
const copyZip=await exportZip(defineCollection([saved],saved.id),[saved.skinId]);
const restored=(await importZip(copyZip,[saved.skinId])).collection.projects[0];
assert.equal(restored.production.design.passcodeMode,'individual');
assert.deepEqual(restored.exportSettings,saved.exportSettings);
for(const [id,image] of Object.entries(saved.images)){
 assert.deepEqual(await restored.images[id].blob.arrayBuffer(),await image.blob.arrayBuffer());
}
const adjusted=await generateSubmission({...separate,exportSettings:restored.exportSettings});
for(const file of digitFiles){
 const actual=adjusted.find(f=>f.name===file.name);
 const same=Buffer.from(await file.blob.arrayBuffer()).equals(Buffer.from(await actual.blob.arrayBuffer()));
 assert.equal(same,!/^[ia]_14\.png$/.test(file.name),file.name);
}
console.log('Backup and single digit adjustment OK');
