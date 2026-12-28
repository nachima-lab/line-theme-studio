import {individual,digitSlots} from './passcode.js';
import {variantImageProgress} from './color-variant.js';
import {offToneSliderValues} from './off-tone.js';
import {deriveStateImage} from './production-images.js';
import {makeWorkingPreview} from './image-preview.js';
import {menuPairId} from './production-list.js';

export function setupStateDerivation(slots,commit){
 const root=document.getElementById('state-derivation');
 const get=id=>document.getElementById('derive-'+id);
 const group=get('group'),mode=get('mode'),color=get('color'),shape=get('shape');
 const grid=get('grid'),status=get('status'),generate=get('preview'),apply=get('apply');
 const ranges=['saturation','lightness','opacity'].map(get);
 const pairs=slots.filter(slot=>menuPairId(slot.id)&&slot.id.endsWith('-off')).map(({id,label})=>
  ({off:id,on:menuPairId(id)+'-on',label:label.replace(/ OFF$/,'')}));
 pairs.push({off:'passcodeOff',on:'passcodeOn',label:'パスコード'});
 let project,request=0,rows=[],saving=false,paletteColorsKey,lastInvertedKey;
 const current=(row,images)=>images[row.off]===row.beforeOff&&images[row.on]===row.beforeOn;

 function updateApply(){
  apply.hidden=!rows.length;
  apply.disabled=saving||!rows.some(row=>row.selected.checked);
 }

 function clear(){
  request++;
  for(const row of rows)for(const url of row.urls)URL.revokeObjectURL(url);
  rows=[];
  grid.replaceChildren();
  status.textContent='';
  generate.disabled=false;
  updateApply();
 }

 function optionsChanged(){
  clear();
  get('muted').hidden=mode.value!=='muted';
  get('tint').hidden=mode.value==='muted';
  get('marker').hidden=!['marker','inverted'].includes(mode.value);
  get('inverted').hidden=mode.value!=='inverted';
  get('shape-size').nextElementSibling.value=get('shape-size').value==='84'?'おすすめ':get('shape-size').value+'%';
  get('color-swatch').style.background=color.value;
  generate.textContent=['marker','inverted'].includes(mode.value)?'ON画像の仕上がりを見る':'OFF画像の仕上がりを見る';
  const heading=document.getElementById('derive-heading'),note=document.getElementById('derive-note');
  if(heading)heading.textContent=mode.value==='inverted'?'OFF画像からON画像をまとめて作る':'ON画像からOFF画像をまとめて作る';
  if(note)note.textContent=mode.value==='inverted'
   ?'OFFの単色線画から、白い線画と背景図形を組み合わせたON画像を作ります。OFF線画色を指定すると、OFFもその色にそろえます。'
   :'OFFしか登録していないペアでは、その画像をONにも採用してOFFを作れます。シルエットやマーカーには透過背景の原画が適しています。';
  for(const input of ranges)input.nextElementSibling.value=(input.id==='derive-lightness'&&input.valueAsNumber>0?'+':'')+input.value+'%';
 }
 function presetTone(design){
  return group.value==='menu'&&design?.menuIconMode==='derived'?design.offTonePercent:undefined;
 }
 function resetSliders(percent){
  offToneSliderValues(percent).forEach((value,index)=>{ranges[index].value=value;});
  optionsChanged();
 }
 group.addEventListener('change',()=>{
  mode.value=group.value==='passcode'?'silhouette':'muted';
  if(project?.production.design?.menuIconMode==='derived'&&project.production.design.offTonePercent!==undefined){
   resetSliders(presetTone(project.production.design));
  }else optionsChanged();
 });
 for(const input of [mode,color,shape,get('icon-color'),get('off-color'),get('shape-size'),...ranges])input.addEventListener('input',optionsChanged);

 function adopt(selected){
  if(!selected.length||saving||generate.disabled||!project)return;
  const replaced=selected.flatMap(row=>Object.keys(row.items).filter(id=>project.images[id])
   .map(id=>slots.find(slot=>slot.id===id).label));
  if(replaced.length&&!confirm('登録済みの画像を上書きしますか？\n'+replaced.join('\n')))return;
  const id=project.id;
  saving=true;
  status.textContent='採用中…';
  updateApply();
  commit(id,latest=>{
   if(selected.some(row=>!current(row,latest.images)||row.variant!==latest.colorVariant))throw new Error('画像が変更されました。下書きを作り直してください。');
   const images={...latest.images},undo={...latest.production.undo};
   const redo=new Set(latest.production.design?.redo??[]);
   let updated=latest;
   for(const row of selected){
    const entries=Object.entries(row.items);
    updated={...updated,...variantImageProgress(updated,entries,{derivedFrom:row.derivedFrom})};
    for(const [slot,item] of entries){
     images[slot]=item;
     delete undo[slot];
     redo.delete(slot);
    }
   }
   const production={...latest.production,undo};
   if(production.design)production.design={...production.design,redo:[...redo]};
   return {...updated,images,production};
  },(success,error)=>{
   saving=false;
   if(project?.id===id)status.textContent=success?selected.length+'組を採用しました。':error?.message??'採用できませんでした。';
   updateApply();
  });
 }
 apply.addEventListener('click',()=>adopt(rows.filter(row=>row.selected.checked)));

 function addRow(pair,items,previews){
  const article=document.createElement('article');
  const heading=document.createElement('h3');heading.textContent=pair.label;
  const label=document.createElement('label'),selected=document.createElement('input');
  selected.type='checkbox';selected.checked=true;
  selected.addEventListener('change',updateApply);
  label.append(selected,' 一括採用に含める');
  const images=document.createElement('div');images.className='derive-images';
  const urls=previews.map(({slot,blob,changed})=>{
   const figure=document.createElement('figure'),image=document.createElement('img'),caption=document.createElement('figcaption');
   caption.textContent=(slot===pair.off?'OFF':'ON')+(changed?'（採用候補）':'（登録済み）');
   image.alt=caption.textContent;image.src=URL.createObjectURL(blob);
   figure.append(image,caption);images.append(figure);
   return image.src;
  });
  const button=document.createElement('button');
  button.className='primary';button.type='button';button.textContent='このペアを採用';button.disabled=true;
  const row={...pair,items,selected,urls,article,button};
  button.addEventListener('click',()=>adopt([row]));
  article.append(heading,label,images,button);
  rows.push(row);
  grid.append(article);
 }

 generate.addEventListener('click',async()=>{
  if(!project||saving)return;
  clear();
  const token=request,snapshot=project;
  const settings={offColor:get('off-color').value,mode:mode.value,marker:shape.value,color:color.value,iconColor:get('icon-color').value,shapeSize:get('shape-size').valueAsNumber/100,
   saturation:ranges[0].valueAsNumber/100,lightness:ranges[1].valueAsNumber/100,opacity:ranges[2].valueAsNumber/100};
  const errors=[];
  generate.disabled=true;
  status.textContent='下書きを作成中…';
  const passcodes=individual(snapshot)?digitSlots('Off').map(({id,label})=>({off:id,on:id.replace('Off','On'),label:label.replace(/ OFF$/,'')}))
   :[{off:'passcodeOff',on:'passcodeOn',label:'パスコード'}];
  const targets=pairs.concat(passcodes).filter(pair=>group.value==='all'||(pair.off.startsWith('passcode'))===(group.value==='passcode'));
  for(const pair of targets){
   if(token!==request)return;
   const beforeOff=snapshot.images[pair.off],beforeOn=snapshot.images[pair.on];
   const marker=['marker','inverted'].includes(settings.mode);
   const source=marker?beforeOff:beforeOn??beforeOff;
   if(!source){errors.push(pair.label+'：原画なし');continue;}
   try{
    const slot=marker?pair.on:pair.off;
    const blob=await deriveStateImage(source.blob,settings);
    const preview=await makeWorkingPreview(blob);
    if(token!==request)return;
    const items={[slot]:{name:source.name.replace(/\.[^.]+$/,'')+(marker?'-on.png':'-off.png'),blob,preview}};
    if(settings.mode==='inverted'){
     const offBlob=settings.offColor?await deriveStateImage(source.blob,{mode:'recolor',color:settings.offColor}):source.blob;
     items[pair.off]={name:source.name.replace(/\.[^.]+$/,'')+'-off.png',blob:offBlob,preview:settings.offColor?await makeWorkingPreview(offBlob):(source.preview??offBlob)};
    }
    if(!marker&&!beforeOn)items[pair.on]=beforeOff;
    const previews=[pair.off,pair.on].map(id=>{
     const image=items[id]??snapshot.images[id];
     return {slot:id,blob:image.preview??image.blob,changed:Boolean(items[id])};
    });
    addRow({...pair,beforeOff,beforeOn,variant:snapshot.colorVariant,
     derivedFrom:settings.mode==='muted'&&beforeOn?pair.on:settings.mode==='inverted'?pair.off:undefined},items,previews);
   }catch(error){
    if(token!==request)return;
    errors.push(pair.label+'：'+error.message);
   }
  }
  if(token!==request)return;
  generate.disabled=false;
  for(const row of rows)row.button.disabled=false;
  updateApply();
  status.textContent=(rows.length?'':'採用できる下書きがありません。')+
   (errors.length?' 対象外：'+errors.join('／'):'');
 });

 return next=>{
  const changedProject=project?.id!==next?.id;
  const previousTone=presetTone(project?.production.design);
  const nextTone=presetTone(next?.production.design);
  if(previousTone!==nextTone||changedProject)resetSliders(nextTone);
  const colors=next?.production.colors??[];
  const offColor=get('off-color');
  if(offColor&&paletteColorsKey!==JSON.stringify(colors)){
   paletteColorsKey=JSON.stringify(colors);
   const keep=offColor.value;
   offColor.replaceChildren(...['',...colors].map(hex=>{const o=document.createElement('option');o.value=hex;o.textContent=hex||'元画像の色';return o;}));
   offColor.value=[...offColor.options].some(o=>o.value===keep)?keep:'';
  }
  const paletteChanged=changedProject||JSON.stringify(colors)!==JSON.stringify(project?.production.colors??[]);
  if(changedProject||paletteChanged||project?.colorVariant!==next?.colorVariant||generate.disabled&&project?.images!==next?.images)clear();
  else if(next&&project?.images!==next.images){
   rows=rows.filter(row=>{
    if(current(row,next.images))return true;
    for(const url of row.urls)URL.revokeObjectURL(url);
    row.article.remove();
    return false;
   });
  }
  project=next;
  root.hidden=!next;
  const inv=next?.production.design?.menuIconMode==='inverted'?next.production.design.invertedIcon:undefined;
  const invKey=inv?JSON.stringify(inv):undefined;
  if(inv&&(changedProject||invKey!==lastInvertedKey)){
   mode.value='inverted';
   const ensure=(select,hex)=>{if(hex&&![...select.options].some(o=>o.value===hex))select.append(new Option(hex,hex));if(hex)select.value=hex;};
   ensure(color,inv.onBackgroundColor);
   if(inv.onIconColor)get('icon-color').value=inv.onIconColor;
   if(inv.shape)shape.value=inv.shape==='circle'?'disc':'rounded';
   if(inv.backgroundSizePercent)get('shape-size').value=inv.backgroundSizePercent;
   ensure(get('off-color'),inv.offColor);
   optionsChanged();
  }
  lastInvertedKey=invKey;
  if(paletteChanged){
   const prior=color.value;
   const luminance=hex=>[1,3,5].reduce((sum,i)=>sum+parseInt(hex.slice(i,i+2),16),0);
   const darkest=colors.length?[...colors].sort((a,b)=>luminance(a)-luminance(b))[0]:'#382A21';
   color.replaceChildren(...(colors.length?colors:['#382A21']).map(hex=>new Option(hex+(hex===darkest?'（おすすめ）':''),hex)));
   color.value=colors.includes(prior)&&!changedProject?prior:darkest;
   get('color-swatch').style.background=color.value;
  }
  updateApply();
 };
}
