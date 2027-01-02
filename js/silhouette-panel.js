import {HEX_COLOR} from './production-data.js';
import {MENU_ICON_MODES} from './design-sheet.js';

export function renderSilhouettes(root,project,apply){
 const {design,colors=[]}=project?.production??{};
 root.replaceChildren();
 const menu=document.createElement('select');
 for(const [value,label] of Object.entries({'':'未設定',...MENU_ICON_MODES})){
  const option=document.createElement('option');
  option.value=value;option.textContent=label;menu.append(option);
 }
 menu.value=design?.menuIconMode??'';
 const pass=document.createElement('input');
 pass.type='checkbox';pass.checked=Boolean(design?.passcodeSilhouette);
 function label(title,input){
  const el=document.createElement('label');el.append(title,input);root.append(el);
 }
 function picker(title,setting){
  const box=document.createElement('fieldset'),legend=document.createElement('legend');
  legend.textContent=title;
  const sample=document.createElement('input'),text=document.createElement('input');
  sample.type='color';text.type='text';text.maxLength=7;
  sample.setAttribute('aria-label',title);text.setAttribute('aria-label',title+' HEX');
  sample.value=text.value=setting?.color??colors[0]??'#B6A99A';
  sample.addEventListener('input',()=>{text.value=sample.value.toUpperCase();});
  text.addEventListener('input',()=>{if(HEX_COLOR.test(text.value))sample.value=text.value;});
  box.append(legend,sample,text);
  for(const color of colors){
   const button=document.createElement('button');
   button.type='button';button.textContent=color;
   button.setAttribute('style','border-left:20px solid '+color);
   button.addEventListener('click',()=>{sample.value=text.value=color;});
   box.append(button);
  }
  root.append(box);
  return {box,text};
 }
 label('メニューのOFF／ON方式',menu);
 const icons=picker('メニューのシルエット色',design?.silhouetteIcon);
 label('パスコードのOFFをシルエットにする',pass);
 const codes=picker('パスコードのシルエット色',design?.passcodeSilhouette);
 const update=()=>{
  icons.box.hidden=menu.value!=='silhouette';
  codes.box.hidden=!pass.checked;
 };
 menu.addEventListener('change',update);pass.addEventListener('change',update);update();
 const button=document.createElement('button'),note=document.createElement('p');
 button.type='button';button.textContent='方式と色を反映';
 note.setAttribute('role','status');
 note.textContent='シルエットにすると、該当するOFF画像をONから作り直します。';
 button.addEventListener('click',()=>{
  const changes={menuIconMode:menu.value||undefined};
  for(const [key,{box,text}] of [['silhouetteIcon',icons],['passcodeSilhouette',codes]]){
   if(!box.hidden&&!HEX_COLOR.test(text.value)){note.textContent='色は #B6A99A のように入力してください。';return;}
   changes[key]=box.hidden?undefined:{color:text.value.toUpperCase()};
  }
  void apply(changes);
 });
 root.append(button,note);
}
