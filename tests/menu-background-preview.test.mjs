import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const css=readFileSync(new URL('../css/style.css',import.meta.url),'utf8');
const rule=css.match(/\.menu-preview-scroll\{([^}]*)\}/)?.[1]??'';

test('メニュー背景は公式表示に合わせ、高さフィット・左上・横繰り返しで描画する',()=>{
 // 公式プレビュー実測（2026-12-02）：左端アンカー、全高がバー高さに収まる等比表示、横繰り返し。
 assert.match(rule,/repeat-x/);
 assert.match(rule,/left top \/ auto 100%/);
 assert.doesNotMatch(rule,/no-repeat/);
 assert.doesNotMatch(rule,/100% auto/);
 // 画像がない場合は従来の地色表示を維持する。
 assert.match(rule,/#f1ece3/);
});
