import test from 'node:test';
import assert from 'node:assert/strict';
import {ALL_SLOTS,activeSlots,createProject,validateCollection,defineCollection} from '../js/store.js';
import {parseDesignSheet,serializeDesignSheet} from '../js/design-sheet.js';
import {themeProject,themePrompts,themeGroups,withPasscodeMode} from '../js/theme-sheet.js';
globalThis.location={hostname:'localhost'};
const {workConsultation}=await import('../js/theme-sheet-panel.js');
import {passcodeSlot,digits} from '../js/passcode.js';
import {sheetOnly,reviewGroups} from '../js/sheet-review.js';
import {missingFor} from '../js/bulk-parts.js';
import {submissionSpecs,missingImages} from '../js/submission-export.js';

test('旧作品の共通方式と個別方式でプレビューと提出先が一致する',()=>{
 const old=createProject('旧作品');
 const before=structuredClone(old);
 const project=withPasscodeMode(old,'individual');
 assert.deepEqual(old,before);
 for(const p of [old,project,withPasscodeMode(project,'common')]){
  const common=p!==project;
  assert.equal(activeSlots(p).length,common?25:31);
  const files=submissionSpecs(p).filter(spec=>spec.kind==='passcode');
  assert.equal(files.length,16);
  for(const prefix of ['i','a'])for(let n=0;n<8;n++){
   const id=(n%2?'passcodeOn':'passcodeOff')+(common?'':String((n>>1)+1));
   assert.equal(passcodeSlot(p,n%2,n>>1),id);
   assert.equal(files.find(spec=>spec.name===prefix+'_'+(12+n)+'.png').slot,id);
  }
 }
});

test('個別設計・調整値と両方式の画像を保持し、未登録判定は選んだ方式のみ',()=>{
 const base=createProject('丼');
 const ids=ALL_SLOTS.map(slot=>slot.id);
 const parts=Object.fromEntries(digits.map(({id})=>[id,{composition:'絵'+id}]));
 const raw=JSON.stringify({sheetVersion:1,passcodeMode:'individual',parts});
 const p=themeProject({raw},base);
 assert.deepEqual(parseDesignSheet(serializeDesignSheet(p,ids),ids).parts,parts);
 assert.throws(()=>parseDesignSheet('{"sheetVersion":1,"passcodeMode":"other"}',ids));
 p.exportSettings={iconSettings:{passcodeOn4:{scale:85,dx:1,dy:-4}}};
 const image={name:'a.png',blob:new Blob(['a'],{type:'image/png'})};
 p.images={passcodeOff:image,passcodeOn4:image};
 const [q]=validateCollection(defineCollection([p],p.id),[p.skinId]).projects;
 assert.deepEqual(q.exportSettings,p.exportSettings);
 assert.equal(q.production.design.passcodeMode,'individual');
 assert.equal(missingImages(q).filter(slot=>slot.id.startsWith('passcode')).length,7);
 assert.deepEqual(withPasscodeMode(q,'common').images,p.images);
 const prompts=themePrompts(q);
 for(const {id} of digits)assert.ok(prompts[id.slice(0,-1)].includes('絵'+id));
 assert.match(workConsultation(q),/"passcodeMode":"individual"/);
 assert.equal(themeGroups(q)[2].inputs.length,3);
 assert.equal(missingFor(withPasscodeMode(base,'individual'),'passcodeOn').length,4);
 assert.deepEqual(reviewGroups(sheetOnly({items:parts}).items).map(g=>g.ids.length),[4,4]);
});
