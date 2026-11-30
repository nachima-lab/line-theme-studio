export function setupProfileComparison(){
 const root=document.getElementById('profile-comparison-images');
 return ['個人','グループ'].map(label=>{
  const figure=document.createElement('figure');
  const image=document.createElement('img');
  image.alt='プロフィール画像（'+label+'）';
  const frame=document.createElement('div');
  frame.className='profile-image profile-round';
  const caption=document.createElement('figcaption');
  caption.textContent=label;
  figure.append(frame,caption);
  root.append(figure);
  return url=>{
   if(url){
    if(image.src!==url)image.src=url;
    if(image.parentNode!==frame)frame.replaceChildren(image);
   }else{
    image.removeAttribute('src');
    frame.textContent='画像未登録';
   }
  };
 });
}
