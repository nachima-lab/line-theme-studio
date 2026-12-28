import {outputImage} from './talk-padding.js';
import {talkDisplayLayout,talkSafeAreaText} from './talk-display.js';
import {outputFiles,PNG_LIMIT,cropLayout} from './export-spec.js';
import {loadDecodedImage} from './image-preview.js';
import {submissionImages,submissionImageKey} from './submission-images.js';

export function setupPartSubmissionPreview(){
 const root=document.getElementById('part-submission');
 const picker=root.querySelector('select');
 const label=root.querySelector('label');
 const image=root.querySelector('img');
 const status=root.querySelector('[role=status]');
 const sizes=new WeakMap();
 let files=[],project,request,url,queue=Promise.resolve();

 function clear(){
  image.hidden=true;
  image.removeAttribute('src');
  if(url)URL.revokeObjectURL(url);
  url=undefined;
  status.textContent='';
 }

 function refresh(){
  const spec=files.find(file=>file.name===picker.value);
  const blob=spec&&outputImage(project,spec.slot)?.blob;
  const settings=project?.exportSettings,iconMode=project?.iconMode;
  const key=spec&&submissionImageKey(spec,settings,iconMode);
  // Every crop setting can affect the common area, even when the visible PNG is unchanged.
  const cropKey=spec?.kind==='crop'?JSON.stringify(settings):'';
  if(request?.blob===blob&&request?.spec===spec&&request?.key===key&&request?.cropKey===cropKey)return;
  clear();
  request=blob?{blob,spec,key,cropKey}:null;
  root.hidden=!blob;
  if(!blob)return;
  const pending=request;
  status.textContent='提出用PNGを作成中…';
  queue=queue.then(async()=>{
   if(request!==pending)return;
   try{
    let summary='';
    if(spec.kind==='crop'){
     let size=sizes.get(blob);
     if(!size){
      const decoded=await loadDecodedImage(blob);
      size=[decoded.image.naturalWidth,decoded.image.naturalHeight];
      decoded.dispose();
      sizes.set(blob,size);
     }
     if(request!==pending)return;
     const {files:regions,common}=cropLayout(spec.slot,...size,settings);
     const bounds=regions.find(region=>region.file===spec).bounds;
     if(!bounds)throw new Error('原画の高さが足りず、この寸法に切り出せません');
     const percent=height=>Math.round(height/size[1]*100);
     summary=bounds.reduced?'原画の外側は背景を補っています。':'原画の高さの約'+percent(bounds.height)+'%を使用。';
     if(regions.length>1)summary+=common?'全版に残る高さは約'+percent(common.height)+'%。':'全版に共通して残る範囲はありません。';
     if(spec.slot==='talkBackground')summary+=' '+talkSafeAreaText(talkDisplayLayout(...size,settings).visible,...size);
    }
    const [file]=await submissionImages(blob,[spec],settings,{preview:true,iconMode});
    if(request!==pending)return;
    if(file.blob.size>PNG_LIMIT)throw new Error('1 MBの上限を超えています');
    url=URL.createObjectURL(file.blob);
    image.src=url;
    image.hidden=false;
    status.textContent=summary;
   }catch(error){
    if(request===pending)status.textContent='提出用PNGを表示できません。'+error.message;
   }
  });
 }

 picker.addEventListener('change',refresh);
 return function render(current,slots=[],preferred,width){
  const specs=outputFiles(current);
  const next=specs.filter((spec,index)=>slots.includes(spec.slot)&&current?.images[spec.slot]?.blob&&
   (spec.kind!=='passcode'||specs.findIndex(file=>file.slot===spec.slot&&file.width===spec.width)===index));
  const previous=picker.value;
  project=current;
  if(next.length!==files.length||next.some((spec,i)=>spec!==files[i])){
   picker.replaceChildren(...next.map(spec=>{
    const platform=spec.kind==='icon'?(spec.width===80?'iOS 26以降':'iOS 26未満／Android'):
     spec.name.startsWith('a_')?'Android':'iOS';
    const state=slots.length>1?(spec.slot.endsWith('-on')?'ON · ':'OFF · '):'';
    return new Option(spec.label??state+platform+' '+spec.width+'×'+spec.height,spec.name);
   }));
   files=next;
  }
  const prior=files.find(file=>file.name===previous);
  const matching=width&&files.find(file=>file.slot===preferred&&file.width===width);
  const chosen=matching??(preferred&&prior?.slot!==preferred?files.find(file=>file.slot===preferred):prior)??files[0];
  picker.value=chosen?.name??'';
  label.hidden=files.length<2;
  refresh();
 };
}
