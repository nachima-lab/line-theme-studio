import assert from 'node:assert/strict';
import {createProject} from '../js/store.js';

globalThis.location={hostname:'localhost'};
class Element {
 children=[];
 append(...children){this.children.push(...children);}
 prepend(...children){this.children.unshift(...children);}
 replaceChildren(...children){this.children=children;}
 setAttribute(){}
 querySelectorAll(){return [];}
 addEventListener(name,fn){this[name]=fn;}
 remove(){}
}
globalThis.Image=class extends Element {};
const nodes=new Map();
const get=id=>{
 if(!nodes.has(id))nodes.set(id,new Element());
 return nodes.get(id);
};
globalThis.document={getElementById:get,createElement:()=>new Element()};
globalThis.confirm=()=>true;
let stored;
globalThis.indexedDB={open(name){
 assert.equal(name,'line-theme-studio-sheet-draft');
 const request={result:{transaction(store){
  assert.equal(store,'drafts');
  const tx={objectStore:()=>({
   get:()=>({result:stored}),
   put:value=>{stored=value;return {};},
   delete:()=>{stored=undefined;return {};}
  })};
  queueMicrotask(()=>tx.oncomplete());
  return tx;
 }}};
 queueMicrotask(()=>request.onsuccess());
 return request;
}};
const {setupThemeSheetPanel}=await import('../js/theme-sheet-panel.js');
const first=createProject('作品A'),second=createProject('作品B');
second.images.mainImage={name:'registered.png',blob:new Blob(['registered'])};
const original=structuredClone(second);
const projects=[first,second];
let active=second,commits=0;
const setup=()=>setupThemeSheetPanel({
 activeProject:()=>active,
 commit(){commits++;},
 onDraftChange(){}
});
const note=()=>get('theme-sheet-register-note').textContent;

stored={id:'deleted',existing:true};
let panel=setup();
await panel.init(projects);
assert.equal(note(),'シート画像を取り込んでください。');
assert.equal(get('theme-sheet-target').textContent,'画像を入れる作品：作品B');

stored={id:first.id,existing:true,items:{talkBackground:{name:'draft.png',blob:new Blob(['draft'])}}};
panel=setup();
await panel.init(projects);
assert.equal(get('theme-sheet-register').disabled,true);
assert.match(note(),/別の作品の下書き/);
assert.equal(panel.preview(),undefined);
active=first;
panel.render(projects);
assert.equal(get('theme-sheet-register').disabled,false);
assert.equal(panel.preview().project.id,first.id);
active=second;
panel.render(projects);
assert.equal(get('theme-sheet-register').disabled,true);
get('theme-sheet-cancel').click();
await new Promise(resolve=>setImmediate(resolve));
assert.equal(stored,undefined);
assert.equal(commits,0);
assert.deepEqual(second,original);
assert.equal(await second.images.mainImage.blob.text(),'registered');
assert.match(get('theme-sheet-status').textContent,/作品とその中の画像は残っています/);
assert.equal(note(),'シート画像を取り込んでください。');

const {applySheetAdjustments}=await import('../js/theme-sheet.js');
const {setupBackgroundFraming}=await import('../js/talk-framing.js');
const {setupPreviewEdits}=await import('../js/preview-edit.js');
const {cropBounds,CROP_FILES}=await import('../js/export-spec.js');
const {readFile}=await import('node:fs/promises');
const html=await readFile(new URL('../index.html',import.meta.url),'utf8');
assert.equal(html.match(/>この内容で作品に入れる<\/button>/g).length,2);
assert.match(html,/取り込んだ画像はまだ作品に入っていません/);

globalThis.Image=class extends Element {
 naturalWidth=1000;
 naturalHeight=1500;
 async decode(){}
 removeAttribute(){}
};
globalThis.Option=class {constructor(label,value){this.value=value;}};
Object.assign(Element.prototype,{
 querySelector(selector){return get(selector);},
 showModal(){this.open=true;},
 close(){this.open=false;},
 focus(){this.focused=true;},
 getContext(){return {canvas:this,save(){},restore(){},drawImage(){},strokeRect(){},
  getImageData:()=>({width:this.width,height:this.height,data:new Uint8ClampedArray(this.width*this.height*4)}),
  putImageData(){}};}
});
Object.defineProperty(Element.prototype,'options',{get(){return this.children;}});
const sheetImage={name:'talk.png',blob:new Blob(['talk'])};
const compose=({items,adjustments})=>applySheetAdjustments({...second,images:{...second.images,...items}},adjustments);
for(const button of ['theme-sheet-check-apply','theme-sheet-register']){
 stored={id:second.id,existing:true,items:{talkBackground:sheetImage}};
 let saved,view,returned;
 panel=setupThemeSheetPanel({
  activeProject:()=>second,
  commit(draft){saved=compose(draft);},
  checkProject(id){returned=id;},
  onDraftChange(){}
 });
 await panel.init(projects);
 assert.equal(get(button).disabled,false);
 assert.match(note(),/まだ作品に入っていません/);
 view=compose(panel.preview());
 let done;
 const frame=setupBackgroundFraming((id,build,complete)=>{
  done=panel.adjust(view,build(view)).then(()=>{
   view=compose(panel.preview());
   complete(true);
  });
 });
 let opening;
 const render=setupPreviewEdits({activeProject:()=>view,openFrame(...args){opening=frame(...args);}});
 const bar=get('preview-edits');
 bar.querySelector=()=>null;
 render(view,new Map([['talkBackground',{url:'blob:preview'}]]),'android');
 const opener=bar.children[0];
 opener.isConnected=true;
 assert.equal(opener.textContent,'トーク背景を直す');
 opener.onclick();
 await opening;
 const dialog=get('talk-framing');
 assert.ok(dialog.open);
 const slider=get('talk-framing-zoom');
 slider.valueAsNumber=50;
 slider.input();
 assert.equal(get('talk-framing-save').disabled,false);
 get('talk-framing-save').click();
 await done;
 assert.equal(dialog.open,false);
 assert.ok(opener.focused);
 assert.match(get('theme-sheet-check-status').textContent,/反映しました/);
 const spec=CROP_FILES.find(file=>file.name==='a_22.png');
 assert.equal(cropBounds(1000,1500,spec,view.exportSettings).width,2000);
 assert.equal(saved,undefined);
 assert.deepEqual(second,original);
 assert.equal(stored.adjustments.talkFrames[spec.name].zoom,50);
 await get(button).click();
 assert.equal(returned,second.id);
 assert.deepEqual(saved.exportSettings,view.exportSettings);
 assert.equal(panel.preview(),undefined);
 await new Promise(resolve=>setImmediate(resolve));
}
