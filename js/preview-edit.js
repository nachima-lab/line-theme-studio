import {adjustment} from './export-spec.js';

// assets contains only the outputs requested for the current preview and device.
export function previewEdits(project,assets){
 const edits=[];
 if(!project)return edits;
 const slots=Array.isArray(assets)?assets:[...assets].filter(([,asset])=>asset.url).map(([id])=>id);
 for(const [id,label] of [['talkBackground','トーク背景'],['menuBackground','メニュー背景']]){
  if(slots.includes(id))edits.push({id,label});
 }
 if(slots.some(id=>id==='passcodeOn'||id==='passcodeOff')){
  edits.push({id:'passcode',label:'パスコード',keys:['passcodeWidth','passcodeWhite']});
 }
 if(slots.some(id=>id==='profilePersonal'||id==='profileGroup')){
  edits.push({id:'profile',label:'プロフィール',keys:['profileWhite']});
 }
 const icons=slots.filter(id=>id.startsWith('menu-'));
 if(project.iconMode==='box'&&icons.length)edits.push({id:'icons',label:'メニューアイコン',icons});
 return edits;
}

export function setupPreviewEdits({activeProject,savedProject=activeProject,openFrame,openIcons,
 bar=document.getElementById('preview-edits'),onOpen,onClose,editable}){
 const controls=new Map();

 const dialog=document.getElementById('preview-adjust');
 const body=dialog.querySelector('div');
 dialog.querySelector('button').onclick=()=>dialog.close();
 function open(edit,os,button){
  if(edit.icons){
   onOpen?.();
   openIcons(edit.icons,os,onOpen?'下書きの一覧に戻る':'確認に戻る',()=>{
    onClose?.();
    button.focus();
   });
   return;
  }
  if(!edit.keys){
   openFrame(activeProject(),edit.id,os,button);
   return;
  }
  dialog.querySelector('button').textContent=onOpen?'下書きの一覧に戻る':'確認に戻る';
  onOpen?.();
  dialog.querySelector('h2').textContent=edit.label+'を直す';
  const restore=moveSettings(body,edit.keys,activeProject().exportSettings,savedProject);
  dialog.onclose=()=>{
   restore();
   onClose?.();
   button.focus();
  };
  dialog.showModal();
 }
 return (project,assets,os)=>{
  const visible=editable?[...assets].filter(([id,asset])=>asset.url&&editable(id)).map(([id])=>id):assets;
  const edits=project&&project.id===activeProject()?.id?previewEdits(project,visible):[];
  const projectId=project?.id;
  bar.hidden=!edits.length;
  const buttons=edits.map(edit=>{
   const button=controls.get(edit.id)??document.createElement('button');
   controls.set(edit.id,button);
   button.type='button';
   button.id=(onOpen?'sheet-edit-':'edit-')+edit.id;
   button.textContent=edit.label+'を直す';
   button.onclick=()=>{if(projectId===activeProject()?.id)open(edit,os,button);};
   return button;
  });
  if(buttons.length!==bar.children.length||buttons.some((b,i)=>bar.children[i]!==b))bar.replaceChildren(...buttons);
 };
}

function moveSettings(body,keys,settings,savedProject){
 const restores=keys.map(key=>{
  const input=document.getElementById('setting-'+key);
  const label=input.parentNode;
  input.value=adjustment(settings,key);
  const marker=document.createComment(key);
  label.replaceWith(marker);
  body.append(label);
  return ()=>{
   marker.replaceWith(label);
   input.value=adjustment(savedProject()?.exportSettings,key);
  };
 });
 return ()=>restores.forEach(restore=>restore());
}
