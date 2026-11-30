export function setupProfileComparison(){
 const root=document.getElementById('profile-comparison-images');
 return ['個人','グループ'].map(label=>{
  const figure=document.createElement('figure');
  const image=document.createElement('img');
  image.alt='プロフィール画像（'+label+'）';
  const frame=document.createElement('button');
  frame.type='button';
  frame.setAttribute('aria-label',label+'のプロフィール画像の四隅を確認');
  frame.setAttribute('aria-pressed','false');
  frame.addEventListener('click',()=>{
   const round=frame.classList.toggle('profile-round');
   frame.setAttribute('aria-pressed',String(!round));
  });
  frame.className='profile-image profile-round';
  const caption=document.createElement('figcaption');
  caption.textContent=label;
  figure.append(frame,caption);
  root.append(figure);
  return url=>{
   frame.disabled=!url;
   if(url){
    if(image.src!==url)image.src=url;
    if(image.parentNode!==frame)frame.replaceChildren(image);
   }else{
    image.removeAttribute('src');
    frame.classList.add('profile-round');
    frame.setAttribute('aria-pressed','false');
    frame.textContent='画像未登録';
   }
  };
 });
}
