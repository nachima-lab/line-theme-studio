import {test} from 'node:test';
import assert from 'node:assert/strict';
import {scaleAllIcons} from '../js/icon-scale.js';
import {OUTPUT_FILES,iconPlacement,readAdjustments} from '../js/export-spec.js';

const icons=OUTPUT_FILES.filter(f=>f.kind==='icon');
const initial={iconSettings:{
 'menu-talk-on':{scale:120,dx:9,dy:-5},
 'menu-talk-off':{scale:95,dx:4,dy:7,gScale:84,gdy:5},
 'menu-call-on':{scale:130,dx:-8,dy:3,gdx:5}
}};
for(const modern of [false,true])test((modern?'iOS 26以降':'標準')+'の全18枠だけを等しく縮小し位置・倍率差を保持する',()=>{
 const before=structuredClone(initial);
 const smaller=readAdjustments(scaleAllIcons(before,modern,-5));
 assert.equal(Object.keys(smaller.iconSettings).length,18);
 const restored=scaleAllIcons(smaller,modern,5);
 assert.deepEqual(before,initial);
 for(const spec of icons){
  const placement=iconPlacement(spec,initial);
  assert.deepEqual(iconPlacement(spec,restored),placement);
  if((spec.width===80)===modern)placement.scale-=5;
  assert.deepEqual(iconPlacement(spec,smaller),placement);
 }
});
test('一部の枠だけが上下限を超えるときも倍率差を崩さない',()=>{
 const settings={iconSettings:{'menu-talk-on':{scale:52,gScale:400}}};
 assert.equal(scaleAllIcons(settings,false,-5),null);
 assert.equal(scaleAllIcons(settings,true,5),null);
});
