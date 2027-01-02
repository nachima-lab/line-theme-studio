import {deriveStateImage} from './production-images.js';
import {renderSlot} from './export-images.js';
import {adjustment,backgroundFrame,iconPlacement,PNG_LIMIT} from './export-spec.js';

// Only previewed files are retained. ZIP generation keeps its own short-lived batch.
const previewFiles=new Map();
const previewLimit=16;

export function submissionImageKey(spec,settings,iconMode){
 if(spec.tint)return spec.tint+':'+submissionImageKey({...spec,tint:null},settings,iconMode);
 switch(spec.kind){
  case 'crop': {
   const frame=backgroundFrame(spec,settings);
   const fade=spec.slot==='talkBackground'?adjustment(settings,'talkFade'):0;
   return (frame?JSON.stringify([frame.x,frame.y,frame.zoom]):adjustment(settings,spec.name))+':'+fade;
  }
  case 'icon':return iconMode==='box'?'box:'+JSON.stringify(iconPlacement(spec,settings)):'circle';
  case 'passcode':return adjustment(settings,'passcodeWhite')+':'+adjustment(settings,'passcodeWidth')+':'+JSON.stringify(iconPlacement(spec,settings));
  case 'profile':return adjustment(settings,'profileWhite');
  default:return '';
 }
}

export async function submissionImages(blob,specs,settings,{preview=false,iconMode}={}){
 // Tint the final ON raster so white removal and placement use identical pixels.
 if(specs[0]?.original)blob=specs[0].original;
 const files=new Map(),missing=[];
 for(const spec of specs){
  const key=submissionImageKey(spec,settings,iconMode),entry=previewFiles.get(spec.name);
  if(entry?.blob===blob&&entry.key===key){
   previewFiles.delete(spec.name);
   previewFiles.set(spec.name,entry);
   files.set(spec.name,entry.file);
  }else missing.push(spec);
 }
 if(missing.length){
  for(const file of await renderSlot(blob,missing,settings,iconMode)){
   if(missing[0].tint)file.blob=await deriveStateImage(file.blob,{mode:'silhouette',color:missing[0].tint});
   files.set(file.name,file);
   if(preview&&file.blob.size<=PNG_LIMIT){
    const spec=missing.find(spec=>spec.name===file.name);
    previewFiles.delete(file.name);
    previewFiles.set(file.name,{blob,key:submissionImageKey(spec,settings,iconMode),file});
    if(previewFiles.size>previewLimit)previewFiles.delete(previewFiles.keys().next().value);
   }
  }
 }
 return specs.map(spec=>files.get(spec.name));
}
