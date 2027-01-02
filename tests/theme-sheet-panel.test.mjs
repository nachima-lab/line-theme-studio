import {rememberWarning} from '../js/sheet-artwork.js';
import assert from 'node:assert/strict';
import {createProject,IMAGE_SLOTS} from '../js/store.js';

globalThis.location={hostname:'localhost'};
class Element {
 children=[];
 append(...children){this.children.push(...children);}
 prepend(...children){this.children.unshift(...children);}
 replaceChildren(...children){this.children=children;}
 setAttribute(key,value){this[key]=value;}
 querySelectorAll(selector){
  return this.children.flatMap(child=>child instanceof Element?
   [...(selector==='input,button'&&['file','button'].includes(child.type)?[child]:[]),...child.querySelectorAll(selector)]:[]);
 }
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
assert.match(get('theme-sheet-conflict-note').textContent,/別の作品「作品A」の下書き/);
assert.equal(get('theme-sheet-conflict').hidden,false);
assert.equal(get('theme-sheet-conflict-open').textContent,'「作品A」を開く');
assert.equal(get('theme-sheet-import-reason').textContent,'');
assert.equal(get('theme-sheet-target').textContent,'');
const singleControls=()=>get('theme-sheet-single').querySelectorAll('input,button');
assert.equal(singleControls().filter(control=>control.type==='file').length,3);
assert.ok(singleControls().every(control=>control.disabled));
assert.equal(panel.preview(),undefined);
active=first;
panel.render(projects);
assert.ok(singleControls().every(control=>!control.disabled));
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
 [DETAIL_SLOTS,'2列×2行','theme-sheet-check-apply'],
 [[...icons,...DETAIL_SLOTS,'mainImage','talkBackground','menuBackground'],'計25枚','theme-sheet-register']
]){
 const items=itemsFor(ids);
 stored={id:second.id,existing:true,items};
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
 if(items.mainImage){
  for(const label of ['メイン画像','トーク背景','メニュー背景'])assert.ok(summary.includes(label));
  assert.ok(rows.some(row=>row.children[1]==='メイン画像'&&row.children[2].textContent==='今の画像と入れ替え'));
 }
 const changes=items.mainImage?{talkFrames:{'i_22.png':{zoom:50}},menuFrames:{'i_11.png':{zoom:120}}}:ids===icons?{iconSettings:{[ids[0]]:{scale:80}}}:{passcodeWidth:60};
 const adjusting=panel.adjust(second,{...second,exportSettings:{...second.exportSettings,...changes}});
 assert.ok(singleControls().every(control=>control.disabled));
 await adjusting;
 assert.ok(singleControls().every(control=>!control.disabled));
 assert.equal(saved,undefined);
 await reopen();
 assert.equal(panel.description(),summary);
 assert.deepEqual(panel.preview().adjustments,changes);
 assert.equal(get('theme-sheet-cancel').textContent,'下書きを消す');
 await get(button).click();
 assert.equal(returned,second.id);
 assert.deepEqual(saved.exportSettings,{...second.exportSettings,...changes});
 assert.equal(saved.images.mainImage,items.mainImage??second.images.mainImage);
 for(const id of ids)assert.equal(saved.images[id],items[id]);
 assert.equal(panel.preview(),undefined);
 await tick();
 assert.equal(stored.items,undefined);
}

const current=createProject('最新作品');
active=current;
const replaced=['passcodeOn','mainImage','talkBackground','menuBackground'];
for(const id of replaced)current.images[id]=image('old');
const targets=await captureTargets(current.images,replaced);
for(const id of replaced)current.images[id]=image('new');
for(const [baseline,reason] of [[targets,'取り込み後に変更'],[undefined,'確認できない']]){
 stored={id:current.id,existing:true,items:itemsFor(replaced),targets:baseline};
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
 for(const name of ['メイン画像','トーク背景','メニュー背景'])assert.ok(message.includes(name));
 assert.equal(commits,0);
 assert.ok(panel.preview());
 globalThis.confirm=()=>true;
 get('theme-sheet-check-cancel').click();
 await tick();
 assert.equal(stored,undefined);
 for(const id of replaced)assert.equal(await current.images[id].blob.text(),'new');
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

const choices=new Map();
globalThis.localStorage={getItem:key=>choices.get(key),setItem:(key,value)=>choices.set(key,value)};
let copied;
navigator.clipboard={writeText:async text=>{copied=text;}};
stored=undefined;
active=createProject('ガイド選択');
const talkSection=()=>get('theme-sheet-single').children[1];
const positions=()=>talkSection().children[3].children.slice(1);
const openTalk=async placement=>{
 active.production.design={parts:{talkBackground:{placement}}};
 panel=setup();
 await panel.init([active]);
};
await openTalk('全面に無地の背景、左下に花');
assert.deepEqual(positions().map(b=>b.textContent),['左下','中央下','右下']);
assert.equal(positions()[0]['aria-pressed'],'true');
positions()[2].click();
await talkSection().children[1].click();
assert.match(copied,/配置：全面に無地の背景、右下に花/);
assert.match(copied,/添付した右下のガイド/);
assert.doesNotMatch(copied,/左下/);
await openTalk('全面に無地の背景、左下に花');
assert.equal(positions()[2]['aria-pressed'],'true');
await openTalk('中央下に小物');
assert.equal(positions()[1]['aria-pressed'],'true');
await openTalk('模様全面');
assert.equal(talkSection().children.length,4);
await talkSection().children[1].click();
assert.doesNotMatch(copied,/ガイド画像/);

for(const placement of ['総柄','モチーフなし','モチーフを置かない']){
 await openTalk(placement);
 assert.equal(talkSection().children.length,4);
 await talkSection().children[1].click();
 assert.doesNotMatch(copied,/ガイド画像/);
}
await openTalk('無地');
assert.equal(positions()[1]['aria-pressed'],'true');
await talkSection().children[1].click();
assert.match(copied,/添付した中央下のガイド/);
await openTalk('全面風景型');
assert.equal(positions()[1]['aria-pressed'],'true');
await talkSection().children[1].click();
assert.match(copied,/添付した中央下のガイド/);
assert.doesNotMatch(copied,/全面風景型/);
assert.equal(active.production.design.parts.talkBackground.placement,'全面風景型');

const answer=get('theme-sheet-json');
const importResult=get('theme-sheet-import-result');
answer.value='{broken';
answer.input();
get('theme-sheet-import').click();
assert.match(importResult.textContent,/取り込めていません。貼った内容は欄に残っています。.*形式が壊れ/);
assert.equal(answer.value,'{broken');
answer.value=raw;
answer.input();
get('theme-sheet-import').click();
assert.match(importResult.textContent,/設計を取り込みました/);
await tick();

stored={id:active.id,existing:true,items:itemsFor(['passcodeOn']),input:'後から取り込む回答'};
panel=setupThemeSheetPanel({activeProject:()=>active,commit(){commits++;},checkProject(){},onDraftChange(){}});
await panel.init([active]);
const dialog=get('theme-sheet-answer');
dialog.showModal=()=>dialog.close();
const beforeApply=commits;
await get('theme-sheet-register').click();
assert.equal(commits,beforeApply);
assert.match(get('theme-sheet-answer-note').textContent,/相談の回答.*現在の設計.*後から取り込めます/);
dialog.showModal=()=>{dialog.returnValue='apply';dialog.close();};
await get('theme-sheet-register').click();
await tick();
assert.equal(commits,beforeApply+1);
assert.equal(stored.input,'後から取り込む回答');
assert.equal(answer.value,stored.input);

assert.deepEqual(get('theme-sheet-single').children.map(section=>section.children[1].textContent),
 ['メイン画像の指示文をコピー','トーク背景の指示文をコピー','メニュー背景の指示文をコピー']);

stored=active=undefined;
panel=setup();
await panel.init([]);
await get('theme-sheet-consult').click();
assert.match(copied,/前半：作品の共通設計[\s\S]*7項目[\s\S]*後半：全画像の個別設計[\s\S]*最後：全体の了承後/);
assert.doesNotMatch(copied,/追加・変更する枠だけ|共通設計は含めず/);
for(const word of ['未相談','HEX','offTonePercent','menuIconMode','25枠','16枠','枠数を数え','64 KiB','stateNotes','parts.talkBackground.placement','例の値をそのまま使わず']){
 assert.ok(copied.includes(word),word);
}
const example=JSON.parse(copied.trim().split('\n').at(-1));
assert.deepEqual(Object.keys(example.parts),IMAGE_SLOTS.map(slot=>slot.id));
for(const [mode,total] of [['separate',25],['derived',16]]){
 stored=undefined;
 panel=setup();
 await panel.init([]);
 const parts=Object.fromEntries(Object.entries(example.parts).filter(([id])=>mode==='separate'||!id.endsWith('-off')));
 answer.value=JSON.stringify({...example,workName:'星空の店',worldview:'星明かり',menuIconMode:mode,parts});
 answer.input();
 get('theme-sheet-import').click();
 await tick();
 assert.equal(importResult.textContent,'設計を取り込みました。対象作品は「星空の店」です。');
 panel=setup();
 await panel.init([]);
 assert.equal(get('bulk-total').textContent,'設定済み '+total+'／'+total+'枠');
 await get('theme-sheet-consult').click();
 assert.match(copied,/星空の店[\s\S]*星明かり[\s\S]*設定済みの枠は維持/);
 for(const id of Object.keys(parts))assert.ok(copied.includes(id+'　'+IMAGE_SLOTS.find(slot=>slot.id===id).label+'　設定済み'));
 await get('bulk-consult').click();
 assert.match(copied,/追加・変更する枠だけ/);
}

const {themeProject}=await import('../js/theme-sheet.js');
active=themeProject({id:'existing',raw:stored.raw});
stored=undefined;
const snapshot=structuredClone(active);
panel=setup();
await panel.init([active]);
await get('theme-sheet-consult').click();
assert.match(copied,/星空の店[\s\S]*星明かり[\s\S]*色味落とし方式[\s\S]*passcodeOn　パスコード ON　設定済み.*開く/);
assert.deepEqual(active,snapshot);

const currentBlock=/【共通設計】|作品名：作品 1|キャラクター：なし|補足・禁止事項：なし|現在のメニュー方式：/;
for(const name of ['作品 1','名前だけ決めた作品']){
 active=createProject(name);
 stored=undefined;
 panel=setup();
 await panel.init([active]);
 await get('theme-sheet-consult').click();
 assert.doesNotMatch(copied,currentBlock);
}

const {workConsultation}=await import('../js/theme-sheet-panel.js');
const blank=createProject('作品 1');
blank.production.design={notes:'　',motifs:[],characters:[],parts:{mainImage:{composition:'花と月'}}};
const partOnly=workConsultation(blank);
assert.doesNotMatch(partOnly,currentBlock);
assert.match(partOnly,/mainImage　メイン画像　設定済み.*花と月/);
for(const [field,value] of [
 ['world','夕暮れ'],['style','水彩'],['colors',['#123456']],['motifs',['花']],
 ['characters',[{id:'cat',name:'ねこ',description:'白い耳'}]],['notes','文字なし'],
 ['menuIconMode','derived'],['menuIconMode','separate']
]){
 const project=structuredClone(blank);
 const target=['world','style','colors'].includes(field)?project.production:project.production.design;
 target[field]=value;
 const prompt=workConsultation(project);
 assert.match(prompt,/【共通設計】\n作品名：作品 1[\s\S]*現在のメニュー方式：/,field);
 assert.match(prompt,/設定済みの枠は維持[\s\S]*mainImage　メイン画像　設定済み.*花と月/);
}

active=undefined;
stored=undefined;
panel=setup();
await panel.init([]);
const passMode=get('theme-sheet-mode');
assert.equal(passMode.value,'common');
passMode.value='individual';
await passMode.change();
assert.equal(stored.passcodeMode,'individual');
panel=setup();
await panel.init([]);
assert.equal(passMode.value,'individual');
const sheetButtons=get('theme-sheet-groups').querySelectorAll('input,button').map(el=>el.textContent);
for(const state of ['OFF','ON'])assert.ok(sheetButtons.includes('パスコード'+state+' 2×2シートの指示文をコピー'));

const shadows=get('theme-sheet-shadows');
const [menuLabel,menuColor,passLabel,passColor,applyShadow]=shadows.children;
menuLabel.children[1].value='silhouette';
menuLabel.children[1].change();
menuColor.children[2].value='#123456';
passLabel.children[1].checked=true;
passLabel.children[1].change();
passColor.children[2].value='#987654';
applyShadow.click();
await new Promise(resolve=>setTimeout(resolve,0));
assert.equal(JSON.parse(stored.raw).silhouetteIcon.color,'#123456');
assert.equal(JSON.parse(stored.raw).passcodeSilhouette.color,'#987654');
const prompts=get('theme-sheet-groups').querySelectorAll('input,button').map(el=>el.textContent);
assert.ok(!prompts.some(t=>t?.includes('OFF')));
await get('theme-sheet-consult').click();
assert.match(copied,/silhouetteIcon/);
assert.match(copied,/15枠／18枠/);
assert.equal(Object.keys(JSON.parse(copied.split('\n').at(-1)).parts).length,18);
