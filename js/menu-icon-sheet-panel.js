import {sheetWarning} from './sheet-artwork.js';
import {copyWithDesignCheck} from './bulk-parts.js';
import {sheetInstructions,splitIconSheet} from './menu-icon-sheets.js';
import {IMAGE_ACCEPT,IMAGE_SLOTS} from './store.js';

export function setupMenuIconSheetPanel(commit,openPartDesign){
 const dialog=document.getElementById('menu-icon-sheet-dialog');
 const guidance=dialog.querySelector('#menu-icon-sheet-mode');
 const status=dialog.querySelector('[role=status]');
 const cancel=dialog.querySelector('#menu-icon-sheet-cancel');
 const apply=dialog.querySelector('#menu-icon-sheet-apply');
 const sections=[...dialog.querySelectorAll('[data-sheet-state]')];
 const labels=new Map(IMAGE_SLOTS.map(({id,label})=>[id,label.replace('メニューアイコン ','')]));
 let session;

 function clear(section){
  for(const img of section.querySelectorAll('img'))URL.revokeObjectURL(img.src);
  section.querySelector('ol').replaceChildren();
 }

 function update(){
  const {pending,staged,failed,saving}=session;
  apply.disabled=saving||pending.size>0||failed.size>0||staged.size===0;
  cancel.disabled=saving;
  for(const section of sections)section.disabled=saving||section.hidden;
 }

 function close(){
  if(session?.saving)return;
  session=null;
  sections.forEach(clear);
  dialog.close();
 }

 cancel.addEventListener('click',close);
 dialog.addEventListener('cancel',event=>{event.preventDefault();close();});

 for(const section of sections){
  const {sheetState:state}=section.dataset;
  const input=section.querySelector('input'),prompt=section.querySelector('textarea');
  const feedback=section.querySelector('output'),preview=section.querySelector('ol');
  input.accept=IMAGE_ACCEPT;
  async function copy(){
   const current=session;
   try{
    await navigator.clipboard.writeText(prompt.value);
    if(session===current)feedback.textContent='指示文をコピーしました。';
   }catch{
    if(session!==current)return;
    prompt.focus();
    prompt.select();
    feedback.textContent='選択した指示文を手動でコピーしてください。';
   }
  }
  section.querySelector('button').addEventListener('click',()=>{
   if(!session||session.saving)return;
   copyWithDesignCheck(session.project,state,copy,()=>{
    if(session.pending.size||session.staged.size){
     if(!confirm('この画面で選んだシートを外して、個別設計へ戻りますか？'))return;
    }
    close();
    openPartDesign();
   });
  });
  input.addEventListener('change',async()=>{
   const file=input.files[0];
   if(!file||!session||section.hidden)return;
   const current=session,request={};
   current.pending.set(state,request);
   current.staged.delete(state);
   current.failed.delete(state);
   clear(section);
   feedback.textContent='シートを分割しています…';
   update();
   try{
    const images=await splitIconSheet(file,state);
    if(session!==current||current.pending.get(state)!==request)return;
    for(const [id,image] of images){
     const item=document.createElement('li'),frame=document.createElement('span'),img=document.createElement('img');
     frame.className='sheet-cell-preview';
     img.src=URL.createObjectURL(image.preview??image.blob);
     img.alt='';
     frame.append(img);
     item.append(frame,[labels.get(id),sheetWarning(image.blob)].filter(Boolean).join('　'));
     preview.append(item);
    }
    current.staged.set(state,images);
    feedback.textContent='9枠の割り当てを確認してください。';
   }catch(error){
    if(session===current&&current.pending.get(state)===request){
     current.failed.add(state);
     feedback.textContent=error.message+' 同じ欄で画像を選び直してください。';
    }
   }finally{
    if(session===current&&current.pending.get(state)===request){
     input.value='';
     current.pending.delete(state);
     update();
    }
   }
  });
 }

 apply.addEventListener('click',()=>{
  if(apply.disabled||!session)return;
  const current=session;
  // OFFを先に登録し、同時登録したONに作り直しの印を残さない。
  const entries=[...(current.staged.get('off')??[]),...(current.staged.get('on')??[])];
  const existing=entries.filter(([id])=>current.project.images[id]).length;
  if(existing&&!confirm('登録済みの'+existing+'枠を差し替えますか？'))return;
  current.saving=true;
  update();
  status.textContent='保存中…';
  commit(current.project,entries,(success,error)=>{
   current.saving=false;
   if(success)close();
   else{
    status.textContent=error?.message??'画像を登録できませんでした。';
    update();
   }
  });
 });

 return project=>{
  if(!project||session)return;
  session={project,staged:new Map(),pending:new Map(),failed:new Set(),saving:false};
  status.textContent='';
  const instructions=sheetInstructions(project);
  guidance.textContent=instructions.guidance;
  for(const section of sections){
   section.querySelector('input').value='';
   const prompt=instructions.prompts[section.dataset.sheetState];
   section.hidden=prompt===undefined;
   section.querySelector('textarea').value=prompt??'';
   section.querySelector('output').textContent='';
  }
  update();
  dialog.showModal();
 };
}
