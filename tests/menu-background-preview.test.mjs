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

test('従来の帯では画像の下端にラベルを重ね、iOS 26では上下対称の余白内に並べる',()=>{
 const styles=selector=>css.split('}').filter(part=>part.trim().startsWith(selector+'{')||
  part.trim().startsWith(selector+' {')).map(part=>part.split('{')[1]).join(';');
 assert.match(styles('.menu-preview-items button'),/align-content:center/);
 assert.match(styles('.menu-label'),/position:absolute;bottom:3px/);
 assert.match(styles('.preview-ios26-menu .menu-preview-items button'),/padding-block:8px;row-gap:2px/);
 assert.match(styles('.preview-ios26-menu .menu-label'),/position:relative;bottom:auto/);
 assert.match(styles('.preview-ios26-menu .preview-glyph'),/aspect-ratio:80\/56/);
});

test('状態表示は端末枠の外に置き、タブバーの5列と揃える',()=>{
 const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
 assert.match(html,/id="menu-preview-items"[^>]*><\/div>\s*<\/div>\s*<\/div>\s*<div id="menu-preview-states"/);
 assert.match(css,/#menu-preview-states\s*\{[^}]*repeat\(5,minmax\(0,1fr\)\)/);
 assert.doesNotMatch(css,/menu-on-label/);
});
