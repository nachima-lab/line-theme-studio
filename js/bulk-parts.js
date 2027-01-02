import {individual} from './passcode.js';
import {activeSlots,ALL_SLOTS} from './store.js';
import {parseDesignSheet,validateDesign} from './design-sheet.js';
import {PART_LABELS,promptPart,submissionAdvice,templateForSlot} from './image-prompt.js';
import {TEMPLATES,templateValues} from './production-data.js';

const ids=ALL_SLOTS.map(slot=>slot.id);
const groups=[
 ['メニューアイコン',id=>id.startsWith('menu-')],
 ['パスコード・プロフィール',id=>/^(passcode|profile)/.test(id)],
 ...ALL_SLOTS.filter(slot=>['mainImage','talkBackground','menuBackground'].includes(slot.id))
  .map(slot=>[slot.label,id=>id===slot.id])
];

export function modeLabel(design){
 if(design?.menuIconMode==='separate')return '別画像方式（ON・OFFをそれぞれ作成）';
 if(design?.menuIconMode==='silhouette')return 'シルエット方式。彩色したONだけを作成し、OFFは制作室で外形を保ち'+(design.silhouetteIcon?.color??'#B6A99A')+'の単色にします。';
 if(design?.menuIconMode==='inverted')return '反転方式（共通原画からOFF・ONを加工）';
 if(design?.menuIconMode!=='derived')return '方式未設定（ON・OFFの両方を集計）';
 const tone=design.offTonePercent;
 return '色味落とし方式（'+(tone===undefined?'標準設定':'ONの色を'+tone+'%残す')+'）。OFFシートは不要です。';
}

function filled(part){
 return Object.values(part??{}).some(value=>Array.isArray(value)
  ?value.some(item=>item.trim()):Boolean(value?.trim()));
}

export function partGroups(project){
 const design=project?.production.design;
 const targets=activeSlots(project).filter(({id})=>!design?.passcodeSilhouette||!id.startsWith('passcodeOff')).filter(({id})=>['derived','silhouette'].includes(design?.menuIconMode)?!id.endsWith('-off'):design?.menuIconMode==='inverted'?!id.endsWith('-on'):true);
 return groups.map(([label,match])=>{
  const slots=targets.filter(({id})=>match(id));
  return {label,slots,missing:slots.filter(({id})=>!filled(design?.parts?.[id]))};
 });
}

export function missingFor(project,target){
 return partGroups(project).flatMap(group=>group.missing).filter(({id})=>{
  if(target==='passcodeOff'||target==='passcodeOn')return id.startsWith(target);
  if(target==='details')return individual(project)?id.startsWith('profile'):/^(passcode|profile)/.test(id);
  if(target==='on'||target==='off')return id.endsWith('-'+target);
  return target===id;
 });
}

export function mergeParts(project,updates){
 const {production}=project;
 const parts={...production.design?.parts};
 for(const [id,patch] of Object.entries(updates)){
  parts[id]={...parts[id],...patch};
 }
 const design=validateDesign({...production.design,parts},ids);
 return {...project,production:{...production,design}};
}

export function readParts(raw,project){
 const sheet=parseDesignSheet(raw,ids);
 if(Object.keys(sheet).some(key=>key!=='parts')||!Object.keys(sheet.parts??{}).length){
  throw new Error('sheetVersion と、1枠以上の parts を含む個別設計JSONを貼り付けてください。');
 }
 for(const [id,part] of Object.entries(sheet.parts)){
  if(!filled(part))throw new Error(id+' の個別設計が空です。');
 }
 mergeParts(project,sheet.parts);
 return sheet.parts;
}

export function commonBlock(project){
 const p=project.production,d=p.design;
 const values=templateValues(p);
 const lines=['【共通設計】','作品名：'+project.name];
 for(const [label,value] of Object.entries(values))lines.push(label+'：'+(value.trim()||'未設定'));
 lines.push('共通モチーフ：'+(d?.motifs?.join('、')||'未設定'),
  'キャラクター：'+(d?.characters?.map(c=>c.id+'＝'+c.name+'（'+c.description+'）').join('、')||'なし'),
  '補足・禁止事項：'+(d?.notes||'なし'));
 if(p.templates.common)lines.push(typeTemplate(project,'common'));
 return lines.join('\n');
}

export function typeTemplate(project,type){
 const initial=TEMPLATES.find(([key])=>key===type)[2];
 return (project.production.templates[type]??initial).replace(/\{(固定色|画風メモ|世界観メモ)\}/g,'共通設計の$1');
}

export function cellDesign(part){
 return Object.entries(PART_LABELS).flatMap(([key,label])=>{
  const value=part?.[key];
  if(key==='characterIds'&&value?.length===0)return ['キャラクターは登場させない'];
  const text=Array.isArray(value)?value.join('、'):value;
  return text?.trim()?[label+'：'+text]:[];
 }).join('\n')||'個別設計は未設定です。';
}

export function partProposal(project,{allModes=false}={}){
 const design=project.production.design;
 const lines=[
  '全画像の個別設計を相談します。まず一覧で案を提案し、画像生成や最終JSONの出力はまだ行わないでください。',
  '作品全体のバランスと統一感、小さな画面での視認性を確認し、題材・配色・シルエットの重複を避けてください。機能名は登録先です。機能に関連づけるかは合意した方針を優先し、未決定なら相談してください。',
  '設定済みの枠は維持し、変更が必要なら理由を示して了承を得てください。パスコードはメニューの方式から独立した'+(individual(project)?'各桁2枚（計8枚）':'2枚')+'です。OFFからONへの表情・動き・装飾などの状態変化を提案し、各枠のstateNotesに記録してください。',
  'メニューは3×3の白背景で各セル中央の約80%に配置。別画像方式はONとOFFの対応を揃えます。2×2のパスコードは純白背景、プロフィールは作品の固定色から選んだ単色背景で、直径65%の中央の円に収め、四隅と上端15%は背景だけにします。',
  'トーク背景の提出はiOS 1482×1334px、Android 1300×1300px。トーク背景は左下・中央下・右下・模様全面などを必ず相談しplacementに記録してください。小物は横28〜72%・縦58〜95%の下方に幅16%・高さ10%以内が目安。メニュー背景の柄は左43%以内。ガイドは生成時の条件です。'
 ];
 if(design?.passcodeSilhouette)lines[2]='設定済みの枠は維持し、変更は理由を示して了承を得てください。パスコードはONのみ設計。OFFは同じ輪郭で'+design.passcodeSilhouette.color+'の単色に自動変換します。';
 const seen=new Set();
 for(const group of partGroups(allModes&&!design?.passcodeSilhouette&&design?.menuIconMode!=='silhouette'?{production:{design:{passcodeMode:design?.passcodeMode}}}:project)){
  for(const slot of group.slots){
   const type=templateForSlot(slot.id),part=promptPart(slot,design?.parts?.[slot.id]);
   if(!seen.has(type)){
    seen.add(type);
    const guide=allModes&&slot.id==='talkBackground'?{name:'相談で決めた配置'}:undefined;
    lines.push('【'+group.label+'／'+TEMPLATES.find(([key])=>key===type)[1]+'の用途・提出条件】',typeTemplate(project,type),submissionAdvice(slot,part,guide));
   }
   lines.push(slot.id+'　'+slot.label+'　'+(filled(part)?'設定済み '+JSON.stringify(part):'未設定'));
  }
 }
 return lines.join('\n');
}

export function bulkPrompt(project){
 const lines=[commonBlock(project),'メニューアイコンのOFF／ON方式：'+modeLabel(project.production.design),partProposal(project)];
 lines.push('私の了承後、追加・変更する枠だけを64 KiB以内のJSONで返してください。共通設計は含めず、上記の枠IDを使用してください。各枠の項目は省略可能です。characterIdsは上記の既存IDの配列で、登場なしは空配列、共通に合わせる場合は省略。motifsは文字列の配列、ほかは文字列です。',
  JSON.stringify({sheetVersion:1,parts:{mainImage:{composition:'構図・配色',motifs:['題材'],placement:'配置・余白',expression:'表情',characterIds:[],stateNotes:'状態の違い'}}}));
 return lines.join('\n');
}

export function copyWithDesignCheck(project,target,copy,back){
 const missing=missingFor(project,target);
 if(!missing.length)return copy();
 const dialog=document.getElementById('missing-design');
 dialog.querySelector('p').textContent='個別設計が未設定の画像　'+missing.map(slot=>slot.label).join('、');
 dialog.querySelector('[data-back]').onclick=()=>{
  dialog.close();
  back?.();
 };
 dialog.querySelector('[data-copy]').onclick=()=>{
  dialog.close();
  copy();
 };
 dialog.showModal();
}

export function showPartProgress(project){
 const groups=partGroups(project);
 const missing=groups.flatMap(group=>group.missing);
 const total=groups.flatMap(group=>group.slots).length;
 const get=id=>document.getElementById('bulk-'+id);
 get('mode').textContent='メニューアイコン　'+modeLabel(project?.production.design);
 get('total').textContent='設定済み '+(total-missing.length)+'／'+total+'枠';
 get('progress').replaceChildren(...groups.map(({label,slots,missing})=>{
  const row=document.createElement('li');
  row.textContent=label+'　'+(slots.length-missing.length)+'／'+slots.length;
  return row;
 }));
 get('missing').hidden=!missing.length;
 get('names').textContent=missing.map(slot=>slot.label).join('、');
}
