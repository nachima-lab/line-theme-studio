import {test} from 'node:test';
import assert from 'node:assert/strict';
import {salesConsultationPrompt} from '../js/sales-panel.js';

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
