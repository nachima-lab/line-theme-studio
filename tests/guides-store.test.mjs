import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {backgroundGuide,setupGuideButton} from '../js/background-guide.js';
import {themePrompts,themeProject} from '../js/theme-sheet.js';
import {recentProjects,storeText,storeStatus} from '../js/studio-home.js';
import {CROP_FILES,cropBounds} from '../js/export-spec.js';

const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
for(const [placement,expected,x] of [['左下','左下',362],['中央下','中央下',464],['右下','右下',566],
 ['未定','中央下',464],[undefined,'中央下',464],['模様全面',null],['モチーフなし',null]]){
 test('トーク背景の保存ボタンと指示文 '+(placement??'未記録'),()=>{
  const raw=JSON.stringify({sheetVersion:1,workName:'喫茶',parts:{talkBackground:placement?{placement}:{composition:'淡い色'}}});
  const project=themeProject({id:'cafe',raw});
  const link={};
  setupGuideButton(link,'talkBackground',project.production.design.parts.talkBackground.placement);
  const prompt=themePrompts(project).talkBackground;
  assert.equal(link.hidden,!expected);
  if(!expected)return assert.doesNotMatch(prompt,/ガイド|赤枠|青枠/);
  assert.equal(link.textContent,expected+'ガイド画像を保存');
  assert.deepEqual(backgroundGuide('talkBackground',placement).red,[x,1306,97,91]);
  assert.match(prompt,/ガイド画像と同じ縦長.*赤枠の中に完全に収め.*赤枠より大きくしない.*線は最終画像から消して.*背景は全面/);
 });
}

test('メニュー背景ガイドは左43%の帯を示し、他の画像には出さない',()=>{
 const link={};
 setupGuideButton(link,'menuBackground');
 assert.equal(link.textContent,'メニュー背景ガイド画像を保存');
 assert.deepEqual(backgroundGuide('menuBackground').red,[0,262,660,157]);
 assert.match(themePrompts().menuBackground,/同じ横長.*赤枠の外には柄を描かない.*薄め.*線は最終画像から消して.*背景は全面/);
 setupGuideButton(link,'mainImage');
 assert.equal(link.hidden,true);
});

test('新規作成の下に保存順で最大3件、削除済みIDと重複を除く',()=>{
 assert.match(html,/新しい作品を作る[\s\S]*start-sheet[\s\S]*start-single[\s\S]*続きから作る[\s\S]*recent-projects/);
 const projects=['a','b','c','d'].map(id=>({id}));
 assert.deepEqual(recentProjects(projects,['b','gone','a','b']).map(p=>p.id),['b','a','d']);
 assert.deepEqual(recentProjects(projects,[]).map(p=>p.id),['d','c','b']);
});

test('ストア表示に販売情報と未入力の状態を反映する',()=>{
 assert.match(html,/id="tab-main" aria-controls="panel-main"[\s\S]*store-image[\s\S]*store-creator[\s\S]*store-title[\s\S]*store-description/);
 assert.match(storeStatus(),/メイン画像がありません/);
 assert.match(storeStatus({short:true,url:'blob:cover'}),/高さが足りない/);
 assert.equal(storeStatus({url:'blob:cover'}),'');
 assert.match(storeText({}).title,/未入力/);
 assert.match(storeText({}).description,/未入力/);
 assert.deepEqual(storeText({sales:{texts:{ja:{creatorName:'A',title:'喫茶',description:'花'}}}}),
  {creator:'A',title:'喫茶',description:'花'});
});

test('メイン画像の高さが不足した提出先だけに上下の余白を追加する',()=>{
 for(const file of CROP_FILES.filter(f=>f.slot==='mainImage')){
  const rect=cropBounds(1000,800,file);
  assert.equal(rect.reduced,true);
  assert.equal(rect.y+rect.height/2,400);
  assert.equal(rect.maxY,0);
  assert.equal(cropBounds(1024,1536,file).reduced,undefined);
 }
});

test('保存順を読み戻し、サムネイルを押すとその作品と作り方を開く',async t=>{
 const {setupRecent}=await import('../js/studio-home.js');
 const list={replaceChildren(){this.children=[];},append(button){this.children.push(button);}};
 const search={value:"",parentElement:{},addEventListener(key,fn){this[key]=fn;}};
 const more={},previous=globalThis.document,storage=globalThis.localStorage;
 let stored,opened;
 t.after(()=>{globalThis.document=previous;globalThis.localStorage=storage;});
 globalThis.localStorage={getItem:()=>stored,setItem:(_,value)=>{stored=value;}};
 globalThis.document={
  getElementById:id=>id==='recent-projects'?list:id==='recent-search'?search:more,
  createElement:tag=>({tag,append(...children){this.children=children;}})
 };
 const projects=['A','B','C','D'].map(id=>({name:id,id,images:{mainImage:{blob:new Blob([id])}}}));
 projects[2].sales={registrationId:'00123'};
 const recent=setupRecent(()=>{});
 recent.saved({projects,activeId:'B'},'single');
 recent.saved({projects,activeId:'A'},'sheet');
 setupRecent((...args)=>{opened=args;}).render({projects});
 assert.deepEqual(list.children.map(button=>button.children[1]),['A','B','D']);
 assert.equal(more.hidden,false);
 assert.equal(list.children[0].children[0].tag,'img');
 list.children[0].onclick();
 assert.deepEqual(opened,['A','sheet']);
 search.value='00123';
 search.input();
 assert.deepEqual(list.children.map(button=>button.children[1]),['C（登録ID：00123）']);
});

test('構図・配置の詳細は初期状態で閉じ、コピーとガイドは外に並べる',async()=>{
 const {readFile}=await import('node:fs/promises');
 const html=await readFile(new URL('../index.html',import.meta.url),'utf8');
 assert.match(html,/<div id="part-prompt-actions">[^]*?id="part-copy"[^]*?<button type="button" id="part-talk-guide" hidden><\/button>\s*<\/div>\s*<details id="part-manual">\s*<summary>構図・配置の詳細<\/summary>[^]*?id="part-fields"[^]*?id="part-character-field"[^]*?id="part-save" hidden/);
 assert.doesNotMatch(html,/ChatGPTを開く/);
});

test('手入力を保存値に戻すと変更なし。キャラクター指定なしと明示的な空選択を区別',async t=>{
 if(!globalThis.location){
  globalThis.location={hostname:'localhost'};
  t.after(()=>{delete globalThis.location;});
 }
 const {manualChanged}=await import('../js/part-panel.js');
 const saved={composition:'正面',motifs:['花'],characterIds:['b','a']};
 assert.equal(manualChanged(undefined,undefined),false);
 assert.equal(manualChanged({...saved,composition:'横'},saved),true);
 assert.equal(manualChanged({...saved,motifs:['空']},saved),true);
 assert.equal(manualChanged({...saved,characterIds:['a','b']},saved),false);
 assert.equal(manualChanged({characterIds:[]},undefined),true);
 assert.equal(manualChanged(undefined,saved),true);
});

test('旧風景指定の保存ボタンは青枠を是正した中央下に戻る',()=>{
 const button={};
 setupGuideButton(button,'talkBackground','全面風景型');
 assert.equal(button.textContent,'中央下ガイド画像を保存');
 const guide=backgroundGuide('talkBackground','全面風景型');
 assert.deepEqual(guide.blue,[256,717,512,819]);
 assert.deepEqual(guide.red,[464,1306,97,91]);
});
