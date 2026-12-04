import {renderSlot} from './export-images.js';
import {adjustment,PNG_LIMIT} from './export-spec.js';

// Only previewed files are retained. ZIP generation keeps its own short-lived batch.
const previewFiles=new Map();
const previewLimit=16;

export function submissionImageKey(spec,settings){
 switch(spec.kind){
  case 'crop': {
   const frame=spec.slot==='talkBackground'&&settings?.talkFrames?.[spec.name];
   return frame?JSON.stringify([frame.x,frame.y,frame.zoom]):adjustment(settings,spec.name);
  }
  case 'passcode':return adjustment(settings,'passcodeWhite')+':'+adjustment(settings,'passcodeWidth');
  case 'profile':return adjustment(settings,'profileWhite');
  default:return '';
 }
}

export async function submissionImages(blob,specs,settings,{preview=false}={}){
 const files=new Map(),missing=[];
 for(const spec of specs){
  const key=submissionImageKey(spec,settings),entry=previewFiles.get(spec.name);
  if(entry?.blob===blob&&entry.key===key){
   previewFiles.delete(spec.name);
   previewFiles.set(spec.name,entry);
   files.set(spec.name,entry.file);
  }else missing.push(spec);
 }
 if(missing.length){
  for(const file of await renderSlot(blob,missing,settings)){
   files.set(file.name,file);
   if(preview&&file.blob.size<=PNG_LIMIT){
    const spec=missing.find(spec=>spec.name===file.name);
    previewFiles.delete(file.name);
    previewFiles.set(file.name,{blob,key:submissionImageKey(spec,settings),file});
    if(previewFiles.size>previewLimit)previewFiles.delete(previewFiles.keys().next().value);
   }
  }
 }
 return specs.map(spec=>files.get(spec.name));
}
