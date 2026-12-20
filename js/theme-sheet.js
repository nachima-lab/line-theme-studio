import {IMAGE_SLOTS,createProject} from './store.js';
import {parseDesignSheet,designDiff,applyDesignDiff} from './design-sheet.js';
import {imagePrompt} from './image-prompt.js';
import {sheetInstructions,sheetSlots,splitIconSheet} from './menu-icon-sheets.js';
import {exteriorMask} from './export-images.js';
import {loadDecodedImage,loadImageFromCopy,makeWorkingPreview} from './image-preview.js';
import {deriveStateImage} from './production-images.js';
import {offToneSliderValues} from './off-tone.js';

export const DETAIL_SLOTS=['mainImage','passcodeOff','passcodeOn','profilePersonal','profileGroup'];
export const THEME_GROUPS=[
 {label:'メニューアイコン9組',inputs:[['on','ONシート'],['off','OFFシート']]},
 {label:'メイン・パスコード・プロフィール',inputs:[['details','3列×2行シート']]},
 {label:'トーク背景',inputs:[['talkBackground','縦長の原画']]},
 {label:'メニュー背景',inputs:[['menuBackground','横長の原画']]}
];
const slots=new Map(IMAGE_SLOTS.map(slot=>[slot.id,slot]));

export function themeProject(draft,existing){
 const project=existing??{...createProject('新しい着せかえ'),id:draft.id};
 if(!draft.raw)return project;
 const sheet=parseDesignSheet(draft.raw,[...slots.keys()]);
 if(!existing&&!sheet.workName)throw new Error('新規作品の設計JSONには workName（作品名）が必要です。');
 const rows=designDiff(project,sheet,IMAGE_SLOTS);
 return applyDesignDiff(project,rows,new Set(rows.map(row=>row.key)),draft.raw,[...slots.keys()]);
}

export function themePrompts(project){
 const text=id=>imagePrompt(project,slots.get(id),{generate:true}).text;
 return {
  ...sheetInstructions(project).prompts,
  details:[
   '次の3列×2行の等分シートを1枚作ってください。各セルは正方形です。罫線やラベルは描かず、絵柄がセルをまたがないようにしてください。以下の各原画の指示は指定セル内に適用し、完成画像は1枚のシートにまとめてください。',
   '左上は縦長2:3のメイン画像をセル中央に配置し、画像の外側だけ白い余白にしてください。中央上はパスコードOFF、右上はパスコードON、左下はプロフィール個人、中央下はプロフィールグループです。右下は白一色の空欄にしてください。',
   ...DETAIL_SLOTS.map((id,index)=>'【'+(Math.floor(index/3)+1)+'行'+(index%3+1)+'列】\n'+text(id))
  ].join('\n\n'),
  talkBackground:text('talkBackground'),
  menuBackground:'横長3:1を目安に原画を作成してください。提出用1472×150の帯は制作室で切り出します。\n\n'+text('menuBackground')
 };
}

export function detailCells(width,height){
 if(!Number.isInteger(width)||!Number.isInteger(height)||width<3||height<2){
  throw new Error('3列×2行に分割できるシート画像を選んでください。');
 }
 return DETAIL_SLOTS.map((id,index)=>{
  const col=index%3,row=Math.floor(index/3);
  const x=Math.round(col*width/3),y=Math.round(row*height/2);
  return {id,x,y,width:Math.round((col+1)*width/3)-x,height:Math.round((row+1)*height/2)-y};
 });
}

export function mainArtworkBounds(pixels){
 const {width,height}=pixels,white=exteriorMask(pixels,245);
 let left=width,right=-1,top=height,bottom=-1;
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  if(white[y*width+x])continue;
  left=Math.min(left,x);right=Math.max(right,x);
  top=Math.min(top,y);bottom=Math.max(bottom,y);
 }
 if(right<0)throw new Error('左上のセルにメイン画像が見つかりません。');
 return {x:left,y:top,width:right-left+1,height:bottom-top+1};
}

async function pngItem(canvas,id){
 const blob=await new Promise((resolve,reject)=>canvas.toBlob(
  value=>value?resolve(value):reject(new Error('画像をPNGに変換できませんでした。')),'image/png'));
 return {name:id+'.png',blob,preview:await makeWorkingPreview(blob)};
}

async function splitDetails(blob){
 let decoded;
 try{decoded=await loadDecodedImage(blob);}
 catch{decoded=await loadImageFromCopy(blob);}
 const canvas=document.createElement('canvas');
 try{
  const {image}=decoded,entries=[];
  for(const {id,x,y,width,height} of detailCells(image.naturalWidth,image.naturalHeight)){
   const side=Math.max(width,height);
   canvas.width=id==='mainImage'?width:side;
   canvas.height=id==='mainImage'?height:side;
   const ctx=canvas.getContext('2d',{willReadFrequently:true});
   ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
   ctx.drawImage(image,x,y,width,height,Math.floor((canvas.width-width)/2),Math.floor((canvas.height-height)/2),width,height);
   let bounds;
   try{bounds=mainArtworkBounds(ctx.getImageData(0,0,canvas.width,canvas.height));}
   catch{throw new Error(slots.get(id).label+'のセルに絵柄が見つかりません。');}
   if(id==='mainImage'){
    const trimmed=ctx.getImageData(bounds.x,bounds.y,bounds.width,bounds.height);
    canvas.width=bounds.width;canvas.height=bounds.height;
    ctx.putImageData(trimmed,0,0);
   }
   entries.push([id,await pngItem(canvas,id)]);
  }
  return entries;
 }finally{
  canvas.width=canvas.height=1;
  decoded.dispose();
 }
}

export async function themeSheetImages(group,file,project){
 if(group==='details')return splitDetails(file);
 if(group==='on'||group==='off'){
  const images=await splitIconSheet(file,group);
  if(group==='on'&&project.production.design?.menuIconMode==='derived'){
   const [saturation,lightness,opacity]=offToneSliderValues(project.production.design.offTonePercent).map(value=>value/100);
   for(const [id,image] of [...images]){
    const off=id.replace(/-on$/,'-off');
    const blob=await deriveStateImage(image.blob,{mode:'muted',saturation,lightness,opacity});
    images.push([off,{name:off+'.png',blob,preview:await makeWorkingPreview(blob)}]);
   }
  }
  return images;
 }
 if(group!=='talkBackground'&&group!=='menuBackground')throw new Error('画像の種類が不明です。');
 return [[group,{name:file.name,blob:file,preview:await makeWorkingPreview(file)}]];
}

export function themePreviewSlots(inputs){
 return inputs.flatMap(([id])=>id==='details'?DETAIL_SLOTS:
  id==='on'||id==='off'?sheetSlots(id).map(slot=>slot.id):[id]);
}

export function syncThemePreviewRows(rows,ids,items,add){
 for(const [id,row] of rows){
  if(!ids.includes(id)||items[id]?.blob!==row.blob){
   row.remove();
   rows.delete(id);
  }
 }
 for(const id of ids)if(items[id]&&!rows.has(id))rows.set(id,add(id,{name:items[id].name,blob:items[id].blob}));
}
