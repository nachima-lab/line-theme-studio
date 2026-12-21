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
assert.equal(note(),'シート画像を取り込むと登録できます。');
assert.equal(get('theme-sheet-target').textContent,'登録先：作品B');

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
assert.match(get('theme-sheet-status').textContent,/登録済みの画像と作品は残っています/);
assert.equal(note(),'シート画像を取り込むと登録できます。');
