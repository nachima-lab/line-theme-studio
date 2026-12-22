import {markPartNavigation} from './part-workspace-state.js';

const stages={
 sheet:['sheet','check','apply'],
 single:['prepare','create','check','apply']
};

export function setupWorkflowTabs(onSelect){
 const get=id=>document.getElementById(id);
 const picker=get('method-picker');
 const studio=get('studio');
 const projects=get('projects');
 const tabs=[...document.querySelectorAll('.workflow-tabs [role="tab"]')];
 const state=document.body.dataset;
 let restorePart,linked=false;
 function routeFor(method){
  if(linked&&method==='sheet')return ['sheet','create','check','apply'];
  return stages[method];
 }

 function showTabs(route){
  for(const tab of tabs)tab.hidden=!route.includes(tab.id.slice(9));
 }

 open.setLinked=value=>{
  linked=value;
  if(state.method!=='sheet')return;
  showTabs(routeFor(state.method));
  if(!linked&&state.workflowStage==='create')open('sheet',false);
 };

 function open(stage,scroll=true){
  if(!routeFor(state.method)?.includes(stage))return;
  markPartNavigation();
  state.workflowStage=stage;
  const selected=get('workflow-'+stage);
  for(const tab of tabs){
   const active=tab===selected;
   tab.setAttribute('aria-selected',String(active));
   tab.tabIndex=active?0:-1;
   get(tab.getAttribute('aria-controls')).hidden=!active;
  }
  onSelect(stage);
  if(scroll){
   selected.focus({preventScroll:true});
   get(selected.getAttribute('aria-controls')).scrollIntoView({block:'start'});
  }
 }

 function start(method){
  state.method=method;
  const route=routeFor(method);
  showTabs(route);
  picker.hidden=true;
  studio.hidden=false;
  projects.open=method==='single'&&!get('project-list').value;
  if(method==='single'&&restorePart){
   const restore=restorePart;
   restorePart=null;
   restore();
  }
  open(route[0],false);
  const target=projects.open?get('new-project'):get('workflow-'+route[0]);
  target.focus({preventScroll:true});
  window.scrollTo(0,0);
 }

 get('choose-method').addEventListener('click',()=>{
  studio.hidden=true;
  picker.hidden=false;
  delete state.workflowStage;
  onSelect(null);
  get('start-'+state.method).focus();
  delete state.method;
  window.scrollTo(0,0);
 });
 for(const tab of tabs){
  tab.addEventListener('click',()=>open(tab.id.slice(9)));
  tab.addEventListener('keydown',event=>{
   const route=routeFor(state.method);
   const index=route.indexOf(state.workflowStage);
   const target={ArrowLeft:(index+route.length-1)%route.length,ArrowRight:(index+1)%route.length,
    Home:0,End:route.length-1}[event.key];
   if(target===undefined)return;
   event.preventDefault();
   open(route[target]);
  });
 }
 open.resume=(method,manage=false)=>{
  start(method);
  if(manage){
   projects.open=true;
   get('project-list').focus();
  }else if(method==='single')open('create');
 };
 open.init=(restore,begin)=>{
  restorePart=restore;
  for(const method of Object.keys(stages)){
   const button=get('start-'+method);
   button.addEventListener('click',async()=>{if(await begin(method))start(method);});
   button.disabled=false;
  }
 };
 return open;
}
