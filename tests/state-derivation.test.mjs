import {test} from 'node:test';
import assert from 'node:assert/strict';
import {deriveStatePixels} from '../js/production-images.js';

function pixels(){
 const data=new Uint8ClampedArray(12*12*4);
 data.set([190,40,20,200],(6*12+6)*4);
 data.set([100,150,200,255],(6*12+7)*4);
 return {data,width:12,height:12};
}
const at=(p,x,y)=>[...p.data.slice((y*p.width+x)*4,(y*p.width+x+1)*4)];

test('彩度落としは半透明の相対関係と輪郭を保ち、既定の不透明度を適用する',()=>{
 const p=pixels();
 deriveStatePixels(p,{mode:'muted'});
 assert.equal(at(p,6,6)[3],200);
 assert.equal(at(p,7,6)[3],255);
 assert.equal(at(p,0,0)[3],0);
 assert.ok(Math.max(...at(p,6,6).slice(0,3))-Math.min(...at(p,6,6).slice(0,3))<170);
 assert.deepEqual([p.width,p.height,p.data.length],[12,12,12*12*4]);
});

test('シルエットは単色化し、アルファを変更しない',()=>{
 const p=pixels(),before=p.data.filter((_,i)=>i%4===3);
 deriveStatePixels(p,{mode:'silhouette',color:'#123456'});
 assert.deepEqual(at(p,6,6),[18,52,86,200]);
 assert.deepEqual(p.data.filter((_,i)=>i%4===3),before);
 assert.deepEqual([p.width,p.height],[12,12]);
});

test('円盤・リングは元画像の背後にだけ重ねて範囲外の透明と寸法を保つ',()=>{
 for(const marker of ['disc','ring']){
  const p=pixels();
  deriveStatePixels(p,{mode:'marker',marker,color:'#123456'});
  assert.deepEqual(at(p,7,6),[100,150,200,255]);
  assert.equal(at(p,0,0)[3],0);
  assert.equal(at(p,5,5)[3],marker==='disc'?255:0);
  assert.ok(at(p,10,6)[3]>0);
  assert.deepEqual([p.width,p.height,p.data.length],[12,12,12*12*4]);
 }
});


test('反転は絵柄を指定色にし背後に円形背景を合成する',()=>{
 const p=pixels();
 deriveStatePixels(p,{mode:'inverted',color:'#65536E',iconColor:'#FFFFFF',shapeSize:.84});
 assert.deepEqual(at(p,7,6),[255,255,255,255]);
 assert.deepEqual(at(p,6,2),[101,83,110,255]);
 assert.equal(at(p,0,0)[3],0);
});
