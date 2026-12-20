import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createProject,defineCollection,duplicateProject,IMAGE_SLOTS,validateCollection} from '../js/store.js';
import {configureColorVariant,resetVariantPalette,variantDesignFields,variantImageProgress,variantMissing} from '../js/color-variant.js';
import {generateSubmission} from '../js/submission-export.js';

const image=name=>({name,blob:new Blob([name],{type:'image/png'})});
const original=()=>{
 const project=createProject('青い花');
 project.production.colors=['#112233','#445566'];
 project.production.world='青い花と #112233。#11223344 は別の値。';
 project.production.design={characters:[],motifs:['青い花'],notes:'禁止色 #445566',
  parts:{mainImage:{composition:'中央に青い花 #445566。'}},menuIconMode:'derived'};
 project.images=Object.fromEntries(IMAGE_SLOTS.map(({id})=>[id,image(id)]));
 return project;
};
const variant=project=>({...duplicateProject(project),colorVariant:{replaced:[]}});
function changeImages(project,entries,options){
 const images={...project.images};
 for(const [id,item] of entries){
  if(item)images[id]=item;
  else delete images[id];
 }
 return {...project,images,...variantImageProgress(project,entries,options)};
}

test('色違いは完全一致するHEXのみを同時置換し、自然言語や元作品を保持する',()=>{
 const source=original();
 const copy=variant(source);
 assert.ok(variantDesignFields(copy.production).some(field=>field.hasColorWord&&field.value.includes('青い花')));
 const updated=configureColorVariant(copy,{name:'赤い花',colors:['#445566','#AA0044']});
 assert.equal(updated.production.world,'青い花と #445566。#11223344 は別の値。');
 assert.equal(updated.production.design.parts.mainImage.composition,'中央に青い花 #AA0044。');
 assert.equal(updated.production.design.notes,'禁止色 #AA0044');
 assert.deepEqual(updated.production.design.motifs,['青い花']);
 assert.equal(source.production.world,'青い花と #112233。#11223344 は別の値。');
 assert.deepEqual(source.production.colors,['#112233','#445566']);
 assert.notEqual(updated.images.mainImage.blob,source.images.mainImage.blob);
});

test('差し替え前は旧画像で提出できず、取り込み・削除と固定色変更を追跡する',async()=>{
 const copy=variant(original());
 assert.equal(variantMissing(copy,IMAGE_SLOTS).length,25);
 await assert.rejects(generateSubmission(copy),/色違いの差し替え.*メイン画像：旧画像・未差し替え/);
 const updated=changeImages(copy,[['mainImage',image('new')]],{imported:true});
 assert.equal(variantMissing(updated,IMAGE_SLOTS).length,24);
 const removed=changeImages(updated,[['mainImage',null]],{});
 assert.equal(variantMissing(removed,IMAGE_SLOTS).find(slot=>slot.id==='mainImage').reason,'新しい画像が未登録');
 const reset=resetVariantPalette(updated,{...updated,production:{...updated.production,colors:['#FFFFFF']}});
 assert.equal(variantMissing(reset,IMAGE_SLOTS).length,25);
 assert.equal(reset.images,updated.images);
 const restored=validateCollection(structuredClone(defineCollection([updated],updated.id)),['beige_01']);
 assert.deepEqual(restored.projects[0].colorVariant.replaced,['mainImage']);
 assert.equal(variantMissing(restored.projects[0],IMAGE_SLOTS).length,24);
});

test('ONシート9枠と新しいONからの派生OFFだけを完了扱いにする',()=>{
 const copy=variant(original());
 const onSlots=IMAGE_SLOTS.filter(({id})=>id.startsWith('menu-')&&id.endsWith('-on'));
 const oldOff=changeImages(copy,[['menu-talk-off',image('old-derived')]],{derivedFrom:'menu-talk-on'});
 assert.deepEqual(oldOff.colorVariant.replaced,[]);
 let updated=changeImages(copy,onSlots.map(({id})=>[id,image(id+'-new')]),{imported:true});
 assert.equal(updated.colorVariant.replaced.length,9);
 for(const {id} of onSlots){
  const off=id.replace(/-on$/,'-off');
  updated=changeImages(updated,[[off,image(off+'-new')]],{derivedFrom:id});
 }
 assert.equal(updated.colorVariant.replaced.length,18);
 updated=changeImages(updated,[['menu-talk-on',image('newer-on')]],{imported:true});
 assert.ok(!updated.colorVariant.replaced.includes('menu-talk-off'));
 updated=changeImages(updated,variantMissing(updated,IMAGE_SLOTS).map(({id})=>[id,image(id+'-new')]),{imported:true});
 assert.equal(variantMissing(updated,IMAGE_SLOTS).length,0);
});
