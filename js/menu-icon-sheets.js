import {splitArtwork} from './sheet-artwork.js';
import {detectIcon} from './icon-autoplace.js';
import {exteriorMask} from './export-images.js';
import {commonBlock,cellDesign,typeTemplate,modeLabel} from './bulk-parts.js';
import {loadDecodedImage,loadImageFromCopy,makeWorkingPreview} from './image-preview.js';
import {IMAGE_SLOTS} from './store.js';

export function sheetSlots(state){
 return IMAGE_SLOTS.filter(({id})=>id.startsWith('menu-')&&id.endsWith('-'+state));
}

export function sheetInstructions(project){
 const mode=project.production.design?.menuIconMode;
 const guidance=mode==='silhouette'?modeLabel(project.production.design):mode==='inverted'
  ?modeLabel(project.production.design)+'OFFシートを1枚取り込み、登録後に一括加工でON画像を作ります。ONシートの生成は不要です。'
  :mode==='derived'
  ?modeLabel(project.production.design)+'ONシートを1枚取り込み、登録後に既存の一括派生でOFF画像を作ります。'
  :mode==='separate'
  ?'別画像方式です。ONシートとOFFシートをそれぞれ作り、対応する欄に取り込みます。'
  :'OFF／ON方式は設計に未設定です。別画像として作る場合は両方の欄を使い、色味落としで作る場合はONだけを取り込んで既存の一括派生を使います。';
 const states=['derived','silhouette'].includes(mode)?['on']:mode==='inverted'?['off']:['on','off'];
 return {guidance,prompts:Object.fromEntries(states.map(state=>[state,sheetPrompt(project,state)]))};
}

export function sheetPrompt(project,state){
 const {production}=project;
 const {design}=production;
 const cells=sheetSlots(state).map(({id,label},index)=>{
  const {stateNotes,...shared}=design?.parts[id.replace(/-on$/,'-off')]??{};
  const part=state==='on'?{...shared,...design?.parts[id]}:design?.parts[id]??{};
  return (Math.floor(index/3)+1)+'行'+(index%3+1)+'列 '+label.replace('メニューアイコン ','')+
   '\n'+cellDesign(part);
 });
 return [
  state==='on'?'メニューアイコンのONシートを1枚作成してください。':
   design?.menuIconMode==='inverted'
   ?'メニューアイコンのOFFシートを1枚作成してください。単色線画で描いてください。ON画像は制作室で白い線画と背景図形を組み合わせて作るため、ONシートの生成は不要です。'
   :'添付したONシートを基準に、OFFシートを1枚作成してください。セルの並び順・位置・大きさを合わせ、保存済み個別設計にあるOFFの状態に差し替えてください。',
  '正方形の画像を等分した3×3グリッドにしてください。下記のセル順を固定し、各モチーフをセル中央にセルの80%ほどの大きさで収め、セルをまたがないようにしてください。背景は白一色とし、文字・罫線は描かず、画風を統一してください。絵柄に含める白は輪郭や色で背景と区別してください。通知バッジに備えて右上に重要な部分を置かず、80×56pxでも判別できる太い主線と単純な形にしてください。',
  '機能名は割り当て先です。機能名とモチーフの関連づけやOFF／ONの作り方には、作品で合意した個別設計を反映してください。',
  commonBlock(project),modeLabel(design),typeTemplate(project,'icon'),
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
 try{
  const {image}=decoded,size=image.naturalWidth;
  if(size!==image.naturalHeight)throw new Error('正方形のシート画像を選んでください。');
  const images=await splitArtwork(image,sheetCells(size),size,size,sheetSlots(state));
  for(const [,item] of images)item.preview=await makeWorkingPreview(item.blob);
  return images;
 }finally{decoded.dispose();}
}
