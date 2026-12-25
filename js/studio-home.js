const orderKey='line-theme-studio-recent-v1';

export function projectLabel(project){
 const id=project.sales?.registrationId?.trim();
 return id?project.name+'（登録ID：'+id+'）':project.name;
}

export function recentProjects(projects,order,query=''){
 const byId=new Map(projects.map(project=>[project.id,project]));
 const ids=new Set([...order,...[...byId.keys()].reverse()]);
 const ordered=[...ids].map(id=>byId.get(id)).filter(Boolean);
 const term=query.trim().toLowerCase();
 if(!term)return ordered.slice(0,3);
 return ordered.filter(project=>[project.name,project.sales?.registrationId].some(value=>value?.toLowerCase().includes(term)));
}

export function setupRecent(open){
 const list=document.getElementById('recent-projects');
 const search=document.getElementById('recent-search');
 let order=[],urls=[],current=[];
 search.addEventListener('input',()=>render({projects:current}));
 const methods=new Map();
 try{
  const saved=JSON.parse(localStorage.getItem(orderKey));
  if(Array.isArray(saved))for(const entry of saved){
   if(typeof entry?.id!=='string')continue;
   order.push(entry.id);
   if(['sheet','single'].includes(entry.method))methods.set(entry.id,entry.method);
  }
 }catch{}
 function render({projects}){
  current=projects;
  urls.forEach(url=>URL.revokeObjectURL(url));
  urls=[];
  list.replaceChildren();
  document.getElementById('more-projects').hidden=projects.length<=3;
  search.parentElement.hidden=!projects.length;
  const matches=recentProjects(projects,order,search.value);
  if(projects.length&&!matches.length)list.textContent='一致する作品がありません。';
  for(const project of matches){
   const button=document.createElement('button');
   button.type='button';
   const item=project.images.mainImage??Object.values(project.images)[0];
   const thumb=document.createElement(item?'img':'span');
   if(item){
    thumb.alt='';
    thumb.src=URL.createObjectURL(item.preview??item.blob);
    urls.push(thumb.src);
   }else thumb.textContent='画像なし';
   button.append(thumb,projectLabel(project));
   button.onclick=()=>open(project.id,methods.get(project.id));
   list.append(button);
  }
  if(!projects.length)list.textContent='保存した作品がここに並びます。';
 }
 function saved(collection,method=document.body.dataset.method){
  const {projects,activeId}=collection;
  const ids=new Set(projects.map(project=>project.id));
  order=[activeId,...order.filter(id=>id!==activeId&&ids.has(id))].filter(Boolean);
  if(activeId&&method)methods.set(activeId,method);
  try{
   localStorage.setItem(orderKey,JSON.stringify(order.map(id=>({id,method:methods.get(id)}))));
  }catch{}
  render(collection);
 }
 return {render,saved};
}

export function storeStatus(asset){
 if(!asset)return 'メイン画像がありません。';
 if(asset.error)return asset.error;
 if(!asset.url)return '読み込み中…';
 return asset.short?'原画の高さが足りないため、上下の背景を補っています。':'';
}

export function storeText(project){
 const texts=project?.sales?.texts;
 const text=[texts?.ja,...Object.values(texts??{})].find(entry=>entry?.title?.trim()||entry?.description?.trim())??texts?.ja;
 return {
  title:text?.title?.trim()||'タイトル未入力',
  creator:text?.creatorName?.trim()||'クリエイター名未入力',
  description:text?.description?.trim()||'説明文未入力'
 };
}
