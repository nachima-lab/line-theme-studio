import {detectIcon} from './icon-autoplace.js';
import {exteriorMask} from './export-images.js';
import {PART_LABELS} from './image-prompt.js';
import {loadDecodedImage,loadImageFromCopy,makeWorkingPreview} from './image-preview.js';
import {templateValues,templateText} from './production-data.js';
import {IMAGE_SLOTS} from './store.js';

export function sheetSlots(state){
 return IMAGE_SLOTS.filter(({id})=>id.startsWith('menu-')&&id.endsWith('-'+state));
}

export function sheetInstructions(project){
 const mode=project.production.design?.menuIconMode;
 const guidance=mode==='derived'
  ?'色味落とし方式です。ONシートを1枚取り込み、登録後に既存の一括派生でOFF画像を作ります。'
  :mode==='separate'
  ?'別画像方式です。ONシートとOFFシートをそれぞれ作り、対応する欄に取り込みます。'
  :'OFF／ON方式は設計に未設定です。別画像として作る場合は両方の欄を使い、色味落としで作る場合はONだけを取り込んで既存の一括派生を使います。';
 const states=mode==='derived'?['on']:['on','off'];
 return {guidance,prompts:Object.fromEntries(states.map(state=>[state,sheetPrompt(project,state)]))};
}

export function sheetPrompt(project,state){
 const {production}=project;
 const {design}=production;
 const common=Object.entries(templateValues(production)).filter(([,value])=>value)
  .map(([label,value])=>label+'：'+value);
 if(design?.motifs?.length)common.push('共通モチーフ：'+design.motifs.join('、'));
 if(design?.notes)common.push('補足・禁止事項：'+design.notes);
 const template=templateText(production,'common','');
 if(template)common.push(template);
 const cells=sheetSlots(state).map(({id,label},index)=>{
  const {stateNotes,...shared}=design?.parts[id.replace(/-on$/,'-off')]??{};
  const part=state==='on'?{...shared,...design?.parts[id]}:design?.parts[id]??{};
  const fields=Object.entries(PART_LABELS).flatMap(([key,title])=>{
   const value=part[key];
   if(key==='characterIds')return value===undefined?[]:[title+'：'+
    (value.map(id=>design?.characters?.find(character=>character.id===id))
     .filter(Boolean).map(character=>character.name+'（'+character.description+'）').join('、')||'登場なし')];
   return value?.length?[title+'：'+(Array.isArray(value)?value.join('、'):value)]:[];
  });
  return (Math.floor(index/3)+1)+'行'+(index%3+1)+'列 '+label.replace('メニューアイコン ','')+
   '\n'+(fields.join('\n')||'個別設計は未設定です。題材や状態を確定せず、必要なら確認してください。');
 });
 return [
  state==='on'?'メニューアイコンのONシートを1枚作成してください。':
   '添付したONシートを基準に、OFFシートを1枚作成してください。セルの並び順・位置・大きさを合わせ、保存済み個別設計にあるOFFの状態に差し替えてください。',
  '正方形の画像を等分した3×3グリッドにしてください。下記のセル順を固定し、各モチーフをセル中央にセルの80%ほどの大きさで収め、セルをまたがないようにしてください。背景は白一色とし、文字・罫線は描かず、画風を統一してください。絵柄に含める白は輪郭や色で背景と区別してください。通知バッジに備えて右上に重要な部分を置かず、80×56pxでも判別できる太い主線と単純な形にしてください。',
  '機能名は割り当て先です。機能名とモチーフの関連づけやOFF／ONの作り方には、作品で合意した個別設計を反映してください。',
  ['作品：'+project.name,...common].join('\n'),
  cells.join('\n\n')
 ].join('\n\n');
}

export function sheetCells(size){
 if(!Number.isInteger(size)||size<3)throw new Error('3×3に分割できる正方形の画像を選んでください。');
 const edges=Array.from({length:4},(_,index)=>Math.round(index*size/3));
 return Array.from({length:9},(_,index)=>{
  const col=index%3,row=Math.floor(index/3);
  return {x:edges[col],y:edges[row],width:edges[col+1]-edges[col],height:edges[row+1]-edges[row]};
 });
}

export function clearSheetBackground(pixels){
 const mask=exteriorMask(pixels,245);
 let visible=false;
 for(let i=0;i<mask.length;i++){
  if(mask[i])pixels.data[i*4+3]=0;
  else visible ||= Boolean(pixels.data[i*4+3]);
 }
 return visible;
}

export function centerSheetArtwork(pixels){
 const {data,width,height}=pixels;
 const {x0,x1,y0,y1,reason}=detectIcon(pixels);
 if(reason)return;
 // 半透明の縁も本体と一緒に、補間せずに整数座標へ移す。
 const dx=Math.floor((width-(x1-x0))/2)-x0;
 const dy=Math.floor((height-(y1-y0))/2)-y0;
 if(!dx&&!dy)return;
 const left=Math.max(0,-dx),right=Math.min(width,width-dx);
 const top=Math.max(0,-dy),bottom=Math.min(height,height-dy);
 const centered=new Uint8ClampedArray(data.length);
 for(let y=top;y<bottom;y++){
  const sourceStart=(y*width+left)*4;
  const targetStart=((y+dy)*width+left+dx)*4;
  centered.set(data.subarray(sourceStart,sourceStart+(right-left)*4),targetStart);
 }
 data.set(centered);
}

export async function splitIconSheet(blob,state){
 let decoded;
 try{decoded=await loadDecodedImage(blob);}
 catch{decoded=await loadImageFromCopy(blob);}
 const canvas=document.createElement('canvas');
 try{
  const {image}=decoded;
  if(image.naturalWidth!==image.naturalHeight)throw new Error('正方形のシート画像を選んでください。');
  const cells=sheetCells(image.naturalWidth),slots=sheetSlots(state);
  const images=[];
  for(const [index,{x,y,width,height}] of cells.entries()){
   const {id,label}=slots[index];
   canvas.width=canvas.height=Math.max(width,height);
   const ctx=canvas.getContext('2d',{willReadFrequently:true});
   ctx.drawImage(image,x,y,width,height,0,0,width,height);
   const pixels=ctx.getImageData(0,0,canvas.width,canvas.height);
   if(!clearSheetBackground(pixels))throw new Error(label+'のセルに絵柄が見つかりません。');
   centerSheetArtwork(pixels);
   ctx.putImageData(pixels,0,0);
   const png=await new Promise((resolve,reject)=>canvas.toBlob(
    result=>result?resolve(result):reject(new Error('セルをPNGに変換できませんでした。')),'image/png'));
   images.push([id,{name:id+'.png',blob:png,preview:await makeWorkingPreview(png)}]);
  }
  return images;
 }finally{
  canvas.width=canvas.height=1;
  decoded.dispose();
 }
}
