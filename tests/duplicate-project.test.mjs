import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createProject,defineCollection,duplicateProject} from '../js/store.js';

test('作品の複製は設定と全画像を引き継ぎ、複製側を変更しても元作品を保持する',async()=>{
 const original=createProject('青い花');
 const image=(name,value)=>({name,blob:new Blob([value],{type:'image/png'}),
  preview:new Blob([value+'-preview'],{type:'image/png'})});
 original.skinId='green_01';
 original.production.colors=['#112233'];
 original.production.style='水彩';
 original.production.world='花畑';
 original.production.design={characters:[{id:'cat',name:'ねこ',description:'青い帽子'}],
  motifs:['花'],parts:{mainImage:{composition:'中央'}},menuIconMode:'derived',offTonePercent:55};
 original.images.mainImage=image('main.png','main');
 original.images.talkBackground=image('talk.png','talk');
 original.production.characterSheet=image('sheet.png','sheet');
 original.production.undo.mainImage=image('previous.png','previous');
 original.exportSettings={talkFrames:{'i_22.png':{zoom:1.1}},iconSettings:{'menu-talk-off':{scale:105,dx:2,dy:3}}};
 original.talkPadding={left:10,image:image('padded.png','padded')};
 original.sales.texts.en.title='Blue Flowers';
 const copy=duplicateProject(original);
 const collection=defineCollection([original,copy],copy.id);
 assert.equal(collection.activeId,copy.id);
 assert.notEqual(copy.id,original.id);
 assert.equal(copy.name,'青い花 のコピー');
 assert.deepEqual({...copy,id:original.id,name:original.name},original);
 const images=project=>[...Object.values(project.images),project.production.characterSheet,
  project.production.undo.mainImage,project.talkPadding.image];
 for(const [index,item] of images(copy).entries()){
  const source=images(original)[index];
  assert.notEqual(item.blob,source.blob);
  assert.notEqual(item.preview,source.preview);
  assert.deepEqual(await item.blob.arrayBuffer(),await source.blob.arrayBuffer());
  assert.deepEqual(await item.preview.arrayBuffer(),await source.preview.arrayBuffer());
 }
 copy.production.colors[0]='#443322';
 copy.production.design.parts.mainImage.composition='左';
 copy.exportSettings.iconSettings['menu-talk-off'].dx=9;
 copy.images.mainImage=image('other.png','other');
 copy.sales.texts.en.title='Other Flowers';
 assert.deepEqual(original.production.colors,['#112233']);
 assert.equal(original.production.design.parts.mainImage.composition,'中央');
 assert.equal(original.exportSettings.iconSettings['menu-talk-off'].dx,2);
 assert.equal(await original.images.mainImage.blob.text(),'main');
 assert.equal(original.sales.texts.en.title,'Blue Flowers');
});
