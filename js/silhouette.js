export function sourceFor(design,id){
 if(design?.menuIconMode==='silhouette'&&/^menu-.+-off$/.test(id))
  return {id:id.replace(/-off$/,'-on'),color:design.silhouetteIcon?.color??'#B6A99A'};
 if(design?.passcodeSilhouette&&/^passcodeOff[1-4]?$/.test(id)&&
    (design.passcodeMode==='individual')===/\d$/.test(id))
  return {id:id.replace('Off','On'),color:design.passcodeSilhouette.color};
}

export async function shadow(image,color,id){
 const {deriveStateImage}=await import('./production-images.js');
 const {makeWorkingPreview}=await import('./image-preview.js');
 const {rememberWarning,sheetWarning}=await import('./sheet-artwork.js');
 const blob=await deriveStateImage(image.blob,{mode:'silhouette',color});
 rememberWarning(blob,sheetWarning(image.blob));
 return {name:id+'.png',blob,preview:await makeWorkingPreview(blob)};
}

// Rebuild only affected pairs before committing the project as one transaction.
export async function synchronize(before,next){
 const design=next.production.design;
 if(design?.menuIconMode!=='silhouette'&&!design?.passcodeSilhouette)return next;
 const images={...next.images},undo={...next.production.undo};
 const iconSettings={...next.exportSettings?.iconSettings};
 const replaced=new Set(next.colorVariant?.replaced);
 for(const id of new Set([...Object.keys(images),...Object.keys(before.images),...Object.keys(iconSettings)])){
  const off=id.replace(/-on$/,'-off').replace(/^passcodeOn/,'passcodeOff');
  if(off===id)continue;
  const pair=sourceFor(design,off);
  if(!pair)continue;
  if(iconSettings[id])iconSettings[off]={...iconSettings[id]};
  else delete iconSettings[off];
  if(!images[id]){
   if(before.images[id]){delete images[off];delete undo[off];replaced.delete(off);}
   continue;
  }
  if(!images[off]||images[id].blob!==before.images[id]?.blob||images[off].blob!==before.images[off]?.blob||
     pair.color!==sourceFor(before.production.design,off)?.color){
   images[off]=await shadow(images[id],pair.color,off);
   delete undo[off];
   if(replaced.has(id))replaced.add(off);
  }
 }
 const exportSettings={...next.exportSettings};
 if(Object.keys(iconSettings).length)exportSettings.iconSettings=iconSettings;
 else delete exportSettings.iconSettings;
 return {...next,images,exportSettings,production:{...next.production,undo},
  ...(next.colorVariant?{colorVariant:{...next.colorVariant,replaced:[...replaced]}}:{})};
}
