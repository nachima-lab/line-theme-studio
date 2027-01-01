import {MENU_ICON_MODE_GUIDANCE} from './design-sheet.js';
import {backgroundGuide,talkPlacement} from './background-guide.js';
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
 icon:'メニューアイコンは128×150px（iOS 26以降は80×56px）の提出PNGの全面が表示され、LINE画面では円形に切り取られません。丸く見せたい場合は絵柄自体を丸く描き、四隅を透過にしてください。縦長の主役は画像の高さ、横長なら幅の85〜95%を目安とし、大きな透明余白を作らないでください。標準PNGの右上（x74〜107、y49〜82）には通知バッジが重なるため、顔や重要な印を置かないでください。OFFとONの画風・キャラクターの特徴は揃え、姿勢・構図・大きさは個別設計を優先してください。ONを10〜15%大きく見せる指定がある場合は寄りの構図にし、80×56pxでも判別できる太い主線と単純な形にしてください。',
 passcode:'外周につながった近白は透過され、残った絵柄は120×120px／116×116pxの中央に配置されます。白い絵柄が背景とつながらないよう輪郭を付け、OFF／ONの外形と大きさを揃えてください。',
 profile:'個人・グループとも正方形の原画にしてください。提出は240×240px／247×247pxです。モチーフ全体を中央の直径75%の円内に収め、四隅まで背景を作品の固定色から選んだ単色で塗ってください。紙の質感・グラデーション・柄は入れないでください。'
};

export function submissionAdvice(slot,part,guide=backgroundGuide(slot.id,part?.placement)){
 const finish='赤枠と青枠の線は最終画像から消してください。ガイド画像の白い背景に引っ張られず、背景は全面に描いてください。';
 if(slot.id==='menuBackground')return '添付したガイド画像と同じ横長キャンバス（1536×512）で描いてください。青枠は提出用1472×150の帯の目安です。柄は赤枠の中に完全に収め、赤枠の外には柄を描かないでください。ラベルが読めるよう柄は薄めにしてください。'+finish;
 if(slot.id==='talkBackground'){
  const tone='少し薄めの色で描き、既読表示や時刻が読みやすく、吹き出しの邪魔にならないようにしてください。';
  if(!guide)return '縦長1024×1536の全面に背景を描いてください。'+tone;
  return '添付した'+guide.name+'のガイド画像と同じ縦長キャンバス（1024×1536）で描いてください。青枠はいずれかの端末で画面に出る範囲の目安です。モチーフは赤枠の中に完全に収め、赤枠より大きくしないでください。'+finish+tone;
 }
 const estimate=CROP_ESTIMATES[slot.id];
 if(!estimate)return smallImageAdvice[templateForSlot(slot.id)];
 const [width,height]=estimate;
 const {files,common}=cropLayout(slot.id,width,height);
 const percent=value=>Math.round(value/height*100);
 const regions=files.map(({file,bounds})=>file.label+' '+file.width+'×'+file.height+'px（上から約'+percent(bounds.y)+'〜'+percent(bounds.y+bounds.height)+'%）');

 return '原画を'+width+'×'+height+'pxで作り、初期設定で加工する場合の目安です。生成寸法は固定ではなく、実際の範囲は登録画像と調整値で変わります。提出寸法と原画に残る範囲は'+regions.join('、')+'です。'+
  (files.length>1?'共通して残る範囲は上から約'+percent(common.y)+'〜'+percent(common.y+common.height)+'%です。':'')+
  '3種類すべてに残る範囲に顔や題材を置いてください。背景は非透過にし、上下端は少し切れても成立する構図にしてください。';
}

export function canUseReference(production,slotId,part){
 return Boolean(production.characterSheet&&slotId!=='characterSheet'
  &&(production.referencePurpose==='style'||part?.characterIds?.length!==0));
}

export function promptPart(slot,part){
 if(slot.id!=='talkBackground'||!part?.placement)return part;
 return {...part,placement:talkPlacement(part.placement)};
}

export function imagePrompt(project,slot,{part=project.production.design?.parts[slot.id],useReference=false,revise=false,generate=false,offReference=false,menuPair,menuSet,guide}={}){
 const {production:p}=project;
 part=promptPart(slot,part);
 if(slot.id==='characterSheet'&&p.referencePurpose==='style'){
  const details=Object.entries(templateValues(p)).filter(([,value])=>value.trim())
   .map(([label,value])=>label+'：'+value);
  const {motifs,notes}=p.design??{};
  if(motifs?.length)details.push('共通モチーフ：'+quoteMotifs(motifs));
  if(notes?.trim())details.push('補足・禁止事項：'+notes);
  return {reference:false,consultation:false,text:[
   '画風・質感を統一するための参照シートを1枚作成してください。',
   ['【共通設計】','作品：'+project.name,...details].join('\n'),
   '作品に合った題材を例に、描線・筆づかい、塗り方・陰影、色彩・配色、素材の質感、モチーフの描写方法が見比べられるようにし、作品全体の統一感を示してください。作例は保存済みの方針に合わせて選び、特定の題材や人物を必須にしないでください。',
   'このシートは画風・質感の基準です。本番画像では、個別設計で指定されたモチーフ・構図・配置を優先し、シートの題材や構図を無条件に複製しないでください。'
  ].join('\n\n')};
 }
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
 const auto=p.design?.menuIconMode==='silhouette'&&type==='icon';
 const targets=menuSet??menuPair;
 const menuTargets=auto?targets?.filter(item=>item.id.endsWith('-on')):targets;
 if(auto||type==='passcode'&&p.design?.passcodeSilhouette)texts.push('ONのみ彩色して制作します。OFFは制作室でONの輪郭を保った単色シルエットにするため、生成も個別設計も不要です。');
 const consultation=type!=='character'&&(revision||!configured&&!generate||Boolean(menuTargets));
 const target=slot.label+'（枠ID: '+slot.id+'）';
 texts.push(menuSet
  ?'メニューアイコン9種類のモチーフ・主な配色・シルエットを一覧にして、全体の統一感と見分けやすさを一緒に相談してください。保存済み設計も一覧に含め、重複は残す理由がある場合だけ残してください。題材の種類や配分は作品に合わせて提案してください。まだ画像やJSONを出力しないでください。'
  :menuPair&&auto?'ON画像のモチーフと配置だけを相談してください。':menuPair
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
 const commonMotifs=(p.design?.motifs??[]).filter(motif=>menuTargets||!part?.motifs?.includes(motif));
 if(commonMotifs.length)context.push((type==='character'?'参照に必要な場合のみ使う共通モチーフ：':'共通モチーフ：')+quoteMotifs(commonMotifs));
 if(type==='character')context.push('顔・全身・衣装を識別できる大きさで配置してください。固定色を優先し、装飾や文字よりキャラクターを大きく見せてください。フラット塗りの指定がある場合は、影・ぼかし・グラデーションを避けてください。');
 if(p.design?.notes?.trim())context.push('補足・禁止事項：'+p.design.notes);
 texts.push('【共通設計】\n作品：'+project.name+(context.length?'\n'+context.join('\n'):'')+(common?'\n'+common:''));
 texts.push('【型テンプレート：'+typeLabel+'】'+(typed?'\n'+typed:''));
 if(type!=='character'){
  texts.push('【作品全体の方針とこの画像の指定】\n世界観・画風を揃え、個別設計に指定された題材・具体的な色・構図を優先してください。共通配色は全体の方針です。明示された禁止事項や必須の固定色指定は守ってください。食べ物や小物は素材本来の自然な色を尊重し、共通の主役や配色をすべての枠へ一律に当てはめず、不要な背景色や装飾は追加しないでください。');
 }
 if(type==='icon'&&consultation){
  texts.push('機能名は画像の登録先です。機能を連想させる題材にするか、作品の世界観・統一感・視認性を優先して自由に選ぶかは、作品ごとに相談して決めてください。どちらも前提にしないでください。他のアイコンと主な色やシルエットが似すぎないようにしてください。');
  if(!auto)texts.push('OFF／ONは別々に制作するか、一方から派生するかを作品ごとに相談して決め、彩度落としを前提にしないでください。派生する場合は基準画像と変える点を決め、外形・大きさ・中心位置・余白を揃えてください。別制作では個別設計を優先し、共通点と変更点を決めてください。実画像の参照は登録済みの場合だけにしてください。');
 }
 if(menuTargets){
  for(const {id,label} of menuTargets){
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
    if(generate&&key==='placement'&&slot.id==='talkBackground'&&backgroundGuide(slot.id,part.placement)&&/[%％]/.test(part.placement))return [];
    const value=key==='motifs'?quoteMotifs(part.motifs):part[key];
    return value?.trim()?[label+'：'+value]:[];
   });
   if(details.length)texts.push('【個別設計：'+slot.label+'】\n'+details.join('\n'));
  }
 }
 if(!consultation){
  const advice=submissionAdvice(slot,part,guide);
  if(type==='icon'&&project.iconMode!=='box')texts.push('この作品の提出PNGは制作室の従来方式で加工します。加工用の正方形の原画を使い、重要な絵柄を中央の円内に収めてください。');
  if(type==='icon')texts.push('背景は透過にし、背景色や市松模様を画像に描き込まないでください。');
  if(type==='icon'&&slot.id.endsWith('-on')){
   const off=p.design?.parts[slot.id.replace(/-on$/,'-off')];
   const fixed=[off?.composition,off?.placement].filter(Boolean).join('／');
   texts.push(offReference
    ?'【登録済みOFFから別画像を作る】\nOFFを画風と造形の参考にし、ONの姿勢・構図・大きさは個別設計を優先してください。'
     +(fixed?' OFFの構図・配置の参照：'+fixed:'')
    :'【ON画像の制作】\nONの個別設計に従って作ります。ONを基準にOFFを派生する取り決めがある場合は、外形・大きさ・中心位置・余白を揃えてください。別制作の場合は、それぞれの個別設計を優先してください。ひな型にOFF画像の参照指定が残っていても、OFF画像が添付されていなければ添付を求めないでください。');

  }
  if(type==='icon'&&slot.id.endsWith('-off')&&project.images[slot.id.replace(/-off$/,'-on')]?.blob){
   texts.push('【ONと揃えてOFFを作る】\nOFFの個別設計に従い、登録済みONと画風・キャラクターの特徴を揃えてください。派生方法が個別設計で指定されている場合は、その取り決めに従ってください。');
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
    '配置が決まるまでは個別設計JSONを確定しないでください。placement に左下・中央下・右下・模様全面などの配置名を記録してください。配置確定後は再確認を繰り返さず、通常のJSON出力手順に進んでください。'
   ].join('\n'));
  }
  const examples={composition:'構図',characterIds:all.slice(0,1).map(character=>character.id),motifs:['モチーフ'],
   placement:'配置',expression:'表情',stateNotes:'OFF／ONの違い'};
  if(menuSet)texts.push(MENU_ICON_MODE_GUIDANCE);
  const format=JSON.stringify({sheetVersion:1,...(menuSet?{menuIconMode:p.design?.menuIconMode??'separate'}:{}),parts:Object.fromEntries((menuTargets??[slot]).map(({id})=>[id,examples]))});
  texts.push('相談がまとまり、私が了承したら、次の形式のJSONだけを出力してください。枠IDは変更せず、未決定の項目は省略できます。'
   +(menuSet?' 変更する枠だけ出力し、その枠の保存済み項目は変更しないものも含めて出力してください。回答全体を64 KiB以内に収め、確定した題材は motifs、具体的な配色・シルエットは composition、状態の差は stateNotes に記録してください。準備タブの企画取り込みに貼り付け、差分を確認して保存します。'
    :menuPair&&auto?' ONの枠だけに記録してください。':menuPair?' OFF／ON両方の枠に、確定した共通点・個別のデザイン・切り替え時の違いを記録してください。':revision?' 変更が決まった項目だけを出力してください。':'')
   +' characterIds には既存のIDだけを使い、登場させない場合は空配列にしてください。'
   +(revision?'':' 共通設計に合わせる場合は characterIds を省略してください。')
   +(all.length?' 使用できるID：'+all.map(character=>character.id+'（'+character.name+'）').join('、'):'')
   +'\n'+format);
 }
 return {text:texts.join('\n\n'),reference,consultation};
}
