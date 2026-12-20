import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createProject,defineCollection,duplicateProject,IMAGE_SLOTS,validateCollection} from '../js/store.js';
import {configureColorVariant} from '../js/color-variant.js';
import {applyVariantRecolor,prepareVariantRecolor,recolorPixels} from '../js/variant-recolor.js';
import {resetVariantManual,showVariantImportSummary,showVariantInputError} from '../js/color-variant-panel.js';

test('手入力欄を閉じて開始し、要約と開閉で入力を保持し、エラー時は対象へ移動する',()=>{
 const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
 assert.match(html,/<details id="variant-manual">[\s\S]*id="variant-name"[\s\S]*id="variant-colors"[\s\S]*id="variant-words"[\s\S]*<\/details>/);
 const manual={open:true},summary={hidden:false,textContent:'前の要約'};
 const input={value:'変更途中',focus(){this.focused=true;},scrollIntoView(){this.scrolled=true;}};
 resetVariantManual(manual,summary);
 assert.equal(manual.open,false);
 assert.equal(summary.hidden,true);
 showVariantImportSummary(summary,{name:'花の色違い',colors:new Map([[0,'#A05060']]),edits:new Map([['world','赤い花']])},['#5060A0']);
 assert.match(summary.textContent,/花の色違い.*#5060A0 → #A05060.*1件/);
 assert.equal(manual.open,false);
 manual.open=true;
 manual.open=false;
 assert.equal(input.value,'変更途中');
 const status={};
 showVariantInputError(manual,status,input,'固定色が不正です。');
 assert.equal(manual.open,true);
 assert.match(status.textContent,/固定色が不正/);
 assert.ok(input.focused&&input.scrolled);
});

test('近い色と正確な旧色を変換し、濃淡差、透明部分、輪郭のアルファ、対象外の色を保持する',()=>{
 const image={width:6,height:1,data:new Uint8ClampedArray([
  80,96,160,255, 70,86,150,255, 90,106,170,85,
  80,96,160,0, 255,255,255,255, 248,198,30,255
 ])};
 recolorPixels(image,[['#5060A0','#A05060']]);
 assert.deepEqual([...image.data],[
  160,80,96,255, 150,70,86,255, 170,90,106,85,
  80,96,160,0, 255,255,255,255, 248,198,30,255
 ]);
 assert.equal(image.width,6);
 assert.equal(image.height,1);
});

const item=text=>({name:text+'.png',blob:new Blob([text],{type:'image/png'})});
function fixture(mode='derived'){
 const master=createProject('青い花');
 master.production.colors=['#5060A0'];
 master.production.design={characters:[],motifs:[],parts:{},notes:'',redo:[],menuIconMode:mode,offTonePercent:55};
 master.images={'menu-talk-on':item('on'),'menu-talk-off':item('off'),mainImage:item('main')};
 master.exportSettings={iconSettings:{'menu-talk-on':{scale:110,dx:2,dy:3}}};
 const copy={...duplicateProject(master),colorVariant:{replaced:[]}};
 return {master,copy:configureColorVariant(copy,{name:'赤い花',colors:['#A05060']})};
}

const adapters={
 recolor:async blob=>item('recolor:'+await blob.text()).blob,
 preview:async()=>undefined,
 derive:async(blob,tone)=>{
  assert.deepEqual(tone,{mode:'muted',saturation:.7,lightness:.1,opacity:.65});
  return item('derived:'+await blob.text()).blob;
 }
};

test('試作とキャンセルは保存せず、採用時だけ選択枠を更新し、新ONからOFFを派生する',async()=>{
 const {master,copy}=fixture();
 const rows=await prepareVariantRecolor(copy,IMAGE_SLOTS,adapters);
 assert.equal(rows.length,25);
 const on=rows.find(row=>row.id==='menu-talk-on'),off=rows.find(row=>row.id==='menu-talk-off');
 assert.equal(off.dependsOn,on.id);
 assert.equal(await off.image.blob.text(),'derived:recolor:on');
 assert.deepEqual(copy.colorVariant.replaced,[]);
 assert.equal(await copy.images[on.id].blob.text(),'on');
 assert.deepEqual(await prepareVariantRecolor(copy,IMAGE_SLOTS,{...adapters,active:()=>false}),[]);
 const skipped=applyVariantRecolor(copy,rows,new Set([off.id]));
 assert.deepEqual(skipped.colorVariant.replaced,[]);
 const saved=applyVariantRecolor(copy,rows,new Set([on.id,off.id]));
 assert.deepEqual(saved.colorVariant.replaced,[on.id,off.id]);
 assert.equal(saved.images.mainImage,copy.images.mainImage);
 assert.equal(saved.exportSettings,copy.exportSettings);
 assert.equal(await saved.images[off.id].blob.text(),'derived:recolor:on');
 assert.equal(await master.images[off.id].blob.text(),'off');
 assert.deepEqual(master.production.colors,['#5060A0']);
 const restored=validateCollection(structuredClone(defineCollection([saved],saved.id)),['beige_01']).projects[0];
 assert.deepEqual(restored.colorVariant,saved.colorVariant);
});

test('別画像方式ではOFFもその原画から変換し、未設定・同色の対応は開始しない',async()=>{
 const {copy}=fixture('separate');
 const rows=await prepareVariantRecolor(copy,IMAGE_SLOTS,adapters);
 const off=rows.find(row=>row.id==='menu-talk-off');
 assert.equal(await off.image.blob.text(),'recolor:off');
 assert.equal(off.dependsOn,undefined);
 for(const paletteMap of [undefined,[['#5060A0','#5060A0']]]){
  await assert.rejects(prepareVariantRecolor({...copy,colorVariant:{replaced:[],paletteMap}},IMAGE_SLOTS,adapters),/旧色と異なる新色/);
 }
});

test('未記録の作品で手入力した色替え対応を保存すると既存の画像と進捗のまま開始できる',async()=>{
 const {copy}=fixture('separate');
 const legacy={...copy,colorVariant:{replaced:['mainImage']}};
 const restored=configureColorVariant(legacy,{
  name:legacy.name,colors:legacy.production.colors,recovery:[['#5060a0','#a05060']]
 });
 assert.equal(restored.production,legacy.production);
 assert.equal(restored.images,legacy.images);
 assert.equal(restored.colorVariant.replaced,legacy.colorVariant.replaced);
 assert.deepEqual(restored.colorVariant.paletteMap,[['#5060A0','#A05060']]);
 const rows=await prepareVariantRecolor(restored,IMAGE_SLOTS,adapters);
 assert.ok(rows.find(row=>row.id==='menu-talk-on').image);
 assert.equal(rows.find(row=>row.id==='mainImage').reason,'差し替え済み');
});

test('色違いパネルは進捗と既存の操作だけを表示し、差し替え一覧を持たない',()=>{
 const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
 const panel=html.match(/<section id="variant-panel"[\s\S]*?<\/section>/)[0];
 assert.match(panel,/variant-progress/);
 assert.equal([...panel.matchAll(/<button /g)].length,3);
 assert.doesNotMatch(panel,/<ul|<details|差し替えが必要な画像/);
 assert.match(readFileSync(new URL('../css/style.css',import.meta.url),'utf8'),/参考用・未差し替え/);
});

test('ピンクへの色替えで青い花びらだけを変え、黄色の花芯と近接する維持色を保つ',()=>{
 const image={width:4,height:1,data:new Uint8ClampedArray([
  80,96,160,255, 248,198,30,255, 90,104,168,255, 92,104,169,128
 ])};
 recolorPixels(image,[['#5060A0','#E882B0']],['#F8C61E','#5C68A9']);
 assert.deepEqual([...image.data],[232,130,176,255,248,198,30,255,90,104,168,255,92,104,169,128]);
});
