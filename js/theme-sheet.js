import {shadow,sourceFor} from './silhouette.js';
import {digitSlots,individual} from './passcode.js';
import {sheetTalkGuide,talkPlacement} from './background-guide.js';
import {components,splitArtwork,rememberWarning,sheetWarning} from './sheet-artwork.js';
import {ALL_SLOTS,createProject} from './store.js';
import {validateDesign,parseDesignSheet,designDiff,applyDesignDiff} from './design-sheet.js';
import {commonBlock,typeTemplate,cellDesign,mergeParts} from './bulk-parts.js';
import {imagePrompt,submissionAdvice} from './image-prompt.js';
import {sheetInstructions,sheetSlots,splitIconSheet} from './menu-icon-sheets.js';
import {exteriorMask} from './export-images.js';
import {loadDecodedImage,loadImageFromCopy,makeWorkingPreview} from './image-preview.js';
import {deriveStateImage} from './production-images.js';
import {offToneSliderValues} from './off-tone.js';

export const SHEET_CONSULTATION=`着せかえシート用です。全体の設計で決まった要素をJSONに記録し、画像の生成は制作室の個別のシート指示が届いてから進めてください。
トーク背景のモチーフの配置は必ず私と相談して決めてください。左下・中央下・右下などから、吹き出しに隠れず表示範囲に収まる候補を提案し、私の希望を必ず確認してください。
配置が決まるまでJSONを確定せず、合意した配置名（左下・中央下・右下・模様全面など）を個別設計JSONの parts.talkBackground.placement に文字列で記録してください。`;

export const DETAIL_SLOTS=['passcodeOff','passcodeOn','profilePersonal','profileGroup'];
export const THEME_GROUPS=[
 {label:'メニューアイコン9組',inputs:[['on','ONシート'],['off','OFFシート']]},
 {label:'メイン画像',inputs:[['mainImage','メイン画像1枚']]},
 {label:'パスコード・プロフィール',inputs:[['details','2列×2行シート']]},
 {label:'トーク背景',inputs:[['talkBackground','縦長の原画']]},
 {label:'メニュー背景',inputs:[['menuBackground','横長の原画']]}
];
export function themeGroups(project){
 return individual(project)?THEME_GROUPS.map(group=>group.inputs[0][0]==='details'
  ?{...group,inputs:[['passcodeOff','パスコードOFF 2×2シート'],['passcodeOn','パスコードON 2×2シート'],['details','プロフィール（下段）シート']]}:group):THEME_GROUPS;
}
const slots=new Map(ALL_SLOTS.map(slot=>[slot.id,slot]));

export function applySheetAdjustments(project,adjustments){
 if(!adjustments)return project;
 const exportSettings={...project.exportSettings};
 for(const [key,value] of Object.entries(adjustments)){
  if(value===null)delete exportSettings[key];
  else exportSettings[key]=value;
 }
 return {...project,exportSettings};
}

export function withPasscodeMode(project,passcodeMode){
 const design=validateDesign({...project.production.design,passcodeMode},[...slots.keys()]);
 return {...project,production:{...project.production,design}};
}

export function themeProject(draft,existing){
 const project=plannedProject(draft,existing);
 return draft.passcodeMode?withPasscodeMode(project,draft.passcodeMode):project;
}

function plannedProject(draft,existing){
 const project=existing??{...createProject('新しい着せかえ'),id:draft.id};
 if(!draft.raw)return draft.partUpdates?mergeParts(project,draft.partUpdates):project;
 const sheet=parseDesignSheet(draft.raw,[...slots.keys()]);
 if(!existing&&!sheet.workName)throw new Error('新規作品の設計JSONには workName（作品名）が必要です。');
 const rows=designDiff(project,sheet,ALL_SLOTS);
 const planned=applyDesignDiff(project,rows,new Set(rows.map(row=>row.key)),draft.raw,[...slots.keys()]);
 return draft.partUpdates?mergeParts(planned,draft.partUpdates):planned;
}

// A saved project remains editable even when the temporary sheet draft is gone.
export function hasSheetWorkspace(project,linkedId){
 if(!project)return false;
 if(linkedId)return project.id===linkedId;
 return Object.keys(project.images).length>0;
}

export function sheetTalkPrompt(project=createProject('新しい着せかえ'),choice){
 const saved=project.production.design?.parts?.talkBackground;
 const guide=sheetTalkGuide(saved?.placement,choice);
 let part=saved;
 if(guide){
  const original=talkPlacement(saved?.placement)??'';
  const placement=/左下|中央下|右下/.test(original)&&!/[％%]/.test(original)
   ?original.replace(/左下|中央下|右下/g,guide.name):guide.name;
  part={...saved,placement};
 }
 return imagePrompt(project,slots.get('talkBackground'),{generate:true,part,guide}).text;
}

export function themePrompts(project=createProject('新しい着せかえ')){
 const auto=project.production.design?.passcodeSilhouette;
 const text=id=>imagePrompt(project,slots.get(id),{generate:true}).text;
 return {
  ...sheetInstructions(project).prompts,
  mainImage:text('mainImage'),
  ...(individual(project)?Object.fromEntries((auto?['On']:['Off','On']).map(state=>['passcode'+state,[
   'パスコード'+state.toUpperCase()+'専用の正方形2×2シートを1枚生成。純白背景、罫線・桁番号なし。各セル中央の78%以内に収め、隣と離してください。左上、右上、左下、右下の順に1〜4桁目です。',
   commonBlock(project),typeTemplate(project,'passcode'),submissionAdvice(slots.get('passcode'+state)),
   ...digitSlots(state).map(({id,label})=>label+'：'+cellDesign(project.production.design?.parts?.[id]))
  ].join('\n')])):{}),
  details:individual(project)?[
   '正方形の2列×2行シート。上段は白紙、下段は左からプロフィール個人、グループ。罫線なし。固定色の単色背景で、下段の各マスの中央にモチーフを置き、直径75%の円内に描いてください。モチーフをマスの下寄せにしないでください。',
   commonBlock(project),typeTemplate(project,'profile'),submissionAdvice(slots.get('profilePersonal')),
   ...DETAIL_SLOTS.slice(2).map(id=>slots.get(id).label+'：'+cellDesign(project.production.design?.parts?.[id]))
  ].join('\n'):auto?[
   '正方形2列×2行、罫線なし。左上は白紙、右上だけに純白背景で彩色パスコードONを描く。OFFは自動作成。下段は左からプロフィール個人、グループ。固定色の単色背景、中央直径75%の円内。',
   commonBlock(project),typeTemplate(project,'passcode'),typeTemplate(project,'profile'),
   ...DETAIL_SLOTS.slice(1).map(id=>slots.get(id).label+'：'+cellDesign(project.production.design?.parts?.[id]))
  ].join('\n'):[
   '次の2列×2行の等分シートを1枚作ってください。各セルは正方形です。罫線やラベルは描かず、絵柄がセルをまたがないようにしてください。以下の各原画の指示は指定セル内に適用し、完成画像は1枚のシートにまとめてください。',
   '上段は左からパスコードOFF、ON。下段は左からプロフィール個人、グループ。',
   'パスコードOFF／ONの2マスだけ背景を純白（#FFFFFF）にしてください。プロフィール個人・グループの背景は作品の固定色から選んだ単色とし、紙の質感・グラデーション・柄は入れないでください。モチーフは小さめに中央へ描き、丸い表示で切れないよう直径75%の円内に収め、四隅と上端15%は背景だけにしてください。',
   commonBlock(project),
   '各セルは個別の題材・構図・状態を優先し、画風と必須の固定色を統一してください。配置・サイズ・余白は提出条件を優先してください。',
   '【上段・パスコード】メニューのOFF／ON方式とは独立した2枚。指定の状態変化が分かるようにしてください。',
   typeTemplate(project,'passcode'),submissionAdvice(slots.get('passcodeOff')),
   '【下段・プロフィール】',typeTemplate(project,'profile'),submissionAdvice(slots.get('profilePersonal')),
   ...DETAIL_SLOTS.map((id,index)=>'【'+(Math.floor(index/2)+1)+'行'+(index%2+1)+'列 '+slots.get(id).label+'】\n'+cellDesign(project.production.design?.parts[id]))
  ].join('\n\n'),
  talkBackground:sheetTalkPrompt(project),
  menuBackground:'横長3:1を目安に原画を作成してください。提出用1472×150の帯は制作室で切り出します。\n\n'+text('menuBackground')
 };
}

export function detailCells(width,height){
 if(!Number.isInteger(width)||!Number.isInteger(height)||width<2||height<2){
  throw new Error('2列×2行に分割できるシート画像を選んでください。');
 }
 return DETAIL_SLOTS.map((id,index)=>{
  const col=index%2,row=Math.floor(index/2);
  const x=Math.round(col*width/2),y=Math.round(row*height/2);
  const cellWidth=Math.round((col+1)*width/2)-x,cellHeight=Math.round((row+1)*height/2)-y;
  if(row===1)return {id,x,y,width:cellWidth,height:cellHeight};
  const inset=Math.floor(Math.min(cellWidth,cellHeight)*.05);
  return {id,x:x+inset,y:y+inset,width:cellWidth-2*inset,height:cellHeight-2*inset};
 });
}

async function pngItem(canvas,id){
 const blob=await new Promise((resolve,reject)=>canvas.toBlob(
  value=>value?resolve(value):reject(new Error('画像をPNGに変換できませんでした。')),'image/png'));
 return {name:id+'.png',blob,preview:await makeWorkingPreview(blob)};
}

// Sheet dividers are long, light runs near an edge. Limit removal to the
// detected band and a small margin for the JPEG fringe.
function clearProfileDividers({width,height,data},color){
 const edgeWidth=Math.max(1,Math.floor(Math.min(width,height)*.05));
 const fringe=Math.max(2,Math.ceil(Math.min(width,height)*.007));
 for(const vertical of [true,false]){
  const across=vertical?width:height,along=vertical?height:width;
  const offset=(line,pos)=>4*(vertical?pos*width+line:line*width+pos);
  const lines=new Set();
  const lightFloor=Math.max(155,Math.max(...color)+45);
  for(let line=0;line<across;line++){
   if(line>=edgeWidth&&line<across-edgeWidth)continue;
   let matches=0;
   for(let pos=0;pos<along;pos++){
    const i=offset(line,pos);
    const low=Math.min(data[i],data[i+1],data[i+2]);
    const high=Math.max(data[i],data[i+1],data[i+2]);
    if(data[i+3]&&low>=lightFloor&&high-low<=40)matches++;
   }
   if(matches<along*.75)continue;
   for(let next=Math.max(0,line-fringe);next<=Math.min(across-1,line+fringe);next++)lines.add(next);
  }
  for(const line of lines){
   for(let pos=0;pos<along;pos++)data.set(color,offset(line,pos));
  }
 }
}

// Use the perimeter colour as the backdrop, keeping enclosed areas of the same colour.
function backgroundArtwork(pixels,profile=false,sheet=false){
 const {width,height,data}=pixels;
 const channels=[[],[],[]];
 function sample(x,y){
  const offset=(y*width+x)*4;
  for(let c=0;c<3;c++)channels[c].push(data[offset+c]);
 }
 for(let x=0;x<width;x++){sample(x,0);sample(x,height-1);}
 for(let y=1;y<height-1;y++){sample(0,y);sample(width-1,y);}
 if(profile){
  // Sample inside the sheet margin as well, so a white strip cannot dominate the estimate.
  for(const ratio of [.06,.1]){
   const d=Math.floor(Math.min(width,height)*ratio);
   for(let i=d;i<width-d;i++){
    sample(i,d);sample(i,height-1-d);
   }
   for(let i=d;i<height-d;i++){sample(d,i);sample(width-1-d,i);}
  }
 }
 const color=channels.map(values=>values.sort((a,b)=>a-b)[Math.floor(values.length/2)]);
 if(sheet)clearProfileDividers(pixels,color);
 if(profile&&Math.min(...color)<242){
  const white=exteriorMask(pixels,242);
  for(let p=0;p<white.length;p++){
   if(white[p])data.set(color,p*4);
  }
 }
 const classified=new Uint8ClampedArray(data.length);
 for(let i=0;i<data.length;i+=4){
  const distance=Math.max(Math.abs(data[i]-color[0]),Math.abs(data[i+1]-color[1]),Math.abs(data[i+2]-color[2]));
  const r=data[i]-color[0],g=data[i+1]-color[1],b=data[i+2]-color[2];
  const chroma=Math.max(r,g,b)-Math.min(r,g,b);
  if(data[i+3]&&(distance>24||profile&&chroma>=12))classified[i+3]=255;
 }
 const mask=exteriorMask({width,height,data:classified},245);
 for(let p=0;p<mask.length;p++)if(mask[p])data[p*4+3]=0;
 if(profile){
  components(pixels,(points,count)=>{
   if(count<width*height*.0005){
    for(let i=0;i<count;i++)data[points[i]*4+3]=0;
   }
  });
 }
 return {color,bounds:opaqueBounds(pixels)};
}

function opaqueBounds({width,height,data}){
 let left=width,right=-1,top=height,bottom=-1;
 for(let p=0;p<width*height;p++){
  if(!data[p*4+3])continue;
  const x=p%width,y=Math.floor(p/width);
  left=Math.min(left,x);right=Math.max(right,x);
  top=Math.min(top,y);bottom=Math.max(bottom,y);
 }
 return right<0?null:{x:left,y:top,width:right-left+1,height:bottom-top+1};
}

export function menuPlacement(bounds){
 const width=1472,height=150;
 const visibleWidth=width*.43;
 // Keep the lower portion clear for the menu labels.
 const availableHeight=height*.65;
 const scale=Math.min(visibleWidth*.95/bounds.width,availableHeight/bounds.height);
 const w=bounds.width*scale,h=bounds.height*scale;
 return {width,height,x:(visibleWidth-w)/2,y:availableHeight-h,w,h};
}

async function fitMenuBackground(blob){
 let decoded;
 try{decoded=await loadDecodedImage(blob);}
 catch{decoded=await loadImageFromCopy(blob);}
 const source=document.createElement('canvas'),output=document.createElement('canvas');
 try{
  const {image}=decoded;
  const scale=Math.min(1,1536/Math.max(image.naturalWidth,image.naturalHeight));
  source.width=Math.max(1,Math.round(image.naturalWidth*scale));
  source.height=Math.max(1,Math.round(image.naturalHeight*scale));
  const ctx=source.getContext('2d');
  ctx.fillStyle='#fff';
  ctx.fillRect(0,0,source.width,source.height);
  ctx.drawImage(image,0,0,source.width,source.height);
  const pixels=ctx.getImageData(0,0,source.width,source.height);
  const {color,bounds}=backgroundArtwork(pixels);
  const rect=bounds??{x:0,y:0,width:source.width,height:source.height};
  const {width,height,x,y,w,h}=menuPlacement(rect);
  output.width=width;output.height=height;
  const target=output.getContext('2d');
  target.fillStyle='rgb('+color.join(',')+')';
  target.fillRect(0,0,width,height);
  target.imageSmoothingQuality='high';
  target.drawImage(source,rect.x,rect.y,rect.width,rect.height,x,y,w,h);
  return await pngItem(output,'menuBackground');
 }finally{
  source.width=source.height=output.width=output.height=1;
  decoded.dispose();
 }
}

// Measure the solid artwork separately from the pixels kept for compositing.
function profileMeasurement(pixels,background){
 const {width,height,data}=pixels;
 const contrast=new Uint8Array(width*height),histogram=new Uint32Array(256);
 for(let p=0;p<contrast.length;p++){
  const i=p*4;
  if(!data[i+3])continue;
  const distance=Math.max(Math.abs(data[i]-background[0]),
   Math.abs(data[i+1]-background[1]),Math.abs(data[i+2]-background[2]));
  contrast[p]=distance;
  histogram[distance]++;
 }
 // A small area of strong contrast establishes the subject's contrast without
 // letting isolated highlights raise the threshold for the rest of the subject.
 const support=Math.ceil(contrast.length*.015);
 let peak=255,count=0;
 while(peak>0&&(count+=histogram[peak])<support)peak--;
 if(peak<64)return pixels;
 const threshold=Math.min(32,Math.round(peak*.45));
 const mask={width,height,data:new Uint8ClampedArray(data.length)};
 for(let p=0;p<contrast.length;p++)if(contrast[p]>=threshold)mask.data[p*4+3]=255;
 components(mask,(points,size)=>{
  if(size<contrast.length*.0005){
   for(let i=0;i<size;i++)mask.data[points[i]*4+3]=0;
  }
 });
 return mask;
}

export function detailPlacement(pixels,profile,artwork=profile?backgroundArtwork(pixels,true):null){
 const measured=profile?profileMeasurement(pixels,artwork.color):pixels;
 const {width:side,data}=measured;
 const bounds=opaqueBounds(measured);
 if(!bounds)return null;
 const cx=bounds.x+bounds.width/2,cy=bounds.y+bounds.height/2;
 let size=side;
 if(profile){
  // Measure the outer corners of every measured pixel about the artwork centre.
  let radiusSquared=0;
  for(let y=bounds.y;y<bounds.y+bounds.height;y++){
   const dy=Math.abs(y+.5-cy)+.5;
   for(let x=bounds.x;x<bounds.x+bounds.width;x++){
    if(!data[(y*side+x)*4+3])continue;
    const dx=Math.abs(x+.5-cx)+.5;
    radiusSquared=Math.max(radiusSquared,dx*dx+dy*dy);
   }
  }
  const radius=Math.sqrt(radiusSquared);
  const limit=side*.40;
  // Allow for rounding the translated image to whole pixels.
  const offset=Math.hypot((side/2-cx)%1,(side/2-cy)%1);
  if(radius+offset>limit)size=Math.max(1,Math.floor(side*(limit-1)/radius));
 }else{
  const scale=side*.78/Math.max(bounds.width,bounds.height);
  size=Math.max(1,Math.round(side*scale));
 }
 return {x:Math.round(side/2-cx*size/side),y:Math.round(side/2-cy*size/side),size};
}

export function profileSurface(pixels,reposition=true){
 const artwork=backgroundArtwork(pixels,true,reposition);
 const placement=reposition&&detailPlacement(pixels,true,artwork);
 const background=new Uint8ClampedArray(pixels.data.length);
 const [r,g,b]=artwork.color;
 for(let i=0;i<background.length;i+=4){
  background[i]=r;background[i+1]=g;background[i+2]=b;background[i+3]=255;
 }
 return {background,...(placement||{x:0,y:0,size:pixels.width})};
}

function flattenProfile(canvas,reposition){
 const {width,height}=canvas,ctx=canvas.getContext('2d');
 const pixels=ctx.getImageData(0,0,width,height);
 const {background,x,y,size}=profileSurface(pixels,reposition);
 if(size===width&&x===0&&y===0){
  for(let i=0;i<background.length;i+=4){
   const alpha=pixels.data[i+3]/255;
   for(let c=0;c<3;c++)background[i+c]+=alpha*(pixels.data[i+c]-background[i+c]);
  }
  ctx.putImageData(new ImageData(background,width,height),0,0);
  return;
 }
 ctx.putImageData(new ImageData(background,width,height),0,0);
 const source=document.createElement('canvas');
 source.width=width;source.height=height;
 source.getContext('2d').putImageData(pixels,0,0);
 ctx.imageSmoothingQuality='high';
 ctx.drawImage(source,x,y,size,size);
 source.width=source.height=1;
}

export async function importProfile(file){
 let decoded;
 try{decoded=await loadDecodedImage(file);}
 catch{decoded=await loadImageFromCopy(file);}
 const canvas=document.createElement('canvas');
 try{
  canvas.width=decoded.image.naturalWidth;canvas.height=decoded.image.naturalHeight;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#fff';
  ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.drawImage(decoded.image,0,0);
  flattenProfile(canvas,false);
  const item=await pngItem(canvas,'profile');
  return {...item,name:file.name};
 }finally{canvas.width=canvas.height=1;decoded.dispose();}
}

async function splitDetails(blob,profilesOnly=false,state){
 let decoded;
 try{decoded=await loadDecodedImage(blob);}
 catch{decoded=await loadImageFromCopy(blob);}
 const canvas=document.createElement('canvas');
 try{
  const {image}=decoded;
  const cells=detailCells(image.naturalWidth,image.naturalHeight);
  const w=image.naturalWidth,h=Math.round(image.naturalHeight/2),mid=Math.round(w/2);
  const upper=cells.slice(0,2).map((cell,i)=>({
   x:i?mid:0,y:0,width:i?w-mid:mid,height:h,side:Math.max(cell.width,cell.height)
  }));
  if(state&&state!=='commonOn'){
   const grid=upper.concat(upper.map(cell=>({...cell,y:h,height:image.naturalHeight-h})))
    .map(({x,y,width,height})=>({x,y,width,height}));
   const items=await splitArtwork(image,grid,w,image.naturalHeight,digitSlots(state),true);
   for(const [,item] of items)item.preview=await makeWorkingPreview(item.blob);
   return items;
  }
  let entries=[];
  if(state==='commonOn'){
   const half=document.createElement('canvas');
   half.width=w-mid;half.height=h;
   try{
    half.getContext('2d').drawImage(image,-mid,0);
    entries=await splitArtwork(half,[{...upper[1],x:0}],w-mid,h,[slots.get('passcodeOn')],true);
   }finally{half.width=half.height=1;}
  }else if(!profilesOnly)entries=await splitArtwork(image,upper,w,h,cells.slice(0,2).map(cell=>slots.get(cell.id)),true);
  for(const [,item] of entries)item.preview=await makeWorkingPreview(item.blob);
  for(const {id,x,y,width,height} of cells.slice(2)){
   const side=Math.max(width,height);
   canvas.width=side;
   canvas.height=side;
   const ctx=canvas.getContext('2d',{willReadFrequently:true});
   ctx.fillStyle='#fff';ctx.fillRect(0,0,side,side);
   ctx.drawImage(image,x,y,width,height,Math.floor((canvas.width-width)/2),Math.floor((canvas.height-height)/2),width,height);
   flattenProfile(canvas,true);
   entries.push([id,await pngItem(canvas,id)]);
  }
  return entries;
 }finally{
  canvas.width=canvas.height=1;
  decoded.dispose();
 }
}

async function withShadows(entries,design){
 for(const [id,image] of [...entries]){
  const off=id.replace(/-on$/,'-off').replace(/^passcodeOn/,'passcodeOff');
  const pair=sourceFor(design,off);
  if(pair)entries.push([off,await shadow(image,pair.color,off)]);
 }
 return entries;
}

export async function themeSheetImages(group,file,project){
 const design=project.production.design;
 const auto=design?.passcodeSilhouette;
 if(auto&&(group==='passcodeOn'||group==='details'&&!individual(project))){
  const entries=await splitDetails(file,false,group==='details'?'commonOn':'On');
  return withShadows(entries,design);
 }
 if(group==='details')return splitDetails(file,individual(project));
 if(individual(project)&&['passcodeOff','passcodeOn'].includes(group))return splitDetails(file,false,group.slice(8));
 if(group==='on'||group==='off'){
  const images=await splitIconSheet(file,group);
  if(group==='on'&&design?.menuIconMode==='silhouette')return withShadows(images,design);
  if(group==='on'&&project.production.design?.menuIconMode==='derived'){
   const [saturation,lightness,opacity]=offToneSliderValues(project.production.design.offTonePercent).map(value=>value/100);
   for(const [id,image] of [...images]){
    const off=id.replace(/-on$/,'-off');
    const blob=await deriveStateImage(image.blob,{mode:'muted',saturation,lightness,opacity});
    rememberWarning(blob,sheetWarning(image.blob));
    images.push([off,{name:off+'.png',blob,preview:await makeWorkingPreview(blob)}]);
   }
  }
  return images;
 }
 if(group==='talkBackground'||group==='mainImage'){
  return [[group,{name:file.name,blob:file,preview:await makeWorkingPreview(file)}]];
 }
 if(group==='menuBackground')return [[group,await fitMenuBackground(file)]];
 throw new Error('画像の種類が不明です。');
}

export function themePreviewSlots(inputs){
 return inputs.flatMap(([id])=>id.startsWith('passcode')?digitSlots(id.slice(8)).map(slot=>slot.id):id==='details'?DETAIL_SLOTS:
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
