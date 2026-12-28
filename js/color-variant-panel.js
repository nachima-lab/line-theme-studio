import {activeSlots} from './store.js';
import {suggestPaletteFromOldImages} from './variant-palette-suggestions.js';
import {setupVariantRecolorPanel} from './variant-recolor-panel.js';
import {HEX_COLOR} from './production-data.js';
import {applyColorVariantConsultation,colorVariantConsultation,parseColorVariantConsultation} from './color-variant-consultation.js';
import {configureColorVariant,variantDesignFields,variantMissing} from './color-variant.js';
import {PART_LABELS} from './image-prompt.js';
import {validateDesign} from './design-sheet.js';

export function setupColorVariantPanel({slots,commit,openMenuSheets}){
 const get=id=>document.getElementById('variant-'+id);
 const panel=get('panel'),dialog=get('dialog'),form=get('form');
 const status=get('status'),save=get('save'),cancel=get('cancel');
 const slotLabels=new Map(slots.map(({id,label})=>[id,label]));
 const answer=get('answer'),copy=get('copy-consultation'),importAnswer=get('import-answer');
 const fallback=get('consultation-fallback'),manual=get('manual'),summary=get('import-summary');
 const openRecolor=setupVariantRecolorPanel({slots,commit});
 get('recolor-open').addEventListener('click',()=>openRecolor(project));
 let project,editing,colorInputs=[],textInputs=[],recoveryInputs=[],fields=[],importedEdits=new Map();
 let suggestionRequest,showingGuesses=false,explicitPairs=[];
 const suggestions=get('palette-suggestions');
 function configured(current,settings){
  const next=configureColorVariant(current,settings);
  if(next.production!==current.production&&next.production.design)next.production.design=validateDesign(next.production.design,[...slotLabels.keys()]);
  return next;
 }
 function draft(){
  const edits=new Map(textInputs.map(({key,input})=>[key,input.value]));
  return {name:get('name').value,colors:colorInputs.map(input=>input.value),edits,explicitPairs,
   recovery:recoveryInputs.map(([from,to])=>[from.value,to.value]),
   finalEdits:new Set([...edits].filter(([key,value])=>importedEdits.get(key)===value).map(([key])=>key))};
 }
 copy.addEventListener('click',async()=>{
  const current=editing;
  if(save.disabled||!current)return;
  const text=colorVariantConsultation(current,fields);
  fallback.hidden=true;
  try{
   await navigator.clipboard.writeText(text);
   if(dialog.open&&editing===current)status.textContent='相談文をコピーしました。';
  }catch{
   if(!dialog.open||editing!==current||save.disabled)return;
   fallback.value=text;
   fallback.hidden=false;
   fallback.focus();
   fallback.select();
   status.textContent='相談文を手動でコピーしてください。';
  }
 });
 importAnswer.addEventListener('click',()=>{
  if(save.disabled||!editing)return;
  try{
   const incoming=parseColorVariantConsultation(answer.value,editing.production.colors,fields,editing.colorVariant);
   const currentDraft=draft();
   if(showingGuesses)currentDraft.recovery=[];
   const settings=applyColorVariantConsultation(currentDraft,incoming);
   configured(editing,settings);
   explicitPairs=incoming.explicitPairs;
   suggestionRequest=undefined;
   suggestions.hidden=true;
   if(incoming.recovery.size||showingGuesses)showRecovery(editing.production.colors,settings.recovery);
   showingGuesses=false;
   get('name').value=incoming.name;
   for(const [index,color] of incoming.colors)colorInputs[index].value=color;
   for(const {key,input} of textInputs)if(incoming.edits.has(key)){
    input.value=incoming.edits.get(key);
    importedEdits.set(key,input.value);
   }
   showVariantImportSummary(summary,incoming,editing.production.colors);
   status.textContent='設定画面に反映しました。内容を確認して保存してください。';
  }catch(error){status.textContent='取り込めませんでした。'+error.message;}
 });
 get('edit').addEventListener('click',()=>edit(project));
 get('menu-sheets').addEventListener('click',openMenuSheets);
 cancel.addEventListener('click',()=>dialog.close());
 dialog.addEventListener('cancel',event=>{if(save.disabled)event.preventDefault();});

 function showRecovery(colors,entries=[]){
  get('recovery').hidden=false;
  const rows=Array.from({length:8},(_,index)=>{
   const row=document.createElement('div');
   const values=entries[index]??['',colors[index]??''];
   const inputs=['旧色','新色'].map((text,position)=>{
    const label=document.createElement('label'),input=document.createElement('input');
    input.value=values[position];
    input.placeholder='#RRGGBB';
    input.maxLength=7;
    input.autocapitalize='off';
    input.addEventListener('input',()=>{suggestionRequest=undefined;showingGuesses=false;explicitPairs=[];suggestions.hidden=true;});
    label.append(text+' '+(index+1),input);
    row.append(label);
    return input;
   });
   return {row,inputs};
  });
  recoveryInputs=rows.map(({inputs})=>inputs);
  get('recovery-fields').replaceChildren(...rows.map(({row})=>row));
 }

 function showSuggestions(entries){
  suggestions.hidden=false;
  if(!entries.length){
   suggestions.textContent='旧画像から色の対応候補を作れませんでした。必要に応じて手入力欄で設定してください。';
   return;
  }
  suggestions.textContent='旧画像から推測した対応候補です。色見本を確認して保存してください。';
  for(const [from,to] of entries){
   const pair=document.createElement('span');
   pair.className='variant-palette-pair';
   for(const [index,color] of [from,to].entries()){
    if(index)pair.append(' → ');
    const swatch=document.createElement('span');
    swatch.className='variant-palette-swatch';
    swatch.style.backgroundColor=color;
    swatch.setAttribute('aria-hidden','true');
    pair.append(swatch,color);
   }
   suggestions.append(' ',pair);
  }
 }

 async function pickPalette(current){
  const request={};
  suggestionRequest=request;
  const active=()=>suggestionRequest===request&&dialog.open&&editing===current;
  suggestions.hidden=false;
  suggestions.textContent='未差し替えの旧画像から色を確認しています…';
  let entries;
  try{entries=await suggestPaletteFromOldImages(current,{active});}
  catch{entries=[];}
  if(!active())return;
  suggestionRequest=undefined;
  if(manual.open&&recoveryInputs.some(([from],index)=>from.value||recoveryInputs[index][1].value!==(current.production.colors[index]??''))){
   suggestions.hidden=true;
   return;
  }
  if(entries.length){
   showRecovery(current.production.colors,entries);
   showingGuesses=true;
  }
  showSuggestions(entries);
 }

 function edit(current){
  if(!current?.colorVariant||dialog.open)return;
  editing=current;
  explicitPairs=[];
  showingGuesses=false;
  resetVariantManual(manual,summary);
  suggestionRequest=undefined;
  suggestions.hidden=true;
  get('name').value=current.name;
  const colors=current.production.colors;
  get('recovery').hidden=true;
  recoveryInputs=[];
  if(current.colorVariant.paletteMap===undefined)showRecovery(colors);
  const paletteFields=Array.from({length:Math.min(8,colors.length+1)},(_,index)=>{
   const label=document.createElement('label'),input=document.createElement('input');
   input.value=colors[index]??'';
   input.placeholder='#RRGGBB';
   input.maxLength=7;
   input.setAttribute('autocapitalize','off');
   input.addEventListener('input',()=>{explicitPairs=[];});
   label.append((colors[index]??'追加色')+' → ',input);
   return label;
  });
  get('colors').replaceChildren(get('colors').querySelector('legend'),...paletteFields);
  colorInputs=[...get('colors').querySelectorAll('input')];
  fields=variantDesignFields(current.production).filter(field=>field.hasColorWord);
  importedEdits=new Map();
  answer.value=fallback.value='';
  fallback.hidden=true;
  textInputs=fields.map(field=>{
   const label=document.createElement('label'),input=document.createElement('textarea');
   const [,category,slot,key]=field.path;
   label.append(category==='parts'?slotLabels.get(slot)+'・'+PART_LABELS[key]:field.label,input);
   input.rows=2;
   input.value=field.value;
   return {label,input,key:JSON.stringify(field.path)};
  });
  get('words').replaceChildren(...textInputs.map(({label})=>label));
  get('words-section').hidden=!fields.length;
  status.textContent='';
  save.disabled=cancel.disabled=false;
  dialog.showModal();
  if(current.colorVariant.paletteMap===undefined&&current.colorVariant.sourceColors===undefined)void pickPalette(current);
 }

 form.addEventListener('submit',event=>{
  event.preventDefault();
  if(save.disabled||!editing)return;
  if(suggestionRequest){
   status.textContent='旧画像の色の確認が終わってから保存してください。';
   return;
  }
  const before=editing;
  const settings=draft();
  try{configured(before,settings);}
  catch(error){
   const problem=error.message;
   const badColor=[...colorInputs,...recoveryInputs.flat()].find(input=>input.value.trim()&&!HEX_COLOR.test(input.value.trim()));
   const designInput=textInputs.find(({key})=>problem.startsWith(JSON.parse(key).slice(1).join('.')))?.input;
   const target=!settings.name.trim()?get('name'):badColor??designInput??
    (problem.includes('旧色')?colorInputs[0]:textInputs[0]?.input)??get('name');
   showVariantInputError(manual,status,target,problem);
   return;
  }
  save.disabled=cancel.disabled=true;
  status.textContent='保存中…';
  commit(before.id,current=>{
   if(current.name!==before.name||current.production!==before.production){
    throw new Error('作品の設計が更新されました。この画面を開き直してください。');
   }
   return configured(current,settings);
  },(ok,error)=>{
   save.disabled=cancel.disabled=false;
   if(ok){
    dialog.close();
    panel.scrollIntoView({block:'start'});
   }else status.textContent=error?.message??'保存できませんでした。';
  });
 });

 function render(next){
  const previous=project;
  project=next;
  panel.hidden=!next?.colorVariant;
  if(previous?.id!==next?.id||previous?.colorVariant!==next?.colorVariant)get('recolor-notice').textContent='';
  const replaced=new Set(next?.colorVariant?.replaced);
  for(const {id} of slots){
   document.querySelector('[data-slot="'+id+'"]')?.toggleAttribute(
    'data-variant-reference',Boolean(next?.colorVariant&&next.images[id]&&!replaced.has(id)));
  }
  if(panel.hidden||previous?.id===next.id&&previous.colorVariant===next.colorVariant&&previous.images===next.images)return;
  const missing=variantMissing(next,activeSlots(next));
  get('progress').textContent='色違い制作中：差し替え '+(activeSlots(next).length-missing.length)+'/'+activeSlots(next).length;
  get('menu-sheets').hidden=!missing.some(({id})=>id.startsWith('menu-'));
 }
 return {render,edit};
}

export function resetVariantManual(manual,summary){
 manual.open=false;
 summary.hidden=true;
 summary.textContent='';
}

export function showVariantImportSummary(summary,incoming,oldColors){
 const colors=[...incoming.colors].map(([index,value])=>(oldColors[index]??'追加色')+' → '+value);
 for(const [from,to] of incoming.recovery??[])colors.push(from+' → '+to+'（画像）');
 summary.hidden=false;
 summary.textContent=incoming.name+' ／ '+(colors.join('、')||'固定色の取り込みなし')+' ／ 設計の書き換え '+incoming.edits.size+'件';
}

export function showVariantInputError(manual,status,target,message){
 manual.open=true;
 status.textContent='保存できませんでした。'+message;
 target.focus();
 target.scrollIntoView({block:'center'});
}
