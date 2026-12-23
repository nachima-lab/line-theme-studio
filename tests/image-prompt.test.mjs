import {parseDesignSheet,parsePartSheet} from '../js/design-sheet.js';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {imagePrompt,templateForSlot} from '../js/image-prompt.js';
import {IMAGE_SLOTS,createProject,parseLegacyJson} from '../js/store.js';
import {TEMPLATES,templateText} from '../js/production-data.js';

test('25枠・キャラ表作成と共通の8テンプレートを解決する',()=>{
 const keys=new Set(IMAGE_SLOTS.map(slot=>templateForSlot(slot.id)));
 keys.add(templateForSlot('characterSheet'));
 keys.add('common');
 assert.deepEqual([...keys].sort(),TEMPLATES.map(([key])=>key).sort());
 assert.equal(templateForSlot('menu-talk-off'),'icon');
 assert.equal(templateForSlot('menu-talk-on'),'icon');
 assert.equal(templateForSlot('menuBackground'),'menu');
});

test('共通、型、個別の順で合体し、差し込みとモチーフの重複を避ける',()=>{
 const project=createProject('夜空');
 Object.assign(project.production,{style:'水彩',world:'静寂',colors:['#123456'],
  templates:{common:'共通の指示 {画風メモ}',main:'型の指示 {世界観メモ} {固定色} {画風メモ}'},
  design:{characters:[],motifs:['月'],parts:{mainImage:{composition:'中央',motifs:['月','星']}}}});
 const result=imagePrompt(project,IMAGE_SLOTS[0]);
 assert.equal(result.consultation,false);
 assert.match(result.text,/【共通設計】[\s\S]+【型テンプレート：メイン】[\s\S]+【個別設計：メイン画像】/);
 for(const value of ['水彩','静寂','#123456','月','星'])assert.equal(result.text.split(value).length,2);
 assert.match(result.text,/構図：中央/);
 assert.match(result.text,/型の指示/);
 assert.equal(templateText(project.production,'main',''),'型の指示 静寂 #123456 水彩');
 assert.equal(imagePrompt(project,IMAGE_SLOTS[1]).consultation,true);
 assert.match(imagePrompt(project,IMAGE_SLOTS[1]).text,/まだ画像は生成せず/);
});

test('キャラ表の使用、文章の造形説明、キャラクターなしを切り替える',()=>{
 const project=createProject('夜空');
 const target=IMAGE_SLOTS[0];
 project.production.design={characters:[{id:'bird',name:'鳥',description:'青い帽子'}],parts:{}};
 assert.match(imagePrompt(project,target,{useReference:true}).text,/青い帽子/);
 project.production.characterSheet={name:'reference.png'};
 const attached=imagePrompt(project,target,{useReference:true});
 assert.equal(attached.reference,true);
 assert.match(attached.text,/登録済みのキャラ表を添付/);
 assert.doesNotMatch(attached.text,/青い帽子/);
 assert.match(imagePrompt(project,target).text,/青い帽子/);
 const empty=imagePrompt(project,target,{part:{characterIds:[]},useReference:true});
 assert.equal(empty.reference,false);
 assert.match(empty.text,/キャラクターは登場させない/);
 assert.doesNotMatch(empty.text,/青い帽子/);
 project.production.design={characters:[],parts:{}};
 assert.doesNotMatch(imagePrompt(project,target).text,/キャラクター：|キャラ表画像/);
 const creation=imagePrompt(project,{id:'characterSheet',label:'キャラ表'},{useReference:true});
 assert.equal(creation.reference,false);
 assert.match(creation.text,/顔・全身・衣装/);
 assert.match(creation.text,/影・ぼかし・グラデーション/);
 const generated=imagePrompt(project,target,{generate:true});
 assert.equal(generated.consultation,false);
 assert.match(generated.text,/原画を作成してください/);
 assert.match(creation.text,/型テンプレート：キャラ表作成/);
});

test('提出範囲は一時的な生成指示に追加し、保存済みテンプレートや個別設計を維持する',()=>{
 const project=createProject('夜空');
 project.production.templates={menu:'保存済みの指示'};
 const slot=id=>IMAGE_SLOTS.find(slot=>slot.id===id);
 const menu=imagePrompt(project,slot('menuBackground'),{generate:true,part:{placement:'城を主役に'}}).text;
 for(const value of ['保存済みの指示','城を主役に','1536×512','1472×150','目安','赤枠の外には柄を描かない','薄め'])assert.ok(menu.includes(value),value);
 const talk=imagePrompt(project,slot('talkBackground'),{generate:true}).text;
 for(const value of ['1024×1536','赤枠より大きくしない','背景は全面','青枠'])assert.ok(talk.includes(value),value);
 for(const [id,expected] of [['mainImage','非透過'],['menu-talk-off','80×56pxでも判別'],['passcodeOff','近白'],['profileGroup','四隅まで背景']]){
  assert.ok(imagePrompt(project,slot(id),{generate:true}).text.includes(expected),id);
 }
 assert.doesNotMatch(imagePrompt(project,slot('menuBackground')).text,/【提出用に残す構図】/);
 assert.deepEqual(project.production.templates,{menu:'保存済みの指示'});
});

test('浦島太郎の城は保存済み設計を維持し、提出帯の中央に収める条件を末尾で優先する',()=>{
 const project=createProject('ゆるかわ浦島太郎');
 project.production.style='ゆるかわ水彩';
 project.production.colors=['#123456'];
 project.production.templates={menu:'既存テンプレートでは原画の中央に配置'};
 project.production.design={characters:[],motifs:['竜宮城'],parts:{menuBackground:{placement:'竜宮城を画面中央に大きく配置'}}};
 project.exportSettings={'i_11.png':310};
 const before=structuredClone(project);
 const slot=IMAGE_SLOTS.find(({id})=>id==='menuBackground');
 const {text}=imagePrompt(project,slot,{generate:true});
 assert.match(text,/ゆるかわ水彩[\s\S]*#123456|#123456[\s\S]*ゆるかわ水彩/);
 assert.match(text,/竜宮城を画面中央に大きく配置[\s\S]*赤枠の中に完全に収め/);
 assert.match(text,/既存テンプレートでは原画の中央に配置/);
 assert.match(text,/配置・大きさ・余白.*提出用に残る構図を優先してください。.*画風、固定色、キャラクターの造形、モチーフなどの共通設計は維持してください。$/);
 assert.deepEqual(project,before);
 delete project.production.templates.menu;
 assert.match(imagePrompt(project,slot,{generate:true}).text,/型テンプレート：メニュー背景】[\s\S]*散らし型[\s\S]*主役の全体と重要な装飾/);
});

test('提出条件の優先は全原画枠に適用し、相談とキャラ表には追加しない',()=>{
 const project=createProject('夜空');
 for(const slot of IMAGE_SLOTS){
  assert.match(imagePrompt(project,slot,{generate:true}).text,/共通設計は維持してください。$/,slot.id);
  assert.doesNotMatch(imagePrompt(project,slot).text,/提出用に残る構図を優先/,slot.id);
 }
 const icon=IMAGE_SLOTS.find(({id})=>id==='menu-talk-on');
 assert.match(imagePrompt(project,icon,{generate:true,offReference:true}).text,/登録済みのOFF画像を添付[\s\S]*提出用に残る構図を優先[\s\S]*共通設計は維持してください。$/);
 assert.doesNotMatch(imagePrompt(project,{id:'characterSheet',label:'キャラ表'},{generate:true}).text,/提出用に残る構図を優先/);
});

test('画風参照はキャラクターなしの枠でも使え、個別設計と使用オフを尊重する',()=>{
 const project=createProject('イタリアン');
 project.production.referencePurpose='style';
 const target=IMAGE_SLOTS.find(slot=>slot.id==='mainImage');
 const part={characterIds:[],composition:'パスタを中央に配置'};
 const options={part,useReference:true};
 assert.equal(imagePrompt(project,target,options).reference,false);
 project.production.characterSheet={name:'style.png'};
 for(const settings of [options,{useReference:true,generate:true}]){
  const prompt=imagePrompt(project,target,settings);
  assert.equal(prompt.reference,true);
  assert.match(prompt.text,/筆づかい・線・陰影・質感・配色/);
  assert.match(prompt.text,/題材・小物・配置・構図は個別設計を優先/);
 }
 const prompt=imagePrompt(project,target,options);
 assert.match(prompt.text,/キャラクターは登場させない/);
 assert.match(prompt.text,/パスタを中央に配置/);
 assert.equal(imagePrompt(project,target,{part,useReference:false}).reference,false);
 assert.equal(imagePrompt(project,{id:'characterSheet',label:'キャラ表'},options).reference,false);
});

test('旧JSONの作品は用途未設定のまま読み込み、従来の造形参照になる',()=>{
 const data={format:'line-theme-studio-backup',version:1,project:{skinId:'beige_01',images:{}}};
 const project=parseLegacyJson(JSON.stringify(data),['beige_01']);
 assert.equal(project.production.referencePurpose,undefined);
 project.production.characterSheet={name:'character.png'};
 const slot=IMAGE_SLOTS.find(item=>item.id==='mainImage');
 assert.equal(imagePrompt(project,slot,{useReference:true}).reference,true);
 assert.equal(imagePrompt(project,slot,{useReference:true,part:{characterIds:[]}}).reference,false);
});

test('トーク背景の相談だけにワンポイント配置の提案と記録ルールを追加する',()=>{
 const project=createProject('夜空');
 const talk=IMAGE_SLOTS.find(slot=>slot.id==='talkBackground');
 const prompt=imagePrompt(project,talk).text;
 for(const text of ['モチーフが未定なら先に','第一候補の理由','配置を聞き直さない','左下・中央下・右下','個別設計JSONを確定しない','placement','再確認を繰り返さず']){
  assert.ok(prompt.includes(text),text);
 }
 for(const slot of IMAGE_SLOTS.filter(slot=>slot!==talk)){
  assert.doesNotMatch(imagePrompt(project,slot).text,/ワンポイント配置/);
 }
 assert.doesNotMatch(imagePrompt(project,talk,{generate:true}).text,/ワンポイント配置/);
 const placement='右下・吹き出し回避、原画内の中心X60%・Y80%、幅12%・高さ8%';
 const revised=imagePrompt(project,talk,{part:{placement},revise:true}).text;
 assert.ok(revised.includes(placement));
 assert.match(revised,/ワンポイント配置/);
 const example=JSON.parse(prompt.trim().split('\n').at(-1));
 assert.equal(example.sheetVersion,1);
 assert.deepEqual(Object.keys(example.parts),['talkBackground']);
 assert.equal(example.parts.talkBackground.placement,'配置');
 example.parts.talkBackground={placement};
 assert.deepEqual(parsePartSheet(JSON.stringify(example),'talkBackground',IMAGE_SLOTS.map(slot=>slot.id)),{placement});
});

test('9種類の相談は既存18枠と保存済みの個別設計を使い、世界観を優先する',()=>{
 const project=createProject('ケーキ日和');
 project.production.world='ピンク基調';
 project.production.design={motifs:['いちごショート'],parts:{
  'menu-news-on':{motifs:['モンブラン'],composition:'栗色の縦長シルエット、文字なし'}
 }};
 const menuSet=IMAGE_SLOTS.filter(({id})=>id.startsWith('menu-')&&id!=='menuBackground');
 const result=imagePrompt(project,menuSet[0],{menuSet});
 assert.equal(result.consultation,true);
 for(const word of ['ケーキ日和','ピンク基調','モンブラン','栗色の縦長シルエット','機能名は画像の登録先','素材本来の自然な色','変更する枠だけ','どちらも前提にしない','彩度落としを前提にしない']){
  assert.ok(result.text.includes(word),word);
 }
 const output=parseDesignSheet(result.text.split('\n').at(-1),IMAGE_SLOTS.map(({id})=>id));
 assert.equal(Object.keys(output.parts).length,18);
 assert.deepEqual(Object.keys(output.parts),menuSet.map(({id})=>id));
 assert.equal(output.menuIconMode,'separate');
 assert.match(result.text,/技術的な方式の選択や確認をユーザーに求めず/);
 const on=imagePrompt(project,menuSet.find(({id})=>id==='menu-news-on'),{generate:true}).text;
 assert.match(on,/この枠で使うモチーフ：モンブラン/);
 assert.match(on,/ONを基準にOFFを派生する取り決めがある場合/);
 assert.doesNotMatch(on,/登録済みのOFF画像を添付/);
 for(const id of ['profilePersonal','passcodeOn']){
  const result=imagePrompt(project,IMAGE_SLOTS.find(slot=>slot.id===id));
  assert.match(result.text,/素材本来の自然な色/);
  assert.doesNotMatch(result.text,/機能名は原則|ONをカラー完成形/);
 }
});

test('全面風景型は風景全体と文字の読みやすさを優先する',()=>{
 const project=createProject('文房具店');
 const talk=IMAGE_SLOTS.find(slot=>slot.id==='talkBackground');
 assert.match(imagePrompt(project,talk).text,/全面風景型も候補/);
 const prompt=imagePrompt(project,talk,{part:{placement:'全面風景型'},generate:true}).text;
 assert.match(prompt,/共通表示範囲.*赤枠内は特に淡く.*吹き出し・既読・時刻.*線は最終画像から消してください/);
 assert.doesNotMatch(prompt,/赤枠より大きくしない/);
});
