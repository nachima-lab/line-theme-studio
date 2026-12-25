import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {changedTargetMessage,updatePaletteAction} from '../js/sheet-review.js';
import {salesNotice} from '../js/sales-panel.js';
import {emptySales} from '../js/sales.js';

test('下書きの有無にかかわらず配色ボタンを同じ場所に表示する',()=>{
 const button={},reason={};
 updatePaletteAction(button,reason,true);
 assert.equal(button.hidden,false);
 assert.equal(button.disabled,true);
 assert.match(reason.textContent,/作品に入れると/);
 updatePaletteAction(button,reason,false);
 assert.equal(button.hidden,false);
 assert.equal(button.disabled,false);
 assert.equal(reason.hidden,true);
});

test('保存前に作品が変わった場合は画面内の下書きと戻り方を伝える',()=>{
 assert.match(changedTargetMessage('喫茶',true),/喫茶.*下書きはこの画面に残って.*作品一覧・管理.*喫茶.*シートタブ.*この内容で作品に入れる/);
 assert.match(changedTargetMessage('喫茶',false),/喫茶.*見つかりません/);
});

test('共通回答の結果は実行直下、画像の確認は結果を示す二択',()=>{
 const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
 assert.match(html,/この回答を取り込む<\/button>\s*<p id="theme-sheet-import-result"/);
 assert.match(html,/画像を作品に入れる（回答は残す）[\s\S]*?やめる/);
});

test('登録IDと固定情報や他言語の有無にかかわらず日本語の文面だけを確認する',()=>{
 const sales=emptySales();
 assert.equal(salesNotice(sales),'まだ入っていないもの：日本語タイトル、日本語説明文。');
 sales.texts.ja.title='喫茶';
 assert.equal(salesNotice(sales),'まだ入っていないもの：日本語説明文。');
 sales.texts.ja.description='お店';
 sales.texts.th.title='Cafe';
 assert.equal(salesNotice(sales),'販売情報は入力済みです。');
});

test('販売情報の不足があっても入力済みのタイトルをコピーし、押した場所に不足を表示する',async t=>{
 const {setupSalesPanel}=await import('../js/sales-panel.js');
 const nodes=new Map();
 const element=()=>({
  children:[],add(){},setAttribute(){},
  addEventListener(key,fn){this[key]=fn;},
  append(...nodes){this.children.push(...nodes);},
  after(node){this.notice=node;},remove(){},
  querySelector(id){
   if(!nodes.has(id))nodes.set(id,element());
   return nodes.get(id);
  }
 });
 const root=element();
 let copied;
 const previous={document:globalThis.document,Option:globalThis.Option,clipboard:navigator.clipboard};
 t.after(()=>{
  globalThis.document=previous.document;
  globalThis.Option=previous.Option;
  navigator.clipboard=previous.clipboard;
 });
 globalThis.document={getElementById:()=>root,createElement:element};
 globalThis.Option=class {};
 navigator.clipboard={writeText:async value=>{copied=value;}};
 const render=setupSalesPanel({save(){}});
 const sales=emptySales();
 sales.texts.ja.title='喫茶店';
 render({id:'cafe',sales},'Beige');
 const button=nodes.get('#sales-fields').children[0].children[2];
 await button.click();
 assert.equal(copied,'喫茶店');
 assert.match(button.notice.textContent,/日本語説明文/);
 assert.doesNotMatch(button.notice.textContent,/クリエイター名|コピーライト|英語/);
});

test('次の画像・ペアはおすすめのときだけ主ボタンの共通スタイルを使う',()=>{
 const css=readFileSync(new URL('../css/controls.css',import.meta.url),'utf8');
 const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
 const primary=css.match(/body button\.primary,body button\.part-primary\s*\{([^}]+)\}/)[1];
 assert.match(css,/--action-ink:#382a21/);
 for(const rule of ['min-height:58px','background:var(--action-ink)','color:white','font-weight:700']){
  assert.ok(primary.includes(rule+'!important'));
 }
 assert.doesNotMatch(html.match(/<button[^>]*id="part-next-slot"[^>]*>/)[0],/primary/);
});

test('9組のON・OFFは副ボタンのラベル内に選択可能なファイル入力を持つ',()=>{
 const css=readFileSync(new URL('../css/controls.css',import.meta.url),'utf8');
 const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
 for(const state of ['ON','OFF']){
  assert.ok(html.includes('<label class="file-action">'+state+'シート画像を選ぶ <input type="file"></label>'));
 }
 assert.match(css,/label\.file-action[^{}]*\{[^}]*min-height:48px!important[^}]*background:white!important/);
 assert.match(css,/#menu-icon-sheet-dialog \.file-action > input\[type=file\] \{[^}]*clip-path:inset\(50%\)[^}]*opacity:0/);
});

test('申請の販売情報欄は相談、取り込み、文面、登録IDの順に並ぶ',()=>{
 const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
 const section=html.match(/<section id="sales-section"[^>]*>([\s\S]*?)<\/section>/)[1];
 const ids=[...section.matchAll(/id="([^"]+)"/g)].map(([,id])=>id);
 assert.equal(ids[1],'sales-consultation-copy');
 assert.match(section,/<button[^>]*id="sales-consultation-copy" class="primary"/);
 assert.deepEqual(ids.filter(id=>!['sales-heading','sales-status','sales-fallback'].includes(id)),[
  'sales-consultation-copy','sales-json','sales-import','sales-import-result',
  'sales-fields','sales-required','sales-registration'
 ]);
});
