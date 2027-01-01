import {sourceFor} from './silhouette.js';
import {digits,individual} from './passcode.js';
// 展開テーブルの固定値。原画座標と白判定は作品ごとの初期値。
export const PNG_LIMIT=1_000_000;
const crop=(name,width,height,slot,y,label)=>({name,width,height,slot,y,label,kind:'crop'});
export const CROP_FILES=[
 crop('ios_thumbnail.png',200,284,'mainImage',41,'メイン画像 iOS'),
 crop('android_thumbnail.png',136,202,'mainImage',8,'メイン画像 Android'),
 crop('store_thumbnail.png',198,278,'mainImage',47,'ストア画像'),
 crop('i_11.png',1472,150,'menuBackground',262,'メニュー背景'),
 crop('i_22.png',1482,1334,'talkBackground',614,'トーク背景 iOS'),
 crop('a_22.png',1300,1300,'talkBackground',518,'トーク背景 Android')
];

const menuNumbers=[['talk',3],['call',7],['news',25],['wallet',27],['home',29],
 ['today',31],['voom',33],['shopping',35],['apps',37]];
const icons=menuNumbers.flatMap(([feature,first])=>['off','on'].flatMap((state,index)=>{
 const slot='menu-'+feature+'-'+state;
 const number=String(first+index).padStart(2,'0');
 return [
  {name:'i_'+number+'.png',width:128,height:150,diameter:108,x:10,y:21,slot,kind:'icon'},
  {name:'i_'+number+'_g.png',width:80,height:56,diameter:52,x:14,y:2,slot,kind:'icon'}
 ];
}));
const passcodes=[['i',120],['a',116]].flatMap(([platform,size])=>
 Array.from({length:8},(_,index)=>({
  name:platform+'_'+(12+index)+'.png',width:size,height:size,
  slot:index%2?'passcodeOn':'passcodeOff',kind:'passcode'
 })));
const profiles=[['i',240],['a',247]].flatMap(([platform,size])=>
 ['profilePersonal','profileGroup'].map((slot,index)=>({
  name:platform+'_'+(20+index)+'.png',width:size,height:size,slot,kind:'profile'
 })));
export const OUTPUT_FILES=Object.freeze([...CROP_FILES,...icons,...passcodes,...profiles].map(Object.freeze));

export const ADJUSTMENTS=Object.freeze([
 ...CROP_FILES.map(file=>({key:file.name,label:file.label+'の切り出し位置',initial:file.y,min:0,max:Number.MAX_SAFE_INTEGER})),
 {key:'talkFade',label:'トーク背景を薄くする（%）',initial:0,min:0,max:80},
 {key:'passcodeWidth',label:'パスコードの絵柄幅（%）',initial:93,min:1,max:100},
 {key:'passcodeWhite',label:'パスコードの白判定',initial:248,min:0,max:255},
 {key:'profileWhite',label:'プロフィールの白判定',initial:248,min:0,max:255}
].map(Object.freeze));

export const ICON_BOXES={128:{x:10,y:10,width:108,height:130},80:{x:6,y:6,width:68,height:44}};
const digitFiles=OUTPUT_FILES.map(file=>{
  if(file.kind!=='passcode')return file;
  const index=Number(file.name.slice(2,4))-12;
  return Object.freeze({...file,slot:file.slot+(1+Math.floor(index/2))});
});
export function outputFiles(project){
 const files=individual(project)?digitFiles:OUTPUT_FILES;
 const design=project?.production?.design;
 if(design?.menuIconMode!=='silhouette'&&!design?.passcodeSilhouette)return files;
 return files.map(file=>{
  const pair=sourceFor(design,file.slot);
  const original=pair&&project.images?.[pair.id]?.blob;
  return original?{...file,original,tint:pair.color,placementSlot:pair.id}:file;
 });
}
const iconSlots=[...digits.map(slot=>slot.id),...new Set(icons.map(spec=>spec.slot))];
const clamp=(value,min,max,fallback)=>Number.isFinite(value)?Math.max(min,Math.min(max,Math.round(value))):fallback;
export function readIconSettings(value){
 const standard={scale:clamp(value?.scale,50,400,100),dx:clamp(value?.dx,-40,40,0),dy:clamp(value?.dy,-40,40,0)};
 for(const [key,min,max] of [['gScale',50,400],['gdx',-40,40],['gdy',-40,40]]){
  if(Number.isFinite(value?.[key]))standard[key]=clamp(value[key],min,max);
 }
 return standard;
}
export function iconPlacement(spec,settings){
 const {scale,dx,dy,gScale,gdx,gdy}=readIconSettings(settings?.iconSettings?.[spec.placementSlot??spec.slot]);
 return spec.width===80
  ?{scale:gScale??scale,dx:gdx??Math.round(dx*68/108),dy:gdy??Math.round(dy*44/130)}
  :{scale,dx,dy};
}
export function iconDrawRect(box,width,height,{scale,dx,dy}){
 const ratio=Math.min(box.width/width,box.height/height)*scale/100;
 const w=Math.max(1,Math.round(width*ratio)),h=Math.max(1,Math.round(height*ratio));
 return {x:Math.round(box.x+(box.width-w)/2+dx),y:Math.round(box.y+(box.height-h)/2+dy),width:w,height:h};
}
export function readAdjustments(value){
 const clean=Object.fromEntries(ADJUSTMENTS.flatMap(({key,min,max})=>{
  const number=value?.[key];
  return Number.isSafeInteger(number)&&number>=min&&number<=max?[[key,number]]:[];
 }));
 for(const slot of ['talkBackground','menuBackground']){
  const field=backgroundFrameField(slot);
  const frames=Object.fromEntries(CROP_FILES.filter(file=>file.slot===slot).flatMap(({name})=>{
   const frame=value?.[field]?.[name];
   return frame&&Number.isFinite(frame.x)&&frame.x>=0&&frame.x<=1
    &&Number.isFinite(frame.y)&&frame.y>=0&&frame.y<=1
    &&Number.isSafeInteger(frame.zoom)&&frame.zoom>=(slot==='talkBackground'?25:100)&&frame.zoom<=200
    ?[[name,{x:frame.x,y:frame.y,zoom:frame.zoom}]]:[];
  }));
  if(Object.keys(frames).length)clean[field]=frames;
 }
 const iconSettings=Object.fromEntries(iconSlots.flatMap(slot=>{
  const entry=value?.iconSettings?.[slot];
  return entry&&typeof entry==='object'&&!Array.isArray(entry)?[[slot,readIconSettings(entry)]]:[];
 }));
 if(Object.keys(iconSettings).length)clean.iconSettings=iconSettings;
 return clean;
}

export function adjustment(settings,key){
 return settings?.[key]??ADJUSTMENTS.find(item=>item.key===key).initial;
}

export function backgroundFrameField(slot){
 if(slot==='talkBackground')return 'talkFrames';
 if(slot==='menuBackground')return 'menuFrames';
}

export function backgroundFrame(file,settings){
 const field=backgroundFrameField(file.slot);
 return field&&settings?.[field]?.[file.name];
}

export function backgroundZoomLimits(width,height,file){
 return {
  min:file.slot==='talkBackground'?25:Math.max(100,Math.ceil(100*(width*file.height/file.width)/height)),
  // 通常の原画でも調整できるよう、補間の拡大率は約1.75倍まで許容する。
  max:Math.min(200,Math.max(100,Math.floor(175*width/file.width)))
 };
}

function backgroundCropBounds(width,height,file,frame){
 const {min,max}=backgroundZoomLimits(width,height,file);
 if(min>max)throw new Error(file.label+'の原画の高さが不足しています');
 if(file.slot==='talkBackground'&&frame.zoom<100){
  // 縮小時は余白の配分を保存する。y=1 で原画と提出画像の下端が一致。
  const w=width*100/Math.max(min,frame.zoom),h=w*file.height/file.width;
  return {x:(width-w)*frame.x,y:(height-h)*frame.y,width:w,height:h,maxY:height-h,reduced:true};
 }
 // 既存の100%以上の枠は横長原画でも従来の下限を使う。
 const fit=Math.ceil(100*(width*file.height/file.width)/height);
 if(fit>max)throw new Error(file.label+'の原画の高さが不足しています');
 const zoom=Math.min(max,Math.max(min,fit,frame.zoom));
 const cropWidth=width*100/zoom;
 const cropHeight=Math.min(height,cropWidth*file.height/file.width);
 const maxX=width-cropWidth,maxY=Math.max(0,height-cropHeight);
 return {
  x:Math.min(maxX,Math.max(0,frame.x*width-cropWidth/2)),
  y:Math.min(maxY,Math.max(0,frame.y*height-cropHeight/2)),
  width:cropWidth,height:cropHeight,maxY
 };
}

export function cropBounds(width,height,file,settings){
 const frame=backgroundFrame(file,settings);
 if(frame)return backgroundCropBounds(width,height,file,frame);
 const cropHeight=width*file.height/file.width;
 if(file.slot==='mainImage'&&cropHeight>height){
  return {x:0,y:(height-cropHeight)/2,width,height:cropHeight,maxY:0,reduced:true};
 }
 if(cropHeight>height)throw new Error(file.label+'の原画の高さが不足しています');
 const maxY=Math.floor(height-cropHeight);
 return {x:0,y:Math.min(adjustment(settings,file.name),maxY),width,height:cropHeight,maxY};
}

// 生成指示の目安。書き出しには登録された原画の実寸を使う。
export const CROP_ESTIMATES=Object.freeze({
 mainImage:Object.freeze([1024,1536]),
 talkBackground:Object.freeze([1024,1536]),
 menuBackground:Object.freeze([1536,512])
});

export function cropLayout(slot,width,height,settings){
 const files=CROP_FILES.filter(file=>file.slot===slot).map(file=>({
  file,bounds:slot==='mainImage'||width*file.height/file.width<=height
   ||(backgroundFrame(file,settings)&&
      backgroundZoomLimits(width,height,file).min<=backgroundZoomLimits(width,height,file).max)
   ?cropBounds(width,height,file,settings):null
 }));
 if(!files.length||files.some(({bounds})=>!bounds))return {files,common:null};
 const top=Math.max(...files.map(({bounds})=>bounds.y));
 const bottom=Math.min(...files.map(({bounds})=>bounds.y+bounds.height));
 const left=Math.max(...files.map(({bounds})=>bounds.x));
 const right=Math.min(...files.map(({bounds})=>bounds.x+bounds.width));
 return {files,common:bottom>top&&right>left?{x:left,y:top,width:right-left,height:bottom-top}:null};
}
