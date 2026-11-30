import {markPartNavigation,readPartState,writePartState} from './part-workspace-state.js';

export function setupWorkflowTabs(onSelect){
 let initialized=false,scrollTimer;
 const nav=readPartState('workflow');
 const tabs=[...document.querySelectorAll('.workflow-tabs [role="tab"]')];
 function select(selected,scroll=true){
  document.body.dataset.workflowStage=selected.id.slice(9);
  for(const tab of tabs){
   const active=tab===selected;
   tab.setAttribute('aria-selected',String(active));
   tab.tabIndex=active?0:-1;
   document.getElementById(tab.getAttribute('aria-controls')).hidden=!active;
  }
  if(scroll){
   selected.focus({preventScroll:true});
   document.getElementById(selected.getAttribute('aria-controls')).scrollIntoView({block:'start'});
  }
  onSelect(document.body.dataset.workflowStage);
  remember();
 }
 for(const [index,tab] of tabs.entries()){
  tab.addEventListener('click',()=>select(tab));
  tab.addEventListener('keydown',event=>{
   const target={ArrowLeft:(index+tabs.length-1)%tabs.length,ArrowRight:(index+1)%tabs.length,
    Home:0,End:tabs.length-1}[event.key];
   if(target===undefined)return;
   event.preventDefault();
   select(tabs[target]);
  });
 }
 function remember(){
  if(!initialized)return;
  markPartNavigation();
  writePartState('workflow',{stage:document.body.dataset.workflowStage,top:window.scrollY});
 }
 addEventListener('scroll',()=>{
  clearTimeout(scrollTimer);
  scrollTimer=setTimeout(remember,120);
 },{passive:true});
 addEventListener('pagehide',remember);
 document.addEventListener('visibilitychange',()=>{
  if(document.visibilityState==='hidden')remember();
 });
 const open=(stage,scroll)=>select(document.getElementById('workflow-'+stage),scroll);
 open.restore=restorePart=>{
  const restored=restorePart();
  const target=tabs.find(tab=>tab.id==='workflow-'+nav?.stage);
  if(target)select(target,false);
  else if(!restored)open('prepare',false);
  if(target&&Number.isFinite(nav.top)){
   window.scrollTo(0,nav.top);
  }
  initialized=true;
  remember();
 };
 return open;
}
