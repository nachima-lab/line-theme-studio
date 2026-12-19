import assert from 'node:assert/strict';
import {test} from 'node:test';
import {clearSheetBackground,sheetCells,sheetPrompt,sheetSlots} from '../js/menu-icon-sheets.js';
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
  if(state==='off')assert.match(prompt,/添付したONシート.*色味落とし方式.*ONシート1枚/);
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
