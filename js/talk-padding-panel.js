import {loadDecodedImage,loadImageFromCopy} from './image-preview.js';
import {talkDisplayLayout,talkSafeAreaText} from './talk-display.js';
import {averageEdgeColor,paintPadding,PADDING_SIDES,resetTalkFrames} from './talk-padding.js';

export function setupTalkPadding(commit){
 const dialog=document.getElementById('talk-padding');
 const get=id=>dialog.querySelector('#talk-padding-'+id);
 const fields=get('fields'),fill=get('fill'),color=get('color'),os=get('os');
 const source=get('source'),view=get('view'),status=get('status'),save=get('save');
 const canvas=document.createElement('canvas');
 const rows=[...dialog.querySelectorAll('[data-padding-side]')];
 let session;

 function parameters(){
  const image=session.decoded.image;
  return {...Object.fromEntries(PADDING_SIDES.map(side=>[side,Math.round(session.amounts[side]/100*
   (side==='top'||side==='bottom'?image.naturalHeight:image.naturalWidth))])),
   fill:fill.value,color:color.value};
 }

 function hasChange(padding){
  const old=session.padding;
  if(!PADDING_SIDES.some(side=>padding[side]>0))return Boolean(old);
  return !old||PADDING_SIDES.some(side=>padding[side]!==old[side])||
   padding.fill!==old.fill||(padding.fill==='color'&&padding.color!==old.color);
 }

 function render(){
  const image=session.decoded.image;
  const padding=parameters(), changed=hasChange(padding);
  const {width,height}=paintPadding(canvas,image,padding,640);
  const layout=talkDisplayLayout(width,height,changed?resetTalkFrames(session.settings):session.settings);
  const current=layout.views.find(item=>item.os===os.value).source;
  source.width=canvas.width;source.height=canvas.height;
  const ctx=source.getContext('2d');
  ctx.drawImage(canvas,0,0);
  const sx=canvas.width/width,sy=canvas.height/height;
  for(const [rect,stroke] of [[current,'#ffdb37'],[layout.visible,'#16a038']]){
   if(!rect)continue;
   ctx.strokeStyle=stroke;ctx.lineWidth=3;
   ctx.strokeRect(rect.x*sx,rect.y*sy,rect.width*sx,rect.height*sy);
  }
  source.dataset.common=layout.visible?JSON.stringify(layout.visible):'';
  const preview=Boolean(current);
  view.hidden=!preview;
  if(preview){
   view.width=320;view.height=Math.max(1,Math.round(320*current.height/current.width));
   view.getContext('2d').drawImage(canvas,current.x*sx,current.y*sy,current.width*sx,current.height*sy,0,0,view.width,view.height);
  }
  const hasPadding=PADDING_SIDES.some(side=>padding[side]>0);
  const fits=!hasPadding||layout.views.every(item=>item.source);
  get('area').textContent=fits?talkSafeAreaText(layout.visible,width,height):
   '切り出しに必要な高さが足りません。上下の余白を増やしてください。';
  get('color-label').hidden=fill.value!=='color';
  for(const row of rows){
   const value=session.amounts[row.dataset.paddingSide];
   row.querySelector('output').value=value+'%';
   for(const button of row.querySelectorAll('button'))button.disabled=Number(button.value)<0?value===0:value===40;
  }
  save.disabled=!changed||!fits;
 }

 for(const row of rows)row.addEventListener('click',event=>{
  const button=event.target.closest('button');
  if(!button||button.disabled)return;
  const side=row.dataset.paddingSide;
  session.amounts[side]+=Number(button.value);
  status.textContent='';
  render();
 });
 for(const control of [fill,color,os])control.addEventListener('input',render);

 function close(){
  session.decoded?.dispose();
  session=null;
  for(const image of [canvas,source,view])image.width=image.height=1;
  dialog.close();
 }
 get('cancel').addEventListener('click',()=>{if(!session.saving)close();});
 dialog.addEventListener('cancel',event=>{
  event.preventDefault();
  if(!session.saving)close();
 });
 save.addEventListener('click',async()=>{
  const editing=session;
  const padding=parameters();
  if(!hasChange(padding)||editing.saving)return;
  const settings=resetTalkFrames(editing.settings);
  if(Object.keys(settings).length!==Object.keys(editing.settings??{}).length&&
     !confirm('余白を変更すると、トーク背景のiOS・Android用の切り出し調整が初期位置に戻ります。保存しますか？'))return;
  editing.saving=true;
  fields.disabled=true;
  status.textContent='余白を保存中…';
  try{
   if(PADDING_SIDES.some(side=>padding[side]>0)){
    const full=document.createElement('canvas');
    try{
     paintPadding(full,editing.decoded.image,padding);
     const blob=await new Promise(resolve=>full.toBlob(resolve,'image/png'));
     if(!blob)throw new Error('余白付き画像を作成できませんでした。');
     padding.image={name:'talk-background-padded.png',blob};
    }finally{full.width=full.height=1;}
   }
   await commit(editing.id,project=>{
    if(project.images.talkBackground?.blob!==editing.blob||project.talkPadding!==editing.padding||
       project.exportSettings!==editing.settings)throw new Error('原画または設定が変わりました。開き直してください。');
    return {...project,talkPadding:padding.image?padding:undefined,exportSettings:settings};
   },(success,error)=>{
    if(success){close();return;}
    status.textContent=error?.message??'余白を保存できませんでした。';
   });
  }catch(error){status.textContent=error.message;}
  finally{
   editing.saving=false;
   fields.disabled=false;
  }
 });

 return async project=>{
  const blob=project?.images.talkBackground?.blob;
  if(session||!blob)return;
  const editing={id:project.id,blob,padding:project.talkPadding,settings:project.exportSettings};
  session=editing;
  fields.disabled=true;
  get('cancel').disabled=false;
  status.textContent='原画を読み込み中…';
  os.value='ios';
  dialog.showModal();
  dialog.querySelector('.talk-framing-scroll').scrollTop=0;
  try{
   let decoded;
   try{decoded=await loadDecodedImage(blob);}
   catch{if(session!==editing)return;decoded=await loadImageFromCopy(blob);}
   if(session!==editing){decoded.dispose();return;}
   editing.decoded=decoded;
   editing.amounts=Object.fromEntries(PADDING_SIDES.map(side=>{
    const size=side==='top'||side==='bottom'?decoded.image.naturalHeight:decoded.image.naturalWidth;
    return [side,Math.min(40,5*Math.round((editing.padding?.[side]??0)/size*20))];
   }));
   fill.value=editing.padding?.fill??'edge';
   color.value=editing.padding?.color??averageEdgeColor(decoded.image);
   status.textContent='';
   fields.disabled=false;
   render();
  }catch(error){if(session===editing)status.textContent=error.message;}
 };
}
