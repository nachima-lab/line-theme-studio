import {test} from 'node:test';
import assert from 'node:assert/strict';
import {offToneSliderValues} from '../js/off-tone.js';
import {deriveStatePixels} from '../js/production-images.js';

test('淡さ55%を合意した目安に変換し、未設定では透過しない既定値を返す',()=>{
 assert.deepEqual(offToneSliderValues(55),[55,18,100]);
 assert.deepEqual(offToneSliderValues(undefined),[25,12,100]);
 assert.deepEqual(offToneSliderValues(0),[0,30,100]);
 assert.deepEqual(offToneSliderValues(100),[100,0,100]);
});

test('OFFの全段階で不透明な線と半透明の縁を保持する',()=>{
 for(let percent=0;percent<=100;percent++){
  const [saturation,lightness,opacity]=offToneSliderValues(percent);
  assert.equal(opacity,100);
  const data=new Uint8ClampedArray([30,90,160,255,180,40,70,91]);
  const before=data.slice();
  deriveStatePixels({width:2,height:1,data},{mode:'muted',saturation:saturation/100,lightness:lightness/100,opacity:opacity/100});
  assert.deepEqual([data[3],data[7]],[255,91]);
  if(percent===100)assert.deepEqual(data,before);
 }
});
