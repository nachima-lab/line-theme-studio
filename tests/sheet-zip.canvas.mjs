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
