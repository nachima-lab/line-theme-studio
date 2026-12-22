import {rememberWarning} from '../js/sheet-artwork.js';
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
 before(node){this.previousElementSibling=node;this.nextElementSibling=null;}
 after(node){this.nextElementSibling=node;this.previousElementSibling=null;}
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

stored={id:first.id,existing:true,items:{passcodeOn:{name:'draft.png',blob:new Blob(['draft'])}}};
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
const {readFile}=await import('node:fs/promises');
const html=await readFile(new URL('../index.html',import.meta.url),'utf8');
assert.equal(html.match(/>この内容で作品に入れる<\/button>/g).length,2);
assert.doesNotMatch(html,/取り込んだ画像はまだ作品に入っていません/);

const {captureTargets}=await import('../js/sheet-review.js');
const {themePreviewSlots,DETAIL_SLOTS}=await import('../js/theme-sheet.js');
const icons=themePreviewSlots([['on'],['off']]);
const image=name=>({name,blob:new Blob([name])});
const itemsFor=ids=>Object.fromEntries(ids.map(id=>[id,image(id)]));
const tick=()=>new Promise(resolve=>setImmediate(resolve));

for(const [ids,title,button] of [
 [icons,'メニューアイコン9組','theme-sheet-register'],
 [DETAIL_SLOTS,'2列×2行','theme-sheet-check-apply']
]){
 const items=itemsFor(ids);
 stored={id:second.id,existing:true,items:{...items,...itemsFor(['talkBackground','mainImage','menuBackground'])}};
 let saved,returned;
 const reopen=async()=>{
  panel=setupThemeSheetPanel({
   activeProject:()=>second,
   commit(draft){saved=applySheetAdjustments({...second,images:{...second.images,...draft.items}},draft.adjustments);},
   checkProject(id){returned=id;},
   onDraftChange(){}
  });
  await panel.init(projects);
 };
 await reopen();
 assert.equal(get(button).disabled,false);
 const summary=get('theme-sheet-summary').textContent;
 assert.ok(summary.includes(title)&&summary.includes('作品B')&&summary.includes(ids.length+'枚'));
 assert.deepEqual(Object.keys(panel.preview().items),ids);
 const rows=get('theme-sheet-results').children.filter(node=>node.className==='theme-sheet-previews').flatMap(grid=>grid.children);
 assert.equal(rows.length,ids.length);
 for(const row of rows){
  assert.ok(row.children[0].children[0].src.startsWith('blob:'));
  assert.ok(row.children[1]);
 }
 const changes=ids===icons?{iconSettings:{[ids[0]]:{scale:80}}}:{passcodeWidth:60};
 await panel.adjust(second,{...second,exportSettings:{...second.exportSettings,...changes}});
 assert.equal(saved,undefined);
 await reopen();
 assert.equal(panel.description(),summary);
 assert.deepEqual(panel.preview().adjustments,changes);
 assert.equal(get('theme-sheet-cancel').textContent,'下書きを消す');
 await get(button).click();
 assert.equal(returned,second.id);
 assert.deepEqual(saved.exportSettings,{...second.exportSettings,...changes});
 assert.equal(saved.images.mainImage,second.images.mainImage);
 for(const id of ids)assert.equal(saved.images[id],items[id]);
 assert.equal(panel.preview(),undefined);
 await tick();
 assert.equal(stored.items,undefined);
}

const current=createProject('最新作品');
active=current;
current.images.passcodeOn=image('old');
const targets=await captureTargets(current.images,['passcodeOn']);
current.images.passcodeOn=image('new');
for(const [baseline,reason] of [[targets,'取り込み後に変更'],[undefined,'確認できない']]){
 stored={id:current.id,existing:true,items:itemsFor(['passcodeOn']),targets:baseline};
 rememberWarning(stored.items.passcodeOn.blob,'端が切れている可能性があります');
 panel=setup();
 await panel.init([current]);
 const row=get('theme-sheet-results').children[1].children[0];
 assert.match(row.children[1],/パスコード ON.*端が切れている可能性があります/);
 assert.equal(row.children[2].textContent,'今の画像と入れ替え');
 let message;
 globalThis.confirm=text=>{message=text;return false;};
 await get('theme-sheet-register').click();
 assert.ok(message.includes(reason)&&message.includes('パスコード ON')&&message.includes(current.name));
 assert.equal(commits,0);
 assert.ok(panel.preview());
 globalThis.confirm=()=>true;
 get('theme-sheet-check-cancel').click();
 await tick();
 assert.equal(stored,undefined);
 assert.equal(await current.images.passcodeOn.blob.text(),'new');
}

// 保存済み作品の取り込みと、設計をシート側で仮保存している場合の両経路を通す。
stored=undefined;
active=createProject('一括テスト');
const bulkInput=get('bulk-input'),bulkImport=get('bulk-import');
let writes=0;
panel=setupThemeSheetPanel({
 activeProject:()=>active,onDraftChange(){},
 async commitDesign(id,build,complete){
  assert.equal(id,active.id);
  active=build(active);
  writes++;
  panel.render([active]);
  complete(true);
 }
});
await panel.init([active]);
bulkInput.value='{"sheetVersion":1,"parts":{"unknown":{"placement":"右"}}}';
await bulkImport.click();
assert.equal(writes,0);
assert.match(get('bulk-status').textContent,/unknown/);
bulkInput.value='{"sheetVersion":1,"parts":{"mainImage":{"placement":"右下"}}}';
await bulkImport.click();
assert.equal(writes,1);
assert.equal(active.production.design.parts.mainImage.placement,'右下');
assert.equal(get('bulk-total').textContent,'設定済み 1／25枠');
const raw=JSON.stringify({sheetVersion:1,menuIconMode:'derived',offTonePercent:55});
stored={id:active.id,existing:true,raw,items:itemsFor(['passcodeOn']),adjustments:{passcodeWidth:79}};
panel=setup();
await panel.init([active]);
assert.equal(get('theme-sheet-groups').children[0].children.filter(child=>child.children?.[1]?.type==='file').length,1);
bulkInput.value=JSON.stringify({sheetVersion:1,parts:{passcodeOn:{stateNotes:'開く'}}});
await bulkImport.click();
assert.equal(get('bulk-total').textContent,'設定済み 2／16枠');
assert.equal(stored.partUpdates.passcodeOn.stateNotes,'開く');
assert.equal(panel.preview().project.production.design.parts.passcodeOn.stateNotes,'開く');
get('theme-sheet-json').value=JSON.stringify({sheetVersion:1,menuIconMode:'separate'});
get('theme-sheet-import').click();
await tick();
assert.equal(get('bulk-total').textContent,'設定済み 2／25枠');
assert.equal(stored.adjustments.passcodeWidth,79);
assert.ok(stored.items.passcodeOn);
assert.equal(get('theme-sheet-groups').children[0].children.filter(child=>child.children?.[1]?.type==='file').length,2);
