import {OUTPUT_FILES,readIconSettings} from './export-spec.js';
import {detectIcon,iconCandidates} from './icon-autoplace.js';
import {loadDecodedImage,loadImageFromCopy} from './image-preview.js';
import {submissionImages} from './submission-images.js';

const files=OUTPUT_FILES.filter(file=>file.kind==='icon');

async function analyze(blob){
 let decoded;
 try{decoded=await loadDecodedImage(blob);}
 catch{decoded=await loadImageFromCopy(blob);}
 const {image}=decoded,width=image.naturalWidth,height=image.naturalHeight;
 const canvas=document.createElement('canvas');
 try{
  const factor=Math.min(1,256/Math.max(width,height));
  canvas.width=Math.max(1,Math.round(width*factor));
  canvas.height=Math.max(1,Math.round(height*factor));
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  ctx.drawImage(image,0,0,canvas.width,canvas.height);
  return {width,height,art:detectIcon(ctx.getImageData(0,0,canvas.width,canvas.height))};
 }finally{
  canvas.width=canvas.height=1;
  decoded.dispose();
 }
}

function adjusted(settings,spec,value){
 const entry=settings?.iconSettings?.[spec.slot];
 const {scale,dx,dy}=value;
 return {...settings,iconSettings:{...settings?.iconSettings,[spec.slot]:readIconSettings({
  ...entry,...(spec.width===80?{gScale:scale,gdx:dx,gdy:dy}:{scale,dx,dy})
 })}};
}

export function setupIconAutoplace(commit){
 const dialog=document.getElementById('icon-autoplace-dialog');
 const get=id=>dialog.querySelector('#icon-autoplace-'+id);
 const groups=get('groups'),status=get('status'),apply=get('apply'),cancel=get('cancel');
 let session;
 function close(){
  if(!session||session.saving)return;
  session.urls.forEach(url=>URL.revokeObjectURL(url));
  session=null;
  groups.replaceChildren();
  dialog.close();
 }
 cancel.addEventListener('click',close);
 dialog.addEventListener('cancel',event=>{event.preventDefault();close();});
 apply.addEventListener('click',()=>{
  const pending=session;
  if(!pending||apply.disabled)return;
  pending.saving=true;
  groups.querySelectorAll('fieldset').forEach(field=>{field.disabled=true;});
  apply.disabled=cancel.disabled=true;
  status.textContent='保存中…';
  commit(pending.project.id,current=>{
   if(current.iconMode!=='box'||current.exportSettings!==pending.project.exportSettings||
      pending.slots.some(slot=>current.images[slot.id]?.blob!==pending.project.images[slot.id]?.blob)){
    throw new Error('原画または調整が更新されました。候補を開き直してください。');
   }
   let settings=current.exportSettings;
   for(const [spec,value] of pending.selected)settings=adjusted(settings,spec,value);
   return {...current,exportSettings:settings};
  },(success,error)=>{
   pending.saving=false;
   apply.disabled=cancel.disabled=false;
   groups.querySelectorAll('fieldset').forEach(field=>{field.disabled=false;});
   if(success){
    document.getElementById('icon-auto-result').textContent=pending.slots[0].label+'の配置を保存しました。';
    close();
   }
   else status.textContent=error?.message??'配置を保存できませんでした。';
  });
 });

 return async (project,slots)=>{
  if(session||project?.iconMode!=='box')return;
  const pending={project,slots,urls:[],selected:new Map()};
  session=pending;
  apply.disabled=true;
  cancel.disabled=false;
  status.textContent='絵柄を検出しています…';
  dialog.showModal();
  for(const slot of slots){
   if(session!==pending)return;
   const section=document.createElement('section'),heading=document.createElement('h3');
   heading.textContent=slot.label;
   section.append(heading);
   groups.append(section);
   const blob=project.images[slot.id]?.blob;
   try{
    if(!blob)throw new Error('画像が登録されていません');
    const {width,height,art}=await analyze(blob);
    if(session!==pending)return;
    if(art.reason)throw new Error(art.reason);
    for(const spec of files.filter(file=>file.slot===slot.id)){
     const group=document.createElement('fieldset'),legend=document.createElement('legend');
     legend.textContent=spec.width===80?'iOS 26以降':'標準（iOS 26未満／Android）';
     const {options,recommended}=iconCandidates(art,width,height,spec.width);
     group.append(legend);
     section.append(group);
     for(const option of options){
      if(session!==pending)return;
      const label=document.createElement('label'),radio=document.createElement('input'),name=document.createElement('span');
      radio.type='radio';radio.name='placement-'+spec.name;radio.value=option.id;
      name.textContent=option.label+(option.id===recommended?'（おすすめ）':'');
      label.append(radio,name);
      if(option.note){
       const note=document.createElement('small');
       note.textContent=option.note;
       label.append(note);
      }
      label.append(document.createTextNode(option.value.scale+'%'));
      const settings=adjusted(project.exportSettings,spec,option.value);
      const [rendered]=await submissionImages(blob,[spec],settings,{iconMode:'box',preview:true});
      if(session!==pending)return;
      const image=document.createElement('img'),url=URL.createObjectURL(rendered.blob);
      pending.urls.push(url);
      image.src=url;image.alt=option.label+'の提出PNG';image.width=spec.width;image.height=spec.height;
      radio.checked=option.id===recommended;
      if(radio.checked)pending.selected.set(spec,option.value);
      radio.addEventListener('change',()=>pending.selected.set(spec,option.value));
      label.append(image);
      group.append(label);
     }
    }
   }catch(error){
    if(session!==pending)return;
    const message=document.createElement('p');
    message.textContent=error.message;
    section.append(message);
   }
  }
  if(session===pending){
   apply.disabled=!pending.selected.size;
   status.textContent=pending.selected.size?'':'確定できる候補がありません。';
  }
 };
}
