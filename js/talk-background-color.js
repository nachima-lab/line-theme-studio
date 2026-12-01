export const HEX_BACKGROUND=/^#[0-9A-Fa-f]{6}$/;
const DEFAULT_COLOR='#F7ECD7';

export function readTalkBackgroundColor(value){
 return {
  enabled:value?.enabled===true,
  hex:typeof value?.hex==='string'&&HEX_BACKGROUND.test(value.hex)?value.hex.toUpperCase():DEFAULT_COLOR
 };
}

export function setupTalkBackgroundColor(save){
 const panel=document.getElementById('talk-color-settings');
 const enabled=document.getElementById('talk-color-enabled');
 const picker=document.getElementById('talk-color-picker');
 const hex=document.getElementById('talk-color-hex');
 const note=document.getElementById('talk-color-note');
 const error=document.getElementById('talk-color-error');
 let setting;
 function apply(value){
  error.textContent='';
  save(value);
 }
 enabled.addEventListener('change',()=>apply({enabled:enabled.checked,hex:setting.hex}));
 picker.addEventListener('change',()=>apply({enabled:setting.enabled,hex:picker.value.toUpperCase()}));
 hex.addEventListener('change',()=>{
  const value=hex.value.trim();
  if(!HEX_BACKGROUND.test(value)){
   error.textContent='色コードは #FF0000 のように入力してください。';
   return;
  }
  apply({enabled:setting.enabled,hex:value.toUpperCase()});
 });
 return project=>{
  const next=readTalkBackgroundColor(project?.talkBackgroundColor);
  panel.hidden=!project;
  if(project?.id!==setting?.projectId||next.enabled!==setting?.enabled||next.hex!==setting?.hex){
   enabled.checked=next.enabled;
   hex.value=picker.value=next.hex;
   error.textContent='';
  }
  hex.disabled=picker.disabled=!next.enabled;
  note.textContent=project?.images.talkBackground?.blob?'登録済みの背景画像が優先されます。指定色は保持されます。':
   '指定色はLINE Creators Marketでも設定してください。提出ZIPの画像には入りません。';
  setting={...next,projectId:project?.id};
 };
}
