import {test} from 'node:test';
import assert from 'node:assert/strict';
import {detectIcon,iconCandidates} from '../js/icon-autoplace.js';
import {ICON_BOXES,iconDrawRect} from '../js/export-spec.js';

function art(rects){
 const width=256,height=256,data=new Uint8ClampedArray(width*height*4);
 for(const [left,top,w,h,alpha=255] of rects){
  for(let y=top;y<top+h;y++)for(let x=left;x<left+w;x++)data[(y*width+x)*4+3]=alpha;
 }
 return detectIcon({data,width,height});
}

test('透明余白・薄い影・孤立ノイズを除外し、横長は全身を選ぶ',()=>{
 const wide=art([[90,110,76,36],[80,147,90,8,127],[2,2,1,1]]);
 assert.deepEqual([wide.x0,wide.y0,wide.x1,wide.y1,wide.anchor],[90,110,166,146,128]);
 assert.equal(iconCandidates(wide,256,256,80).recommended,'a');
 assert.equal(iconCandidates(art([[123,120,10,16]]),256,256,128).options[0].value.scale,400);
 assert.match(art([[0,0,256,256]]).reason,/透明部分がない/);
 assert.match(art([[0,0,256,256,127]]).reason,/検出できません/);
});

test('上げた手で下側のアンカーがずれず、バッジ回避の候補を選べる',()=>{
 const body=[93,40,70,178], raised=art([body,[160,52,55,50]]);
 assert.equal(raised.anchor,art([body]).anchor);
 const {options,recommended}=iconCandidates(raised,1024,1024,80);
 assert.equal(recommended,'c');
 assert.deepEqual(options.map(item=>item.id),['a','b','c']);
 const [,upper,avoid]=options;
 assert.ok(avoid.value.dx<upper.value.dx||avoid.value.dy>upper.value.dy);
 assert.doesNotMatch(avoid.note,/解消できません/);
 const coverage=option=>{
  const r=iconDrawRect(ICON_BOXES[80],1024,1024,option.value);
  let covered=0;
  for(let y=0;y<32;y++)for(let x=48;x<80;x++){
   const sx=Math.floor((x+.5-r.x)/r.width*raised.width);
   const sy=Math.floor((y+.5-r.y)/r.height*raised.height);
   if(sx>=raised.x0&&sx<raised.x1&&sy>=raised.y0&&sy<raised.y1)covered+=raised.mask[sy*raised.width+sx];
  }
  return covered/1024;
 };
 assert.ok(coverage(upper)>.05);
 assert.ok(coverage(avoid)<.05);
});
