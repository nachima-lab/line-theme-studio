import {loadDecodedImage,loadImageFromCopy} from './image-preview.js';

const distance=(a,b)=>a.reduce((sum,channel,index)=>sum+(channel-b[index])**2,0);
const asRgb=hex=>[1,3,5].map(index=>parseInt(hex.slice(index,index+2),16));
const asHex=rgb=>'#'+rgb.map(channel=>channel.toString(16).padStart(2,'0')).join('').toUpperCase();
const lightness=rgb=>(Math.max(...rgb)+Math.min(...rgb))/2;
const chroma=rgb=>Math.max(...rgb)-Math.min(...rgb);

function imageColors({data,width,height}){
 const bins=new Map();
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const index=(y*width+x)*4;
  if(data[index+3]<224)continue;
  const rgb=[data[index],data[index+1],data[index+2]];
  const key=(rgb[0]>>4)*256+(rgb[1]>>4)*16+(rgb[2]>>4);
  if(!bins.has(key))bins.set(key,{count:0,edge:0,sums:[0,0,0]});
  const bin=bins.get(key);
  bin.count++;
  if(x===0||y===0||x===width-1||y===height-1)bin.edge++;
  rgb.forEach((value,channel)=>{bin.sums[channel]+=value;});
 }
 const perimeter=2*width+2*height-4;
 return [...bins.values()].filter(({count,edge})=>count>=Math.max(3,width*height*.003)&&edge<perimeter*.2)
  .map(({count,sums})=>({rgb:sums.map(sum=>Math.round(sum/count)),weight:count/(width*height)}))
  .filter(({rgb})=>chroma(rgb)>=15||lightness(rgb)>32&&lightness(rgb)<224);
}

export function suggestVariantPalette(samples,fixedColors){
 const clusters=[];
 const colors=samples.flatMap(imageColors).sort((a,b)=>b.weight-a.weight);
 const targets=[...new Set(fixedColors.map(color=>color.toUpperCase()))];
 const matches=new Map();
 // 同色候補を先に固定し、近い濃淡を別の変更候補に混ぜない。
 const fixed=targets.map(target=>({target,rgb:asRgb(target)}))
  .filter(({rgb})=>colors.some(color=>distance(color.rgb,rgb)<=10**2));
 for(const {target} of fixed)matches.set(target,target);
 for(const color of colors){
  if(fixed.some(({rgb})=>distance(color.rgb,rgb)<=40**2))continue;
  const existing=clusters.find(candidate=>distance(candidate.rgb,color.rgb)<=40**2);
  if(existing)existing.weight+=color.weight;
  else clusters.push({...color});
 }
 const available=clusters.sort((a,b)=>b.weight-a.weight);
 const pending=targets.filter(target=>!matches.has(target));
 const candidates=available.slice(0,pending.length);
 const pairs=pending.flatMap(target=>{
  const rgb=asRgb(target);
  return candidates.map(color=>({target,color,score:
   Math.abs(lightness(color.rgb)-lightness(rgb))+Math.abs(chroma(color.rgb)-chroma(rgb))*.35}));
 }).sort((a,b)=>a.score-b.score);
 const used=new Set();
 for(const {target,color} of pairs){
  if(matches.has(target)||used.has(color))continue;
  matches.set(target,asHex(color.rgb));
  used.add(color);
 }
 if(![...matches].some(([to,from])=>to!==from))return [];
 return targets.filter(target=>matches.has(target)).map(target=>[matches.get(target),target]);
}

async function sampleImage(blob){
 let decoded;
 try{decoded=await loadDecodedImage(blob);}
 catch{decoded=await loadImageFromCopy(blob);}
 const canvas=document.createElement('canvas');
 try{
  const {image}=decoded;
  const factor=Math.min(1,96/Math.max(image.naturalWidth,image.naturalHeight));
  canvas.width=Math.max(1,Math.round(image.naturalWidth*factor));
  canvas.height=Math.max(1,Math.round(image.naturalHeight*factor));
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  ctx.imageSmoothingEnabled=false;
  ctx.drawImage(image,0,0,canvas.width,canvas.height);
  return ctx.getImageData(0,0,canvas.width,canvas.height);
 }finally{
  canvas.width=canvas.height=1;
  decoded.dispose();
 }
}

export async function suggestPaletteFromOldImages(project,{active=()=>true,sample=sampleImage}={}){
 const fixedColors=project.production.colors;
 if(!fixedColors.length)return [];
 const completed=new Set(project.colorVariant.replaced);
 const derived=project.production.design?.menuIconMode==='derived';
 const samples=[];
 for(const [id,item] of Object.entries(project.images)){
  if(!active())return [];
  if(completed.has(id)||!item?.blob)continue;
  if(derived&&/^menu-.+-off$/.test(id)&&project.images[id.replace(/-off$/,'-on')]?.blob)continue;
  try{samples.push(await sample(item.blob));}
  catch{/* 読めない原画があっても、残りの画像を調べる。 */}
 }
 return active()?suggestVariantPalette(samples,fixedColors):[];
}
