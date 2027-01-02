import test from 'node:test';
import assert from 'node:assert/strict';
import {partGroups} from '../js/bulk-parts.js';
import {ALL_SLOTS,validateCollection,defineCollection} from '../js/store.js';
import {themeProject,themePrompts} from '../js/theme-sheet.js';
import {parseDesignSheet,serializeDesignSheet} from '../js/design-sheet.js';
import {deriveStatePixels} from '../js/production-images.js';
const ids=ALL_SLOTS.map(slot=>slot.id);
for(const [menu,pass,counts] of [[true,false,[16,22]],[false,true,[24,27]],[true,true,[15,18]]]){
 for(const [i,passcodeMode] of ['common','individual'].entries()){
  test('シルエット '+passcodeMode+' メニュー '+menu+' パスコード '+pass,()=>{
   const sheet={sheetVersion:1,workName:'寿司',passcodeMode,menuIconMode:menu?'silhouette':'separate',
    ...(menu?{silhouetteIcon:{color:'#B6A99A'}}:{}),...(pass?{passcodeSilhouette:{color:'#112233'}}:{})};
   const p=themeProject({id:'test',raw:JSON.stringify(sheet)});
   const [q]=validateCollection(JSON.parse(JSON.stringify(defineCollection([p],p.id))),[p.skinId]).projects;
   const saved=parseDesignSheet(serializeDesignSheet(q,ids),ids);
   for(const key in sheet)if(key!=='sheetVersion')assert.deepEqual(saved[key],sheet[key]);
   const targets=partGroups(q).flatMap(g=>g.slots);
   assert.equal(targets.length,counts[i]);
   assert.equal(targets.some(s=>s.id.startsWith('passcodeOff')),!pass);
   const prompts=themePrompts(q);
   assert.equal(Boolean(prompts.off),!menu);
   if(i)assert.equal(Boolean(prompts.passcodeOff),!pass);
   if(menu)assert.match(prompts.on,/シルエット/);
  });
 }
}
test('近白色と半透明の輪郭を保持し、不正な色を拒否',()=>{
 for(const key of ['silhouetteIcon','passcodeSilhouette']){
  assert.throws(()=>parseDesignSheet(JSON.stringify({sheetVersion:1,[key]:{color:'#abc'}}),ids));
 }
 const data=new Uint8ClampedArray([255,254,253,255,250,252,255,95]);
 deriveStatePixels({data,width:2,height:1},{mode:'silhouette',color:'#112233'});
 assert.deepEqual([...data],[17,34,51,255,17,34,51,95]);
});
