const RELOAD_PARAM='_line_theme_update';
const versionPattern=/^[a-f0-9]{64}$/;

export function updateStatus(running,latest){
 if(!versionPattern.test(running??'')||!versionPattern.test(latest??''))return null;
 return running===latest?'current':'available';
}

export function updateReloadUrl(href,token){
 const url=new URL(href);
 url.searchParams.set(RELOAD_PARAM,token);
 return url;
}

export async function prepareUpdate({isBusy,waitForQueues,hasSaveError,keepDrafts}){
 if(isBusy())return 'editing';
 await waitForQueues();
 if(isBusy())return 'editing';
 if(hasSaveError())return 'saving';
 return keepDrafts()?'ready':'editing';
}

export function setupAppUpdate({status,button,prepare}){
 const running=document.querySelector('meta[name="app-version"]')?.content;
 if(!versionPattern.test(running??''))return;
 const page=new URL(location.href);
 if(page.searchParams.has(RELOAD_PARAM)){
  page.searchParams.delete(RELOAD_PARAM);
  try{history.replaceState(history.state,'',page);}catch{}
 }

 const check=async()=>{
  try{
   const url=new URL('./app-version.json',page);
   url.searchParams.set('_',Date.now().toString());
   const response=await fetch(url,{cache:'no-store',signal:AbortSignal.timeout?.(5000)});
   if(!response.ok)return;
   const result=updateStatus(running,(await response.json()).version);
   if(!result)return;
   status.hidden=false;
   status.textContent=result==='current'?'最新版です':'';
   button.hidden=result==='current';
  }catch{/* 版の確認ができなくても制作を続けられる。 */}
 };
 button.addEventListener('click',async()=>{
  button.disabled=true;
  try{
   const result=await prepare();
   status.hidden=false;
   if(result==='ready'){
    // 同じタブと履歴の状態のまま、古いHTMLのキャッシュを避ける。
    history.replaceState(history.state,'',updateReloadUrl(location.href,Date.now().toString()));
    location.reload();
    return;
   }
   status.textContent=result==='saving'?'保存が終わってから更新してください。':'編集中の内容を保存するか閉じてから更新してください。';
  }catch{
   status.hidden=false;
   status.textContent='更新できませんでした。もう一度お試しください。';
  }
  button.disabled=false;
 });
 void check();
}
