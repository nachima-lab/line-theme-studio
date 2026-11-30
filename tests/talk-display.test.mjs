import {test} from 'node:test';
import assert from 'node:assert/strict';
import {talkDisplayLayout,talkSafeAreaText} from '../js/talk-display.js';
import {missingImages,submissionSpecs} from '../js/submission-export.js';

test('提出に残る帯と両OSの画面で見える範囲を分け、実寸と調整値を反映する',()=>{
 const base=talkDisplayLayout(941,1672);
 assert.deepEqual(base.png,{x:0,y:614,width:941,height:845});
 assert.ok(base.visible.x>260&&base.visible.width<410);
 assert.ok(base.visible.y>base.png.y);
 assert.ok(base.visible.y+base.visible.height<base.png.y+base.png.height);
 assert.notDeepEqual(base.visible,talkDisplayLayout(941,1672,{'a_22.png':0,'i_22.png':0}).visible);
 assert.notDeepEqual(base.visible,talkDisplayLayout(1024,1536).visible);
 assert.equal(talkDisplayLayout(941,3000,{'a_22.png':0,'i_22.png':2060}).visible,null);
 assert.equal(talkDisplayLayout(941,10).visible,null);
 assert.match(talkSafeAreaText(base.visible,941,1672),/参考モデル.*端末・LINEの版/);
});

test('メニュー背景の有無に応じて62点と61点を使い分ける',()=>{
 const images={};
 const project={images};
 assert.equal(submissionSpecs(project).length,61);
 assert.ok(!missingImages(project).some(slot=>slot.id==='menuBackground'));
 assert.ok(missingImages(project).some(slot=>slot.id==='talkBackground'));
 images.menuBackground={blob:new Blob(['fixture'])};
 assert.equal(submissionSpecs(project).length,62);
 assert.ok(submissionSpecs(project).some(spec=>spec.name==='i_11.png'));
});
