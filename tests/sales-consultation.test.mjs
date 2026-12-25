import {test} from 'node:test';
import assert from 'node:assert/strict';
import {importSalesTexts,salesConsultationPrompt,setupSalesPanel} from '../js/sales-panel.js';
import {emptySales,readSales} from '../js/sales.js';

test('登録済みの企画情報と配色を添え、4言語8項目の販売文を依頼する',()=>{
 const project={name:'月の庭',production:{world:'月夜の庭',style:'水彩',
  design:{characters:[{name:'ミミ',description:'白いうさぎ'}],motifs:['ランタン'],notes:'静かな雰囲気'}}};
 const before=structuredClone(project);
 const prompt=salesConsultationPrompt(project,'Blue 02');
 for(const value of ['月の庭','月夜の庭','水彩','ミミ：白いうさぎ','ランタン','静かな雰囲気',
  'Blue 02','英語（必須）、日本語、タイ語、繁体字中国語（台湾向け）','計8項目','40文字以内',
  '160文字以内','全角文字は2文字','絵文字は使わない','結合文字','販売情報一括コピー（Muse用）','再確認']){
  assert.ok(prompt.includes(value),value);
 }
 assert.deepEqual(project,before);
});

test('企画情報が未登録なら空欄の見出しを追加しない',()=>{
 const prompt=salesConsultationPrompt({name:'作品 1',production:{world:' ',style:'',design:{characters:[],motifs:[],notes:''}}});
 assert.match(prompt,/【作品情報】\n作品名：作品 1\n\n【作成する販売情報】/);
});

test('相談文の取り込み例と同じ形式で4言語の本文だけを更新し、保存後にも保持する',()=>{
 const prompt=salesConsultationPrompt({name:'庭'});
 assert.match(prompt,/修正を依頼された場合.*取り込み用JSON.*販売情報一括コピー/);
 const example=JSON.parse(prompt.split('\n').find(line=>line.startsWith('{"sales":')));
 const current={...emptySales(),coins:150,includesJapan:false,copyright:'Creator'};
 const expected=structuredClone(current);
 for(const lang of Object.keys(current.texts)){
  current.texts[lang].creatorName='作者'+lang;
  const fields={title:lang+' title',description:lang+' description'};
  example.sales[lang]={...fields,creatorName:'上書き不可'};
  expected.texts[lang]={...current.texts[lang],...fields};
 }
 example.sales.coins=50;
 example.sales.includesJapan=true;
 example.sales.copyright='上書き不可';
 const before=structuredClone(current);
 const json=JSON.stringify(example);
 for(const input of [json,'```json\n'+json+'\n```']){
  const texts=importSalesTexts(input,current);
  assert.deepEqual(readSales({...current,texts}),expected);
  assert.deepEqual(current,before);
 }
});

test('形式不正や欠けた回答では既存の販売情報を部分更新しない',()=>{
 const current=emptySales();
 current.texts.ja.title='元のタイトル';
 const before=structuredClone(current);
 const sales=Object.fromEntries(Object.keys(current.texts).map(lang=>[lang,{title:'新',description:'説明'}]));
 assert.throws(()=>importSalesTexts('{',current),/JSON/);
 for(const value of [null,undefined,'  ',123]){
  sales.th.description=value;
  assert.throws(()=>importSalesTexts(JSON.stringify({sales}),current),/タイ語説明文/);
  assert.deepEqual(current,before);
 }
});

test('販売情報取り込みは不正時・中止時に保存せず、了承後に入力欄と不足表示を更新する',t=>{
 const previous={document:globalThis.document,Option:globalThis.Option,confirm:globalThis.confirm};
 t.after(()=>Object.assign(globalThis,previous));
 const nodes=new Map();
 function element(){
  return {value:'',add(){},remove(){},append(){},setAttribute(){},
   addEventListener(type,callback){this[type]=callback;},
   set id(value){nodes.set('#'+value,this);}};
 }
 function find(key){
  if(!nodes.has(key))nodes.set(key,element());
  return nodes.get(key);
 }
 globalThis.document={getElementById:()=>({querySelector:find}),createElement:element};
 globalThis.Option=class {};
 const project={id:'test',sales:emptySales(),skinId:'blue'};
 project.sales.texts.en.description='original';
 let saves=0;
 const render=setupSalesPanel({save:sales=>{
  saves++;
  project.sales=readSales(sales);
  render(project,'Blue');
 }});
 render(project,'Blue');
 const input=find('#sales-json'),result=find('#sales-import-result');
 const submit=find('#sales-import').click;
 input.value='{';
 submit();
 assert.match(result.textContent,/販売情報のJSONとして読み取れませんでした/);
 assert.equal(saves,0);
 const sales=Object.fromEntries(Object.keys(project.sales.texts).map(lang=>[lang,{title:lang,description:'説明'}]));
 input.value=JSON.stringify({sales});
 globalThis.confirm=()=>false;
 submit();
 assert.equal(saves,0);
 assert.equal(project.sales.texts.en.description,'original');
 assert.match(find('#sales-required').textContent,/日本語タイトル/);
 globalThis.confirm=()=>true;
 submit();
 assert.equal(saves,1);
 assert.equal(find('#sales-title').value,'ja');
 assert.doesNotMatch(find('#sales-required').textContent,/タイトル|説明文/);
 assert.equal(project.skinId,'blue');
 assert.match(result.textContent,/取り込みました/);
});
