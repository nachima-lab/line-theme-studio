import {applyVariantRecolor,prepareVariantRecolor} from './variant-recolor.js';

export function setupVariantRecolorPanel({slots,commit}){
 const get=id=>document.getElementById('variant-recolor-'+id);
 const dialog=get('dialog'),list=get('list'),status=get('status');
 const save=get('save'),cancel=get('cancel');
 let session;

 function close(){
  if(!session||session.saving)return;
  for(const url of session.urls)URL.revokeObjectURL(url);
  session=null;
  list.replaceChildren();
  dialog.close();
 }
 cancel.addEventListener('click',close);
 dialog.addEventListener('cancel',event=>{event.preventDefault();close();});

 function updateSelection(){
  for(const {row,box} of session.controls.values()){
   const prerequisite=session.controls.get(row.dependsOn);
   box.disabled=session.saving||Boolean(prerequisite&&!prerequisite.box.checked);
  }
  save.disabled=session.saving||![...session.controls.values()].some(({box})=>box.checked&&!box.disabled);
 }

 function figure(item,label){
  const element=document.createElement('figure'),caption=document.createElement('figcaption');
  caption.textContent=label;
  if(item){
   const img=document.createElement('img');
   img.alt='';
   img.loading='lazy';
   img.src=URL.createObjectURL(item.preview??item.blob);
   session.urls.push(img.src);
   element.append(img);
  }
  element.append(caption);
  return element;
 }

 save.addEventListener('click',()=>{
  if(save.disabled||!session)return;
  const pending=session;
  const selected=new Set([...pending.controls].filter(([, {box}])=>box.checked&&!box.disabled).map(([id])=>id));
  save.disabled=cancel.disabled=pending.saving=true;
  updateSelection();
  status.textContent='色替え画像を保存中…';
  commit(pending.project.id,current=>{
   const original=pending.project;
   if(current.colorVariant!==original.colorVariant||current.images!==original.images||
    current.talkPadding!==original.talkPadding||current.production.design!==original.production.design){
    throw new Error('作品の画像または配色が更新されました。プレビューを開き直してください。');
   }
   return applyVariantRecolor(current,pending.rows,selected);
  },(ok,error)=>{
   pending.saving=cancel.disabled=false;
   if(ok)close();
   else{
    updateSelection();
    status.textContent=error?.message??'色替え画像を保存できませんでした。';
   }
  });
 });

 return async project=>{
  if(session||!project?.colorVariant)return;
  const note=document.getElementById('variant-recolor-notice');
  const palette=project.colorVariant.paletteMap??[];
  if(!palette.some(([from,to])=>from.toUpperCase()!==to.toUpperCase())){
   note.textContent=project.colorVariant.paletteMap===undefined
    ?'旧色と新色の対応が未記録です。配色編集で候補を確認するか、対応を入力して保存してください。'
    :'保存済みの対応に変更する色がありません。';
   return;
  }
  note.textContent='';
  const pending={project,urls:[],controls:new Map(),saving:false,rows:[]};
  session=pending;
  save.disabled=true;
  status.textContent='色替えのプレビューを作成中…';
  dialog.showModal();
  try{
   pending.rows=await prepareVariantRecolor(project,slots,{active:()=>session===pending});
   if(session!==pending)return;
   for(const row of pending.rows){
    const item=document.createElement('li'),heading=document.createElement('h3');
    heading.textContent=row.label;
    item.append(heading);
    if(row.image){
     const label=document.createElement('label'),box=document.createElement('input');
     box.type='checkbox';
     box.checked=true;
     box.addEventListener('change',updateSelection);
     label.append(box,' 変換する');
     item.append(label);
     if(row.dependsOn)item.append(document.createTextNode(' 対応するONを選ぶとOFFも保存できます。'));
     pending.controls.set(row.id,{row,box});
    }
    const previews=document.createElement('div');
    previews.className='variant-recolor-images';
    previews.append(figure(project.images[row.id],'変換前'),figure(row.image,row.reason??'変換後'));
    item.append(previews);
    list.append(item);
   }
   updateSelection();
   status.textContent=pending.controls.size?'保存する枠を確認してください。':'変換できる未差し替え枠がありません。';
  }catch(error){if(session===pending)status.textContent=error.message;}
 };
}
