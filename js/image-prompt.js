import {talkDisplayLayout,talkSafeAreaText,IOS_PORTRAIT_WIDTH} from './talk-display.js';
import {CROP_ESTIMATES,cropLayout} from './export-spec.js';
import {TEMPLATES,templateText,templateValues} from './production-data.js';

export function templateForSlot(id){
 if(id==='characterSheet')return 'character';
 if(id==='mainImage')return 'main';
 if(id==='talkBackground')return 'talk';
 if(id==='menuBackground')return 'menu';
 if(id.startsWith('menu-'))return 'icon';
 if(id.startsWith('passcode'))return 'passcode';
 if(id.startsWith('profile'))return 'profile';
 throw new Error('画像枠の種類が見つかりません。');
}

const quoteMotifs=values=>values?.join('、');
export const PART_LABELS={
 composition:'構図',placement:'配置',expression:'表情',stateNotes:'OFF／ONの違い・指定',
 motifs:'この枠で使うモチーフ',characterIds:'この枠に登場するキャラクター'
};

export function hasPartDesign(part){
 return Object.entries(part??{}).some(([key,value])=>
  key==='characterIds'||(Array.isArray(value)?value.length>0:Boolean(value?.trim())));
}

const smallImageAdvice={
 icon:'正方形の原画を使い、最小の直径52pxの円でも判別できる太い主線と単純な形にしてください。顔などは円の内側に収め、右上のバッジに重要な印が重ならないようにしてください。OFF／ONで外形・中心・余白を揃えてください。',
 passcode:'外周につながった近白は透過され、残った絵柄は120×120px／116×116pxの中央に配置されます。白い絵柄が背景とつながらないよう輪郭を付け、OFF／ONの外形と大きさを揃えてください。',
 profile:'個人・グループとも正方形の原画にしてください。提出は240×240px／247×247pxです。円形でも顔や特徴が残るよう中央に寄せ、正方形で表示されたときのために四隅まで背景を描いてください。'
};

function submissionAdvice(slot){
 const estimate=CROP_ESTIMATES[slot.id];
 if(!estimate)return smallImageAdvice[templateForSlot(slot.id)];
 const [width,height]=estimate;
 const {files,common}=cropLayout(slot.id,width,height);
 const percent=value=>Math.round(value/height*100);
 const regions=files.map(({file,bounds})=>file.label+' '+file.width+'×'+file.height+'px（上から約'+percent(bounds.y)+'〜'+percent(bounds.y+bounds.height)+'%）');
 const guidance={
  menuBackground:'散らし型の標準例は、残る帯に作品のモチーフを小さく横に散らす構図です。中央に大きな主役を置く個別設計も中央主役型として扱います。「画面中央」は提出帯の中央を指します。必要に応じて主役を小さくし、主役の全体と重要な装飾を、余白込みで提出帯の内側に収めてください。帯の上下は切れてよい背景にし、左右端は繰り返しても自然につながるようにしてください。',
  talkBackground:slot.id==='talkBackground'?
   '提出PNGの範囲とLINE画面の表示範囲は異なります。従来iOSの縦向きでは横の中央約'+Math.round(IOS_PORTRAIT_WIDTH/files[0].file.width*100)+'%が目安です。Androidでは下側が入力欄と重なります。'+
   talkSafeAreaText(talkDisplayLayout(width,height).visible,width,height)+'重要な顔や絵柄はその内側に余白を取って置き、外側は切れてもよい背景にしてください。':'',
  mainImage:'3種類すべてに残る範囲に顔や題材を置いてください。背景は非透過にし、上下端は少し切れても成立する構図にしてください。'
 };
 return '原画を'+width+'×'+height+'pxで作り、初期設定で加工する場合の目安です。生成寸法は固定ではなく、実際の範囲は登録画像と調整値で変わります。提出寸法と原画に残る範囲は'+regions.join('、')+'です。'+
  (files.length>1?'共通して残る範囲は上から約'+percent(common.y)+'〜'+percent(common.y+common.height)+'%です。':'')+
  guidance[slot.id];
}

export function canUseReference(production,slotId,part){
 return Boolean(production.characterSheet&&slotId!=='characterSheet'
  &&(production.referencePurpose==='style'||part?.characterIds?.length!==0));
}

export function imagePrompt(project,slot,{part=project.production.design?.parts[slot.id],useReference=false,revise=false,generate=false,offReference=false,menuPair}={}){
 const {production:p}=project;
 const type=templateForSlot(slot.id);
 const template=key=>TEMPLATES.find(([id])=>id===key);
 const [,typeLabel,initial]=template(type);
 const texts=[];
 const shown=new Set();
 // テンプレート内で先に展開した差し込み値は、定型の共通欄にも再掲しない。
 function expand(key,defaultText){
  const source=p.templates[key]??defaultText;
  const shared=templateValues(p);
  const replacements=new Set();
  const result=templateText({...p,templates:{...p.templates,[key]:source.replace(
   /\{(固定色|画風メモ|世界観メモ)\}/g,(token,label)=>{
    if(shown.has(label)||replacements.has(label))return '';
    if(shared[label]?.trim())replacements.add(label);
    return token;
   }
  )}},key,defaultText);
  replacements.forEach(label=>shown.add(label));
  return result.trim();
 }
 const common=expand('common',template('common')[2]);
 const typed=expand(type,initial);
 const configured=hasPartDesign(part);
 const revision=type!=='character'&&revise&&configured;
 const consultation=type!=='character'&&(revision||!configured&&!generate||Boolean(menuPair));
 const target=slot.label+'（枠ID: '+slot.id+'）';
 texts.push(menuPair
  ?'このメニューアイコンのOFF／ONをセットで相談してください。世界観に合わせて、共通モチーフ・大きさ・向き・配置、各状態のデザインと小さく表示したときの違いを提案してください。色、状態、装飾の変化は一例です。まだ画像やJSONを出力せず、私と相談して決めてください。'
  :revision
  ?target+'の保存済み個別設計をもとに、変更したい項目だけを相談したいです。ほかの項目は維持し、まだ画像は生成しないでください。'
  :consultation
   ?target+'の個別設計を相談したいです。まだ画像は生成せず、構図・配置などの案を提案してください。'
   :slot.label+'の原画を作成してください。');
 const context=Object.entries(templateValues(p)).filter(([label,value])=>value.trim()&&!shown.has(label))
  .map(([label,value])=>label+'：'+value);
 const reference=useReference&&canUseReference(p,slot.id,part);
 const styleReference=reference&&p.referencePurpose==='style';
 const all=p.design?.characters??[];
 const characters=part?.characterIds===undefined?all:all.filter(character=>part.characterIds.includes(character.id));
 if(styleReference)context.push('登録済みの参照シートを添付します。筆づかい・線・陰影・質感・配色・器の描き方など、画風と質感だけを参考にしてください。題材・小物・配置・構図は個別設計を優先し、参照画像から無条件に複製しないでください。');
 else if(reference)context.push('登録済みのキャラ表を添付します。造形の参照にしてください。');
 if(characters.length)context.push('キャラクター：'+characters.map(character=>
  reference&&!styleReference?character.name:character.name+'（'+character.description+'）').join('、'));
 const commonMotifs=p.design?.motifs??[];
 if(commonMotifs.length)context.push((type==='character'?'参照に必要な場合のみ使う共通モチーフ：':'共通モチーフ：')+quoteMotifs(commonMotifs));
 if(type==='character')context.push('顔・全身・衣装を識別できる大きさで配置してください。固定色を優先し、装飾や文字よりキャラクターを大きく見せてください。フラット塗りの指定がある場合は、影・ぼかし・グラデーションを避けてください。');
 if(p.design?.notes?.trim())context.push('補足・禁止事項：'+p.design.notes);
 texts.push('【共通設計】\n作品：'+project.name+(context.length?'\n'+context.join('\n'):'')+(common?'\n'+common:''));
 texts.push('【型テンプレート：'+typeLabel+'】'+(typed?'\n'+typed:''));
 if(menuPair){
  for(const {id,label} of menuPair){
   const saved=p.design?.parts[id];
   texts.push('【保存済み個別設計：'+label+'】\n'+(saved?JSON.stringify(saved):'未設定'));
  }
 }else if(type!=='character'){
  if(!configured)texts.push('個別設計は未設定です。');
  else{
   const details=Object.entries(PART_LABELS).flatMap(([key,label])=>{
    if(key==='characterIds'){
     if(part.characterIds?.length===0)return ['この枠にキャラクターは登場させない。'];
     if(revision&&part.characterIds){
      return [label+'：'+characters.map(character=>character.name+'（'+character.id+'）').join('、')];
     }
     return [];
    }
    const value=key==='motifs'
     ?quoteMotifs(revision?part.motifs:part.motifs?.filter(motif=>!commonMotifs.includes(motif)))
     :part[key];
    return value?.trim()?[label+'：'+value]:[];
   });
   if(details.length)texts.push('【個別設計：'+slot.label+'】\n'+details.join('\n'));
  }
 }
 if(!consultation){
  const advice=submissionAdvice(slot);
  if(type==='icon')texts.push('背景は透過にし、背景色や市松模様を画像に描き込まないでください。');
  if(type==='icon'&&slot.id.endsWith('-on')){
   const off=p.design?.parts[slot.id.replace(/-on$/,'-off')];
   const fixed=[off?.composition,off?.placement].filter(Boolean).join('／');
   texts.push('【OFFからONへ】\nOFFと共通する形状・大きさ・向き・配置・画風を維持し、ONの個別設計で指定された色・状態・装飾の差だけを変更してください。'
    +(fixed?' OFFの構図・配置の参照：'+fixed:''));
  }
  if(offReference)texts.push('登録済みのOFF画像を添付します。同じ機能のON版として、形と識別性を保ってください。');
  if(advice)texts.push('【提出用に残す構図】\n'+advice+
   '\n配置・大きさ・余白について、個別設計やテンプレートと提出条件が矛盾する場合は、提出用に残る構図を優先してください。作品の画風、固定色、キャラクターの造形、モチーフなどの共通設計は維持してください。');
 }
 if(consultation){
  if(slot.id==='talkBackground'){
   texts.push([
    '【トーク背景のワンポイント配置】',
    'モチーフが未定なら先にモチーフを相談してください。作品の世界観・背景色・モチーフ・会話の読みやすさを踏まえ、左下・中央下・右下などの配置候補と第一候補の理由を提案し、私の希望を確認してください。私がすでに配置を指定している場合や、保存済みの配置を変更しない相談では、配置を聞き直さないでください。',
    '原画1024×1536pxを基準に、左上を起点としたモチーフの中心座標の目安は、左下 X40%・Y88%、中央下 X50%・Y88%、右下 X60%・Y88%、右下の吹き出し回避候補 X60%・Y80%です。サイズ目安は原画の最大幅16%・最大高さ10%です。いずれも固定条件ではなく、作品に合う自由な配置も提案できます。',
    'これらは原画内のモチーフ座標です。提出PNGの切り出し枠の座標とは区別してください。',
    '配置が決まるまでは個別設計JSONを確定しないでください。新しく決まった配置は既存の placement 項目に、配置名・原画内の中心X/Y・サイズ目安を自由文で記録してください。配置確定後は再確認を繰り返さず、残りの個別設計の相談と通常のJSON出力手順に進んでください。'
   ].join('\n'));
  }
  const examples={composition:'構図',characterIds:all.slice(0,1).map(character=>character.id),motifs:['モチーフ'],
   placement:'配置',expression:'表情',stateNotes:'OFF／ONの違い'};
  const format=JSON.stringify({sheetVersion:1,parts:Object.fromEntries((menuPair??[slot]).map(({id})=>[id,examples]))});
  texts.push('相談がまとまり、私が了承したら、次の形式のJSONだけを出力してください。枠IDは変更せず、未決定の項目は省略できます。'
   +(menuPair?' OFF／ON両方の枠に、確定した共通点・個別のデザイン・切り替え時の違いを記録してください。':revision?' 変更が決まった項目だけを出力してください。':'')
   +' characterIds には既存のIDだけを使い、登場させない場合は空配列にしてください。'
   +(revision?'':' 共通設計に合わせる場合は characterIds を省略してください。')
   +(all.length?' 使用できるID：'+all.map(character=>character.id+'（'+character.name+'）').join('、'):'')
   +'\n'+format);
 }
 return {text:texts.join('\n\n'),reference,consultation};
}
