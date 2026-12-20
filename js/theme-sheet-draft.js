let database;

function openDraftDatabase(){
 if(database)return database;
 database=new Promise((resolve,reject)=>{
  const request=indexedDB.open('line-theme-studio-sheet-draft',1);
  request.onupgradeneeded=()=>request.result.createObjectStore('drafts');
  request.onsuccess=()=>resolve(request.result);
  request.onerror=()=>reject(request.error);
 });
 database.catch(()=>{database=undefined;});
 return database;
}

function key(){
 return location.hostname.endsWith('.githack.com')?location.pathname.split('/').slice(1,3).join('/'):'studio';
}

async function draftOperation(mode,operation){
 const db=await openDraftDatabase();
 return new Promise((resolve,reject)=>{
  const transaction=db.transaction('drafts',mode);
  const request=operation(transaction.objectStore('drafts'),key());
  transaction.oncomplete=()=>resolve(request.result);
  transaction.onabort=()=>reject(transaction.error??new Error('下書きを保存できませんでした。'));
 });
}

export const readThemeDraft=()=>draftOperation('readonly',(store,id)=>store.get(id));
export const writeThemeDraft=draft=>draftOperation('readwrite',(store,id)=>draft?store.put(draft,id):store.delete(id));
