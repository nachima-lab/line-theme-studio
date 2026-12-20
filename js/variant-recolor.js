import {editOriginal} from './export-images.js';
import {deriveStateImage} from './production-images.js';
import {offToneSliderValues} from './off-tone.js';
import {makeWorkingPreview} from './image-preview.js';
import {variantImageProgress} from './color-variant.js';

const rgb=hex=>[1,3,5].map(index=>Number.parseInt(hex.slice(index,index+2),16));
const radiusSquared=40**2;

export function recolorPixels({data},paletteMap,protectedColors=[]){
 const protections=protectedColors.map(rgb);
 const pairs=paletteMap.map(([from,to])=>[rgb(from),rgb(to)]);
 for(let i=0;i<data.length;i+=4){
  if(!data[i+3])continue;
  let match,distance=radiusSquared+1;
  for(const pair of pairs){
   const from=pair[0];
   const delta=(data[i]-from[0])**2+(data[i+1]-from[1])**2+(data[i+2]-from[2])**2;
   if(delta<distance){match=pair;distance=delta;}
  }
  if(!match||protections.some(color=>
   (data[i]-color[0])**2+(data[i+1]-color[1])**2+(data[i+2]-color[2])**2<=distance))continue;
  const [from,to]=match;
  // 色の差分を移す。旧色そのものは新色と一致し、アルファは書き換えない。
  for(let channel=0;channel<3;channel++){
   data[i+channel]=Math.max(0,Math.min(255,data[i+channel]-from[channel]+to[channel]));
  }
 }
}

export function recolorCandidates(project,slots){
 const completed=new Set(project.colorVariant?.replaced);
 const derived=project.production.design?.menuIconMode==='derived';
 return slots.map(slot=>{
  if(completed.has(slot.id))return {...slot,reason:'差し替え済み'};
  const onId=derived&&/^menu-.+-off$/.test(slot.id)?slot.id.replace(/-off$/,'-on'):undefined;
  if(!project.images[onId??slot.id]?.blob)return {...slot,reason:onId?'元になるON画像がありません':'旧画像がありません'};
  return {...slot,onId,dependsOn:onId&&!completed.has(onId)?onId:undefined};
 });
}

export async function prepareVariantRecolor(project,slots,{active=()=>true,
 recolor=(blob,palette,protectedColors)=>editOriginal(blob,pixels=>recolorPixels(pixels,palette,protectedColors)),derive=deriveStateImage,preview=makeWorkingPreview}={}){
 const palette=project.colorVariant?.paletteMap??[];
 const protectedColors=project.colorVariant?.protectedColors??[];
 if(!palette.some(([from,to])=>from.toUpperCase()!==to.toUpperCase())){
  throw new Error('色替えには、旧色と異なる新色を設定してください。');
 }
 const [saturation,lightness,opacity]=offToneSliderValues(project.production.design?.offTonePercent).map(value=>value/100);
 const tone={mode:'muted',saturation,lightness,opacity};
 const candidates=recolorCandidates(project,slots),prepared=new Map();
 const makeItem=async(item,blob)=>({name:item.name.replace(/\.[^.]+$/,'')+'-recolor.png',blob,preview:await preview(blob)});
 // ONなど独立した枠を先に処理し、その結果からOFFを作る。
 for(const candidate of [...candidates.filter(slot=>!slot.onId),...candidates.filter(slot=>slot.onId)]){
  if(!active())return [];
  const {id,onId,dependsOn}=candidate;
  if(candidate.reason){prepared.set(id,candidate);continue;}
  try{
   const source=dependsOn?prepared.get(dependsOn)?.image:project.images[onId??id];
   if(!source)throw new Error('先にON画像の色替えが必要です。');
   const image=await makeItem(project.images[id]??source,onId?await derive(source.blob,tone):await recolor(source.blob,palette,protectedColors));
   let padding;
   if(id==='talkBackground'&&project.talkPadding){
    const original=project.talkPadding;
    const color=palette.find(([from])=>from.toUpperCase()===original.color.toUpperCase())?.[1]??original.color;
    padding={...original,color,image:await makeItem(original.image,await recolor(original.image.blob,palette,protectedColors))};
   }
   prepared.set(id,{...candidate,image,padding});
  }catch(error){prepared.set(id,{...candidate,reason:error.message});}
 }
 return candidates.map(({id})=>prepared.get(id));
}

export function applyVariantRecolor(project,rows,selected){
 const images={...project.images},undo={...project.production.undo};
 let updated={...project,images};
 const chosen=rows.filter(row=>row.image&&selected.has(row.id)&&(!row.dependsOn||selected.has(row.dependsOn)));
 for(const row of [...chosen.filter(row=>!row.onId),...chosen.filter(row=>row.onId)]){
  images[row.id]=row.image;
  delete undo[row.id];
  if(row.padding)updated.talkPadding=row.padding;
  updated={...updated,...variantImageProgress(updated,[[row.id,row.image]],{imported:!row.onId,derivedFrom:row.onId})};
 }
 const redo=project.production.design?.redo;
 const production={...project.production,undo};
 if(redo)production.design={...production.design,redo:redo.filter(id=>!chosen.some(row=>row.id===id))};
 return {...updated,production};
}
