import {test} from 'node:test';
import assert from 'node:assert/strict';
import {sheetCells} from '../js/menu-icon-sheets.js';
import {assignArtwork} from '../js/sheet-artwork.js';
import {profileSurface} from '../js/theme-sheet.js';
import {imagePrompt} from '../js/image-prompt.js';
import {createProject,IMAGE_SLOTS} from '../js/store.js';

function sheet(side){
 const data=new Uint8ClampedArray(side*side*4).fill(255);
 function paint(x,y,w,h,color=[20,30,40,255]){
  for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++)data.set(color,4*(j*side+i));
 }
 return {width:side,height:side,data,paint};
}

test('斜めのペン、別部品、半透明の縁、内部の白を回収し孤立点を除く',()=>{
 const pixels=sheet(600);
 for(let x=35;x<225;x++)pixels.paint(x,x-26,1,7);
 pixels.paint(225,198,2,1,[20,30,40,70]);
 pixels.paint(43,160,30,20);
 pixels.paint(50,166,12,7,[255,255,255,255]);
 pixels.paint(10,84,1,1);
 pixels.paint(158,21,2,2);
 const {owner,boxes}=assignArtwork(pixels,sheetCells(600));
 for(const [x,y] of [[224,198],[226,198],[51,169],[158,22]])assert.equal(owner[y*600+x],1);
 assert.equal(owner[84*600+10],0);
 assert.equal(owner[0],0);
 assert.equal(boxes[1].right,-1);
 assert.equal(boxes[0].right,226);
});

test('くっついた2枠だけ境界で分割し、外周の警告は接した枠だけに出す',()=>{
 const pixels=sheet(300);
 pixels.paint(0,25,175,50);
 const {owner,warnings}=assignArtwork(pixels,sheetCells(300));
 assert.equal(owner[35*300+99],1);
 assert.equal(owner[35*300+100],2);
 assert.equal(warnings[0].size,2);
 assert.deepEqual([...warnings[1]],['絵柄同士がくっついている可能性があります']);
 assert.equal(warnings[2].size,0);
});

test('斜めの影・紙目・孤立点を除いて淡い本体を残し、両枠を直径65%に揃える',()=>{
 for(const start of [9,29]){
  const p=sheet(400);
  for(let y=0;y<400;y++)p.paint(0,y,400,1,[230+y%5,210+y%5,180+y%5,255]);
  for(let x=start;x<400-start;x++){
   p.paint(x,x+4,1,5,[215,195,165,255]);
   p.paint(x,x-4,1,8,[207,213,183,255]);
  }
  p.paint(5,360,2,2);
  const result=profileSurface(p);
  assert.equal(p.data[(200*400+200)*4+3],255);
  assert.equal(p.data[(207*400+200)*4+3],0);
  assert.equal(p.data[(360*400+5)*4+3],0);
  assert.equal(new Set(new Uint32Array(result.background.buffer)).size,1);
  assert.ok(Math.abs(Math.SQRT2*(400-2*start)*result.size/400-260)<6);
 }
});
test('単独のプロフィールにも単色と中央65%を指定',()=>{
 for(const slot of IMAGE_SLOTS.filter(s=>s.id.startsWith('profile'))){
  assert.match(imagePrompt(createProject('喫茶'),slot,{generate:true}).text,/直径65%.*固定色.*単色.*紙の質感・グラデーション・柄/);
 }
});
