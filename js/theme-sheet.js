import {IMAGE_SLOTS,createProject} from './store.js';
import {parseDesignSheet,designDiff,applyDesignDiff} from './design-sheet.js';
import {imagePrompt} from './image-prompt.js';
import {clearSheetBackground,sheetInstructions,sheetSlots,splitIconSheet} from './menu-icon-sheets.js';
import {exteriorMask} from './export-images.js';
import {loadDecodedImage,loadImageFromCopy,makeWorkingPreview} from './image-preview.js';
import {deriveStateImage} from './production-images.js';
import {offToneSliderValues} from './off-tone.js';

export const SHEET_CONSULTATION=`着せかえシート用です。全体の設計で決まった要素をJSONに記録し、画像の生成は制作室の個別のシート指示が届いてから進めてください。
トーク背景のモチーフの配置は必ず私と相談して決めてください。左下・中央下・右下などから、吹き出しに隠れず表示範囲に収まる候補を提案し、私の希望を必ず確認してください。
配置が決まるまでJSONを確定せず、合意した配置名・原画内の中心位置・収める範囲を個別設計JSONの parts.talkBackground.placement に文字列で記録してください。`;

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
   '絵柄を描く5マスのうち、パスコードOFF／ONの2マスだけ背景を純白（#FFFFFF）一色にしてください。背景にベージュ、影、模様、グラデーションを入れず、絵の中の白は輪郭で囲んでください。メイン画像とプロフィール個人・グループには背景を描いて構いません。プロフィールは上端から15%を背景だけにし、人物やモチーフを中央に収めてください。',
   ...DETAIL_SLOTS.map((id,index)=>'【'+(Math.floor(index/3)+1)+'行'+(index%3+1)+'列】\n'+text(id))
  ].join('\n\n'),
  talkBackground:text('talkBackground')+'\n\nモチーフは少し薄めの色で描き、既読表示や時刻が読みやすく、吹き出しの邪魔にならないようにしてください。',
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
  const cellWidth=Math.round((col+1)*width/3)-x,cellHeight=Math.round((row+1)*height/2)-y;
  const inset=id==='mainImage'?0:Math.floor(Math.min(cellWidth,cellHeight)*.05);
  if(row===1&&inset>0){
   // Leave extra clearance at the shared seam while retaining the lower margin.
   const top=Math.floor(cellHeight*.12);
   const side=Math.min(cellWidth-2*inset,cellHeight-top-inset);
   return {id,x:x+Math.floor((cellWidth-side)/2),y:y+top,width:side,height:side};
  }
  return {id,x:x+inset,y:y+inset,width:cellWidth-2*inset,height:cellHeight-2*inset};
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

// Use the perimeter colour as the backdrop, keeping enclosed areas of the same colour.
function backgroundArtwork(pixels){
 const {width,height,data}=pixels;
 const channels=[[],[],[]];
 function sample(x,y){
  const offset=(y*width+x)*4;
  for(let c=0;c<3;c++)channels[c].push(data[offset+c]);
 }
 for(let x=0;x<width;x++){sample(x,0);sample(x,height-1);}
 for(let y=1;y<height-1;y++){sample(0,y);sample(width-1,y);}
 const color=channels.map(values=>values.sort((a,b)=>a-b)[Math.floor(values.length/2)]);
 const classified=new Uint8ClampedArray(data.length);
 for(let i=0;i<data.length;i+=4){
  const distance=Math.max(Math.abs(data[i]-color[0]),Math.abs(data[i+1]-color[1]),Math.abs(data[i+2]-color[2]));
  if(data[i+3]&&distance>24)classified[i+3]=255;
 }
 const mask=exteriorMask({width,height,data:classified},245);
 for(let p=0;p<mask.length;p++)if(mask[p])data[p*4+3]=0;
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

export function detailPlacement(pixels,profile){
 const {width:side,data}=pixels;
 // Profile masking is for measurement only. Draw from the original canvas.
 const bounds=profile?backgroundArtwork(pixels).bounds:opaqueBounds(pixels);
 if(!bounds)return null;
 const cx=bounds.x+bounds.width/2,cy=bounds.y+bounds.height/2;
 let scale=side*.78/Math.max(bounds.width,bounds.height);
 if(profile){
  // Measure the farthest painted corner, including details below the main motif.
  let radiusSquared=0;
  for(let y=bounds.y;y<bounds.y+bounds.height;y++){
   for(let x=bounds.x;x<bounds.x+bounds.width;x++){
    if(!data[(y*side+x)*4+3])continue;
    const dx=Math.abs(x+.5-cx)+.5,dy=Math.abs(y+.5-cy)+.5;
    radiusSquared=Math.max(radiusSquared,dx*dx+dy*dy);
   }
  }
  scale=Math.min(.92,side*.46/Math.sqrt(radiusSquared));
 }
 const size=Math.max(1,Math.round(side*scale));
 return {x:Math.round(side/2-cx*size/side),y:Math.round(side/2-cy*size/side),size};
}

function alignDetail(canvas,profile,id){
 const side=canvas.width,ctx=canvas.getContext('2d');
 const pixels=ctx.getImageData(0,0,side,side);
 if(!profile)clearSheetBackground(pixels);
 const placement=detailPlacement(pixels,profile);
 if(!placement){
  if(profile)return;
  throw new Error(slots.get(id).label+'の絵柄を確認してください。');
 }
 const {x,y,size}=placement;
 const source=document.createElement('canvas');
 source.width=source.height=side;
 const copy=source.getContext('2d');
 if(profile)copy.drawImage(canvas,0,0);
 else copy.putImageData(pixels,0,0);
 ctx.clearRect(0,0,side,side);
 ctx.imageSmoothingQuality='high';
 // Extend the nearest background pixels into the added margins.
 const spans=start=>[[0,1,0,start],[0,side,start,size],[side-1,1,start+size,side-start-size]];
 if(profile){
  for(const [sx,sw,dx,dw] of spans(x))for(const [sy,sh,dy,dh] of spans(y)){
   if(dw>0&&dh>0)ctx.drawImage(source,sx,sy,sw,sh,dx,dy,dw,dh);
  }
 }else ctx.drawImage(source,x,y,size,size);
 source.width=source.height=1;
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
   if(!id.startsWith('passcode')){
    ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
   }
   ctx.drawImage(image,x,y,width,height,Math.floor((canvas.width-width)/2),Math.floor((canvas.height-height)/2),width,height);
   if(id==='mainImage'){
    const bounds=mainArtworkBounds(ctx.getImageData(0,0,canvas.width,canvas.height));
    const trimmed=ctx.getImageData(bounds.x,bounds.y,bounds.width,bounds.height);
    canvas.width=bounds.width;canvas.height=bounds.height;
    ctx.putImageData(trimmed,0,0);
   }else alignDetail(canvas,id.startsWith('profile'),id);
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
 if(group==='talkBackground'){
  return [[group,{name:file.name,blob:file,preview:await makeWorkingPreview(file)}]];
 }
 if(group==='menuBackground')return [[group,await fitMenuBackground(file)]];
 throw new Error('画像の種類が不明です。');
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
