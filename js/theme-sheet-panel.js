import {renderSilhouettes} from './silhouette-panel.js';
import {sourceFor,synchronize} from './silhouette.js';
import {validateDesign} from './design-sheet.js';
import {individual} from './passcode.js';
import {projectLabel} from './studio-home.js';
import {sheetWarning} from './sheet-artwork.js';
import {partGroups,commonBlock,modeLabel,partProposal,bulkPrompt,copyWithDesignCheck,mergeParts,readParts,showPartProgress} from './bulk-parts.js';
import {setupGuideButton,sheetTalkGuide,talkPositions} from './background-guide.js';
import {outputFiles,backgroundFrameField} from './export-spec.js';
import {submissionImages} from './submission-images.js';
import {captureTargets,confirmReplacement,reviewGroups,reviewText,sheetOnly} from './sheet-review.js';
import {createRecoverablePreview} from './recoverable-preview.js';
import {commonConsultation} from './design-panel.js';
import {parseDesignSheet,MENU_ICON_MODE_GUIDANCE} from './design-sheet.js';
import {activeSlots,createProject,IMAGE_ACCEPT,ALL_SLOTS} from './store.js';
import {withPasscodeMode,SHEET_CONSULTATION,themeGroups,applySheetAdjustments,themeProject,themePrompts,sheetTalkPrompt,themeSheetImages} from './theme-sheet.js';
import {readThemeDraft,writeThemeDraft} from './theme-sheet-draft.js';

function hasCommonDesign(production){
 if(!production)return false;
 const {world,style,colors,design}=production;
 const hasText=value=>Boolean(value?.trim());
 return [world,style,design?.notes,design?.menuIconMode].some(hasText)
  ||colors.some(hasText)
  ||Boolean(design?.motifs?.some(hasText))
  ||Boolean(design?.characters?.some(({name,description})=>hasText(name)||hasText(description)));
}

export function workConsultation(project){
 const example={
  sheetVersion:1,workName:'作品名',worldview:'世界観',style:'画風',colors:['#112233'],
  motifs:['題材'],characters:[{id:'hero',name:'名前',description:'造形'}],notes:'補足・禁止事項',
  menuIconMode:'separate',
  parts:Object.fromEntries(activeSlots(project).map(({id,label})=>[id,{composition:label+'の構図'}]))
 };
 example.parts.mainImage={composition:'構図',motifs:['題材'],characterIds:['hero'],expression:'表情'};
 example.parts.talkBackground.placement='中央下';
 example.passcodeMode=individual(project)?'individual':'common';
 for(const [id,part] of Object.entries(example.parts)){
  if(id.startsWith('passcode'))part.stateNotes=id.startsWith('passcodeOff')?'閉じる':'開く';
 }
 const design=project?.production.design;
 if(design?.menuIconMode==='silhouette'||design?.passcodeSilhouette){
  example.menuIconMode=design.menuIconMode??'separate';
  if(design.menuIconMode==='silhouette')example.silhouetteIcon=design.silhouetteIcon??{color:'#B6A99A'};
  if(design.passcodeSilhouette)example.passcodeSilhouette=design.passcodeSilhouette;
  const required=new Set(partGroups(project).flatMap(group=>group.slots.map(slot=>slot.id)));
  for(const id of Object.keys(example.parts))if(!required.has(id))delete example.parts[id];
 }
 const current=hasCommonDesign(project?.production)
  ?[commonBlock(project),'現在のメニュー方式：'+modeLabel(project.production.design)]
  :[];
 return [
  '【前半：作品の共通設計】',
  commonConsultation('「全画像の個別設計へ進もうか？」'),
  MENU_ICON_MODE_GUIDANCE,
  '現在のパスコード方式：'+example.passcodeMode+'。全桁共通は passcodeMode に common、桁ごとに違う演出では individual と記録。個別の場合は共通の2枠の代わりに passcodeOff1、passcodeOff2、passcodeOff3、passcodeOff4、passcodeOn1、passcodeOn2、passcodeOn3、passcodeOn4 を使い、OFF・ON別の2×2シートに左上から行順に並べます。シルエット適用時はONシートのみです。',
  ...current,
  'ここではJSONを出さず、7項目とメニューの方針を確認し、未相談がなくなったら、同じ会話で後半へ進んでください。',
  '【後半：全画像の個別設計を一覧で提案】',
  SHEET_CONSULTATION,
  '以下の描画条件は設計の参考です。ガイド画像は生成時に渡します。以下は設計対象の一覧です。合意した方式の対象だけを提案し、色味落とし方式ではメニューOFFを除いてください。',
  partProposal(project??createProject('新しい着せかえ'),{allModes:true}),
  '【最後：全体の了承後に一度だけ出力】',
  '私が一覧を了承したら、共通設計と対象全枠の個別設計（parts）を1つのJSONにまとめ、64 KiB以内で1回だけ出力してください。新規作品では作品名（workName）を必ず決めてください。',
  'パスコード共通時は別画像方式（separate）は25枠、色味落とし方式（derived）はメニューOFFの9枠を除く16枠、反転方式（inverted）はメニューONの9枠を除く16枠です。個別時はそれぞれ31枠、22枠、22枠です。通常はパスコードOFF／ONは両方含めてください。silhouette はメニューの -off を除き16枠／22枠。passcodeSilhouette を指定したら passcodeOff で始まるIDをすべて除き、別画像方式では24枠／27枠、それ以外では15枠／18枠。設定済みの枠も含め、空欄や省略を避けてください。',
  '出力前に自分でpartsの枠数を数え、対象IDと照合し、全枠が重複なく揃ったことを確認してください。足りない内容は相談してから出力してください。',
  '保留した共通項目は省略し、決まった方向性だけをnotesに残してください。colorsは#付き6桁のHEX文字列のみ。キャラクターなしはcharactersを空配列にします。',
  '各枠のcharacterIdsはcharactersにある既存IDの配列（登場なしは空配列、共通に合わせる場合は省略）、motifsは文字列の配列、ほかの項目は文字列です。トーク背景・メニュー背景など背景色が決まった枠は、その背景色を backgroundColor に#付き6桁HEXで記録してください（モチーフや線画の色ではなく背景色です）。',
  '以下は選んだ方式の構造例です。例の値をそのまま使わず、合意した方式・配置・内容に置き換えてください。',
  JSON.stringify(example)
 ].join('\n\n');
}

export function setupThemeSheetPanel({commitDesign,openPartDesign,commit,checkProject,activateProject,ensureProject,activeProject,onDraftChange}){
 const get=id=>document.getElementById('theme-sheet-'+id);
 const input=get('json'),status=get('status'),apply=get('register');
 const checkApply=get('check-apply'),checkStatus=get('check-status');
 const registerNote=get('register-note'),importResult=get('import-result');
 const answerNote='シートタブ上部に貼った相談の回答はまだ取り込まれていません。画像は現在の設計で作品に入ります。貼った回答は「ChatGPTの回答を取り込む」欄に残り、後から取り込めます。';

 function confirmAnswer(){
  const dialog=get('answer');
  get('answer-note').textContent=answerNote;
  dialog.returnValue='';
  return new Promise(resolve=>{
   dialog.addEventListener('close',()=>resolve(dialog.returnValue==='apply'),{once:true});
   dialog.showModal();
  });
 }
 const fields=get('groups'),history=get('history'),fallback=get('fallback');
 const labels=new Map(ALL_SLOTS.map(({id,label})=>[id,label]));
 let projects=[],draft,working=false,ready=false,saveQueue=Promise.resolve(),historyUrls=[];
 let projectCache,cacheDraft,cacheBase,pendingDraftSaves=0;
 let displayedPrompts,registrationTarget,restored=false;
 const summary=get('summary'),results=get('results');
 let previousItems,previousBase,previousAdjustments,rows=[],renderQueue=Promise.resolve();
 const description=()=>reviewText(baseProject()?.name??registrationTarget?.name??draft?.targetName??'作品が見つかりません',draft?.items);

 function save(){
  const snapshot=draft;
  pendingDraftSaves++;
  saveQueue=saveQueue.catch(()=>{}).then(()=>writeThemeDraft(snapshot));
  saveQueue.then(()=>{pendingDraftSaves--;},()=>{pendingDraftSaves--;status.textContent='下書きを保存できませんでした。この画面を離れる前に内容をご確認ください。';});
  return saveQueue;
 }

 const bulk=id=>document.getElementById('bulk-'+id);
 const bulkInput=bulk('input'),bulkStatus=bulk('status');
 let bulkProjectId;
 const cancelNote=get('cancel-note');
 const service=get('service');
 try{service.value=localStorage.getItem('line-theme-studio:service')||'chatgpt';}catch{}
 service.addEventListener('change',()=>{try{localStorage.setItem('line-theme-studio:service',service.value);}catch{} displayedPrompts=undefined;renderDraft();});
 const flowRatio=id=>({mainImage:'2:3（ポスター）',talkBackground:'2:3（ポスター）',menuBackground:'4:1（パノラマ）',on:'1:1（プロフィール）',off:'1:1（プロフィール）',details:'1:1（プロフィール）'})[id];
 const baseProject=()=>draft?.existing?projects.find(project=>project.id===draft.id):undefined;
 const hasDraftContent=()=>Boolean(draft?.passcodeMode||draft?.partUpdates||draft?.raw||draft?.input?.trim()||Object.keys(draft?.items??{}).length);
 const targetConflict=()=>Boolean(activeProject()&&draft?.id&&draft.id!==activeProject().id&&hasDraftContent());
 const draftSummary=()=>{
  const parts=[];
  const itemIds=Object.keys(draft?.items??{});
  if(itemIds.length)parts.push('画像：'+itemIds.map(id=>labels.get(id)??id).join('、'));
  if(draft?.raw||draft?.input?.trim())parts.push('ChatGPTの回答');
  if(draft?.partUpdates)parts.push('個別設計の変更');
  return parts.length?'（'+parts.join('／')+'）':'';
 };
 const targetGuidance=()=>baseProject()
  ?'別の作品「'+baseProject().name+'」の下書き'+draftSummary()+'が残っています。その作品を開くか、下書きを取り消してから続けてください。'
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

 async function applyColors(changes){
  if(!ready||working||targetConflict())return;
  const previous=draft,feedback=get('shadow-status');
  const project=planned()??createProject('新しい着せかえ');
  const patch=base=>Object.fromEntries(Object.entries({...base,...changes}).filter(([,value])=>value!==undefined));
  setWorking(true);
  try{
   if(draft?.existing){
    await commitDesign(project.id,current=>({...current,production:{...current.production,
     design:validateDesign(patch(current.production.design),[...labels.keys()])}}),(ok,error)=>{
      if(!ok)throw error??new Error('保存できませんでした。');
     });
   }
   if(!draft?.existing||draft.raw){
    const sheet=draft?.raw?parseDesignSheet(draft.raw,[...labels.keys()]):{workName:project.name};
    const raw=JSON.stringify({sheetVersion:1,...patch(sheet)});
    draft={...draft,id:project.id,raw};
    if(!previous?.input?.trim()||previous.input.trim()===previous.raw)draft.input=raw;
    themeProject(draft,baseProject());
   }
   if(draft?.items){
    const after=planned();
    const result=await synchronize({images:{},production:{}},{...after,images:draft.items});
    draft={...draft,items:result.images};
   }
   await save();
   if(draft.input)input.value=draft.input;
   feedback.textContent=!draft.existing?'下書きに反映しました。画像と一緒に作品に入ります。':'方式と色を保存しました。';
  }catch(error){draft=previous;feedback.textContent=error.message;}
  finally{renderDraft();setWorking(false);}
 }
 const mode=get('mode');
 mode.addEventListener('change',async()=>{
  const previous=draft;
  setWorking(true);
  try{
   if(draft?.existing&&!draft.raw){
    const value=mode.value;
    await commitDesign(draft.id,current=>withPasscodeMode(current,value),ok=>{
     if(!ok)throw new Error('方式を保存できませんでした。');
    });
   }else{
    draft={...draft,id:draft?.id??crypto.randomUUID(),passcodeMode:mode.value};
    await save();
   }
  }catch(error){draft=previous;status.textContent=error.message;}
  finally{renderDraft();setWorking(false);}
 });
 const unimported=()=>Boolean(draft?.input?.trim()&&draft.input.trim()!==draft.raw);

 function updateRegistration(){
  let reason='';
  if(!ready)reason='下書きを読み込んでいます…';
  else if(working)reason='処理が終わるまでお待ちください。';
  else if(!Object.keys(draft?.items??{}).length)reason='シート画像を取り込んでください。';
  else if(Object.keys(draft.items).every(id=>(draft.excluded??[]).includes(id)))reason='採用する枠を1つ以上選んでください。';
  else if(targetConflict())reason='';
  else if(draft?.existing&&!baseProject())reason='下書きの作品が見つかりません。下書きを取り消してから続けてください。';
  else if(!registrationTarget)reason='ChatGPTの回答を確認して取り込み直してください。';
  checkApply.disabled=apply.disabled=Boolean(reason)||targetConflict();
  apply.hidden=!Object.keys(draft?.items??{}).length;
  registerNote.textContent=reason||(unimported()?answerNote:'一覧の画像を確認して、作品に入れるか取り消すかを選んでください。');
  registerNote.hidden=!registerNote.textContent||targetConflict();
 }

 function resetInput(){
  importResult.textContent='';
  input.value=draft?.input??draft?.raw??'';
  get('planning').open=Boolean(draft?.planning||draft?.id||input.value);
  fallback.hidden=true;
 }

 async function copyText(text,next,feedback=status){
  next?.();
  fallback.hidden=true;
  try{
   await navigator.clipboard.writeText(text);
   feedback.textContent='指示文をコピーしました。';
  }catch{
   feedback.after(fallback);
   fallback.value=text;
   fallback.hidden=false;
   fallback.focus();
   fallback.select();
   feedback.textContent='選択した指示文を手動でコピーしてください。';
  }
 }

 bulk('consult').addEventListener('click',async()=>{
  if(!ready||working||targetConflict())return;
  await copyText(bulkPrompt(registrationTarget??createProject('新しい着せかえ')),null,bulkStatus);
 });
 bulk('import').addEventListener('click',async()=>{
  if(!ready||working||targetConflict())return;
  try{
   const project=planned()??createProject('新しい着せかえ');
   const changes=readParts(bulkInput.value,project);
   setWorking(true);
   if(draft?.existing&&!draft.raw&&!draft.partUpdates){
    await commitDesign(project.id,current=>mergeParts(current,changes),(ok,error)=>{
     if(!ok)throw error??new Error('保存が終わってからもう一度取り込んでください。');
    });
    bulkStatus.textContent='個別設計を作品に保存しました。';
   }else{
    const previous=draft;
    const partUpdates={...draft?.partUpdates};
    for(const [id,patch] of Object.entries(changes))partUpdates[id]={...partUpdates[id],...patch};
    draft={...draft,id:project.id,partUpdates};
    try{await save();}
    catch(error){draft=previous;throw error;}
    renderDraft();
    bulkStatus.textContent='個別設計を下書きに保存しました。シート画像と一緒に作品に入ります。';
   }
   bulkInput.value='';
  }catch(error){bulkStatus.textContent=error.message;}
  finally{setWorking(false);}
 });

 get('consult').addEventListener('click',()=>ready&&copyText(workConsultation(registrationTarget),()=>{
  get('planning').open=true;
  draft={...draft,planning:true};
  void save();
 }));
 input.addEventListener('input',()=>{
  if(!ready)return;
  importResult.textContent='';
  draft={...draft,input:input.value,planning:true};
  updateRegistration();
  void save();
 });
 get('import').addEventListener('click',async()=>{
  if(!ready||working||targetConflict())return;
  syncTarget();
  try{
   const raw=input.value.trim();
   if(!raw)throw new Error('ChatGPTの回答を貼り付けてください。');
   const next={...draft,id:draft?.id??crypto.randomUUID(),raw,input:input.value,planning:true};
   if(next.passcodeMode&&parseDesignSheet(raw,[...labels.keys()]).passcodeMode)delete next.passcodeMode;
   const proposed=themeProject(next,baseProject());
   if(Object.keys(draft?.items??{}).some(id=>id.startsWith('passcode'))&&individual(proposed)!==individual(planned())){
    throw new Error('方式を変えるには、先にパスコードの下書きを作品に入れるか取り消してください。');
   }
   const previous=planned();
   const changed=draft?.raw&&draft.raw!==raw;
   const resetImages=changed&&previous&&(
    previous.name!==proposed.name||['style','world','colors'].some(key=>
     JSON.stringify(previous.production[key])!==JSON.stringify(proposed.production[key]))||
    ['characters','motifs','notes','parts'].some(key=>
     JSON.stringify(previous.production.design?.[key])!==JSON.stringify(proposed.production.design?.[key])));
   if(resetImages&&Object.keys(draft?.items??{}).length&&
    !confirm('設計を取り込み直すと、確認中のシート画像を外します。続けますか？')){
    importResult.textContent='取り込みをやめました。貼った回答は欄に残っています。';
    return;
   }
   if(resetImages){next.items={};delete next.adjustments;}
   if(next.items&&(proposed.production.design?.passcodeSilhouette||proposed.production.design?.menuIconMode==='silhouette')){
    next.items=(await synchronize({images:{},production:{}},{...proposed,images:next.items})).images;
   }
   draft=next;
   if(ensureProject){
    const project=planned();
    if(project&&await ensureProject(project))draft={...draft,existing:true};
   }
   const saved=save();
   saved.catch(()=>{
    if(draft===next)importResult.textContent='設計はこの画面に反映しましたが、下書きを保存できませんでした。画面を閉じる前に回答を控えてください。';
   });
   renderDraft();
   importResult.textContent=status.textContent='設計を取り込みました。対象作品は「'+planned().name+'」です。';
  }catch(error){
   const reason=error.message.includes('JSONとして読み取れません')
    ?'回答の形式が壊れています。ChatGPTに完全なJSONをもう一度出すよう頼んでください。':error.message;
   importResult.textContent=status.textContent=input.value.trim()
    ?'取り込めていません。貼った内容は欄に残っています。'+reason:reason;
  }
 });

 get('cancel').addEventListener('click',cancel);
 get('conflict-cancel').addEventListener('click',cancel);
 get('conflict-open').addEventListener('click',async()=>{if(!working&&draft?.id)await activateProject(draft.id);});
 get('check-cancel').addEventListener('click',cancel);
 function cancel(){
  if(!hasDraftContent()||working||!confirm(description()+'\n下書きの回答・個別設計とまだ作品に入れていない画像を取り消しますか？ 作品とその中の画像は残ります。'))return;
  draft=undefined;
  bulkStatus.textContent='';
  restored=false;
  checkStatus.textContent='';
  resetInput();
  void save();
  renderDraft();
  checkStatus.textContent=status.textContent='シートの下書きを取り消しました。作品とその中の画像は残っています。';
 }

 function previewRow(id,list,project,image){
  const row=document.createElement('li'),frame=document.createElement('div'),error=document.createElement('p');
  row.append(frame,[labels.get(id),sheetWarning(image.blob)].filter(Boolean).join('　'));
  if(baseProject()?.images[id]){
   const replacement=document.createElement('strong');
   replacement.textContent='今の画像と入れ替え';
   row.append(replacement);
  }
  const adopt=document.createElement('label'),check=document.createElement('input');
  check.type='checkbox';check.checked=!(draft?.excluded??[]).includes(id);
  adopt.append(check,' この枠を採用する');
  check.addEventListener('change',()=>{
   const excluded=new Set(draft?.excluded??[]);
   if(check.checked)excluded.delete(id);else excluded.add(id);
   for(const key of Object.keys(draft.items)){
    if(sourceFor(project.production?.design,key)?.id===id){
     if(check.checked)excluded.delete(key);else excluded.add(key);
    }
   }
   draft={...draft,excluded:[...excluded]};void save();updateRegistration();
  });
  if(!sourceFor(project.production?.design,id))row.append(adopt);
  else row.append('ONと一緒に採用');
  row.append(error);
  error.setAttribute('role','status');
  const display=createRecoverablePreview({
   label:labels.get(id),eager:true,
   attach:node=>frame.replaceChildren(...(node?[node]:[])),
   report:message=>{error.textContent=message;error.hidden=!message;}
  });
  list.append(row);
  display.show(project,image);
  let removed=false;
  const spec=outputFiles(project).find(file=>file.slot===id);
  renderQueue=renderQueue.then(async()=>{
   if(removed||!spec)return;
   const [file]=await submissionImages(image.blob,[spec],project.exportSettings,{preview:true,iconMode:project.iconMode});
   if(!removed)display.show(project,file);
  }).catch(()=>{if(!removed){error.hidden=false;error.textContent='原画を表示しています。';}});
  return ()=>{removed=true;display.show(null,null);};
 }

 function renderReview(project){
  summary.textContent=description();
  summary.hidden=!summary.textContent;
  get('cancel').textContent=restored||summary.hidden?'下書きを消す':'取り消す';
  const base=baseProject();
  if(previousItems===draft?.items&&previousBase===base&&previousAdjustments===draft?.adjustments)return;
  previousItems=draft?.items;
  previousBase=base;
  previousAdjustments=draft?.adjustments;
  rows.forEach(remove=>remove());
  rows=[];
  results.replaceChildren();
  const view=applySheetAdjustments({...project,images:{...project?.images,...draft?.items}},draft?.adjustments);
  for(const {title,ids} of reviewGroups(draft?.items)){
   const heading=document.createElement('h4'),grid=document.createElement('ul');
   heading.textContent=title+'　'+ids.length+'枚';
   grid.className='theme-sheet-previews';
   results.append(heading,grid);
   for(const id of ids)rows.push(previewRow(id,grid,view,draft.items[id]));
  }
 }

 const guideKey=id=>'line-theme-studio:sheet-talk-guide:'+(id??'new');
 function addTalkGuides(section,project,copy){
  const placement=project?.production.design?.parts?.talkBackground?.placement??'';
  const guide=sheetTalkGuide(placement);
  if(!guide)return;
  const key=guideKey(project?.id);
  let selected=guide.name;
  try{
   const stored=JSON.parse(localStorage.getItem(key));
   if(stored?.placement===placement&&talkPositions.includes(stored.position))selected=stored.position;
  }catch{/* Storage may be unavailable in private browsing. */}
  const group=document.createElement('fieldset'),legend=document.createElement('legend');
  legend.textContent='ガイド画像を保存';
  group.append(legend);
  const buttons=talkPositions.map(position=>{
   const button=document.createElement('button');
   button.type='button';
   setupGuideButton(button,'talkBackground',position);
   button.textContent=position;
   button.addEventListener('click',()=>{
    selected=position;
    update();
    try{localStorage.setItem(key,JSON.stringify({placement,position}));}catch{/* Keep the in-page choice. */}
   });
   group.append(button);
   return button;
  });
  function update(){
   buttons.forEach((button,index)=>button.setAttribute('aria-pressed',String(talkPositions[index]===selected)));
   copy.text=sheetTalkPrompt(project,selected);
  }
  update();
  section.append(group);
 }

 function setWorking(value){
  working=value;
  get('shadows').disabled=value||!ready||targetConflict();
  const hasPasscodes=Object.keys(draft?.items??{}).some(id=>id.startsWith('passcode'));
  mode.disabled=value||!ready||targetConflict()||hasPasscodes;
  get('mode-note').textContent=hasPasscodes?'方式を変えるには、先に下書きを作品に入れるか取り消してください。':draft?.passcodeMode?'画像を作品に入れると方式も保存されます。':'';
  get('import-reason').textContent=!ready?'下書きを読み込んでいます。':value?'処理が終わるまでお待ちください。':'';
  for(const control of [input,get('import'),get('cancel'),get('check-cancel'),get('consult'),...fields.querySelectorAll('input,button')])control.disabled=value||!ready;
  for(const control of [bulk('consult'),bulk('import'),bulkInput,...get('single').querySelectorAll('input,button')])control.disabled=value||!ready||targetConflict()||Boolean(draft?.id&&!registrationTarget);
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
   const targets=await captureTargets(target.images,entries.map(([slot])=>slot));
   if(!importingDraft?.id){
    // First import assigns the new work its permanent ID.
    try{
     const choice=localStorage.getItem(guideKey());
     if(choice){
      localStorage.setItem(guideKey(target.id),choice);
      localStorage.removeItem(guideKey());
     }
    }catch{/* Optional preference only. */}
   }
   draft={...importingDraft,id:target.id,targetName:target.name,
    targets:{...importingDraft?.targets,...targets},items:{...importingDraft?.items,...Object.fromEntries(entries)},excluded:(importingDraft?.excluded??[]).filter(id=>!entries.some(([slot])=>slot===id))};
   const field=backgroundFrameField(id);
   if(field&&draft.adjustments){
    draft.adjustments={...draft.adjustments};
    delete draft.adjustments[field];
   }
   restored=false;
   status.textContent='';
   void save();
   renderDraft();
   summary.focus({preventScroll:true});
   summary.scrollIntoView({block:'start'});
  }catch(error){status.textContent=error.message;}
  finally{setWorking(false);}
 }

 function renderDraft(){
  if(ready)syncTarget();
  let project;
  try{project=planned();}
  catch(error){status.textContent=error.message;}
  registrationTarget=project;
  renderSilhouettes(get('shadows'),project,applyColors);
  mode.value=individual(project)?'individual':'common';
  get('target').textContent=targetConflict()?'':project?'画像を入れる作品：'+project.name+(draft.existing?'':'（新規作品）'):'';
  get('cancel').hidden=cancelNote.hidden=!hasDraftContent();
  const conflict=targetConflict()||Boolean(draft?.existing&&!baseProject()&&hasDraftContent());
  get('conflict').hidden=!conflict;
  if(conflict){
   get('conflict-note').textContent=targetGuidance();
   get('conflict-open').hidden=!baseProject();
   get('conflict-open').textContent=baseProject()?'「'+baseProject().name+'」を開く':'';
  }

  if(bulkProjectId!==project?.id){
   bulkProjectId=project?.id;
   bulkInput.value='';
   bulkStatus.textContent='';
  }
  showPartProgress(project);
  const prompts=themePrompts(project);
  const signature=JSON.stringify([project?.id,project?.production.design?.parts?.talkBackground?.placement,prompts,service.value,project?.production.colors]);
  if(signature!==displayedPrompts){
   fields.replaceChildren();
   get('single').replaceChildren();
   displayedPrompts=signature;
   for(const {label,inputs} of themeGroups(project)){
    const isSheet=inputs.some(([id])=>['on','off','details','passcodeOff','passcodeOn'].includes(id));
    const section=document.createElement('section'),title=document.createElement('h3');
    title.textContent=label;
    section.append(title);
    for(const [id,caption] of inputs){
     if(['off','passcodeOff'].includes(id)&&!prompts[id])continue;
     if(prompts[id]){
      const copy=document.createElement('button');
      copy.type='button';
      copy.textContent=(isSheet?caption:label)+'の指示文をコピー';
      const prompt={text:prompts[id]};
      copy.addEventListener('click',()=>copyWithDesignCheck(registrationTarget,id,()=>copyText(prompt.text),openPartDesign));
      section.append(copy);
      if(service.value==='flow'&&flowRatio(id)){
       const note=document.createElement('p');
       note.textContent='Google Flowでは '+flowRatio(id)+' を選んでください。';
       section.append(note);
      }
      if(['talkBackground','menuBackground'].includes(id)){
       const colors=project?.production.colors??[];
       const solid=document.createElement('button');solid.type='button';solid.textContent='単色で作る';
       const pick=document.createElement('select');
       const lum=hex=>{const n=parseInt(hex.slice(1),16);return ((n>>16)&255)+((n>>8)&255)+(n&255);};
       const sorted=[...(colors.length?colors:['#FFFFFF'])].sort((a,b)=>lum(b)-lum(a));
       const nonWhite=sorted.filter(hex=>hex.toUpperCase()!=='#FFFFFF');
       const part=project?.production.design?.parts?.[id]??{};
       const fromText=[part.composition,part.placement,part.stateNotes].filter(Boolean).join(' ').match(/背景[^#]{0,24}(#[0-9A-Fa-f]{6})/)?.[1]?.toUpperCase();
       const label=id==='menuBackground'?'メニュー背景':'トーク背景';
       const fromNotes=project?.production.design?.notes?.match(new RegExp(label+'[^#]{0,24}(#[0-9A-Fa-f]{6})'))?.[1]?.toUpperCase();
       const designed=part.backgroundColor??fromText??fromNotes;
       if(designed&&!sorted.includes(designed))sorted.unshift(designed);
       const recommended=designed??(id==='menuBackground'?(nonWhite[1]??nonWhite[0]??sorted[0]):(nonWhite[0]??sorted[0]));
       pick.replaceChildren(...sorted.map(hex=>{const o=document.createElement('option');o.value=hex;o.textContent=hex+(hex===recommended?'（おすすめ）':'');return o;}));
       pick.value=recommended;
       const swatch=document.createElement('span');
       swatch.style&&(swatch.style.cssText='display:inline-block;width:1.2em;height:1.2em;border:1px solid #999;border-radius:4px;vertical-align:middle;background:'+pick.value);
       const custom=document.createElement('input');
       custom.type='color';custom.value=recommended;
       custom.setAttribute?.('aria-label','自由な色を選ぶ');
       const hex=document.createElement('input');hex.type='text';hex.value=recommended;hex.size=8;
       hex.setAttribute?.('aria-label','自由な色のカラーコード');
       const sync=value=>{if(swatch.style)swatch.style.background=value;custom.value=value;hex.value=value.toUpperCase();};
       pick.addEventListener('change',()=>sync(pick.value));
       custom.addEventListener('input',()=>sync(custom.value));
       custom.addEventListener('change',()=>sync(custom.value));
       hex.addEventListener('change',()=>{const v=hex.value.trim();const normalized=v.startsWith('#')?v:'#'+v;if(/^#[0-9A-Fa-f]{6}$/.test(normalized))sync(normalized);else hex.value=custom.value.toUpperCase();});
       solid.addEventListener('click',async()=>{
        const [w,h]=id==='talkBackground'?[1024,1536]:[1536,512];
        const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
        const ctx=canvas.getContext('2d');ctx.fillStyle=pick.value;ctx.fillRect(0,0,w,h);
        ctx.fillStyle=custom.value;ctx.fillRect(0,0,w,h);
        const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
        if(blob)void selectImage(id,new File([blob],id+'-solid.png',{type:'image/png'}));
       });
       const row=document.createElement('div');
       if(row.style)row.style.cssText='display:flex;align-items:center;gap:.4em;flex-wrap:wrap';
       row.append(swatch,pick,custom,hex,solid);
       section.append(row);
      }
      if(id==='talkBackground')addTalkGuides(section,project,prompt);
      if(id==='menuBackground'){
       const guide=document.createElement('button');
       guide.type='button';
       setupGuideButton(guide,id);
       section.append(guide);
      }
     }
     const upload=document.createElement('label'),file=document.createElement('input');
     file.type='file';file.accept=IMAGE_ACCEPT;
     upload.append((isSheet?caption:label)+'を取り込む ',file);
     file.addEventListener('change',()=>{const image=file.files[0];file.value='';void selectImage(id,image);});
     section.append(upload);
    }
    (isSheet?fields:get('single')).append(section);
   }
  }
  renderReview(project);
  const review=get('review');
  if(restored&&!summary.hidden){
   if(fields.previousElementSibling!==review)fields.before(review);
  }else if(fields.nextElementSibling!==review)fields.after(review);
  setWorking(working);
  onDraftChange(baseProject()?.id);
 }

 apply.addEventListener('click',applySheet);
 checkApply.addEventListener('click',applySheet);
 async function applySheet(){
  if(apply.disabled||working||targetConflict())return;
  const keepInput=unimported();
  let failure;
  const excluded=new Set(draft?.excluded??[]);const pending={...draft,items:Object.fromEntries(Object.entries(draft.items).filter(([id])=>!excluded.has(id)))},current=baseProject();
  setWorking(true);
  try{
   if(keepInput&&!await confirmAnswer())return;
   if(!await confirmReplacement(pending,current))return;
   // 登録は作品保存のコミットを先に完了させる。
   await commit(pending,current);
   draft={id:pending.id,existing:true,...(keepInput?{input:pending.input}:{})};
   resetInput();
   renderDraft();
   void save();
   await checkProject(pending.id);
   checkStatus.textContent=status.textContent='画像と調整内容を作品に入れました。';
  }catch(error){
   checkStatus.textContent=status.textContent=error.message;
   failure=error.message;
  }finally{
   setWorking(false);
   if(failure)registerNote.textContent=failure;
  }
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
   open.textContent=projectLabel(project)+'をシートで開く';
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
    if((draft?.raw||draft?.partUpdates||draft?.input||draft?.items)&&!confirm(description()+'\n現在のシート下書きを破棄して、別の作品を開きますか？'))return;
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
   draft=sheetOnly(await readThemeDraft());
   restored=Boolean(Object.keys(draft?.items??{}).length);
   if(draft?.id&&!draft.existing&&projects.some(project=>project.id===draft.id)){
    draft={id:draft.id,existing:true};
    await save();
   }
  }catch{status.textContent='下書きを読み込めませんでした。作品の画像を確認し、下書きにしかない画像はもう一度取り込んでください。';}
  finally{ready=true;resetInput();renderDraft();setWorking(false);}
 }

 function preview(){
  if(targetConflict()||!Object.keys(draft?.items??{}).length)return;
  const project=registrationTarget;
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
  renderReview(planned());
  onDraftChange(baseProject()?.id);
 }
 return {init,description,preview,adjust,draftId:()=>draft?.id,hasContent:id=>hasDraftContent()&&(!id||draft.id===id),render:listProjects,hasPendingWork:()=>working||pendingDraftSaves>0};
}
