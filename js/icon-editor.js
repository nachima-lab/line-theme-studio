import {scaleAllIcons} from './icon-scale.js';
import {setupIconAutoplace} from './icon-autoplace-panel.js';
import {ICON_BOXES,OUTPUT_FILES,iconPlacement,readIconSettings} from './export-spec.js';
import {IMAGE_SLOTS} from './store.js';
import {submissionImageKey,submissionImages} from './submission-images.js';

const variants=OUTPUT_FILES.filter(file=>file.kind==='icon');

const menuSlots=IMAGE_SLOTS.filter(item=>item.id.startsWith('menu-'));

export function setupIconEditor(commit,{openMenuPreview,selectOutput,autoplace=setupIconAutoplace(commit)}){
 const get=id=>document.getElementById('icon-'+id);
 const editor=get('editor'),mode=get('mode'),modeNotice=get('mode-notice'),switchButton=get('switch');
 const slot=get('slot'),platform=get('platform'),image=get('image'),frame=get('frame'),guides=get('guides');
 const status=get('status'),retry=get('retry'),tools=get('tools');
 const comparison=get('comparison'),comparisonRows=get('comparison-rows'),apply=get('comparison-apply');
 const autoButton=get('autoplace'),resetAll=get('reset-all');
 let project, pair, draft, saving=false, previewId=0, previewUrl, previewKey, previewBlob, comparisonSession;

 const feedback=get('feedback');
 const selectedIcon=()=>menuSlots.find(item=>item.id===slot.value);
 autoButton.addEventListener('click',()=>{
  get('auto-result').textContent='';
  feedback.hidden=true;
  autoplace(project,[selectedIcon()]);
 });

 function showFeedback(control){
  control.after(feedback);
  feedback.hidden=false;
  get('auto-result').textContent='';
 }

 resetAll.addEventListener('click',()=>{
  if(saving||draft||project?.iconMode!=='box')return;
  if(!confirm('メニューアイコン18枠すべての倍率と位置を最初の配置に戻しますか？'))return;
  showFeedback(resetAll);
  const settings={...project.exportSettings};
  const retained=Object.entries(settings.iconSettings??{}).filter(([id])=>id.startsWith('passcode'));
  if(retained.length)settings.iconSettings=Object.fromEntries(retained);
  else delete settings.iconSettings;
  draft={id:project.id,slot:slot.value,blob:project.images[slot.value]?.blob,
   before:project.exportSettings,settings,message:'標準とiOS 26以降のすべての画像を最初の配置に戻しました。'};
  persist();
 });

 function clearPreview(){
  previewId++;
  previewKey=previewBlob=undefined;
  image.hidden=true;
  image.removeAttribute('src');
  if(previewUrl)URL.revokeObjectURL(previewUrl);
  previewUrl=undefined;
 }

 const bulk=get('bulk');
 const target=()=>platform.value==='ios26'?'iOS 26以降':'標準';
 function scaleSummary(settings){
  const width=platform.value==='ios26'?80:128;
  const selected=selectedIcon();
  const {scale}=iconPlacement({slot:selected.id,width},settings);
  const same=menuSlots.every(item=>iconPlacement({slot:item.id,width},settings).scale===scale);
  const name=selected.label.replace('メニューアイコン ','').replace(' ','');
  return {
   current:same?'全部'+scale+'%':name+' '+scale+'%（画像ごとに違います）',
   result:same?'全部'+scale+'%':name+'は'+scale+'%'
  };
 }

 function renderPreview(){
  const settings=draft?.settings??project?.exportSettings;
  get('bulk-current').textContent='今：'+scaleSummary(settings).current;
  bulk.disabled=saving||Boolean(draft);
  get('bulk-label').textContent=target()+'の倍率（'+(platform.value==='ios26'?'iOS 26以降のみ':'iOS 26未満・Android共通')+'）';
  const art=project?.images[slot.value]?.blob;
  const spec=variants.find(file=>file.slot===slot.value&&file.width===(platform.value==='ios26'?80:128));
  const enabled=!editor.hidden&&Boolean(art&&spec);
  tools.disabled=!enabled||saving;
  frame.hidden=!enabled;
  get('missing').hidden=enabled;
  retry.hidden=!draft||saving;
  get('discard').hidden=!draft||saving;
  slot.disabled=Boolean(draft);
  switchButton.disabled=Boolean(draft);
  resetAll.disabled=bulk.disabled;
  get('return').disabled=bulk.disabled;
  autoButton.disabled=!enabled||bulk.disabled;
  autoButton.textContent=selectedIcon().label+'を自動配置';
  if(!enabled){clearPreview();return;}
  const placement=iconPlacement(spec,settings);
  get('values').textContent=placement.scale+'% ／ 横 '+placement.dx+'px ／ 縦 '+placement.dy+'px';
  const entry=settings?.iconSettings?.[slot.value];
  const independent=entry&&['gScale','gdx','gdy'].some(key=>entry[key]!==undefined);
  get('independent').hidden=!independent;
  get('match-standard').hidden=platform.value!=='ios26'||!independent;
  frame.dataset.platform=platform.value;
  frame.style.setProperty('--icon-width',spec.width+'px');
  frame.style.aspectRatio=spec.width+'/'+spec.height;
  const box=ICON_BOXES[spec.width];
  const area=(name,x,y,width,height)=>{
   const element=frame.querySelector('[data-guide='+name+']');
   Object.assign(element.style,{left:100*x/spec.width+'%',top:100*y/spec.height+'%',
    width:100*width/spec.width+'%',height:100*height/spec.height+'%'});
  };
  area('content',box.x,box.y,box.width,box.height);
  area('badge',...(spec.width===80?[48,0,32,32]:[74,49,33,33]));
  frame.classList.toggle('show-guides',guides.checked);
  const key=spec.name+':'+submissionImageKey(spec,settings,'box');
  if(key===previewKey&&art===previewBlob)return;
  clearPreview();
  previewKey=key;previewBlob=art;
  const request=previewId;
  submissionImages(art,[spec],settings,{preview:true,iconMode:'box'}).then(([file])=>{
   if(request!==previewId)return;
   previewUrl=URL.createObjectURL(file.blob);
   image.src=previewUrl;
   image.hidden=false;
  }).catch(error=>{
   if(request===previewId){
    clearPreview();
    if(!draft)status.textContent=error.message;
   }
  });
 }

 function persist(){
  if(saving||!draft)return;
  const pending=draft;
  saving=true;
  status.textContent='保存中…';
  renderPreview();
  commit(pending.id,current=>{
   if(current.iconMode!=='box'||current.exportSettings!==pending.before||
     current.images[pending.slot]?.blob!==pending.blob){
    throw new Error('作品の画像または調整が更新されました。');
   }
   return {...current,exportSettings:pending.settings};
  },(success,error)=>{
   saving=false;
   if(draft===pending){
    if(success)draft=undefined;
    status.textContent=success?(pending.message??'保存しました。'):(error?.message??'保存できませんでした。')+' 調整内容は画面に残っています。';
   }
   renderPreview();
  });
 }

 bulk.addEventListener('click',event=>{
  const delta=Number(event.target.closest('[data-scale]')?.dataset.scale);
  if(!delta||saving||draft||project?.iconMode!=='box')return;
  showFeedback(bulk);
  const settings=scaleAllIcons(project.exportSettings,platform.value==='ios26',delta);
  if(!settings){
   status.textContent='倍率が50〜400%の範囲を超える画像があるため、変更しませんでした。';
   return;
  }
  draft={id:project.id,slot:slot.value,blob:project.images[slot.value]?.blob,
   before:project.exportSettings,settings,message:target()+'を全部5%'+(delta<0?'小さく':'大きく')+'しました（'+scaleSummary(settings).result+'）'};
  persist();
 });
 tools.addEventListener('click',event=>{
  const action=event.target.closest('[data-icon-action]')?.dataset.iconAction;
  if(!action||!project||saving||!project.images[slot.value]?.blob)return;
  showFeedback(tools);
  const id=slot.value, settings=draft?.settings??project.exportSettings;
  const entries={...settings?.iconSettings};
  const entry=readIconSettings(entries[id]);
  if(action==='reset')delete entries[id];
  else if(action==='match'){
   delete entry.gScale;delete entry.gdx;delete entry.gdy;
   entries[id]=entry;
  }else{
   const spec=variants.find(file=>file.slot===id&&file.width===(platform.value==='ios26'?80:128));
   const values=iconPlacement(spec,settings);
   const [key,delta]=action.split(':');
   values[key]+=Number(delta);
   entries[id]=readIconSettings(spec.width===80?{...entry,gScale:values.scale,gdx:values.dx,gdy:values.dy}:{...entry,...values});
  }
  const next={...settings};
  if(Object.keys(entries).length)next.iconSettings=entries;
  else delete next.iconSettings;
  draft={id:project.id,slot:id,blob:project.images[id].blob,before:draft?.before??project.exportSettings,settings:next};
  persist();
 });
 retry.addEventListener('click',persist);
 get('discard').addEventListener('click',()=>{
  if(saving)return;
  draft=undefined;
  slot.disabled=false;
  status.textContent='';
  renderPreview();
 });
 const openPreview=get('open-menu-preview');
 openPreview.addEventListener('click',()=>openMenuPreview(slot.value,platform.value));
 function changeOutput(){
  if(!draft)status.textContent='';
  get('auto-result').textContent='';
  renderPreview();
  selectOutput(slot.value,platform.value==='ios26'?80:128);
 }
 slot.addEventListener('change',changeOutput);
 platform.addEventListener('change',changeOutput);
 guides.addEventListener('change',()=>frame.classList.toggle('show-guides',guides.checked));

 function closeComparison(){
  if(comparisonSession?.saving)return;
  for(const url of comparisonSession?.urls??[])URL.revokeObjectURL(url);
  comparisonSession=undefined;
  comparisonRows.replaceChildren();
  comparison.close();
 }
 get('comparison-cancel').addEventListener('click',closeComparison);
 comparison.addEventListener('cancel',event=>{event.preventDefault();closeComparison();});
 switchButton.addEventListener('click',async()=>{
  if(!project||comparisonSession||draft)return;
  const snapshot=project;
  const pending={project:snapshot,urls:[],to:snapshot.iconMode==='box'?'circle':'box'};
  comparisonSession=pending;
  get('comparison-heading').textContent=pending.to==='box'?'箱方式の見え方を比較':'従来方式の見え方を比較';
  comparisonRows.replaceChildren();
  apply.disabled=true;
  get('comparison-status').textContent='比較画像を準備中…';
  comparison.showModal();
  const registered=variants.filter(file=>file.width===128&&snapshot.images[file.slot]?.blob);
  let failures=0;
  for(const spec of registered){
   if(comparisonSession!==pending)return;
   const row=document.createElement('section'),label=document.createElement('h3');
   label.textContent=IMAGE_SLOTS.find(item=>item.id===spec.slot).label;
   row.append(label);
   const files=variants.filter(file=>file.slot===spec.slot);
   for(const [iconMode,title] of [['circle','従来方式'],['box','箱方式']]){
    const cell=document.createElement('figure'),caption=document.createElement('figcaption');
    caption.textContent=title;
    cell.append(caption);
    try{
     const previews=await submissionImages(snapshot.images[spec.slot].blob,files,snapshot.exportSettings,{iconMode});
     if(comparisonSession!==pending)return;
     previews.forEach(({blob},i)=>{
      const img=document.createElement('img'),url=URL.createObjectURL(blob);
      pending.urls.push(url);
      img.src=url;img.alt=files[i].width===80?'iOS 26以降':'標準';
      img.width=files[i].width;img.height=files[i].height;
      cell.append(img);
     });
    }catch(error){
     if(comparisonSession!==pending)return;
     if(iconMode===pending.to)failures++;
     cell.append(document.createTextNode(error.message));
    }
    row.append(cell);
   }
   comparisonRows.append(row);
  }
  if(comparisonSession===pending){
   get('comparison-status').textContent=failures?'切り替え先で出力できない画像があります。原画の差し替えが必要です。':
    registered.length?'':'登録済みのメニューアイコンがありません。';
   apply.disabled=false;
  }
 });
 apply.addEventListener('click',()=>{
  const pending=comparisonSession;
  if(!pending||pending.saving)return;
  pending.saving=true;
  apply.disabled=true;
  get('comparison-status').textContent='保存中…';
  commit(pending.project.id,current=>{
   if(current!==pending.project)throw new Error('作品が更新されました。比較画面を開き直してください。');
   return {...current,iconMode:pending.to};
  },(success,error)=>{
   pending.saving=false;
   if(success)closeComparison();
   else{
    apply.disabled=false;
    get('comparison-status').textContent=error?.message??'保存できませんでした。';
   }
  });
 });

 return (next,slots=[],selected)=>{
  const newPair=slots.map(item=>item.id).join(',');
  const changed=project?.id!==next?.id||pair!==newPair||project?.production?.design?.menuIconMode!==next?.production?.design?.menuIconMode;
  project=next;pair=newPair;
  mode.hidden=!next||!slots.length;
  openPreview.hidden=mode.hidden;
  editor.hidden=mode.hidden||next.iconMode!=='box';
  if(mode.hidden){clearPreview();return;}
  modeNotice.hidden=next.iconMode==='box';
  switchButton.textContent=next.iconMode==='box'?'従来方式に戻す':'新方式の見え方を確認する';
  if(changed){
   draft=undefined;
   status.textContent='';
   get('auto-options').open=false;
   get('auto-result').textContent='';
   const linked=next.production?.design?.menuIconMode==='silhouette';
   slot.replaceChildren(...menuSlots.filter(item=>!linked||item.id.endsWith('-on')).map(item=>new Option(item.label,item.id)));
   slot.value=linked?(selected??slots[0].id).replace(/-off$/,'-on'):selected??slots[0].id;
  }
  renderPreview();
 };
}
