import {test} from 'node:test';
import assert from 'node:assert/strict';
import {CROP_ESTIMATES,cropBounds,cropLayout} from '../js/export-spec.js';

test('共通範囲と各出力の切り出しは原画寸法と保存値に従う',()=>{
 const talk=cropLayout('talkBackground',941,1672);
 assert.deepEqual(talk.common,{x:0,y:614,width:941,height:845});
 for(const {file,bounds} of talk.files)assert.deepEqual(bounds,cropBounds(941,1672,file));
 const adjusted=cropLayout('talkBackground',941,1672,{'i_22.png':5,'a_22.png':9000});
 assert.equal(adjusted.files[1].bounds.y,731);
 assert.equal(adjusted.common.y,731);
 assert.ok(adjusted.common.height<talk.common.height);
 assert.equal(cropLayout('talkBackground',941,3000,{'i_22.png':0,'a_22.png':2000}).common,null);
});

test('メニューの初期値、原画比率による使用割合、高さ不足',()=>{
 const [width,height]=CROP_ESTIMATES.menuBackground;
 const result=cropLayout('menuBackground',width,height);
 assert.equal(result.common.y,262);
 assert.equal(Math.round(result.common.height/height*100),31);
 assert.equal(Math.round(cropLayout('menuBackground',1536,1024).common.height/1024*100),15);
 assert.equal(cropLayout('menuBackground',1536,100).files[0].bounds,null);
 assert.deepEqual(cropLayout('profileGroup',512,512),{files:[],common:null});
});
