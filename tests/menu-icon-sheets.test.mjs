import assert from 'node:assert/strict';
import {test} from 'node:test';
import {centerSheetArtwork,clearSheetBackground,sheetCells,sheetInstructions,sheetPrompt,sheetSlots} from '../js/menu-icon-sheets.js';
import {createProject} from '../js/store.js';

test('ON／OFFシートは同じ機能順を使い、個別設計を状態別に出力する',()=>{
 const project=createProject('試作');
 project.production.style='水彩';
 const features=['talk','call','news','wallet','home','today','voom','shopping','apps'];
 project.production.design={parts:Object.fromEntries(features.flatMap((feature,index)=>[
  ['menu-'+feature+'-on',{motifs:['ON題材'+index],stateNotes:'ON状態'+index}],
  ['menu-'+feature+'-off',{motifs:['OFF題材'+index],stateNotes:'OFF状態'+index}]
 ]))};
 for(const state of ['on','off']){
  const upper=state.toUpperCase(),prompt=sheetPrompt(project,state);
  assert.deepEqual(sheetSlots(state).map(({id})=>id),features.map(feature=>'menu-'+feature+'-'+state));
  assert.match(prompt,/3×3グリッド.*80%.*白一色.*右上.*80×56/);
  assert.match(prompt,/水彩/);
  let previous=-1;
  for(const index of features.keys()){
   const position=prompt.indexOf(upper+'題材'+index);
   assert.ok(position>previous);
   assert.ok(prompt.includes(upper+'状態'+index));
   previous=position;
  }
  assert.doesNotMatch(prompt,state==='on'?/OFF題材|OFF状態/:/ON題材|ON状態/);
  if(state==='off'){
   assert.match(prompt,/^添付したONシート.*OFFシートを1枚作成してください/);
   assert.doesNotMatch(prompt,/OFFシートを生成せず|色味落とし方式/);
  }
 }
});

test('割り切れない辺も3×3で重なりや欠落なく分割する',()=>{
 const cells=sheetCells(1024);
 assert.equal(cells.length,9);
 const touched=new Uint8Array(1024**2);
 for(const {x,y,width,height} of cells){
  for(let row=y;row<y+height;row++){
   for(let col=x;col<x+width;col++)touched[row*1024+col]++;
  }
 }
 assert.ok(touched.every(count=>count===1));
 assert.throws(()=>sheetCells(2));
});

test('外からつながる白を透過し、輪郭内の白い絵柄を保持する',()=>{
 const width=5,height=5,data=new Uint8ClampedArray(width*height*4).fill(255);
 for(let y=1;y<=3;y++){
  for(let x=1;x<=3;x++){
   if(x!==2||y!==2)data.set([120,30,45,255],(y*width+x)*4);
  }
 }
 assert.equal(clearSheetBackground({data,width,height}),true);
 assert.deepEqual([...data.slice(48,52)],[255,255,255,255]);
 assert.equal(data[3],0);
 assert.equal(data[(width+1)*4+3],255);
 const blank=new Uint8ClampedArray(width*height*4).fill(255);
 assert.equal(clearSheetBackground({data:blank,width,height}),false);
});

test('背景透過後に、半透明の縁や絵柄内の白を保ったまま整数ピクセルで中央へ移す',()=>{
 const width=9,height=7,data=new Uint8ClampedArray(width*height*4).fill(255);
 const pixels={data,width,height};
 for(let y=1;y<=3;y++){
  for(let x=5;x<=7;x++){
   if(x!==6||y!==2)data.set([80,40,20,x===5?128:255],(y*width+x)*4);
  }
 }
 assert.equal(clearSheetBackground(pixels),true);
 for(let i=0;i<data.length;i+=4)if(!data[i+3])data.fill(0,i,i+4);
 const expected=new Uint8ClampedArray(data.length);
 for(let y=0;y<3;y++){
  const offset=((1+y)*width+5)*4;
  expected.set(data.subarray(offset,offset+12),((2+y)*width+3)*4);
 }
 centerSheetArtwork(pixels);
 assert.deepEqual(data,expected);
 assert.deepEqual([...data.slice((3*width+4)*4,(3*width+5)*4)],[255,255,255,255]);
 centerSheetArtwork(pixels);
 assert.deepEqual(data,expected);
});

test('余白の奇数差を整数に丸め、空のセルを変更しない',()=>{
 const width=6,height=5,data=new Uint8ClampedArray(width*height*4);
 const pixels={data,width,height};
 centerSheetArtwork(pixels);
 assert.ok(data.every(byte=>byte===0));
 for(let x=3;x<=5;x++)data.set([40,25,17,255],(4*width+x)*4);
 centerSheetArtwork(pixels);
 assert.deepEqual([...data.keys()].filter(index=>index%4===3&&data[index])
  .map(index=>(index-3)/4),[13,14,15]);
});

test('1179pxシートの列・段ごとのずれを393pxセル9枠で補正する',()=>{
 const offsetsX=[20,0,-21],offsetsY=[22,0,-20];
 const artworkSize=315,centeredStart=(393-artworkSize)/2;
 for(const [index,cell] of sheetCells(1179).entries()){
  const {width,height}=cell;
  assert.equal(width,393);
  assert.equal(height,393);
  const pixels={width,height,data:new Uint8ClampedArray(width*height*4)};
  const left=centeredStart+offsetsX[index%3];
  const top=centeredStart+offsetsY[Math.floor(index/3)];
  for(let y=top;y<top+artworkSize;y++){
   for(let x=left;x<left+artworkSize;x++)pixels.data[(y*width+x)*4+3]=255;
  }
  centerSheetArtwork(pixels);
  for(let y=0;y<height;y++){
   for(let x=0;x<width;x++){
    const inside=x>=centeredStart&&x<centeredStart+artworkSize&&y>=centeredStart&&y<centeredStart+artworkSize;
    assert.equal(pixels.data[(y*width+x)*4+3],inside?255:0);
   }
  }
 }
});

test('JPEGの白背景に残る薄い点と半透明ノイズがあっても、3×3の絵柄を中心に移す',()=>{
 for(const [index,{width,height}] of sheetCells(1179).entries()){
  const data=new Uint8ClampedArray(width*height*4).fill(255);
  const pixels={data,width,height};
  const pixel=(x,y)=>4*(y*width+x);
  const left=46+[20,0,-21][index%3],top=46+[22,0,-20][Math.floor(index/3)];
  for(let y=top;y<top+301;y++){
   for(let x=left;x<left+301;x++)data.set([30,70,160,255],pixel(x,y));
  }
  data.set([250,250,250,255],pixel(left+150,top+150));
  // 白判定の閾値をわずかに下回るJPEG由来の点と、半透明の残り。
  data.set([244,243,244,255],pixel(0,0));
  data.set([244,243,244,255],pixel(width-1,height-1));
  assert.equal(clearSheetBackground(pixels),true);
  data.set([210,220,240,64],pixel(width-1,0));
  data.set([30,70,160,80],pixel(left-1,top+150));
  centerSheetArtwork(pixels);

  let bluePixels=0;
  for(let y=0;y<height;y++){
   for(let x=0;x<width;x++){
    const i=pixel(x,y);
    if(data[i]===30&&data[i+3]===255){
     assert.ok(x>=46&&x<347&&y>=46&&y<347);
     bluePixels++;
    }
   }
  }
  assert.equal(bluePixels,301**2-1);
  assert.deepEqual([...data.slice(pixel(196,196),pixel(196,196)+4)],[250,250,250,255]);
  assert.deepEqual([...data.slice(pixel(45,196),pixel(45,196)+4)],[30,70,160,80]);
 }
});

test('作品の方式だけで表示する指示文・取り込み欄を決める',()=>{
 const project=createProject('既存作品');
 for(const [mode,states,guidance] of [
  [undefined,['on','off'],/未設定/],['separate',['on','off'],/別画像方式/],['derived',['on'],/一括派生/]
 ]){
  if(mode)project.production.design={menuIconMode:mode,parts:{}};
  const instructions=sheetInstructions(project);
  assert.deepEqual(Object.keys(instructions.prompts),states);
  assert.match(instructions.guidance,guidance);
  if(states.includes('off'))assert.match(instructions.prompts.off,/OFFシートを1枚作成してください/);
 }
});
