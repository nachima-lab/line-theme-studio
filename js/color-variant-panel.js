import {configureColorVariant,variantDesignFields,variantMissing} from './color-variant.js';
import {PART_LABELS} from './image-prompt.js';
import {validateDesign} from './design-sheet.js';

export function setupColorVariantPanel({slots,commit,openPart,openMenuSheets}){
 const get=id=>document.getElementById('variant-'+id);
 const panel=get('panel'),dialog=get('dialog'),form=get('form'),list=get('list');
 const status=get('status'),save=get('save'),cancel=get('cancel');
 const slotLabels=new Map(slots.map(({id,label})=>[id,label]));
 let project,editing,colorInputs=[],textInputs=[];
 get('edit').addEventListener('click',()=>edit(project));
 get('menu-sheets').addEventListener('click',()=>{list.parentElement.open=false;openMenuSheets();});
 cancel.addEventListener('click',()=>dialog.close());
 dialog.addEventListener('cancel',event=>{if(save.disabled)event.preventDefault();});

 function edit(current){
  if(!current?.colorVariant||dialog.open)return;
  editing=current;
  get('name').value=current.name;
  const colors=current.production.colors;
  const paletteFields=Array.from({length:Math.min(8,colors.length+1)},(_,index)=>{
   const label=document.createElement('label'),input=document.createElement('input');
   input.value=colors[index]??'';
   input.placeholder='#RRGGBB';
   input.maxLength=7;
   input.setAttribute('autocapitalize','off');
   label.append((colors[index]??'追加色')+' → ',input);
   return label;
  });
  get('colors').replaceChildren(get('colors').querySelector('legend'),...paletteFields);
  colorInputs=[...get('colors').querySelectorAll('input')];
  const fields=variantDesignFields(current.production).filter(field=>field.hasColorWord);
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
 }

 form.addEventListener('submit',event=>{
  event.preventDefault();
  if(save.disabled||!editing)return;
  const before=editing;
  const settings={name:get('name').value,colors:colorInputs.map(input=>input.value),
   edits:new Map(textInputs.map(({key,input})=>[key,input.value]))};
  save.disabled=cancel.disabled=true;
  status.textContent='保存中…';
  commit(before.id,current=>{
   if(current.name!==before.name||current.production!==before.production){
    throw new Error('作品の設計が更新されました。この画面を開き直してください。');
   }
   const next=configureColorVariant(current,settings);
   if(next.production.design)next.production.design=validateDesign(next.production.design,[...slotLabels.keys()]);
   return next;
  },(ok,error)=>{
   save.disabled=cancel.disabled=false;
   if(ok){
    dialog.close();
    list.parentElement.open=true;
    panel.scrollIntoView({block:'start'});
   }else status.textContent=error?.message??'保存できませんでした。';
  });
 });

 function render(next){
  const previous=project;
  project=next;
  panel.hidden=!next?.colorVariant;
  const replaced=new Set(next?.colorVariant?.replaced);
  for(const {id} of slots){
   document.querySelector('[data-slot="'+id+'"]')?.toggleAttribute(
    'data-variant-reference',Boolean(next?.colorVariant&&next.images[id]&&!replaced.has(id)));
  }
  if(panel.hidden||previous?.id===next.id&&previous.colorVariant===next.colorVariant&&previous.images===next.images)return;
  const missing=variantMissing(next,slots);
  get('progress').textContent='色違い制作中：差し替え '+(slots.length-missing.length)+'/'+slots.length;
  list.replaceChildren(...missing.map(({id,label,reason})=>{
   const item=document.createElement('li'),button=document.createElement('button');
   button.type='button';
   button.textContent=label;
   button.addEventListener('click',()=>{list.parentElement.open=false;openPart(id);});
   item.append(button,document.createTextNode(' '+reason));
   return item;
  }));
  get('menu-sheets').hidden=!missing.some(({id})=>id.startsWith('menu-'));
 }
 return {render,edit};
}
