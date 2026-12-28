import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {IMAGE_SLOTS,createProject} from '../js/store.js';
import {bulkPrompt,copyWithDesignCheck,mergeParts,missingFor,modeLabel,partGroups,readParts} from '../js/bulk-parts.js';
import {themeProject,themePrompts} from '../js/theme-sheet.js';

function common(mode='derived'){
 return themeProject({id:'cafe',raw:JSON.stringify({
  sheetVersion:1,workName:'喫茶店',worldview:'夕暮れ',style:'淡い水彩',colors:['#ABCDEF'],
  notes:'文字は禁止',motifs:['珈琲豆'],characters:[{id:'cat',name:'ねこ',description:'青い帽子'}],
  menuIconMode:mode,offTonePercent:55
 })});
}
const json=parts=>JSON.stringify({sheetVersion:1,parts});
const missing=project=>partGroups(project).flatMap(group=>group.missing);
test('共通のみの作品から全枠を設定し、方式を変更しても画像と個別設計を保持する',()=>{
 const project=common();
 assert.equal(missing(createProject('新規')).length,25);
 assert.equal(missing(project).length,16);
 assert.equal(missing(common('separate')).length,25);
 assert.equal(missingFor(project,'off').length,0);
 assert.equal(missingFor(project,'details').length,4);
 assert.match(modeLabel(project.production.design),/ONの色を55%残す/);
 assert.equal(themePrompts(project).off,undefined);
 const all=Object.fromEntries(missing(project).map(({id})=>[id,{composition:'中央'}]));
 const complete=mergeParts(project,readParts(json(all),project));
 assert.equal(missing(complete).length,0);
 complete.images['menu-talk-off']={blob:new Blob(['original'])};
 complete.production.design.menuIconMode='separate';
 assert.equal(missing(complete).length,9);
 assert.ok(themePrompts(complete).off);
 const off=Object.fromEntries(missing(complete).map(({id})=>[id,{stateNotes:'休憩'}]));
 const separate=mergeParts(complete,readParts(json(off),complete));
 assert.equal(missing(separate).length,0);
 separate.production.design.menuIconMode='derived';
 assert.equal(missing(separate).length,0);
 assert.equal(separate.production.design.parts['menu-talk-off'].stateNotes,'休憩');
 assert.equal(separate.images,complete.images);
});
test('空の配列や空白は未設定。部分更新は同枠の他項目・別枠・調整・共通設計を保持',()=>{
 const base=common();
 base.images.mainImage={blob:new Blob(['original'])};
 base.exportSettings={passcodeWidth:67};
 const project=mergeParts(base,{mainImage:{motifs:['花'],placement:'上'},passcodeOff:{stateNotes:'眠る'},
  profileGroup:{characterIds:[],composition:'　 '},passcodeOn:{motifs:[]}});
 assert.equal(missing(project).length,14);
 const updated=mergeParts(project,readParts(json({mainImage:{placement:'下'}}),project));
 assert.equal(updated.images,project.images);
 assert.equal(updated.exportSettings,project.exportSettings);
 assert.equal(updated.production.design.lastImport.raw,base.production.design.lastImport.raw);
 assert.deepEqual(updated.production.design.parts.mainImage,{motifs:['花'],placement:'下'});
 assert.deepEqual(updated.production.design.parts.passcodeOff,{stateNotes:'眠る'});
 assert.equal(project.production.design.parts.mainImage.placement,'上');
 assert.match(themePrompts(updated).mainImage,/配置：下/);
});
test('不正JSON、設計以外の項目、未知の画像・人物、空欄を拒否',()=>{
 const project=common();
 for(const raw of ['{',json({}),json({bad:{composition:'x'}}),json({mainImage:{composition:' '}}),
  json({mainImage:{characterIds:['unknown']}}),JSON.stringify({sheetVersion:1,style:'x',parts:{mainImage:{placement:'左'}}})]){
  assert.throws(()=>readParts(raw,project));
 }
 assert.deepEqual(project.production.design.parts,{});
});
test('一括相談に対象ID、状態、全体方針、提出条件、JSON仕様を含める',()=>{
 const project=mergeParts(common(),{passcodeOn:{stateNotes:'開く'}});
 const prompt=bulkPrompt(project);
 for(const {id,label} of IMAGE_SLOTS){
  if(id.endsWith('-off'))assert.ok(!prompt.includes(id));
  else assert.ok(prompt.includes(id+'　'+label));
 }
 for(const text of ['統一感','重複','視認性','合意','独立','状態変化','了承後','開く','未設定','設定済み','characterIds','sheetVersion','80×56','1472×150','116×116','247×247','55%'])assert.ok(prompt.includes(text),text);
 for(const text of ['夕暮れ','淡い水彩','#ABCDEF','文字は禁止','珈琲豆','青い帽子'])assert.equal(prompt.split(text).length,2);
});
test('2×2の共通設計と型別条件を一度ずつ出し、パスコードの状態とセル位置を保持',()=>{
 const project=common();
 project.production.templates.passcode='輪郭を太く {固定色}';
 project.production.templates.profile='背景は紙目';
 const next=themeProject({id:project.id,partUpdates:{passcodeOff:{stateNotes:'閉じる'},passcodeOn:{stateNotes:'開く'},profilePersonal:{characterIds:['cat']}}},project);
 const prompt=themePrompts(next).details;
 for(const text of ['【共通設計】','淡い水彩','#ABCDEF','輪郭を太く','背景は紙目','120×120','240×240'])assert.equal(prompt.split(text).length,2);
 assert.match(prompt,/1行1列 パスコード OFF[\s\S]*閉じる[\s\S]*1行2列 パスコード ON[\s\S]*開く/);
 assert.match(prompt,/純白.*直径65%.*上端15%/);
 assert.match(prompt,/プロフィール 個人[\s\S]*cat/);
});
test('対象のみ警告し、戻ると未コピー、続行で1回コピー',t=>{
 const project=mergeParts(common(),{passcodeOff:{stateNotes:'閉じる'},mainImage:{composition:'中央'}});
 const before=globalThis.document;
 t.after(()=>{globalThis.document=before;});
 const nodes={p:{},'[data-back]':{},'[data-copy]':{}};
 const dialog={querySelector:key=>nodes[key],showModal(){this.open=true;},close(){this.open=false;}};
 globalThis.document={getElementById:()=>dialog};
 let copies=0,backs=0;
 const request=id=>copyWithDesignCheck(project,id,()=>copies++,()=>backs++);
 request('details');
 assert.match(nodes.p.textContent,/パスコード ON/);
 assert.doesNotMatch(nodes.p.textContent,/パスコード OFF|メニュー/);
 nodes['[data-back]'].onclick();
 assert.equal(backs,1);
 assert.equal(copies,0);
 request('details');
 nodes['[data-copy]'].onclick();
 assert.equal(copies,1);
 request('mainImage');
 assert.equal(copies,2);
 assert.equal(dialog.open,false);
});
test('シート取り込みより上に個別設計を配置し、狭い幅の折り返しとダイアログ幅を指定',async()=>{
 const html=await readFile(new URL('../index.html',import.meta.url),'utf8');
 const css=await readFile(new URL('../css/style.css',import.meta.url),'utf8');
 assert.match(html,/<details id="bulk-parts">\s*<summary id="bulk-heading">個別設計だけ直すとき<\/summary>[\s\S]*id="bulk-total"[\s\S]*id="bulk-missing"[\s\S]*<\/details>\s*<label>パスコードの画像 <select id="theme-sheet-mode"[\s\S]*<div id="theme-sheet-groups"/);
 assert.match(html,/作品の相談文をコピー/);
 assert.doesNotMatch(html,/[①②]/);
 assert.match(css,/bulk-parts,#missing-design.*overflow-wrap:anywhere/);
 assert.match(css,/missing-design.*92vw.*border-box/);
});

test('旧構図の自由文を保持し、相談と生成では中央下を使う',()=>{
 const project=mergeParts(common(),readParts(json({talkBackground:{placement:'全面風景型'}}),common()));
 const before=structuredClone(project);
 assert.doesNotMatch(bulkPrompt(project),/全面風景型/);
 assert.match(themePrompts(project).talkBackground,/添付した中央下/);
 assert.deepEqual(project,before);
});
