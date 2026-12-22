import {setupGuideButton} from './background-guide.js';
import {backgroundFrameField} from './export-spec.js';
import {createRecoverablePreview} from './recoverable-preview.js';
import {DESIGN_CONSULTATION} from './design-panel.js';
import {IMAGE_ACCEPT,IMAGE_SLOTS} from './store.js';
import {SHEET_CONSULTATION,THEME_GROUPS,syncThemePreviewRows,themePreviewSlots,themeProject,themePrompts,themeSheetImages} from './theme-sheet.js';
import {readThemeDraft,writeThemeDraft} from './theme-sheet-draft.js';

export function setupThemeSheetPanel({commit,checkProject,activateProject,activeProject,onDraftChange}){
 const get=id=>document.getElementById('theme-sheet-'+id);
 const input=get('json'),status=get('status'),apply=get('register');
 const checkApply=get('check-apply'),checkStatus=get('check-status');
 const registerNote=get('register-note');
 const fields=get('groups'),history=get('history'),fallback=get('fallback');
 const labels=new Map(IMAGE_SLOTS.map(({id,label})=>[id,label]));
 let projects=[],draft,working=false,ready=false,saveQueue=Promise.resolve(),historyUrls=[];
 let projectCache,cacheDraft,cacheBase,pendingDraftSaves=0;
 let displayedPrompts,previewGroups=[],registrationTarget;

 function save(){
  const snapshot=draft;
  pendingDraftSaves++;
  saveQueue=saveQueue.catch(()=>{}).then(()=>writeThemeDraft(snapshot));
  saveQueue.then(()=>{pendingDraftSaves--;},()=>{pendingDraftSaves--;status.textContent='下書きを保存できませんでした。この画面を離れる前に内容をご確認ください。';});
  return saveQueue;
 }

 const cancelNote=get('cancel-note');
 const baseProject=()=>draft?.existing?projects.find(project=>project.id===draft.id):undefined;
 const hasDraftContent=()=>Boolean(draft?.raw||draft?.input?.trim()||Object.keys(draft?.items??{}).length);
 const targetConflict=()=>Boolean(activeProject()&&draft?.id&&draft.id!==activeProject().id&&hasDraftContent());
 const targetGuidance=()=>baseProject()
  ?'別の作品の下書きが残っています。作品一覧で「'+baseProject().name+'」を開くか、下書きを取り消してから続けてください。'
  :'下書きの作品が見つかりません。下書きを取り消すと、開いている作品で続けられます。';

 function syncTarget(){
  const current=activeProject();
  if(current&&!targetConflict()&&(draft?.id!==current.id||!draft.existing)){
   draft={...draft,id:current.id,existing:true};
  }
 }
 function planned(){
  if(!draft?.id||draft.existing&&!baseProject())return;
  const base=baseProject();
  if(cacheDraft!==draft||cacheBase!==base){
   projectCache=themeProject(draft,base);
   cacheDraft=draft;cacheBase=base;
  }
  return projectCache;
 }

 const unimported=()=>Boolean(draft?.input?.trim()&&draft.input.trim()!==draft.raw);

 function updateRegistration(){
  let reason='';
  if(!ready)reason='下書きを読み込んでいます…';
  else if(working)reason='処理が終わるまでお待ちください。';
  else if(!Object.keys(draft?.items??{}).length)reason='シート画像を取り込んでください。';
  else if(targetConflict())reason=targetGuidance();
  else if(draft?.existing&&!baseProject())reason='下書きの作品が見つかりません。下書きを取り消してから続けてください。';
  else if(!registrationTarget)reason='ChatGPTの回答を確認して取り込み直してください。';
  checkApply.disabled=apply.disabled=Boolean(reason);
  apply.hidden=!Object.keys(draft?.items??{}).length;
  registerNote.textContent=reason||(unimported()?'未反映の回答があります。企画に反映する場合は先に回答を取り込んでください。':'取り込んだ画像はまだ作品に入っていません。内容を確認したらボタンを押してください。');
  registerNote.hidden=!registerNote.textContent;
 }

 function resetInput(){
  input.value=draft?.input??draft?.raw??'';
  get('planning').open=Boolean(draft?.planning||draft?.id||input.value);
  fallback.hidden=true;
 }

 async function copyText(text,next){
  next?.();
  fallback.hidden=true;
  try{
   await navigator.clipboard.writeText(text);
   status.textContent='指示文をコピーしました。';
  }catch{
   fallback.value=text;
   fallback.hidden=false;
   fallback.focus();
   fallback.select();
   status.textContent='選択した指示文を手動でコピーしてください。';
  }
 }

 get('consult').addEventListener('click',()=>ready&&copyText(DESIGN_CONSULTATION+'\n\n' + SHEET_CONSULTATION,()=>{
  get('planning').open=true;
  draft={...draft,planning:true};
  void save();
 }));
 input.addEventListener('input',()=>{
  if(!ready)return;
  draft={...draft,input:input.value,planning:true};
  updateRegistration();
  void save();
 });
 get('import').addEventListener('click',()=>{
  if(!ready||working||targetConflict())return;
  syncTarget();
  try{
   const raw=input.value.trim();
   if(!raw)throw new Error('ChatGPTの回答を貼り付けてください。');
   const next={...draft,id:draft?.id??crypto.randomUUID(),raw,input:input.value,planning:true};
   themeProject(next,baseProject());
   if(draft?.raw&&draft.raw!==raw&&Object.keys(draft?.items??{}).length&&
    !confirm('設計を取り込み直すと、確認中のシート画像を外します。続けますか？'))return;
   if(draft?.raw&&draft.raw!==raw){next.items={};delete next.adjustments;}
   draft=next;
   void save();
   renderDraft();
   status.textContent='設計を取り込みました。対象作品：'+planned().name;
  }catch(error){status.textContent=error.message;}
 });

 get('cancel').addEventListener('click',()=>{
  if(!hasDraftContent()||working||!confirm('下書きの回答とまだ作品に入れていない画像を取り消しますか？ 作品とその中の画像は残ります。'))return;
  draft=undefined;
  resetInput();
  void save();
  renderDraft();
  status.textContent='シートの下書きを取り消しました。作品とその中の画像は残っています。';
 });

 function previewRow(id,list,project,image){
  const row=document.createElement('li'),frame=document.createElement('div'),error=document.createElement('p');
  row.append(frame,labels.get(id),error);
  error.setAttribute('role','status');
  const display=createRecoverablePreview({
   label:labels.get(id),eager:true,
   attach:node=>frame.replaceChildren(...(node?[node]:[])),
   report:message=>{error.textContent=message;error.hidden=!message;}
  });
  list.append(row);
  display.show(project,image);
  return {blob:image.blob,remove(){display.show(null,null);row.remove();}};
 }

 function setWorking(value){
  working=value;
  for(const control of [input,get('import'),get('cancel'),get('consult'),...fields.querySelectorAll('input,button')])control.disabled=value||!ready;
  for(const control of [input,get('import'),...fields.querySelectorAll('input[type=file]')])control.disabled ||= targetConflict();
  updateRegistration();
 }

 async function selectImage(id,file){
  if(!file||working||targetConflict())return;
  syncTarget();
  if(!IMAGE_ACCEPT.split(',').includes(file.type)){
   status.textContent='PNG・JPEG・WebP・HEIC画像を選んでください。';
   return;
  }
  const importingDraft=draft;
  setWorking(true);
  status.textContent='画像を確認しています…';
  try{
   const target=planned()??themeProject({id:crypto.randomUUID()});
   if(draft?.existing&&!baseProject())throw new Error('画像を入れる作品がありません。');
   const entries=await themeSheetImages(id,file,target);
   draft={...importingDraft,id:target.id,items:{...importingDraft?.items,...Object.fromEntries(entries)}};
   const field=backgroundFrameField(id);
   if(field&&draft.adjustments){
    draft.adjustments={...draft.adjustments};
    delete draft.adjustments[field];
   }
   void save();
   status.textContent=entries.length+'枠を確認できます。';
  }catch(error){status.textContent=error.message;}
  finally{setWorking(false);renderDraft();}
 }

 function renderDraft(){
  if(ready)syncTarget();
  let project;
  try{project=planned();}
  catch(error){status.textContent=error.message;}
  registrationTarget=project;
  get('target').textContent=targetConflict()&&!Object.keys(draft.items??{}).length?targetGuidance():project?'画像を入れる作品：'+project.name+(draft.existing?'':'（新規作品）'):'';
  get('cancel').hidden=cancelNote.hidden=!hasDraftContent();

  const prompts=themePrompts(project);
  const signature=JSON.stringify([project?.id,prompts]);
  if(signature!==displayedPrompts){
   for(const group of previewGroups)syncThemePreviewRows(group.rows,[],{});
   previewGroups=[];
   fields.replaceChildren();
   displayedPrompts=signature;
   for(const {label,inputs} of THEME_GROUPS){
    const section=document.createElement('section'),title=document.createElement('h3');
    title.textContent=label;
    section.append(title);
    for(const [id,caption] of inputs){
     if(prompts[id]){
      const copy=document.createElement('button');
      copy.type='button';
      copy.textContent=caption+'の指示文をコピー';
      copy.addEventListener('click',()=>copyText(prompts[id]));
      section.append(copy);
      const guide=document.createElement('button');
      guide.type='button';
      setupGuideButton(guide,id,project?.production.design?.parts[id]?.placement);
      if(!guide.hidden)section.append(guide);
     }
     const upload=document.createElement('label'),file=document.createElement('input');
     file.type='file';file.accept=IMAGE_ACCEPT;
     upload.append(caption+'を取り込む ',file);
     file.addEventListener('change',()=>{const image=file.files[0];file.value='';void selectImage(id,image);});
     section.append(upload);
    }
    const grid=document.createElement('ul');
    grid.className='theme-sheet-previews';
    grid.setAttribute('aria-label',label+'の仕上がり');
    section.append(grid);
    fields.append(section);
    previewGroups.push({ids:themePreviewSlots(inputs),grid,rows:new Map()});
   }
  }
  const images={...project?.images,...draft?.items};
  if(project)for(const {ids,grid,rows} of previewGroups){
   syncThemePreviewRows(rows,ids,images,(id,image)=>previewRow(id,grid,project,image));
   grid.hidden=!rows.size;
  }
  setWorking(working);
  onDraftChange(baseProject()?.id);
 }

 apply.addEventListener('click',applySheet);
 checkApply.addEventListener('click',applySheet);
 async function applySheet(){
  if(apply.disabled||working||targetConflict())return;
  const keepInput=unimported();
  if(keepInput&&!confirm('未反映の回答は下書きに残し、現在の設計で画像を作品に入れますか？'))return;
  const pending=draft,current=baseProject();
  const ids=Object.keys(pending.items);
  if(current&&ids.some(id=>current.images[id])&&!confirm('作品にある原画を差し替えますか？'))return;
  setWorking(true);
  try{
   // 登録は作品保存のコミットを先に完了させる。
   await commit(pending,current);
   draft={id:pending.id,existing:true,...(keepInput?{input:pending.input}:{})};
   resetInput();
   renderDraft();
   void save();
   await checkProject(pending.id);
   checkStatus.textContent=status.textContent='画像と調整内容を作品に入れました。';
  }catch(error){checkStatus.textContent=status.textContent=error.message;}
  finally{setWorking(false);}
 }

 function listProjects(next){
  if(projects===next){
   if(ready)renderDraft();
   return;
  }
  projects=next;
  for(const url of historyUrls)URL.revokeObjectURL(url);
  historyUrls=[];
  history.replaceChildren(...next.map(project=>{
   const row=document.createElement('li'),open=document.createElement('button'),check=document.createElement('button');
   open.type=check.type='button';
   open.textContent=project.name+'をシートで開く';
   const item=project.images.mainImage??Object.values(project.images)[0];
   if(item){
    const img=document.createElement('img');
    img.alt='';img.loading='lazy';
    img.src=URL.createObjectURL(item.preview??item.blob);
    historyUrls.push(img.src);
    open.prepend(img);
   }
   check.textContent='仕上がりを見る';
   check.setAttribute('aria-label',project.name+'の仕上がりを見る');
   check.addEventListener('click',()=>{if(!working)void checkProject(project.id);});
   open.addEventListener('click',async()=>{
    if(working||!ready)return;
    if(draft?.id===project.id){
     await activateProject(project.id);
     return;
    }
    if((draft?.raw||draft?.input||draft?.items)&&!confirm('現在のシート下書きを破棄して、別の作品を開きますか？'))return;
    if(!await activateProject(project.id))return;
    draft={id:project.id,existing:true,planning:true};
    resetInput();void save();renderDraft();
   });
   row.append(open,check);
   return row;
  }));
  if(ready)renderDraft();
 }

 async function init(next){
  listProjects(next);
  renderDraft();
  try{
   draft=await readThemeDraft();
   if(draft?.id&&!draft.existing&&projects.some(project=>project.id===draft.id)){
    draft={id:draft.id,existing:true};
    await save();
   }
  }catch{status.textContent='シートの下書きを読み込めませんでした。';}
  finally{ready=true;resetInput();renderDraft();setWorking(false);}
 }

 function preview(){
  if(targetConflict()||!Object.keys(draft?.items??{}).length)return;
  const project=planned();
  if(project)return {project,items:draft.items,adjustments:draft.adjustments};
 }
 async function adjust(before,after){
  if(working||!preview()||before.id!==draft.id)throw new Error('シートを開き直してください。');
  const adjustments={...draft.adjustments};
  const old=before.exportSettings??{},next=after.exportSettings??{};
  for(const key of new Set([...Object.keys(old),...Object.keys(next)])){
   if(old[key]!==next[key])adjustments[key]=next[key]??null;
  }
  const previous=draft;
  draft={...draft,adjustments};
  setWorking(true);
  try{await save();}
  catch(error){draft=previous;throw error;}
  finally{setWorking(false);}
  onDraftChange(baseProject()?.id);
 }
 return {init,preview,adjust,draftId:()=>draft?.id,hasContent:id=>hasDraftContent()&&(!id||draft.id===id),render:listProjects,hasPendingWork:()=>working||pendingDraftSaves>0};
}
