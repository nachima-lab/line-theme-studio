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

test('3種類の提出PNG座標を固定し、制作タブの共通範囲は原画へ逆変換した交差と一致する',async()=>{
 const {talkPngRectangle}=await import('../js/talk-display.js');
 const shapes=['ios','ios26','android'].map(os=>talkPngRectangle(os));
 assert.deepEqual(shapes.map(({x,y,width,height})=>[x,y,width,height].map(Math.round)),
  [[421,400,640,934],[371,267,741,1067],[325,260,650,949]]);
 const layout=talkDisplayLayout(941,1672);
 for(const {png,source} of layout.views){
  assert.ok(Math.abs(source.width/941-png.width/png.file.width)<1e-10);
  assert.ok(layout.visible.y>=source.y);
  assert.ok(layout.visible.y+layout.visible.height<=source.y+source.height+1e-8);
 }
});

test('空欄・未対応の端末設定は従来iOSの表示に戻す',async()=>{
 const {normalizePreviewOS,talkPngRectangle}=await import('../js/talk-display.js');
 for(const os of ['',undefined,'unsupported','constructor']){
  assert.equal(normalizePreviewOS(os),'ios');
  assert.deepEqual(talkPngRectangle(os),talkPngRectangle('ios'));
 }
});

test('トーク背景の倍率・位置は提出ファイルごとに独立し、原画内に収まる',async()=>{
 const {cropBounds,OUTPUT_FILES,readAdjustments,backgroundZoomLimits}=await import('../js/export-spec.js');
 const {submissionImageKey}=await import('../js/submission-images.js');
 const ios=OUTPUT_FILES.find(file=>file.name==='i_22.png');
 const android=OUTPUT_FILES.find(file=>file.name==='a_22.png');
 const [width,height]=[2400,3600];
 assert.deepEqual(backgroundZoomLimits(width,height,ios),{min:100,max:200});
 assert.deepEqual(backgroundZoomLimits(1024,1536,ios),{min:100,max:120});
 const old={'i_22.png':500,'a_22.png':600};
 const settings=readAdjustments({...old,talkFrames:{'i_22.png':{x:1,y:1,zoom:160},
  'a_22.png':{x:-1,y:0,zoom:100}}});
 assert.deepEqual(Object.keys(settings.talkFrames),['i_22.png']);
 const bounds=cropBounds(width,height,ios,settings);
 assert.equal(bounds.width,1500);
 assert.equal(bounds.x+bounds.width,width);
 assert.equal(bounds.y+bounds.height,height);
 assert.deepEqual(cropBounds(width,height,android,settings),cropBounds(width,height,android,old));
 assert.notEqual(submissionImageKey(ios,settings),submissionImageKey(ios,old));
 assert.equal(submissionImageKey(android,settings),submissionImageKey(android,old));
 assert.equal(talkDisplayLayout(width,height,settings).png.x,bounds.x);
});

test('メニュー背景も原画内の枠を選べ、旧上下位置とトーク背景の設定を維持する',async()=>{
 const {cropBounds,backgroundZoomLimits,OUTPUT_FILES,readAdjustments}=await import('../js/export-spec.js');
 const {submissionImageKey}=await import('../js/submission-images.js');
 const menu=OUTPUT_FILES.find(file=>file.name==='i_11.png');
 const talk=OUTPUT_FILES.find(file=>file.name==='i_22.png');
 const old={'i_11.png':100,talkFrames:{'i_22.png':{x:.55,y:.6,zoom:115}}};
 const next=readAdjustments({...old,menuFrames:{'i_11.png':{x:1,y:0,zoom:139},
  'i_22.png':{x:0,y:0,zoom:150}}});
 assert.deepEqual(next.talkFrames,old.talkFrames);
 assert.equal(next['i_11.png'],100);
 assert.deepEqual(Object.keys(next.menuFrames),['i_11.png']);
 assert.equal(cropBounds(2048,500,menu,old).y,100);
 const bounds=cropBounds(2048,500,menu,next);
 assert.ok(bounds.width>=1472);
 assert.ok(bounds.x>500);
 assert.equal(bounds.x+bounds.width,2048);
 assert.equal(bounds.y,0);
 assert.notEqual(submissionImageKey(menu,next),submissionImageKey(menu,old));
 assert.equal(submissionImageKey(talk,next),submissionImageKey(talk,old));
 assert.deepEqual(backgroundZoomLimits(640,480,menu),{min:100,max:100});
 const short=cropBounds(1536,135,menu,next);
 assert.ok(short.height<=135);
 assert.ok(short.y+short.height<=135);
});
