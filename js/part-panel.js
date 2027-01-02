import {sourceFor} from './silhouette.js';
import {isDigit} from './passcode.js';
import {activeSlots} from './store.js';
import {copyWithDesignCheck} from './bulk-parts.js';
import {setupGuideButton} from './background-guide.js';
import {referenceSheetPromptLabel} from './production-data.js';
import {setupIconEditor} from './icon-editor.js';
import {setupTalkPadding} from './talk-padding-panel.js';
import {readIconSettings,backgroundFrameField} from './export-spec.js';
import {setupBackgroundFraming} from './talk-framing.js';
import {setupPartSubmissionPreview} from './part-submission-preview.js';
import {menuPairId} from './production-list.js';
import {downloadCharacterSheet} from './character-download.js';
import {partDraftKey,readPartState,writePartState} from './part-workspace-state.js';
import {PART_FIELDS,parseMenuPairSheet,parsePartSheet,validateDesign} from './design-sheet.js';
import {canUseReference,imagePrompt,PART_LABELS,hasPartDesign} from './image-prompt.js';

export function manualChanged(values,saved){
 return PART_FIELDS.some(key=>{
  const value=part=>key==='characterIds'?part?.characterIds?.slice().sort():part?.[key];
  return JSON.stringify(value(values))!==JSON.stringify(value(saved));
 });
}

const characterSlot={id:'characterSheet',label:'キャラ表'};
export function setupPartPanel({openPartDesign,editingProject,commitAdjustment,slots,activeProject,commit,openStage,nextImage,openMenuPreview}){
 const get=id=>document.getElementById('part-'+id);
 const renderSubmission=setupPartSubmissionPreview();
 const renderIcons=setupIconEditor(commitAdjustment,{openMenuPreview,selectOutput:(slot,width)=>refreshSubmission(slot,width)});
 const framing=setupBackgroundFraming(commitAdjustment);
 const padding=setupTalkPadding(commit),paddingButton=get('talk-padding-open');
 paddingButton.addEventListener('click',()=>padding(activeProject()));
 const framingButton=get('talk-framing-open');
 framingButton.addEventListener('click',()=>framing(activeProject(),session?.slot.id));
 const digit=get('digit'),fieldsForDigit=[...digit.querySelectorAll('input')];
 get('digit-apply').addEventListener('click',()=>{
  const id=session?.slot.id;
  if(!isDigit(id)||!fieldsForDigit.every(input=>input.reportValidity()))return;
  const placement=readIconSettings(Object.fromEntries(fieldsForDigit.map(input=>[input.name,input.valueAsNumber])));
  void commit(session.project.id,current=>({...current,exportSettings:{...current.exportSettings,
   iconSettings:{...current.exportSettings?.iconSettings,[id]:placement}}}),ok=>{
    get('digit-status').textContent=ok?'配置を保存しました。':'保存できませんでした。もう一度お試しください。';
   });
 });
 let previewSlots;
 function openIcons(ids,os,label,done){
  const body=document.getElementById('icon-page');
  const studio=document.getElementById('studio');
  const back=document.getElementById('icon-return');
  const scroll=window.scrollY;
  back.textContent=label;
  studio.hidden=true;
  body.hidden=false;
  const editor=document.getElementById('icon-editor');
  const marker=document.createComment('icon-editor');
  editor.replaceWith(marker);
  body.append(editor);
  previewSlots=ids.map(id=>slots.find(item=>item.id===id));
  document.getElementById('icon-platform').value=os;
  renderIcons(editingProject(),previewSlots,ids.find(id=>id.endsWith('-on')));
  back.focus();
  window.scrollTo(0,0);
  back.onclick=()=>{
   back.onclick=null;
   body.hidden=true;
   studio.hidden=false;
   previewSlots=null;
   marker.replaceWith(editor);
   renderIcons();
   done();
   window.scrollTo(0,scroll);
  };
 }
 function refreshSubmission(preferred,width){
  if(previewSlots){renderIcons(editingProject(),previewSlots);return;}
  framingButton.hidden=!isWorkspace()||!backgroundFrameField(session.slot.id);
  paddingButton.hidden=!isWorkspace()||session.slot.id!=='talkBackground';
  if(!isWorkspace()||document.body.dataset.workflowStage!=='create'){renderSubmission();renderIcons();return;}
  const id=session.slot.id,pair=menuPairId(id);
  const project=activeProject(),targets=pair?[pair+'-off',pair+'-on']:[id];
  digit.hidden=!isDigit(id);
  if(!digit.hidden){
   const placement=readIconSettings(project.exportSettings?.iconSettings?.[id]);
   for(const input of fieldsForDigit)input.value=placement[input.name];
   get('digit-status').textContent='';
  }
  renderSubmission(project,targets,preferred,width);
  renderIcons(project,pair?targets.map(slotId=>slots.find(item=>item.id===slotId)):[],id);
 }
 const dialog=get('dialog'),editor=get('editor'),workspace=get('workspace'),listScreen=get('list-screen');
 const fields=get('fields'),status=get('status');
 const reference=get('reference'),referenceField=get('reference-field'),fallback=get('fallback');
 const offReference=get('off-reference'),offReferenceField=get('off-reference-field');
 const copy=get('copy'),consult=get('copy-consultation'),copyRevision=get('copy-revision'),save=get('save');
 const ids=slots.map(slot=>slot.id);
 const menuPairs=slots.filter(slot=>menuPairId(slot.id)&&slot.id.endsWith('-off'));
 const controls=new Map();
 const importInput=get('import-input'),importReview=get('import-review'),importStatus=get('import-status');
 const importChanges=get('import-changes'),importApply=get('import-apply');
 const manualControls=[fields,get('character-field'),save];
 const pairControls=[offReferenceField,get('switch-side'),...manualControls].map(button=>{
  const anchor=document.createComment('ペア画面を閉じたときの操作位置');
  button.before(anchor);
  return {button,anchor};
 });
 const optionsContent=get('options-content'),pairOptions=get('pair-options');
 let session,proposal;
 const group=document.querySelector('.menu-assets');
 const slotCard=id=>document.querySelector('[data-slot="'+id+'"]');
 const same=(a,b)=>JSON.stringify(a??null)===JSON.stringify(b??null);
 const savedPart=(project,id)=>project?.production.design?.parts[id];
 const pairedPart=(project,id)=>{
  const pair=menuPairId(id);
  const own=savedPart(project,id);
  if(!pair||!id.endsWith('-on'))return own;
  const {stateNotes,...shared}=savedPart(project,pair+'-off')??{};
  return {...shared,...own};
 };
 const pairIds=id=>{
  const pair=menuPairId(id);
  return pair?[pair+'-off',pair+'-on']:null;
 };
 const describe=value=>Array.isArray(value)?value.join('、')||'（なし）':value||'（未設定）';
 const isWorkspace=()=>session&&session.slot!==characterSlot;
 const characterIds=project=>(project.production.design?.characters??[]).map(character=>character.id);
 const baseline=(project,id)=>({part:savedPart(project,id)??null,characters:characterIds(project)});

 function keepDraft(){
  if(!isWorkspace())return true;
  const record={base:session.base,json:importInput.value};
  if(session.edited){
   record.fields=Object.fromEntries([...controls].map(([key,input])=>[key,input.value]));
   record.characterIds=get('character-selection').value==='specified'
    ?[...get('characters').querySelectorAll('input:checked')].map(box=>box.value):null;
  }
  const hasDraft=session.edited||Boolean(record.json);
  const success=writePartState(partDraftKey(session.project.id,session.slot.id),hasDraft?record:null);
  get('draft-status').textContent=!success?'下書きをブラウザに保存できません。この画面を閉じる前に内容を控えてください。'
   :session.conflict?'保存済みの設計が変わりました。下書きを確認して続けるか、破棄してください。'
   :hasDraft?'編集中の内容あり。作品にはまだ保存されていません。':'';
  session.card.querySelector('.part-edit-status').hidden=!hasDraft;
  get('discard').hidden=!hasDraft;
  get('rebase').hidden=get('conflict').hidden=!session.conflict||!hasDraft;
  if(session.conflict){
   const saved=savedPart(session.project,session.slot.id);
   const rows=Object.entries(saved??{}).map(([key,value])=>{
    const item=document.createElement('li');
    item.textContent=PART_LABELS[key]+'：'+(Array.isArray(value)?value.join('、')||'（なし）':value||'（未設定）');
    return item;
   });
   if(!rows.length){
    const item=document.createElement('li');item.textContent='個別設計は未設定です。';rows.push(item);
   }
   get('saved-values').replaceChildren(...rows);
  }
  return success;
 }

 function updateWorkspace(){
  if(!isWorkspace())return;
  const project=activeProject(),id=session.slot.id;
  if(project?.id!==session.project.id)return;
  const pair=menuPairId(id);
  const nextMissing=pair&&pairIds(id).reverse().find(slotId=>!project.images[slotId]);
  const [action,hint]=session.conflict?['conflict','保存済みの設定と下書きを確認']
   :proposal?['import-apply','変更を確認して、個別設計を保存']
   :session.edited?['save','手入力した設定を保存']
   :importInput.value?['import-preview','貼り付けた回答の変更内容を確認']
   :session.consulted?['import','ChatGPTで相談し、回答を貼り付け']
   :nextMissing?[nextMissing.endsWith('-on')?'copy-on':'copy',
    nextMissing.endsWith('-on')?'カラー完成形のONを作成・登録':'「ON画像からOFF画像をまとめて作る」でOFFを作るか、別画像を登録']
   :!project.images[id]&&session.generatedPrompt?['image-card','ChatGPTで作った画像を選んで登録']
   :!project.images[id]?['copy','画像作成の指示をコピーして、ChatGPTで画像を作る']
   :['next-slot','画像は登録済みです。必要なら差し替え、次の画像へ'];
  get('next-action').textContent='次におすすめ：'+hint;
  const emphasized=editor.querySelector('.part-primary');
  const target=action==='image-card'
   ?session.card.querySelector('.asset-upload,#choose-background')
   :document.getElementById(action)||get(action);
  if(emphasized!==target){
   emphasized?.classList.remove('part-primary');
   target.classList.add('part-primary');
  }
  const nextPair=pair&&menuPairs[(menuPairs.findIndex(slot=>menuPairId(slot.id)===pair)+1)%menuPairs.length];
  let next=nextPair||nextImage(project,id)||activeSlots(project)[activeSlots(project).findIndex(slot=>slot.id===id)+1];
  const source=next&&sourceFor(project.production.design,next.id);
  if(source)next=slots.find(slot=>slot.id===source.id);
  get('next-slot').hidden=!next;
  if(next)get('next-slot').textContent=pair&&menuPairId(next.id)
   ?'次のペアへ：'+next.label.replace(/ (OFF|ON)$/,''):'次の画像へ：'+next.label;
  session.next=next;
  const silhouette=pair&&project.production.design?.menuIconMode==='silhouette';
  copy.hidden=Boolean(silhouette||sourceFor(project.production.design,id));
  copy.textContent=pair?'OFF画像生成の指示をコピー':'画像作成の指示をコピー';
  get('copy-on').hidden=!pair;
  offReferenceField.hidden=silhouette||!pair||!project.images[pair+'-off']?.blob;
  if(offReferenceField.hidden)offReference.checked=false;
  get('switch-side').hidden=silhouette||!pair;
  if(pair){
   get('switch-side').textContent=id.endsWith('-on')?'OFFの個別設計を手編集':'ONの個別設計を手編集';
   get('pair-manual').querySelector('summary').textContent=(id.endsWith('-on')?'ON':'OFF')+'の構図・配置の詳細';
  }
  get('pair-review').hidden=!pair||!project.images[pair+'-on']||!project.production.design?.redo.includes(pair+'-on');
  if(pair){
   const summaries=pairIds(id).map((slotId,index)=>{
    const section=document.createElement('section');
    const title=document.createElement('h4');
    title.textContent=(index?'ON':'OFF')+'の保存済み個別設計';
    const rows=Object.entries(savedPart(project,slotId)??{});
    const list=document.createElement(rows.length?'ul':'p');
    if(!rows.length)list.textContent='未設定';
    for(const [key,value] of rows){
     const item=document.createElement('li');
     const display=key==='characterIds'?value.map(id=>project.production.design?.characters.find(person=>person.id===id)?.name??id):value;
     item.textContent=PART_LABELS[key]+'：'+describe(display);
     list.append(item);
    }
    section.append(title,list);
    return section;
   });
   get('pair-saved').replaceChildren(...summaries);
  }
 }

 function rememberView(){
  return !isWorkspace()||writePartState('view',{projectId:session.project.id,slotId:session.slot.id,
   anchorId:session.anchorId,groupOpen:session.groupOpen,offset:session.offset});
 }
 function leaveWorkspace({restorePosition=false}={}){
  if(!isWorkspace())return;
  keepDraft();
  const {cards,anchorId,groupOpen,offset}=session;
  for(const {marker,card} of cards)marker.replaceWith(card);
  if(menuPairId(session.slot.id)){
   for(const {button,anchor} of pairControls)anchor.after(button);
   get('options').append(optionsContent);
   pairOptions.hidden=true;
   editor.classList.remove('is-menu-pair');
  }
  get('tools').hidden=true;
  document.getElementById('production-tools').hidden=true;
  workspace.hidden=true;
  listScreen.hidden=false;
  editor.hidden=true;
  session=null;
  refreshSubmission();
  writePartState('view',null);
  group.open=groupOpen;
  if(restorePosition){
   const anchor=slotCard(anchorId);
   const focus=anchor?.querySelector('.part-open');
   focus?.focus({preventScroll:true});
   if(anchor?.getClientRects().length)window.scrollBy(0,anchor.getBoundingClientRect().top-offset);
   else document.getElementById('assets-heading').scrollIntoView({block:'start'});
  }
 }

 addEventListener('pagehide',()=>{keepDraft();rememberView();});
 document.addEventListener('visibilitychange',()=>{
  if(document.visibilityState==='hidden'){keepDraft();rememberView();}
 });

 for(const key of PART_FIELDS.filter(key=>key!=='characterIds')){
  const label=document.createElement('label');
  const input=document.createElement('textarea');
  input.rows=2;
  input.maxLength=key==='motifs'?3000:1000;
  label.append(PART_LABELS[key]+(key==='motifs'?'（1行に1つ）':''),input);
  fields.append(label);controls.set(key,input);
 }
 function hasDetails(part){return Object.keys(part??{}).length>0;}
 function draft(){
  const part={};
  for(const [key,input] of controls){
   const value=input.value.trim();
   if(value)part[key]=key==='motifs'?value.split('\n').map(line=>line.trim()).filter(Boolean):value;
  }
  if(get('character-selection').value==='specified'){
   part.characterIds=[...get('characters').querySelectorAll('input:checked')].map(box=>box.value);
  }
  return hasDetails(part)?part:undefined;
 }
 function withPart(project,slotId,part){
  const design={...project.production.design,parts:{...project.production.design?.parts}};
  if(part)design.parts[slotId]=part;
  else delete design.parts[slotId];
  return {...project,production:{...project.production,design:validateDesign(design,ids)}};
 }
 function update(){
  const part=session?.slot===characterSlot?undefined:draft();
  const configured=hasPartDesign(session?.saved);
  const pair=session&&pairIds(session.slot.id);
  consult.hidden=!isWorkspace()||!pair&&configured;
  consult.textContent=pair?'OFF／ONセットの相談文をコピー':'構図・配置の相談文をコピー';
  copyRevision.hidden=!isWorkspace()||Boolean(pair)||!configured;

  save.hidden=!session?.edited;
  save.disabled=Boolean(session?.saving||session?.conflict);
  importApply.disabled=save.disabled;
  updateWorkspace();
  get('characters').hidden=get('character-selection').value!=='specified';
  referenceField.hidden=!session||!(pair??[session.slot.id]).some(id=>canUseReference(
   session.project.production,id,pair?pairedPart(session.project,id):part));
 }
 function fillFields(project,saved){
  for(const [key,input] of controls)input.value=key==='motifs'?(saved?.motifs??[]).join('\n'):saved?.[key]??'';
  get('character-selection').value=saved?.characterIds===undefined?'all':'specified';
  const characters=project.production.design?.characters??[];
  const missing=(saved?.characterIds??[]).filter(id=>!characters.some(character=>character.id===id));
  get('characters').replaceChildren(...[...characters,...missing.map(id=>({id,name:id+'（共通設計に登録されていません）'}))].map(character=>{
   const label=document.createElement('label');
   const box=document.createElement('input');
   box.type='checkbox';box.value=character.id;box.checked=saved?.characterIds?.includes(character.id)??false;
   label.append(box,character.name);
   return label;
  }));
  session.edited=false;
 }
 function resetImportReview(){
  proposal=null;
  importReview.hidden=true;
  importChanges.replaceChildren();
  importStatus.textContent='';
 }
 importInput.addEventListener('input',()=>{resetImportReview();keepDraft();});
 get('import-cancel').addEventListener('click',()=>{
  resetImportReview();
  updateWorkspace();
  get('import-preview').focus();
 });
 get('import-preview').addEventListener('click',()=>{
  resetImportReview();
  if(!isWorkspace())return;
  if(session.conflict){importStatus.textContent='保存済みの設計と下書きを確認してください。';return;}
  const {project,slot,edited}=session;
  if(edited){
   importStatus.textContent='入力欄を編集中です。先に個別設計を保存するか、開き直してください。';
   return;
  }
  try{
   const pair=pairIds(slot.id);
   const entries=pair?parseMenuPairSheet(importInput.value,pair,ids)
    :[[slot.id,parsePartSheet(importInput.value,slot.id,ids)]];
   const changes=[];
   for(const [id,patch] of entries){
    const prior=savedPart(project,id);
    const updated=withPart(project,id,{...prior,...patch}).production.design.parts[id];
    const changed=Object.keys(patch).filter(key=>!same(prior?.[key],updated[key]));
    if(!changed.length)continue;
    changes.push({id,prior,updated});
    for(const key of changed){
     const row=document.createElement('li');
     row.textContent=(pair?(id.endsWith('-on')?'ON ':'OFF '):'')+
      PART_LABELS[key]+'：'+describe(prior?.[key])+' → '+describe(updated[key]);
     importChanges.append(row);
    }
   }
   if(!changes.length){importStatus.textContent='変更する項目はありません。';return;}
   get('import-target').textContent='更新する画像枠：'+changes.map(({id})=>
    slots.find(item=>item.id===id).label+'（'+id+'）').join('／');
   proposal=changes;
   importReview.hidden=false;
   updateWorkspace();
  }catch(error){importStatus.textContent=error.message;}
 });
 importApply.addEventListener('click',async()=>{
  if(!session||!proposal||session.edited||session.conflict||session.saving)return;
  const pending=session,changes=proposal;
  session.saving=true;
  update();
  await commit(pending.project.id,current=>{
   for(const {id,prior} of changes){
    if(!same(savedPart(current,id),prior))throw new Error('個別設計が変更されました。画面を開き直してください。');
   }
   return changes.reduce((project,{id,updated})=>withPart(project,id,updated),current);
  },(success,error)=>{
   if(session!==pending)return;
   session.saving=false;
   update();
   if(!success){importStatus.textContent=error?.message??'取り込めませんでした。';return;}
   const project=activeProject();
   const saved=project.production.design.parts[pending.slot.id];
   Object.assign(session,{project,saved,base:baseline(project,pending.slot.id)});
   fillFields(project,saved);
   update();
   importInput.value='';
   resetImportReview();
   keepDraft();
   updateWorkspace();
   importStatus.textContent=pairIds(pending.slot.id)?'選択した画像枠の個別設計を取り込みました。':'この枠の個別設計を取り込みました。';
   if(pairIds(pending.slot.id))get('import-preview').focus({preventScroll:true});
   else copy.focus();
  });
 });
 function commitPart({project,slot,saved},part,complete){
  return commit(project.id,current=>{
   if(JSON.stringify(current.production.design?.parts[slot.id])!==JSON.stringify(saved)){
    throw new Error('個別設計が変更されました。画面を開き直してください。');
   }
   return withPart(current,slot.id,part);
  },complete);
 }
 function open(slot,opener,restored){
  const project=activeProject();
  if(!project||session?.saving)return;
  const linked=sourceFor(project.production.design,slot.id);
  if(linked)slot=slots.find(item=>item.id===linked.id);
  if(isWorkspace()&&session.slot.id===slot.id){
   if(document.body.dataset.workflowStage!=='create')openStage('create');
   get('heading').focus();
   return;
  }
  const previous=isWorkspace()?session:restored;
  if(isWorkspace())leaveWorkspace();
  const saved=savedPart(project,slot.id);
  session={slot,opener,project,saved,base:baseline(project,slot.id)};
  const character=slot===characterSlot;
  const needsCharacters=character&&project.production.referencePurpose!=='style'&&!project.production.design?.characters.length;
  const pair=menuPairId(slot.id);
  setupGuideButton(get('talk-guide'),slot.id,saved?.placement);
  get('heading').textContent=character?referenceSheetPromptLabel(project.production):pair
   ?slot.label.replace(/ (OFF|ON)$/,'').replace('メニューアイコン ','メニューアイコン｜')+'（OFF／ON）'
   :slot.label+'を作る'+(slot.id==='menuBackground'?'（任意）':'');
  fields.hidden=character;
  for(const id of ['character-field','import','back','image-section','next-action','draft-status','consultation']){
   get(id).hidden=character;
  }
  get('close').hidden=!character;
  get('manual').hidden=character||Boolean(pair);
  get('manual').open=false;
  copy.hidden=false;
  copy.textContent='画像作成の指示をコピー';
  get('copy-on').hidden=!pair;
  get('download-character').hidden=true;
  offReference.checked=false;
  reference.checked=previous?.project?.id===project.id&&pair&&menuPairId(previous.slot.id)===pair
   ?reference.checked:Boolean(project.production.characterSheet);
  status.textContent=needsCharacters?'先に準備でキャラクターを含む企画を保存してください。':'';
  fallback.hidden=true;
  fallback.value='';
  get('import').open=false;
  importInput.value='';
  resetImportReview();
  fillFields(project,saved);
  editor.hidden=false;
  if(character){
   dialog.append(editor);
   get('discard').hidden=get('conflict').hidden=get('rebase').hidden=get('next-slot').hidden=true;
   update();
   dialog.showModal();
   return;
  }
  openStage('create',false);
  const card=slotCard(slot.id);
  const cards=(pair?[slotCard(pair+'-off'),slotCard(pair+'-on')]:[card]).map(card=>({
   card,marker:document.createComment('画像枠の元の位置')
  }));
  Object.assign(session,{card,cards,anchorId:previous?.anchorId??slot.id,
   groupOpen:previous?.groupOpen??group.open,
   offset:previous?.offset??Math.max(card.getBoundingClientRect().top,document.querySelector('.workflow-bar').offsetHeight+12)});
  get('image-card').classList.toggle('part-pair',Boolean(pair));
  for(const {card,marker} of cards){
   card.before(marker);
   get('image-card').append(card);
  }
  if(pair){
   editor.classList.add('is-menu-pair');
   pairOptions.hidden=false;
   pairOptions.append(optionsContent);
   const manual=get('pair-manual');
   manual.append(get('switch-side'),...manualControls);
   manual.open=Boolean(previous?.slot&&menuPairId(previous.slot.id)===pair&&manual.open);
   pairOptions.append(manual);
   get('prompt-actions').after(offReferenceField);
  }
  get('import-apply').textContent=pair?'個別設計を保存':'この画像の設定を保存';
  get('import-notice').textContent=pair?'まだ保存されていません。変更を確認して保存してください。'
   :'まだ保存されていません。「この画像の設定を保存」を押すと保存されます。';
  workspace.append(editor);
  workspace.hidden=false;
  listScreen.hidden=true;
  refreshSubmission(slot.id);
  const record=readPartState(partDraftKey(project.id,slot.id));
  if(record){
   session.conflict=!same(record.base,session.base);
   session.base=record.base;
   if(record.fields&&typeof record.fields==='object'){
    fillFields(project,{characterIds:Array.isArray(record.characterIds)?record.characterIds:undefined});
    for(const [key,input] of controls)input.value=typeof record.fields[key]==='string'?record.fields[key]:'';
    session.edited=manualChanged(draft(),session.saved);
   }
   importInput.value=typeof record.json==='string'?record.json:'';
   get('import').open=Boolean(importInput.value);

  }
  if(pair)get('import').open=true;
  keepDraft();
  rememberView();
  update();
  if(!restored){
   get('heading').focus({preventScroll:true});
   editor.scrollIntoView({block:'start'});
  }
 }
 editor.addEventListener('input',event=>{
  if(session&&(fields.contains(event.target)||get('character-field').contains(event.target))){
   session.edited=manualChanged(draft(),session.saved);
   resetImportReview();
   keepDraft();
  }
  update();
 });
 dialog.addEventListener('close',()=>{session?.opener?.focus();session=null;});
 get('close').addEventListener('click',()=>dialog.close());
 get('back').addEventListener('click',()=>leaveWorkspace({restorePosition:true}));
 get('next-slot').addEventListener('click',()=>{if(session?.next)open(session.next);});
 get('discard').addEventListener('click',()=>{
  if(!isWorkspace()||!confirm('この枠の未保存の下書きを破棄しますか？'))return;
  const project=activeProject();
  session.saved=savedPart(project,session.slot.id);
  session.base=baseline(project,session.slot.id);
  session.conflict=false;
  fillFields(project,session.saved);
  importInput.value='';
  resetImportReview();
  keepDraft();
  update();
 });
 get('rebase').addEventListener('click',()=>{
  if(!isWorkspace()||!confirm('保存済みの設計が変わっています。下書きを保持して編集を続けますか？'))return;
  const project=activeProject();
  session.saved=savedPart(project,session.slot.id);
  session.base=baseline(project,session.slot.id);
  session.conflict=false;
  const values=[...controls].map(([key,input])=>[key,input.value]);
  const part=draft();
  const edited=session.edited;
  fillFields(project,edited?part:session.saved);
  for(const [key,value] of values)controls.get(key).value=value;
  session.edited=manualChanged(draft(),session.saved);
  resetImportReview();
  keepDraft();
  update();
 });
 save.addEventListener('click',async()=>{
  if(!isWorkspace()||session.saving||session.conflict)return;
  const pending=session;
  const part=draft();
  session.saving=true;
  update();
  await commitPart(pending,part,(success,error)=>{
   if(session!==pending)return;
   session.saving=false;
   if(success){
    const project=activeProject();
    pending.saved=savedPart(project,pending.slot.id);
    pending.base=baseline(project,pending.slot.id);
    fillFields(project,pending.saved);
    keepDraft();
    status.textContent='個別設計を保存しました。';
   }else status.textContent=error?.message??'個別設計を保存できませんでした。';
   update();
  });
 });
 async function copyPrompt(mode,slotOverride){
  if(!session)return;
  const pending=session;
  fallback.hidden=true;
  status.textContent='';
  try{
   const project=activeProject();
   if(project?.id!==session.project.id)throw new Error('対象の作品を開き直してください。');
   if(session.slot===characterSlot&&project.production.referencePurpose!=='style'&&!project.production.design?.characters.length){
    throw new Error('先に準備でキャラクターを含む企画を保存してください。');
   }
   const revise=mode==='revise';
   const slot=slotOverride??session.slot;
   const part=mode==='consult'||slot===characterSlot?undefined:mode==='generate'?pairedPart(project,slot.id):savedPart(project,slot.id);
   if(revise&&!hasPartDesign(part))throw new Error('保存済みの個別設計がありません。');
   const menuPair=mode==='consult'?pairIds(slot.id)?.map(id=>slots.find(item=>item.id===id)):undefined;
   const source=mode==='consult'&&!menuPair?withPart(project,session.slot.id,undefined):project;
   const pair=menuPairId(slot.id);
   const attachOff=mode==='generate'&&pair&&slot.id.endsWith('-on')&&offReference.checked&&project.images[pair+'-off']?.blob;
   const result=imagePrompt(source,slot,{part,revise,generate:mode==='generate',useReference:reference.checked,offReference:Boolean(attachOff),menuPair});
   if(isWorkspace()&&result.consultation){
    session.consulted=true;
    get('import').open=true;
    updateWorkspace();
   }
   const attach=(result.reference?' 登録済みの参照シートを添付してください。':'')+(attachOff?' 登録済みのOFF画像を添付してください。':'');
   get('download-character').hidden=!result.reference;
   try{
    await navigator.clipboard.writeText(result.text);
    if(session!==pending)return;
    status.textContent='コピーしました。ChatGPTに貼り付けてください。'+attach;
    if(isWorkspace()&&mode==='generate'&&!result.consultation){
     session.generatedPrompt=true;
     updateWorkspace();
    }
   }catch{
    if(session!==pending)return;
    fallback.value=result.text;
    fallback.hidden=false;
    fallback.focus();fallback.select();
    status.textContent='選択した指示文を手動でコピーしてください。'+attach;
   }
  }catch(error){status.textContent=error.message;}
 }
 get('download-character').addEventListener('click',()=>downloadCharacterSheet(activeProject()?.production.characterSheet));
 function generate(slot){
  if(!slot)return;
  copyWithDesignCheck(activeProject(),slot.id,()=>copyPrompt('generate',slot),openPartDesign);
 }
 get('copy-on').addEventListener('click',()=>{
  if(!isWorkspace())return;
  const slot=slots.find(slot=>slot.id===menuPairId(session.slot.id)+'-on');
  generate(slot);
 });
 get('switch-side').addEventListener('click',()=>{
  if(!isWorkspace())return;
  const slot=slots.find(slot=>slot.id===menuPairId(session.slot.id)+(session.slot.id.endsWith('-on')?'-off':'-on'));
  if(slot)open(slot);
 });
 copy.addEventListener('click',()=>{
  const pair=session&&menuPairId(session.slot.id);
  generate(pair?slots.find(slot=>slot.id===pair+'-off'):session?.slot);
 });
 consult.addEventListener('click',()=>copyPrompt('consult'));
 copyRevision.addEventListener('click',()=>copyPrompt('revise'));

 document.getElementById('design-character-prompt').addEventListener('click',event=>open(characterSlot,event.currentTarget));
 function init(){
  get('tools').append(document.getElementById('production-tools'));
  for(const slot of slots){
   const card=document.querySelector('[data-slot="'+slot.id+'"]');
   const button=document.createElement('button');
   button.type='button';button.className='part-open';button.textContent='この画像を作る';
   button.setAttribute('aria-label',slot.label+'を作る');
   button.addEventListener('click',()=>open(slot,button));
   const draftStatus=document.createElement('p');
   draftStatus.className='part-edit-status';draftStatus.hidden=true;
   draftStatus.textContent='編集中の内容あり';
   card.append(draftStatus,button);
  }
 };
 function sync(project){
  if(previewSlots)renderIcons(editingProject(),previewSlots);
  if(isWorkspace()&&(project?.id!==session.project.id||
   session.slot.id.startsWith('passcode')&&!activeSlots(project).some(slot=>slot.id===session.slot.id)))leaveWorkspace();
  for(const {id} of slots){
   const record=project&&readPartState(partDraftKey(project.id,id));
   const label=slotCard(id)?.querySelector('.part-edit-status');
   if(label)label.hidden=!(record?.fields||record?.json);
  }
  if(!isWorkspace())return;
  session.project=project;
  setupGuideButton(get('talk-guide'),session.slot.id,savedPart(project,session.slot.id)?.placement);
  refreshSubmission();
  if(!session.saving&&!same(session.base,baseline(project,session.slot.id))){
   const hadDraft=session.edited||Boolean(importInput.value);
   if(hadDraft){
    session.conflict=true;
    resetImportReview();
   }else{
    session.saved=savedPart(project,session.slot.id);
    session.base=baseline(project,session.slot.id);
    session.conflict=false;
    fillFields(project,session.saved);
   }
   keepDraft();
  }
  update();
 }
 function restore(project){
  const state=readPartState('view');
  const slot=state&&project&&state.projectId===project.id&&activeSlots(project).find(item=>item.id===state.slotId);
  if(!slot)return false;
  open(slot,undefined,state);
  return true;
 }
 function openBackgroundEditor(id){
  open(slots.find(slot=>slot.id===id));
  if(isWorkspace()&&session.slot.id===id){
   if(document.body.dataset.workflowStage!=='create')openStage('create');
   framing(activeProject(),id);
  }
 }
 return {openFrame:framing,openIcons,init,sync,restore,refreshSubmission,prepareReload:()=>keepDraft()&&rememberView(),openBackgroundEditor,showList:()=>leaveWorkspace(),openById:id=>{const slot=slots.find(item=>item.id===id);if(slot)open(slot);}};
}
