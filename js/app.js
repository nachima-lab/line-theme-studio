import {synchronize,sourceFor,shadow} from './silhouette.js';
import {updatePaletteAction,changedTargetMessage} from './sheet-review.js';
import {setupPreviewEdits} from './preview-edit.js';
import {projectLabel,setupRecent} from './studio-home.js';
import {setupThemeSheetPanel} from './theme-sheet-panel.js';
import {withPasscodeMode,importProfile,applySheetAdjustments,themeProject,hasSheetWorkspace} from './theme-sheet.js';
import {initialColorVariant,resetVariantPalette,variantImageProgress} from './color-variant.js';
import {setupColorVariantPanel} from './color-variant-panel.js';
import {prepareUpdate,setupAppUpdate} from './app-update.js';
import {resetTalkFrames} from './talk-padding.js';
import {backgroundFrameField,CROP_FILES} from './export-spec.js';
import {setupStateDerivation} from './state-derivation.js';
import {setupTalkBackgroundColor} from './talk-background-color.js';
import {setupProductionList,nextImage,menuPairId} from './production-list.js';
import {setupPartPanel} from './part-panel.js';
import {setupDesignPanel} from './design-panel.js';
import {setupSalesPanel} from './sales-panel.js';
import {setupWorkflowTabs} from './workflow-tabs.js';
import {setupWorkflowProgress} from './workflow-progress.js';
import {loadSkins,groupedSkins,color} from './skins.js';
import {renderPreview} from './preview.js';
import {IMAGE_ACCEPT,ALL_SLOTS,createProject,duplicateProject,defineCollection,loadCollection,saveCollection,parseLegacyJson} from './store.js';
import {exportZip,importZip} from './backup-zip.js';
import {makeWorkingPreview} from './image-preview.js';
import {createRecoverablePreview} from './recoverable-preview.js';
import {setupExportPanel} from './export-panel.js';
import {setupPreviewTabs} from './preview-tabs.js';
import {setupExtraPreviews} from './extra-previews.js';
import {setupProductionPanel} from './production-panel.js';

let skins=[],skinIds=[],collection,revision;
let saveQueue=Promise.resolve(),imageQueue=Promise.resolve();
let dirty=false,busy=false,saveError=null;
const groupsEl=document.getElementById('skin-groups');
const palette=document.getElementById('palette-picker');
const paletteToggle=document.getElementById('palette-toggle');
function updatePaletteToggle(){
 paletteToggle.textContent=palette.hidden?'配色を変更':'配色一覧を閉じる';
 paletteToggle.setAttribute('aria-expanded',String(!palette.hidden));
}
paletteToggle.addEventListener('click',()=>{
 palette.hidden=!palette.hidden;
 updatePaletteToggle();
});

const menuSlotsEl=document.getElementById('menu-slots');
const main=document.querySelector('main');
const editors=main.querySelectorAll('.preview-section,.assets-section,.production-section:not(#design-panel):not(#production-tools),.workflow-shortcuts');
const assetViews=new Map(),pendingImages=new Map();
const statusEl=document.getElementById('save-status');
const partImageStatus=document.getElementById('part-image-save-status');
const input=document.getElementById('background-input');
const chooseBackground=document.getElementById('choose-background');
const removeButton=document.getElementById('remove-background');
const exportButton=document.getElementById('export-backup');
const backupToggle=document.getElementById('project-backup-toggle');
const backupPanel=document.getElementById('project-backup');
backupToggle.addEventListener('click',()=>{
 backupPanel.hidden=!backupPanel.hidden;
 backupToggle.setAttribute('aria-expanded',String(!backupPanel.hidden));
});
const importInput=document.getElementById('import-backup');
const chooseBackup=document.getElementById('choose-backup');
const list=document.getElementById('project-list');
const newButton=document.getElementById('new-project');
const renameButton=document.getElementById('rename-project');
const duplicateButton=document.getElementById('duplicate-project');
const variantButton=document.getElementById('variant-create');
const deleteButton=document.getElementById('delete-project');
let draftPreview;
const editingProject=()=>draftPreview??activeProject();
async function commitAdjustment(id,build,complete){
 if(!draftPreview)return commitDesign(id,build,complete);
 try{
  if(draftPreview.id!==id)throw new Error('シートを開き直してください。');
  await themeSheet.adjust(draftPreview,build(draftPreview));
  partPanel.refreshSubmission();
 }catch(error){complete(false,error);return;}
 complete(true);
}
let sheetView,sheetDialog=false;
const sheetEdits=setupPreviewEdits({
 bar:document.getElementById('theme-sheet-edits'),
 openFrame(project,id,os,button){
  sheetDialog=true;
  draftPreview=project;
  partPanel.openFrame(project,id,os,button,()=>{
   sheetDialog=false;
   draftPreview=undefined;
  });
 },
 activeProject:()=>sheetView,
 savedProject:activeProject,
 openIcons:(...args)=>partPanel.openIcons(...args),
 onOpen(){sheetDialog=true;draftPreview=sheetView;},
 onClose(){sheetDialog=false;draftPreview=undefined;}
});
const extraPreviews=setupExtraPreviews({
 editable:id=>!draftPreview||Boolean(themeSheet.preview()?.items[id]),
 activeProject:editingProject,
 savedProject:activeProject,
 openFrame:(...args)=>partPanel.openFrame(...args),
 openIcons:(...args)=>partPanel.openIcons(...args)
});
let checkingHistory=false;
function refreshCheck(){
 const checking=document.body.dataset.workflowStage==='check';
 const pending=checking&&!checkingHistory&&document.body.dataset.method==='sheet'?themeSheet.preview():null;
 draftPreview=undefined;
 let project=activeProject();
 if(pending){
  project=withSheetImages(pending.project,pending);
  draftPreview=project;
  palette.hidden=true;
  updatePaletteToggle();
 }
 document.getElementById('theme-sheet-check-apply').hidden=!pending;
 document.getElementById('theme-sheet-check-cancel').hidden=!pending;
 const gallery=document.getElementById('theme-sheet-check-images');
 gallery.hidden=!pending;
 const results=document.getElementById('theme-sheet-results');
 if(pending)gallery.append(results);
 else document.getElementById('theme-sheet-summary').after(results);
 const note=document.getElementById('sheet-preview-note');
 note.hidden=!pending;
 note.textContent=pending?themeSheet.description():'';
 document.querySelector('.preview-section').hidden=!project;
 updatePaletteAction(paletteToggle,document.getElementById('palette-reason'),pending);
 document.getElementById('talk-color-settings').inert=Boolean(pending);
 renderTalkColor(project);
 if(project)chooseSkin(project.skinId,false);
 extraPreviews.renderProject(project);
}
const openStage=setupWorkflowTabs(stage=>{
 document.getElementById('theme-sheet-check-status').textContent='';
 if(stage!=='check')checkingHistory=false;
 if(stage==='sheet')themeSheet.render(collection.projects);
 refreshCheck();
 extraPreviews.setActive(stage==='check');
 partPanel.refreshSubmission();
});
const diagnosticLink=document.getElementById('image-diagnostic-link');
const visibleErrors='[data-image-error],#background-preview-error:not([hidden]),#production-character-error:not([hidden]),#passcode-preview-error:not([hidden]),#menu-preview-error:not([hidden])';
new MutationObserver(()=>{
 const hidden=!document.querySelector(visibleErrors);
 if(diagnosticLink.hidden!==hidden)diagnosticLink.hidden=hidden;
}).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden','data-image-error']});
const renderTalkColor=setupTalkBackgroundColor(talkBackgroundColor=>updateProject({talkBackgroundColor}));
const renderSales=setupSalesPanel({save:sales=>updateProject({sales})});
const renderDerivation=setupStateDerivation(ALL_SLOTS,commitDesign);
const renderProduction=setupProductionPanel({save:production=>updateProject({production}),setImage});
const renderDesign=setupDesignPanel({slots:ALL_SLOTS,commit:commitDesign,canCopySaved:()=>!dirty&&!busy,openProduction:()=>openStage('create')});
function openPartDesign(){
 if(document.body.dataset.method!=='sheet')openStage.resume('sheet');
 else if(document.body.dataset.workflowStage!=='sheet')openStage('sheet');
 document.getElementById('bulk-parts').open=true;
 const heading=document.getElementById('bulk-heading');
 heading.focus({preventScroll:true});
 heading.scrollIntoView({block:'start'});
}
document.getElementById('design-bulk').addEventListener('click',openPartDesign);
const partPanel=setupPartPanel({openPartDesign,editingProject,commitAdjustment,slots:ALL_SLOTS,activeProject,commit:commitDesign,openStage,nextImage,
 openMenuPreview(slot,os){
  selectPreviewTab('menu');
  extraPreviews.showMenuIcon(slot,os);
  productionList.selectPreview('menu',slot);
  openStage('check');
 }});
const productionList=setupProductionList({openPartDesign,openStage,selectTool,toggleRedo,openPart:partPanel.openById,commitMenuSheets});
const variantPanel=setupColorVariantPanel({slots:ALL_SLOTS,commit:commitDesign,
 openMenuSheets(){
  partPanel.showList();
  openStage('create');
  document.querySelector('.menu-assets').open=true;
  document.getElementById('menu-icon-sheet-open').click();
 }});
const recent=setupRecent(async (id,method)=>{
 if(!await activateSheetProject(id))return;
 const sheet=themeSheet.hasContent(id)||(!method&&hasSheetWorkspace(activeProject()));
 openStage.resume(sheet?'sheet':method??'single');
});
document.getElementById('more-projects').onclick=()=>openStage.resume(themeSheet.hasContent()?'sheet':'single',true);

async function beginWork(method){
 if(!activeProject())return true;
 if(method==='sheet'&&themeSheet.hasContent()){
  if(confirm(themeSheet.description()+'\nシートに下書きがあります。新しく始める前に、下書きを開いて内容を確認しますか？')){
   const id=themeSheet.draftId();
   if(collection.projects.some(project=>project.id===id)&&!await activateSheetProject(id))return false;
   openStage.resume('sheet');
  }
  return false;
 }
 const name=prompt('新しい作品名','作品 '+(collection.projects.length+1))?.trim();
 if(!name)return false;
 const project=createProject(name);
 await changeCollection(()=>defineCollection([...collection.projects,project],project.id),method);
 return activeProject()?.id===project.id;
}

async function activateSheetProject(id){
 if(collection.activeId!==id)await changeCollection(()=>defineCollection(collection.projects,id));
 return collection.activeId===id;
}

const themeSheet=setupThemeSheetPanel({
 commitDesign,openPartDesign,
 ensureProject:async project=>{
  const exists=collection.projects.find(item=>item.id===project.id);
  if(exists)project=await synchronize(exists,project);
  const projects=exists?collection.projects.map(item=>item.id===project.id?project:item):[...collection.projects,project];
  await changeCollection(()=>defineCollection(projects,project.id));
  return collection.activeId===project.id;
 },
 activateProject:activateSheetProject,
 activeProject,
 commit:registerThemeSheet,
 onDraftChange(id){
  const project=activeProject();
  openStage.setLinked(hasSheetWorkspace(project,id===project?.id?id:undefined));
  const pending=themeSheet.preview();
  const locked=pending?.project.id===project?.id&&Boolean(pending)&&
   Object.keys(pending.items).some(id=>id.startsWith('passcode'));
  passcodeMode.disabled=locked;
  document.getElementById('passcode-mode-note').hidden=!locked;
  sheetView=pending?withSheetImages(pending.project,pending):undefined;
  if(sheetDialog)draftPreview=sheetView;
  sheetEdits(sheetView,Object.keys(pending?.items??{}),'ios');
  if(document.body.dataset.workflowStage==='check')refreshCheck();
 },
 async checkProject(id){
  if(await activateSheetProject(id)){
   checkingHistory=true;
   openStage('check');
  }
 }
});
const selectPreviewTab=setupPreviewTabs(tab=>{
 extraPreviews.select(tab);
 productionList.selectPreview(tab);
});
const renderProgress=setupWorkflowProgress();
const renderExport=setupExportPanel({
 previewSettings:()=>draftPreview?.exportSettings,
 adjustPreview(key,value){
  if(!draftPreview)return false;
  commitAdjustment(draftPreview.id,current=>({...current,exportSettings:{...current.exportSettings,[key]:value}}),
   (success,error)=>{document.getElementById('theme-sheet-check-status').textContent=success?'調整を反映しました。':error.message;});
  return true;
 },
 saveSettings:exportSettings=>updateProject({exportSettings}),renderProgress,
 runOperation:(message,operation)=>runOperation(message,()=>{
  if(activeProject()?.colorVariant&&saveError)throw saveError;
  return operation();
 }),
 openBackgroundEditor:id=>partPanel.openBackgroundEditor(id)
});

const backgroundThumbnail=document.getElementById('background-thumbnail');
const backgroundError=document.getElementById('background-preview-error');
const backgroundPreview=createRecoverablePreview({
 label:'トーク背景',background:true,
 attach:(_,url)=>{
  backgroundThumbnail.style.backgroundImage=url?'url("'+url+'")':'none';
  backgroundThumbnail.textContent=url?'':'画像未登録';
 },
 report:message=>{backgroundError.textContent=message;backgroundError.hidden=!message;if(message)backgroundThumbnail.textContent=message;},
 savePreview:(projectId,item,preview)=>savePreviewRepair('talkBackground',projectId,item,preview)
});

function retryFailedPreviews(){
 backgroundPreview.retry();
 for(const view of assetViews.values())view.display.retry();
 extraPreviews.retryFailed();
 renderProduction.retryFailed();
}
window.addEventListener('pageshow',retryFailedPreviews);
document.addEventListener('visibilitychange',()=>{
 if(document.visibilityState==='visible')retryFailedPreviews();
});

function status(message,error=false){
 statusEl.textContent=message;
 partImageStatus.textContent=message;
 statusEl.classList.toggle('save-error',error);
}

function activeProject(){
 return collection.projects.find(project=>project.id===collection.activeId);
}

function queueSave(){
 const snapshot=collection;
 dirty=true;
 status('保存中…');
 saveQueue=saveQueue.then(async()=>{
  try{
   revision=await saveCollection(snapshot,revision);
   recent.saved(snapshot);
   if(snapshot===collection){
    dirty=false;
    saveError=null;
    if(!busy)status('自動保存済み');
   }
  }catch(error){
   saveError=error;
   if(!busy)status('自動保存に失敗しました。'+error.message,true);
  }
 });
}

async function runOperation(message,operation){
 if(busy||!collection)return;
 busy=true;
 main.inert=true;
 status(message);
 try{
  await imageQueue;
  await saveQueue;
  const result=await operation();
  status(result+(saveError?' 自動保存に失敗しました。'+saveError.message:''),Boolean(saveError));
 }catch(error){
  const extra=saveError&&saveError!==error?' 自動保存にも失敗しました。'+saveError.message:'';
  status('操作に失敗しました。'+error.message+extra,true);
 }finally{
  busy=false;
  main.inert=false;
  list.value=collection.activeId??'';
 }
}

async function commitCollection(next,method){
 revision=await saveCollection(next,revision);
 if(next.projects!==collection.projects)recent.saved(next,method);
 collection=next;
 dirty=false;
 saveError=null;
 renderCollection();
}

function changeCollection(build,method){
 return runOperation('作品を更新中…',async()=>{
  if(dirty){
   try{revision=await saveCollection(collection,revision);dirty=false;saveError=null;}
   catch(error){saveError=error;throw error;}
  }
  await commitCollection(build(),method);
  return '自動保存済み';
 });
}

async function commitDesign(projectId,build,complete){
 if(busy||!collection){complete(false);return;}
 let success=false,failure;
 await runOperation('設計情報を保存中…',async()=>{
  try{
   if(saveError)throw saveError;
   const project=activeProject();
   if(project?.id!==projectId)throw new Error('対象の作品を開き直してください。');
   const updated=await synchronize(project,resetVariantPalette(project,build(project)));
   const next=defineCollection(collection.projects.map(item=>item.id===projectId?updated:item),projectId);
   await commitCollection(next);
   success=true;
   return '自動保存済み';
  }catch(error){failure=error;throw error;}
 });
 complete(success,failure);
}

function updateProject(changes){
 const current=activeProject();
 const updated=resetVariantPalette(current,{...current,...changes});
 collection=defineCollection(collection.projects.map(project=>project.id===updated.id?updated:project),updated.id);
 queueSave();
 renderExport(updated);
 extraPreviews.renderProject(updated);
 renderTalkColor(updated);
 renderProduction(updated);
 renderDerivation(updated);
 variantPanel.render(updated);
 renderDesign(updated);
 productionList.render(updated);
 partPanel.sync(updated);
 if(changes.sales&&list.selectedOptions[0])list.selectedOptions[0].text=projectLabel(updated);
 renderSales(updated,skins.find(s=>s.id===updated.skinId)?.displayName);
}

function savePreviewRepair(slotId,projectId,item,preview){
 const project=activeProject();
 if(!project||busy||project.id!==projectId||pendingImages.has(slotId)||project.images[slotId]!==item)return;
 const updated={...project,images:{...project.images,[slotId]:{...item,preview}}};
 collection=defineCollection(collection.projects.map(candidate=>candidate.id===project.id?updated:candidate),project.id);
 queueSave();
}

function showBackground(){
 const project=activeProject(),item=project?.images.talkBackground;
 backgroundPreview.show(project,item);
 document.getElementById('background-status').textContent=item?'背景画像：'+item.name:'背景画像：未登録';
 chooseBackground.textContent=item?'別の画像に差し替え':'画像を選んで登録';
 removeButton.hidden=!item;
}

function toggleRedo(slotId){
 const project=activeProject();
 if(busy||!project?.images[slotId])return;
 const {production}=project;
 const redo=new Set(production.design?.redo);
 if(redo.has(slotId))redo.delete(slotId);
 else redo.add(slotId);
 updateProject({production:{...production,design:{...production.design,redo:[...redo]}}});
}

function selectTool(id,method){
 const tools=document.getElementById('production-tools');
 if(!renderProduction.selectSource(id,method))return;
 document.getElementById('part-tools').hidden=false;
 tools.hidden=false;
 tools.scrollIntoView({block:'start'});
}

function imageChanges(project,slotId,item,{rememberOriginal=false,replacement=false,imported=false}={}){
 const images={...project.images};
 const undo={...project.production.undo};
 if(rememberOriginal&&images[slotId])undo[slotId]=images[slotId];
 else delete undo[slotId];
 if(item)images[slotId]=item;
 else delete images[slotId];
 const production={...project.production,undo};
 if((replacement||!item)&&production.design?.redo.includes(slotId)){
  production.design={...production.design,redo:production.design.redo.filter(id=>id!==slotId)};
 }
 const pair=menuPairId(slotId);
 if(replacement&&item&&pair&&slotId.endsWith('-off')&&project.images[slotId]&&images[pair+'-on']){
  const redo=new Set(production.design?.redo);
  redo.add(pair+'-on');
  production.design={...production.design,redo:[...redo]};
 }
 const existingProgress=project.colorVariant?.replaced.includes(slotId);
 const editOfReplacement=existingProgress&&(rememberOriginal||project.production.undo[slotId]===item);
 const changes={images,production,...variantImageProgress(project,[[slotId,item]],{imported:imported||editOfReplacement})};
 if(slotId==='talkBackground'&&project.talkPadding&&item?.blob!==project.images.talkBackground?.blob){
  changes.talkPadding=undefined;
  changes.exportSettings=resetTalkFrames(project.exportSettings);
 }
 const frameField=backgroundFrameField(slotId);
 if(frameField&&replacement&&item){
  const keys=[frameField,...CROP_FILES.filter(file=>file.slot===slotId).map(file=>file.name)];
  if(keys.some(key=>Object.hasOwn(project.exportSettings??{},key))){
   changes.exportSettings={...project.exportSettings};
   for(const key of keys)delete changes.exportSettings[key];
  }
 }
 return changes;
}

function setImage(slotId,item,options){
 pendingImages.delete(slotId);
 const current=activeProject(),design=current.production.design;
 if((slotId.startsWith('menu-')&&design?.menuIconMode==='silhouette')||
    (slotId.startsWith('passcode')&&design?.passcodeSilhouette)){
  return commitDesign(current.id,p=>({...p,...imageChanges(p,slotId,item,options)}),()=>{});
 }
 updateProject(imageChanges(current,slotId,item,options));
 if(item)partPanel.refreshSubmission(slotId);
 if(slotId==='talkBackground')showBackground();
 else renderAssetSlot(slotId);
}

function commitMenuSheets(original,entries,complete){
 commitDesign(original.id,current=>{
  if(entries.some(([id])=>current.images[id]?.blob!==original.images[id]?.blob)){
   throw new Error('対象の画像が更新されました。画面を開き直してください。');
  }
  return entries.reduce((project,[id,image])=>({
   ...project,...imageChanges(project,id,image,{replacement:true,imported:true})
  }),current);
 },complete);
}

function withSheetImages(updated,{items,adjustments}){
 const entries=Object.entries(items);
 entries.sort(([a],[b])=>Number(a.endsWith('-on'))-Number(b.endsWith('-on')));
 for(const [id,image] of entries)updated={...updated,...imageChanges(updated,id,image,{replacement:true,imported:true})};
 if(updated.colorVariant&&updated.production.design?.menuIconMode==='derived'){
  const imported=new Set(entries.map(([id])=>id));
  for(const [id,image] of entries){
   const on=id.replace(/-off$/,'-on');
   if(id.startsWith('menu-')&&on!==id&&imported.has(on)){
    updated={...updated,...variantImageProgress(updated,[[id,image]],{derivedFrom:on})};
   }
  }
 }
 return applySheetAdjustments(updated,adjustments);
}

async function registerThemeSheet(draft,before){
 let failure,success=false;
 await runOperation('作品に画像を入れています…',async()=>{
  try{
   if(saveError)throw saveError;
   const existing=collection.projects.find(project=>project.id===draft.id);
   if((collection.activeId&&collection.activeId!==draft.id)||existing!==before||(draft.existing&&!existing)){
    const name=existing?.name??before?.name??draft.targetName??'新しい作品';
    throw new Error(changedTargetMessage(name,Boolean(existing)));
   }
   let updated=themeProject(draft,existing);
   if(existing)updated=resetVariantPalette(existing,updated);
   updated=withSheetImages(updated,draft);
   updated=await synchronize(existing??{images:{},production:{}},updated);
   const projects=existing?collection.projects.map(project=>project===existing?updated:project):[...collection.projects,updated];
   await commitCollection(defineCollection(projects,updated.id));
   success=true;
   return '作品に画像を入れました';
  }catch(error){failure=error;throw error;}
 });
 if(!success)throw failure??new Error('作品の保存が終わってから再度お試しください。');
}

function selectImage(slotId,fileInput){
 const file=fileInput.files?.[0];
 fileInput.value='';
 if(!file||busy||!activeProject())return;
 if(!IMAGE_ACCEPT.split(',').includes(file.type)){
  alert('PNG・JPEG・WebP・HEIC画像を選んでください');
  return;
 }
 const request={},projectId=collection.activeId;
 pendingImages.set(slotId,request);
 const isCurrent=()=>pendingImages.get(slotId)===request&&collection.activeId===projectId;
 // 大きな画像を同時にデコードしない。
 imageQueue=imageQueue.then(async()=>{
  if(!isCurrent())return;
  try{
   const item=slotId.startsWith('profile')?await importProfile(file):{name:file.name,blob:file,preview:await makeWorkingPreview(file)};
   if(!isCurrent())return;
   // This queue is awaited by runOperation, so never start a nested commit here.
   const off=slotId.replace(/-on$/,'-off').replace(/^passcodeOn/,'passcodeOff');
   const pair=sourceFor(activeProject().production.design,off);
   if(pair?.id===slotId){
    const muted=await shadow(item,pair.color,off);
    if(!isCurrent())return;
    const p=activeProject(),changes=imageChanges(p,slotId,item,{replacement:true,imported:true});
    changes.images[off]=muted;
    delete changes.production.undo[off];
    Object.assign(changes,variantImageProgress({...p,...changes},[[off,muted]],{imported:true}));
    pendingImages.delete(slotId);
    updateProject(changes);
    renderAssetSlot(slotId);renderAssetSlot(off);
    themeSheet.render(collection.projects);
   }else if(!pair)setImage(slotId,item,{replacement:true,imported:true});
  }catch{
   if(isCurrent())alert('画像を読み込めませんでした。PNGまたはJPEGをお試しください。');
  }finally{
   if(isCurrent())pendingImages.delete(slotId);
  }
 });
}

function removeImage(slotId){
 pendingImages.delete(slotId);
 setImage(slotId,null);
}

function renderAssetSlot(slotId){
 const view=assetViews.get(slotId);
 const project=activeProject(),item=project?.images[slotId];
 view.display.show(project,item);
 if(!item)view.preview.textContent=slotId==='menuBackground'?'任意・未登録':'画像未登録';
 view.name.textContent=item?.name??'';
 const action=item?'別の画像に差し替え':'画像を選んで登録';
 view.upload.textContent=action;
 view.upload.setAttribute('aria-label',view.label+'の'+action);
 view.remove.hidden=!item;
}

function initAssetSlots(){
 const surfaces=document.getElementById('asset-surfaces');
 const passcode=document.getElementById('asset-passcode');
 const profile=document.getElementById('asset-profile');
 let menuPair;
 for(const slot of ALL_SLOTS){
  if(slot.id==='talkBackground')continue;
  const card=document.createElement('article');card.className='asset-card';card.dataset.slot=slot.id;
  const menu=slot.id.startsWith('menu-');
  if(menu&&slot.id.endsWith('-off')){
   const pair=document.createElement('section');
   pair.className='menu-pair';
   const label=document.createElement('h3');
   label.textContent=slot.label.replace(/^メニューアイコン /,'').replace(/ OFF$/,'');
   menuPair=document.createElement('div');menuPair.className='menu-pair-cards';
   pair.append(label,menuPair);menuSlotsEl.append(pair);
  }
  const heading=document.createElement('h4');
  heading.textContent=menu?(slot.id.endsWith('-off')?'OFF':'ON'):slot.label;
  const preview=document.createElement('div');preview.className='asset-preview';
  const name=document.createElement('p');name.className='asset-filename';name.setAttribute('aria-live','polite');
  const controls=document.createElement('div');controls.className='asset-controls';

  const fileInput=document.createElement('input');
  fileInput.type='file';fileInput.accept=IMAGE_ACCEPT;fileInput.hidden=true;
  fileInput.addEventListener('change',()=>selectImage(slot.id,fileInput));
  const upload=document.createElement('button');upload.type='button';upload.className='asset-upload';
  upload.addEventListener('click',()=>fileInput.click());

  const remove=document.createElement('button');remove.type='button';remove.className='asset-remove';
  remove.textContent='この作品から画像を外す';
  remove.setAttribute('aria-label',slot.label+'の画像を外す');
  remove.addEventListener('click',()=>{removeImage(slot.id);upload.focus();});

  controls.append(upload,fileInput,remove);
  card.append(heading,preview,name,controls);
  const container=menu?menuPair:slot.id.startsWith('passcode')?passcode:slot.id.startsWith('profile')?profile:surfaces;
  container.append(card);
  const display=createRecoverablePreview({
   label:slot.label,
   attach:image=>preview.replaceChildren(...(image?[image]:[])),
   report:message=>{preview.toggleAttribute('data-image-error',Boolean(message));if(message)preview.textContent=message;},
   savePreview:(projectId,item,copy)=>savePreviewRepair(slot.id,projectId,item,copy)
  });
  assetViews.set(slot.id,{label:slot.label,preview,name,upload,remove,display});
 }
}

function chooseSkin(id,save=true){
 const skin=skins.find(candidate=>candidate.id===id);
 if(!skin)return;
 if(save)updateProject({skinId:id});
 renderPreview(skin);
 extraPreviews.renderSkin(skin);
 for(const button of groupsEl.querySelectorAll('.skin-tile')){
  button.setAttribute('aria-pressed',String(button.dataset.skinId===id));
 }
}

function tile(skin){
 const button=document.createElement('button');button.type='button';button.className='skin-tile';button.dataset.skinId=skin.id;button.setAttribute('aria-pressed','false');button.setAttribute('aria-label',skin.displayName+'を選択');
 const sample=document.createElement('div');sample.className='tile-sample';sample.style.backgroundColor=color(skin,'tileSurface');
 const strip=document.createElement('div');strip.className='tile-strip';strip.style.backgroundColor=color(skin,'header');
 for(const side of ['other','own']){const circle=document.createElement('span');circle.className='tile-circle';circle.textContent='T';circle.style.backgroundColor=color(skin,side==='other'?'otherBubble':'ownBubble');circle.style.color=color(skin,side==='other'?'textOnOtherBubble':'textOnOwnBubble');strip.append(circle);}
 sample.append(strip);const label=document.createElement('span');label.className='tile-name';label.textContent=skin.displayName;button.append(sample,label);
 button.addEventListener('click',()=>{
  chooseSkin(skin.id);
  palette.hidden=true;
  paletteToggle.focus({preventScroll:true});
  paletteToggle.scrollIntoView({block:'nearest'});
  updatePaletteToggle();
 });
 return button;
}
const passcodeMode=document.getElementById('passcode-mode');
passcodeMode.addEventListener('change',()=>{
 const project=activeProject(),mode=passcodeMode.value;
 if(project)void commitDesign(project.id,current=>withPasscodeMode(current,mode),ok=>{
  if(!ok)passcodeMode.value=activeProject()?.production.design?.passcodeMode??'common';
 });
});

function renderCollection(){
 passcodeMode.value=activeProject()?.production.design?.passcodeMode??'common';
 recent.render(collection);
 list.replaceChildren(...collection.projects.map(project=>new Option(projectLabel(project),project.id)));
 const project=activeProject();
 list.value=project?.id??'';
 document.getElementById('current-project').textContent=project?.name??'';
 if(!project&&document.body.dataset.method==='single')document.getElementById('projects').open=true;
 list.disabled=renameButton.disabled=duplicateButton.disabled=deleteButton.disabled=variantButton.disabled=!project;
 document.getElementById('empty-projects').hidden=Boolean(project);
 for(const section of editors)section.hidden=!project;
 for(const button of groupsEl.querySelectorAll('.skin-tile'))button.disabled=!project;
 if(project)chooseSkin(project.skinId,false);
 renderExport(project);
 extraPreviews.renderProject(project);
 renderTalkColor(project);
 renderProduction(project,true);
 renderDerivation(project);
 variantPanel.render(project);
 renderDesign(project);
 productionList.render(project);
 partPanel.sync(project);
 renderSales(project,skins.find(s=>s.id===project?.skinId)?.displayName);
 showBackground();
 for(const slotId of assetViews.keys())renderAssetSlot(slotId);
 themeSheet.render(collection.projects);
}

async function init(){
 let openingSavedWorks=false;
 try{
  skins=await loadSkins();
  skinIds=skins.map(skin=>skin.id);
  const skinFilter=document.getElementById('skin-filter');
  skinFilter.addEventListener('change',()=>{
   for(const section of groupsEl.children)section.hidden=Boolean(skinFilter.value)&&section.dataset.group!==skinFilter.value;
  });
  for(const {group,skins:items} of groupedSkins(skins)){
   skinFilter.add(new Option(group,group));
   const section=document.createElement('section');
   const heading=document.createElement('h3');heading.className='group-heading';heading.textContent=group+' ('+items.length+')';
   const grid=document.createElement('div');grid.className='tiles';grid.append(...items.map(tile));
   section.dataset.group=group;section.append(heading,grid);groupsEl.append(section);
  }
  openingSavedWorks=true;
  ({collection,revision}=await loadCollection(skinIds));
  openingSavedWorks=false;
  initAssetSlots();
  partPanel.init();
  productionList.init();
  renderCollection();
  await themeSheet.init(collection.projects);
  openStage.init(()=>partPanel.restore(activeProject()),beginWork);
  newButton.disabled=exportButton.disabled=chooseBackup.disabled=false;
  status('自動保存が有効です');
 }catch(error){
  const message=document.getElementById('load-error');
  message.hidden=false;
  message.toggleAttribute('data-image-error',openingSavedWorks);
  message.textContent='作品を開けませんでした。'+error.message;
  status('初期化に失敗しました',true);
 }
}

list.addEventListener('change',()=>{
 const id=list.value;
 changeCollection(()=>defineCollection(collection.projects,id));
});
newButton.addEventListener('click',()=>{
 const name=prompt('新しい作品名','作品 '+(collection.projects.length+1))?.trim();
 if(!name)return;
 const project=createProject(name);
 changeCollection(()=>defineCollection([...collection.projects,project],project.id));
});
variantButton.addEventListener('click',async()=>{
 if(!renderDesign.prepareReload()||!partPanel.prepareReload()||renderProduction.hasPendingEdits()){
  status('編集中の内容を保存するか閉じてから、色違いを作ってください。',true);
  return;
 }
 let copyId;
 await changeCollection(()=>{
  const copy={...duplicateProject(activeProject()),colorVariant:initialColorVariant(activeProject())};
  copyId=copy.id;
  return defineCollection([...collection.projects,copy],copy.id);
 });
 if(copyId&&activeProject()?.id===copyId)variantPanel.edit(activeProject());
});
duplicateButton.addEventListener('click',()=>changeCollection(()=>{
 const copy=duplicateProject(activeProject());
 return defineCollection([...collection.projects,copy],copy.id);
}));
renameButton.addEventListener('click',()=>{
 const name=prompt('作品名',activeProject().name)?.trim();
 if(!name||name===activeProject().name)return;
 changeCollection(()=>defineCollection(collection.projects.map(project=>
  project.id===collection.activeId?{...project,name}:project),collection.activeId));
});
deleteButton.addEventListener('click',()=>{
 const project=activeProject();
 if(!confirm('「'+project.name+'」を削除しますか？'))return;
 changeCollection(()=>{
  const projects=collection.projects.filter(item=>item.id!==project.id);
  return defineCollection(projects,projects[0]?.id??null);
 });
});

input.accept=IMAGE_ACCEPT;
chooseBackground.addEventListener('click',()=>input.click());
input.addEventListener('change',()=>selectImage('talkBackground',input));
removeButton.addEventListener('click',()=>{removeImage('talkBackground');chooseBackground.focus();});
exportButton.addEventListener('click',()=>runOperation('全作品ZIPを準備中…',async()=>{
 const omissions=document.getElementById('backup-omissions');
 omissions.hidden=true;
 const omitted=[];
 const blob=await exportZip(collection,skinIds,{omitted});
 if(omitted.length){
  omissions.querySelector('ul').replaceChildren(...omitted.map(text=>{
   const item=document.createElement('li');
   item.textContent=text;
   return item;
  }));
  omissions.hidden=false;
 }
 const date=new Date(),day=new Date(date.getTime()-date.getTimezoneOffset()*60000).toISOString().slice(0,10);
 const url=URL.createObjectURL(blob);
 const link=document.createElement('a');
 link.href=url;link.download='line-theme-studio-backup-'+day+(omitted.length?'-partial':'')+'.zip';
 document.body.append(link);link.click();link.remove();
 setTimeout(()=>URL.revokeObjectURL(url),60000);
 return omitted.length?'読み取れたデータのZIPを作成しました。未収録の画像は一覧を確認してください。':'全作品ZIPを作成しました';
}));

chooseBackup.addEventListener('click',()=>importInput.click());
importInput.addEventListener('change',()=>{
 const file=importInput.files?.[0];
 importInput.value='';
 if(!file)return;
 runOperation('バックアップを確認中…',async()=>{
  const incoming=/\.json$/i.test(file.name)
   ?{legacy:parseLegacyJson(await file.text(),skinIds)}
   :await importZip(file,skinIds);
  const message=incoming.legacy?'旧バックアップを1作品として追加しますか？'
   :'現在の全作品をバックアップの内容で置き換えますか？';
  if(!confirm((incoming.partial?'このZIPには収録できなかった画像があります。\n':'')+message))return '復元を中止しました';
  const next=incoming.collection??defineCollection([...collection.projects,incoming.legacy],incoming.legacy.id);
  await commitCollection(next);
  return 'バックアップを復元しました';
 });
});
init();
setupAppUpdate({
 status:document.getElementById('app-update-status'),
 button:document.getElementById('app-update-button'),
 prepare:()=>prepareUpdate({
  isBusy:()=>{
   const reasons=[];
   if(busy||themeSheet.hasPendingWork())reasons.push('保存や処理が終わるまで待ってください');
   if(renderProduction.hasPendingEdits())reasons.push('制作タブの未保存の編集を保存してください');
   if(document.querySelector('dialog[open]'))reasons.push('開いている確認画面を閉じてください');
   if(document.querySelector('#icon-discard:not([hidden])'))reasons.push('メニューアイコンの未保存の調整を保存するか破棄してください');
   if(document.querySelector('#derive-apply:not([hidden])'))reasons.push('反転などの下書きを採用するか、方式を切り替えて下書きを消してください');
   return reasons.length?reasons.join('。')+'。':false;
  },
  waitForQueues:async()=>{
   let images,saves;
   do{
    images=imageQueue;
    await images;
    saves=saveQueue;
    await saves;
   }while(images!==imageQueue||saves!==saveQueue);
  },
  hasSaveError:()=>dirty||Boolean(saveError),
  keepDrafts:()=>renderDesign.prepareReload()&&partPanel.prepareReload()
 })
});
