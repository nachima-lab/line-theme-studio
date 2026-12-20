import {initialColorVariant,resetVariantPalette,validateColorVariant} from '../js/color-variant.js';
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {applyColorVariantConsultation,colorVariantConsultation,parseColorVariantConsultation} from '../js/color-variant-consultation.js';
import {configureColorVariant,variantDesignFields} from '../js/color-variant.js';
import {createProject} from '../js/store.js';

const project=createProject('青い花');
project.production.colors=['#112233','#AA0044'];
project.production.world='青い花 #112233。右には静かな湖、左には小道があります。';
project.production.design={characters:[],motifs:['花畑'],notes:'構図は維持',
 parts:{mainImage:{composition:'左の青い花と右の赤い実。上下には余白を残す。'}}};
project.colorVariant={replaced:['mainImage']};
const fields=variantDesignFields(project.production).filter(field=>field.hasColorWord);
const name='紅色の花';
const response={name,colors:[{from:'#112233',to:'#AA0044'},{from:'#AA0044',to:'#112233'}],
 rewrites:[{path:['world'],text:'赤い花 #AA0044。右には静かな湖、左には小道があります。'}]};

test('相談文は固定色と色を含む共通設計・個別設計の全文を含む',()=>{
 const prompt=colorVariantConsultation(project,fields);
 for(const value of [project.name,...project.production.colors,project.production.world,
  project.production.design.parts.mainImage.composition,'第一候補とその理由','構図・モチーフ・配置']){
  assert.ok(prompt.includes(value),value);
 }
});

test('JSONを設定画面の下書きへ反映し、保存時だけ配色と進捗を更新する',()=>{
 const parsed=parseColorVariantConsultation('```json\n'+JSON.stringify(response)+'\n```',project.production.colors,fields);
 const draft={name:project.name,colors:[...project.production.colors,''],edits:new Map(),finalEdits:new Set()};
 const next=applyColorVariantConsultation(draft,parsed);
 assert.equal(next.name,name);
 assert.deepEqual(next.colors,['#AA0044','#112233','']);
 assert.equal(next.edits.get('["world"]'),response.rewrites[0].text);
 assert.equal(draft.name,project.name);
 assert.equal(draft.edits.size,0);
 assert.deepEqual(project.colorVariant.replaced,['mainImage']);
 const saved=configureColorVariant(project,next);
 assert.equal(saved.production.world,response.rewrites[0].text);
 assert.deepEqual(saved.production.colors,['#AA0044','#112233']);
 assert.deepEqual(saved.colorVariant.replaced,[]);
 assert.equal(saved.images,project.images);
 assert.equal(saved.production.design.parts.mainImage.composition,project.production.design.parts.mainImage.composition);
});

test('不正なJSON・色コード・対象外の設計・重複を拒否する',()=>{
 const parse=raw=>parseColorVariantConsultation(raw,project.production.colors,fields);
 assert.throws(()=>parse('壊れたJSON'),/読み取れません/);
 const cases=[
  [{name,colors:[]},/rewrites/],
  [{...response,colors:[{from:'#112233',to:'#abc'}]},/#RRGGBB/],
  [{...response,colors:[...response.colors,response.colors[0]]},/複数/],
  [{...response,rewrites:[{path:['design','parts','mainImage','characterIds'],text:'別の人物'}]},/この画面にない/],
  [{...response,rewrites:[...response.rewrites,...response.rewrites]},/複数/]
 ];
 for(const [value,message] of cases)assert.throws(()=>parse(JSON.stringify(value)),message);
});

test('現在の固定色にない旧色は画像の色替え対応として取り込み、設計・配色・進捗を保持する',()=>{
 const raw=JSON.stringify({name:project.name,colors:[{from:'#FFFFFF',to:'#AA0044'}],rewrites:[]});
 const parsed=parseColorVariantConsultation(raw,project.production.colors,fields);
 assert.equal(parsed.colors.size,0);
 const draft={name:project.name,colors:project.production.colors,edits:new Map(),finalEdits:new Set()};
 const saved=configureColorVariant(project,applyColorVariantConsultation(draft,parsed));
 assert.deepEqual(saved.colorVariant.paletteMap,[['#FFFFFF','#AA0044']]);
 assert.equal(saved.production,project.production);
 assert.equal(saved.images,project.images);
 assert.equal(saved.colorVariant.replaced,project.colorVariant.replaced);
});

test('元作品の固定色を控え、JSONの変更対応と同色の保護を保存・復元する',()=>{
 const source=createProject('青い花');
 source.production.colors=['#5060A0','#F8C61E'];
 const colorVariant=initialColorVariant(source);
 assert.notEqual(colorVariant.sourceColors,source.production.colors);
 const variant={...source,colorVariant};
 const raw=JSON.stringify({name:'桃色の花',colors:[
  {from:'#5060A0',to:'#E882B0'},{from:'#F8C61E',to:'#F8C61E'}
 ],rewrites:[]});
 const parsed=parseColorVariantConsultation(raw,variant.production.colors,[],colorVariant);
 const draft={name:variant.name,colors:variant.production.colors,edits:new Map(),finalEdits:new Set()};
 const saved=configureColorVariant(variant,applyColorVariantConsultation(draft,parsed));
 assert.deepEqual(source.production.colors,['#5060A0','#F8C61E']);
 assert.deepEqual(saved.colorVariant.sourceColors,source.production.colors);
 assert.deepEqual(saved.colorVariant.paletteMap,[['#5060A0','#E882B0']]);
 assert.deepEqual(saved.colorVariant.protectedColors,['#F8C61E']);
 const restored=validateColorVariant(structuredClone(saved.colorVariant),[],{});
 assert.deepEqual(restored,saved.colorVariant);
 const edited=resetVariantPalette(saved,{...saved,production:{...saved.production,colors:['#EA90BB','#F8C61E']}});
 assert.deepEqual(edited.colorVariant.paletteMap,[['#5060A0','#EA90BB']]);
 assert.deepEqual(edited.colorVariant.sourceColors,source.production.colors);
 const noChange=configureColorVariant(variant,{name:variant.name,colors:draft.colors,explicitPairs:[[draft.colors[0],draft.colors[0]]]});
 assert.deepEqual(noChange.colorVariant.paletteMap,[]);
});
