import {createRecoverablePreview} from './recoverable-preview.js';

export function setupProfileComparison(){
 const panel=document.getElementById('profile-comparison');
 const root=document.getElementById('profile-comparison-images');
 const profiles=[['profilePersonal','プロフィール個人'],['profileGroup','プロフィールグループ']];
 const views=profiles.map(([id,label])=>{
  const section=document.createElement('section');
  const title=document.createElement('h3');
  title.textContent=label;
  const row=document.createElement('div');
  row.className='profile-comparison-row';
  const frames=['正方形','円形の目安'].map((description,index)=>{
   const figure=document.createElement('figure');
   const frame=document.createElement('div');
   frame.className=index?'profile-image profile-round':'profile-image';
   const caption=document.createElement('figcaption');
   caption.textContent=description;
   figure.append(frame,caption);
   row.append(figure);
   return frame;
  });
  const error=document.createElement('p');
  error.setAttribute('role','status');
  section.append(title,row,error);
  root.append(section);
  const preview=createRecoverablePreview({
   label,
   attach(image){
    frames.forEach((frame,index)=>{
     frame.replaceChildren(image?(index?image.cloneNode():image):'画像未登録');
    });
   },
   report(message){
    error.textContent=message;
    error.hidden=!message;
    error.toggleAttribute('data-image-error',Boolean(message));
   }
  });
  return {id,preview};
 });
 let project;
 function refresh(){
  for(const {id,preview} of views)preview.show(project,panel.open?project?.images[id]:null);
 }
 panel.addEventListener('toggle',refresh);
 return {
  render(current){project=current;refresh();},
  retry(){for(const {preview} of views)preview.retry();}
 };
}
