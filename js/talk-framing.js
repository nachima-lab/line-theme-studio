import {cropBounds,OUTPUT_FILES,talkZoomLimits} from './export-spec.js';
import {loadDecodedImage,loadImageFromCopy} from './image-preview.js';
import {talkPngRectangle} from './talk-display.js';

export function setupTalkFraming(commit){
 const get=id=>document.getElementById('talk-framing'+(id?'-'+id:''));
 const dialog=get(), controls=dialog.querySelector('fieldset'), file=get('file'), os=get('os');
 const slider=get('zoom'), status=get('status'), save=get('save');
 const source=get('source'), preview=get('preview');
 const buttons=[...dialog.querySelectorAll('[data-move]')];
 let session;

 function draftSettings(settings,name,frame){
  const next={...settings,talkFrames:{...settings?.talkFrames}};
  if(frame)next.talkFrames[name]=frame;
  else{
   delete next.talkFrames[name];
   delete next[name];
  }
  if(!Object.keys(next.talkFrames).length)delete next.talkFrames;
  return next;
 }

 function state(){
  const image=session.decoded.image;
  const width=image.naturalWidth,height=image.naturalHeight;
  const spec=OUTPUT_FILES.find(item=>item.name===file.value);
  const changed=session.drafts.has(spec.name);
  const frame=changed?session.drafts.get(spec.name):session.settings?.talkFrames?.[spec.name];
  const settings=changed?draftSettings(session.settings,spec.name,frame):session.settings;
  const limits=talkZoomLimits(width,height,spec);
  const zoom=Math.max(limits.min,Math.min(limits.max,frame?.zoom??100));
  const bounds=cropBounds(width,height,spec,settings);
  return {image,width,height,spec,limits,zoom,bounds};
 }

 function outline(context,x,y,width,height,color){
  context.save();
  context.shadowColor='#222';context.shadowBlur=3;
  context.strokeStyle=color;context.lineWidth=2;
  context.strokeRect(Math.max(1,x),Math.max(1,y),
   Math.min(width,context.canvas.width-1-Math.max(1,x)),
   Math.min(height,context.canvas.height-1-Math.max(1,y)));
  context.restore();
 }

 function render(){
  if(!session?.decoded)return;
  get('os-label').hidden=file.value==='a_22.png';
  try{
   const {image,width,height,spec,limits,zoom,bounds}=state();
   const scale=Math.min(1,320/Math.max(width,height));
   source.width=Math.max(1,Math.round(width*scale));source.height=Math.max(1,Math.round(height*scale));
   const original=source.getContext('2d');
   original.drawImage(image,0,0,source.width,source.height);
   outline(original,bounds.x*scale,bounds.y*scale,bounds.width*scale,bounds.height*scale,'#fff');
   preview.width=320;preview.height=Math.round(320*spec.height/spec.width);
   const output=preview.getContext('2d');
   output.imageSmoothingQuality='high';
   output.drawImage(image,bounds.x,bounds.y,bounds.width,bounds.height,0,0,preview.width,preview.height);
   const visible=talkPngRectangle(spec.name==='a_22.png'?'android':os.value);
   const dx=preview.width/spec.width,dy=preview.height/spec.height;
   outline(output,visible.x*dx,visible.y*dy,visible.width*dx,visible.height*dy,'#ffdb37');
   slider.min=limits.min;slider.max=limits.max;slider.value=zoom;slider.disabled=limits.min===limits.max;
   get('percent').value=zoom+'%';
   get('minus').disabled=zoom<=limits.min;
   get('plus').disabled=zoom>=limits.max;
   const edges={up:bounds.y<=1e-7,down:bounds.y+bounds.height>=height-1e-7,
    left:bounds.x<=1e-7,right:bounds.x+bounds.width>=width-1e-7};
   for(const button of buttons)button.disabled=edges[button.dataset.move];
   get('limits').textContent='倍率 '+limits.min+'〜'+limits.max+'%。原画の端を越える移動・縮小と、画質を保てる範囲を超える拡大はできません。';
   save.disabled=!session.drafts.has(spec.name);
  }catch(error){
   source.width=preview.width=1;
   slider.disabled=get('minus').disabled=get('plus').disabled=save.disabled=true;
   for(const button of buttons)button.disabled=true;
   get('percent').value='';
   get('limits').textContent=error.message;
  }
 }

 function adjust(horizontal,vertical,newZoom){
  const {width,height,spec,limits,zoom,bounds}=state();
  const step=get('step').value==='fine'?1:Math.max(1,Math.round(Math.min(width,height)*.02));
  const nextZoom=Math.min(limits.max,Math.max(limits.min,newZoom??zoom));
  const frame={x:Math.min(1,Math.max(0,(bounds.x+bounds.width/2+horizontal*step)/width)),
   y:Math.min(1,Math.max(0,(bounds.y+bounds.height/2+vertical*step)/height)),zoom:nextZoom};
  session.drafts.set(spec.name,frame);
  status.textContent='';
  render();
 }

 for(const button of buttons){
  const [x,y]={up:[0,-1],down:[0,1],left:[-1,0],right:[1,0]}[button.dataset.move];
  button.addEventListener('click',()=>adjust(x,y));
 }
 slider.addEventListener('input',()=>adjust(0,0,slider.valueAsNumber));
 get('minus').addEventListener('click',()=>adjust(0,0,state().zoom-5));
 get('plus').addEventListener('click',()=>adjust(0,0,state().zoom+5));
 file.addEventListener('change',render);
 os.addEventListener('change',render);
 get('reset').addEventListener('click',()=>{
  session.drafts.set(file.value,null);
  status.textContent='';
  render();
 });

 function leave(){
  if(session.saving)return;
  if(session.drafts.size&&!confirm('確定していない調整を破棄しますか？'))return;
  const {opener,decoded}=session;
  session=null;
  decoded?.dispose();
  source.width=source.height=preview.width=preview.height=1;
  dialog.close();
  if(opener?.isConnected)opener.focus();
 }
 get('cancel').addEventListener('click',leave);
 dialog.addEventListener('cancel',event=>{event.preventDefault();leave();});

 save.addEventListener('click',()=>{
  const editing=session,name=file.value;
  const next=draftSettings(editing.settings,name,editing.drafts.get(name));
  editing.saving=true;controls.disabled=true;
  status.textContent='設定を保存中…';
  commit(editing.id,project=>{
   if(project.images.talkBackground?.blob!==editing.blob||project.exportSettings!==editing.settings){
    throw new Error('原画または設定が変わりました。編集画面を開き直してください。');
   }
   return {...project,exportSettings:next};
  },(success,error)=>{
   editing.saving=false;controls.disabled=false;
   if(success){
    editing.settings=next;
    editing.drafts.delete(name);
   }
   status.textContent=success?'設定を確定しました。':error?.message??'設定を保存できませんでした。';
   render();
  });
 });

 return async project=>{
  const blob=project?.images.talkBackground?.blob;
  if(!blob||session)return;
  const editing={id:project.id,blob,settings:project.exportSettings,drafts:new Map(),opener:document.activeElement};
  session=editing;
  file.value='i_22.png';os.value='ios';get('step').value='normal';
  const loading=dialog.querySelectorAll('fieldset button:not(#talk-framing-cancel),fieldset input,fieldset select');
  loading.forEach(control=>{control.disabled=true;});
  status.textContent='原画を読み込み中…';
  dialog.showModal();
  try{
   let decoded;
   try{decoded=await loadDecodedImage(blob);}
   catch(error){
    if(session!==editing)return;
    decoded=await loadImageFromCopy(blob);
   }
   if(session!==editing){decoded.dispose();return;}
   editing.decoded=decoded;
   loading.forEach(control=>{control.disabled=false;});
   status.textContent='';
   render();
  }catch(error){
   if(session===editing)status.textContent='原画を読み込めませんでした。'+error.message;
  }
 };
}
