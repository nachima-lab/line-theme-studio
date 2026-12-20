import assert from 'node:assert/strict';
import {test} from 'node:test';
import {configureColorVariant} from '../js/color-variant.js';
import {suggestPaletteFromOldImages,suggestVariantPalette} from '../js/variant-palette-suggestions.js';

function sample(){
 const width=16,height=16,data=new Uint8ClampedArray(width*height*4);
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const flower=x>=4&&x<=11&&y>=4&&y<=11;
  const center=x>=7&&x<=8&&y>=7&&y<=8;
  data.set(center?[248,198,30,255]:flower?[80,96,160,255]:[240,232,225,255],(y*width+x)*4);
 }
 data.set([0,255,0,32],0);
 return {data,width,height};
}

test('背景と透明ノイズを避け、花の旧色と維持する花芯の対応を提案する',()=>{
 assert.deepEqual(suggestVariantPalette([sample()],['#A05060','#F8C61E']),[
  ['#5060A0','#A05060'],['#F8C61E','#F8C61E']
 ]);
 assert.deepEqual(suggestVariantPalette([sample()],['#5060A0','#F8C61E']),[]);
});

test('未差し替えの画像だけを調べ、確認した候補の保存で進捗・設計・画像を保持する',async()=>{
 const blob=()=>new Blob(['image'],{type:'image/png'});
 const old=blob(),completed=blob();
 const project={name:'赤い花',production:{colors:['#A05060','#F8C61E'],templates:{}},
  images:{mainImage:{blob:completed},talkBackground:{blob:old}},colorVariant:{replaced:['mainImage']}};
 const sampled=[];
 const recovery=await suggestPaletteFromOldImages(project,{sample:async blob=>{sampled.push(blob);return sample();}});
 assert.deepEqual(sampled,[old]);
 assert.equal(project.colorVariant.paletteMap,undefined);
 const updated=configureColorVariant(project,{name:project.name,colors:project.production.colors,recovery});
 assert.deepEqual(updated.colorVariant.paletteMap,[recovery[0]]);
 assert.deepEqual(updated.colorVariant.protectedColors,[recovery[1][0]]);
 assert.equal(updated.colorVariant.replaced,project.colorVariant.replaced);
 assert.equal(updated.images,project.images);
 assert.equal(updated.production,project.production);
 assert.deepEqual(await suggestPaletteFromOldImages(project,{active:()=>false,sample:async()=>{throw Error('cancelled');}}),[]);
});
