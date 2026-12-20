import {test} from 'node:test';
import assert from 'node:assert/strict';
import {offToneSliderValues} from '../js/off-tone.js';

test('淡さ55%を合意した目安に変換し、未設定では従来値を返す',()=>{
 assert.deepEqual(offToneSliderValues(55),[70,10,65]);
 assert.deepEqual(offToneSliderValues(undefined),[25,12,85]);
 assert.deepEqual(offToneSliderValues(0),[0,25,1]);
 assert.deepEqual(offToneSliderValues(100),[100,0,100]);
});
