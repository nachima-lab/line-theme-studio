const scope=location.hostname.endsWith('.githack.com')?location.pathname.split('/').slice(1,3).join('/'):'';
const prefix='line-theme-studio:part-workspace:v1:'+scope+':';
const tabKey=prefix+'tab';
const recentKey=prefix+'recent-tab';
const memory=new Map();
let tab;
try{
 const navigation=performance.getEntriesByType('navigation')[0]?.type;
 const returning=navigation==='reload'||navigation==='back_forward';
 // Safari can recreate the document and drop its session storage on return.
 tab=history.state?.lineThemeTab??sessionStorage.getItem(tabKey)
  ??(returning?localStorage.getItem(recentKey):null)??crypto.randomUUID();
}catch{
 tab=crypto.randomUUID();
}
try{sessionStorage.setItem(tabKey,tab);}catch{}
try{history.replaceState({...history.state,lineThemeTab:tab},'');}catch{}

export function markPartNavigation(){
 try{
  if(history.state?.lineThemeTab!==tab)history.replaceState({...history.state,lineThemeTab:tab},'');
  localStorage.setItem(recentKey,tab);
 }catch{}
}

export function readPartState(key){
 if(memory.has(key))return memory.get(key);
 try{return JSON.parse(localStorage.getItem(prefix+tab+':'+key));}
 catch{return null;}
}

export function writePartState(key,value){
 memory.set(key,value);
 try{
  if(value===null)localStorage.removeItem(prefix+tab+':'+key);
  else localStorage.setItem(prefix+tab+':'+key,JSON.stringify(value));
  memory.delete(key);
  return true;
 }catch{return false;}
}

export const partDraftKey=(project,slot)=>'draft:'+JSON.stringify([project,slot]);
