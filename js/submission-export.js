import {variantMissing} from './color-variant.js';
import {outputImage} from './talk-padding.js';
import {activeSlots} from './store.js';
import {outputFiles,PNG_LIMIT} from './export-spec.js';
import {submissionImages} from './submission-images.js';

export const OPTIONAL_MENU_BACKGROUND='menuBackground';

export function submissionSpecs(project){
 return outputFiles(project).filter(spec=>spec.slot!==OPTIONAL_MENU_BACKGROUND||project?.images[spec.slot]?.blob);
}

export function missingImages(project){
 return activeSlots(project).filter(slot=>slot.id!==OPTIONAL_MENU_BACKGROUND&&!project?.images[slot.id]?.blob);
}

async function pngSize(blob){
 const header=new Uint8Array(await blob.slice(0,24).arrayBuffer());
 const signature=[137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82];
 if(header.length!==24||signature.some((byte,index)=>byte!==header[index])){
  throw new Error('PNGのヘッダーが不正です');
 }
 const view=new DataView(header.buffer);
 return {width:view.getUint32(16),height:view.getUint32(20)};
}

async function validateOutput(files,specs){
 if(files.length!==specs.length||new Set(files.map(file=>file.name)).size!==specs.length){
  throw new Error('生成したファイルが重複しているか、'+specs.length+'点そろっていません');
 }
 const byName=new Map(files.map(file=>[file.name,file]));
 return Promise.all(specs.map(async spec=>{
  const file=byName.get(spec.name);
  if(!file)throw new Error(spec.name+' がありません');
  const {width,height}=await pngSize(file.blob);
  const errors=[];
  if(width!==spec.width||height!==spec.height)errors.push('指定の寸法と一致しません');
  if(file.blob.size>PNG_LIMIT)errors.push('色数調整後も1 MBに収まりません');
  return {...file,width,height,bytes:file.blob.size,errors};
 }));
}

export async function generateSubmission(project,onProgress=()=>{}){
 const pending=variantMissing(project,activeSlots(project));
 if(pending.length)throw new Error('色違いの差し替えが必要です。'+pending.map(({label,reason})=>label+'：'+reason).join('／'));
 const missing=missingImages(project);
 if(missing.length)throw new Error('未登録の原画があります');
 const files=[],expected=submissionSpecs(project);
 for(const slot of activeSlots(project)){
  const specs=expected.filter(file=>file.slot===slot.id);
  if(!specs.length)continue;
  try{
   files.push(...await submissionImages(outputImage(project,slot.id).blob,specs,project.exportSettings,{iconMode:project.iconMode}));
  }catch(error){throw new Error(slot.label+'：'+error.message);}
  onProgress(files.length);
 }
 return validateOutput(files,expected);
}
