import {individual,passcodeSlot} from './passcode.js';
import {storeText,storeStatus} from './studio-home.js';
import {loadDecodedImage} from './image-preview.js';
import {setupPreviewEdits} from './preview-edit.js';
import {outputImage} from './talk-padding.js';
import {readTalkBackgroundColor} from './talk-background-color.js';
import {normalizePreviewOS,talkPngRectangle} from './talk-display.js';
import {color} from './skins.js';
import {readableHeaderText,verifiedSkins} from './preview.js';
import {outputFiles,OUTPUT_FILES,PNG_LIMIT} from './export-spec.js';
import {submissionImages,submissionImageKey} from './submission-images.js';
import {setupProfileComparison} from './profile-preview.js';
import {ALL_SLOTS} from './store.js';


// The guide illustrates these sets on both OS families without assigning countries.
const shoppingMenu=['home','talk','shopping','news','apps'];
const voomMenu=['home','talk','voom','today','wallet'];
const homeMenuBadges={shopping:'2',news:'3',apps:'4'};

const slotLabels=new Map(ALL_SLOTS.map(slot=>[slot.id,slot.label]));

function sprite(parent){
 const image=document.createElement('img');
 image.alt='';image.hidden=true;
 const empty=document.createElement('span');
 empty.className='preview-placeholder';
 empty.setAttribute('aria-hidden','true');
 parent.append(image,empty);
 let current;
 return url=>{
  if(current===url)return;
  current=url;
  if(url)image.src=url;
  else image.removeAttribute('src');
  image.hidden=!url;
  empty.hidden=Boolean(url);
 };
}

function control(label){
 const button=document.createElement('button');
 button.type='button';
 button.textContent=label;
 return button;
}

export function setupExtraPreviews(editors){
 const renderEdits=setupPreviewEdits(editors);
 const upper=document.getElementById('passcode-upper');
 const keypad=document.getElementById('passcode-keypad');
 const positions=document.getElementById('passcode-positions');
 const keys=document.getElementById('passcode-keys');
 const menu=document.getElementById('menu-preview-items');
 const menuStates=document.getElementById('menu-preview-states');
 const menuExample=document.getElementById('preview-menu-example');
 const menuBadges=document.getElementById('preview-menu-badges');
 menuBadges.addEventListener('change',updateView);
 const passError=document.getElementById('passcode-preview-error');
 const menuError=document.getElementById('menu-preview-error');
 const talkError=document.getElementById('talk-preview-error');
 const profileError=document.getElementById('profile-preview-error');
 const talk=document.getElementById('talk-area');
 const menuScroll=menu.parentElement;
 const home=document.getElementById('preview-home-content');
 const menuState=document.getElementById('menu-background-state');
 const talkNote=document.getElementById('talk-placement-note');
 const talkColorSource=document.getElementById('talk-color-source');
 const osColorNote=document.getElementById('preview-os-color-note');
 const lineButton=document.getElementById('talk-view-line');
 const fullButton=document.getElementById('talk-view-full');
 const lineFrame=document.getElementById('talk-line-frame');
 const fullPanel=document.getElementById('talk-full-panel');
 const fullImage=document.getElementById('talk-full-image');
 const visibleFrame=document.getElementById('talk-full-visible');
 const fullNote=document.getElementById('talk-full-note');
 let selectedSkin,showFull=false;
 lineButton.addEventListener('click',()=>{showFull=false;updateView();});
 fullButton.addEventListener('click',()=>{showFull=true;updateView();});
 const platform=document.getElementById('preview-platform');
 const previewOS=()=>normalizePreviewOS(platform.value);
 const showProfiles=setupProfileComparison();
 let panel='talk',active=false;
 platform.addEventListener('change',()=>{if(selectedSkin)renderSkin(selectedSkin);refresh();});
 const pressed=[false,false,false,false];
 let selectedMenu='home',projectId,currentProject,queue=Promise.resolve();
 const assets=new Map();
 const displayUrl=slot=>assets.get(slot)?.url;

 const digits=pressed.map((_,index)=>{
  const button=control(''),show=sprite(button);
  button.addEventListener('click',()=>{
   pressed[index]=!pressed[index];
   refresh();
  });
  positions.append(button);
  return {button,show};
 });

 const enterDigit=()=>{
  const index=pressed.indexOf(false);
  if(index!==-1)pressed[index]=true;
  refresh();
 };
 for(const key of ['1','2','3','4','5','6','7','8','9','','0','⌫']){
  if(!key){
   const space=document.createElement('span');
   space.setAttribute('aria-hidden','true');
   keys.append(space);
   continue;
  }
  const button=control(key);
  if(key==='⌫')button.setAttribute('aria-label','消去');
  button.addEventListener('click',()=>{
   if(key==='⌫'){
    const index=pressed.lastIndexOf(true);
    if(index!==-1)pressed[index]=false;
    refresh();
   }else enterDigit();
  });
  keys.append(button);
 }

 menuExample.addEventListener('change',()=>{
  selectedMenu='home';
  refresh();
 });

 function menuFeature(index){
  if(menuExample.value==='voom')return voomMenu[index];
  if(menuExample.value==='calls'&&shoppingMenu[index]==='news')return 'call';
  if(menuExample.value!=='shopping'&&index===4&&previewOS()==='ios')return 'wallet';
  return shoppingMenu[index];
 }

 function menuSlot(index){
  const active=menuFeature(index);
  return 'menu-'+active+(selectedMenu===active?'-on':'-off');
 }

 const menuButtons=shoppingMenu.map((feature,index)=>{
  const button=control('');
  const glyph=document.createElement('span');
  glyph.className='preview-glyph';
  const title=document.createElement('span');
  title.className='menu-label';
  const indicator=document.createElement('span');
  menuStates.append(indicator);
  const show=sprite(glyph);
  button.append(glyph,title);
  const badge=homeMenuBadges[feature]?document.createElement('span'):null;
  if(badge){
   badge.className='preview-menu-badge';
   badge.textContent=homeMenuBadges[feature];
   badge.setAttribute('aria-hidden','true');
   glyph.append(badge);
  }
  button.addEventListener('click',()=>{
   const active=menuFeature(index);
   selectedMenu=selectedMenu===active?null:active;
   refresh();
  });
  menu.append(button);
  return {button,show,index,title,badge,indicator};
 });

 function updateView(){
  const url=displayUrl;
  if(panel==='main'){
   for(const [key,value] of Object.entries(storeText(currentProject)))document.getElementById('store-'+key).textContent=value;
   const image=document.getElementById('store-image');
   const asset=assets.get('mainImage');
   image.hidden=!asset?.url;
   if(!image.hidden)image.src=asset.url;
   else image.removeAttribute('src');
   document.getElementById('store-status').textContent=storeStatus(asset);
  }
  const os=previewOS();
  renderEdits(active?currentProject:null,assets,os);
  const ios26=os==='ios26';
  if(platform.value!==os)platform.value=os;
  document.querySelector('.preview-section').dataset.previewOs=os;
  menuScroll.classList.toggle('preview-ios26-menu',ios26);
  menuScroll.classList.toggle('preview-box-icons',currentProject?.iconMode==='box');
  osColorNote.hidden=os==='android'||selectedSkin?.id!=='brown_02';
  osColorNote.textContent=osColorNote.hidden?'':'Brown 02はiOSとAndroidでヘッダー色が異なります。iOSの実測色が未取得のため、ここではAndroidの採取値を参考表示しています。';
  const specified=readTalkBackgroundColor(currentProject?.talkBackgroundColor);
  const hasBackground=Boolean(currentProject?.images.talkBackground?.blob);
  talk.style.backgroundColor=!hasBackground&&specified.enabled?specified.hex:'';
  talkColorSource.textContent=hasBackground?'背景画像を優先表示します。':specified.enabled?
   '指定した背景色 '+specified.hex+' を表示しています。':'既定背景色は参考表示です。';
  const rect=talkPngRectangle(os);
  talk.style.setProperty('--talk-ratio',rect.width/rect.height);
  talk.style.backgroundSize=(100*rect.file.width/rect.width)+'% '+(100*rect.file.height/rect.height)+'%';
  talk.style.backgroundPosition=(100*rect.x/(rect.file.width-rect.width))+'% '+(100*rect.y/(rect.file.height-rect.height))+'%';
  const source=url('talkBackground');
  talk.style.backgroundImage=source&&!showFull?'url("'+source+'")':'none';
  lineFrame.hidden=showFull;
  fullPanel.hidden=!showFull;
  lineButton.setAttribute('aria-pressed',String(!showFull));
  fullButton.setAttribute('aria-pressed',String(showFull));
  fullImage.hidden=!source||!showFull;
  if(fullImage.hidden)fullImage.removeAttribute('src');
  else if(fullImage.getAttribute('src')!==source)fullImage.src=source;
  visibleFrame.hidden=fullImage.hidden;
  if(!fullImage.hidden){
   Object.assign(visibleFrame.style,{
    left:100*rect.x/rect.file.width+'%',top:100*rect.y/rect.file.height+'%',
    width:100*rect.width/rect.file.width+'%',height:100*rect.height/rect.file.height+'%'
   });
  }
  fullNote.textContent=source?rect.file.width+'×'+rect.file.height+'px（提出PNG全体）。黄色枠の中がLINE画面で見える範囲です。枠の外は、端末によっては見えない部分です。':
   assets.get('talkBackground')?.error?'提出用画像を表示できません。':
    hasBackground?'提出用画像を読み込み中です。':'トーク背景の画像がありません。';
  menuScroll.style.backgroundImage=url('menuBackground')?'url("'+url('menuBackground')+'")':'none';
  menuState.textContent=ios26?'iOS 26以降の白いタブバーの参考表示です。':currentProject?.images.menuBackground?.blob
   ?'メニュー背景を表示しています。'
   :'メニュー背景なし。端末による背景の違いは参考表示です。';
  talkNote.hidden=showFull;
  const percent=(value,total)=>(100*value/total).toFixed(1).replace(/\.0$/,'');
  talkNote.textContent='提出PNGの表示範囲（参考） 横'+percent(rect.x,rect.file.width)+'〜'+percent(rect.x+rect.width,rect.file.width)+'%、縦'+percent(rect.y,rect.file.height)+'〜'+percent(rect.y+rect.height,rect.file.height)+'%。';
  digits.forEach(({button,show},index)=>{
   const on=pressed[index];
   button.setAttribute('aria-pressed',String(on));
   button.setAttribute('aria-label',(index+1)+'桁目 '+(on?'ON':'OFF'));
   show(url(passcodeSlot(currentProject,on,index)));
  });
  showProfiles.forEach((show,index)=>show(url(index?'profileGroup':'profilePersonal')));
  for(const [id,slot] of [['home-profile-personal','profilePersonal'],['home-profile-group','profileGroup']]){
   const img=document.getElementById(id);const src=url(slot);
   if(img){if(src)img.src=src;else img.removeAttribute('src');img.hidden=!src;}
  }
  for(const {button,show,index,title,badge,indicator} of menuButtons){
   const slot=menuSlot(index);
   if(badge)badge.hidden=!menuBadges.checked;
   const label=slotLabels.get(slot);
   title.textContent=label.replace(/^メニューアイコン /,'').replace(/ (OFF|ON)$/,'');
   const on=slot.endsWith('-on');
   indicator.textContent=on?'ON':'OFF';
   button.setAttribute('aria-pressed',String(on));
   const state=currentProject?.images[slot]?.blob?'取り込み画像':'仮画像';
   button.setAttribute('aria-label',label+'（'+state+'）');
   show(url(slot));
  }
  const errors=[...assets].filter(([,asset])=>asset.error);
  for(const [key,element] of [['talk',talkError],['passcode',passError],['menu',menuError],['profile',profileError]]){
   const messages=key===panel?errors.map(([slot,asset])=>slotLabels.get(slot)+'（'+asset.error+'）'):[];
   element.textContent=messages.length?'提出用画像をプレビューできません：'+messages.join('、'):'';
   element.hidden=!messages.length;
   element.toggleAttribute('data-image-error',messages.length>0);
  }
 }

 function release(slot){
  const asset=assets.get(slot);
  if(asset?.url)URL.revokeObjectURL(asset.url);
  assets.delete(slot);
 }

 function replace(spec,blob,settings,iconMode){
  const slot=spec.slot;
  const key=spec.name+':'+submissionImageKey(spec,settings,iconMode);
  const old=assets.get(slot);
  if(old?.blob===blob&&old?.key===key)return;
  release(slot);
  if(!blob)return;
  const asset={blob,key};
  assets.set(slot,asset);
  queue=queue.then(async()=>{
   if(assets.get(slot)!==asset)return;
   let url;
   try{
    if(slot==='mainImage'){
     const decoded=await loadDecodedImage(blob);
     const {naturalWidth:w,naturalHeight:h}=decoded.image;
     asset.short=OUTPUT_FILES.some(item=>item.slot===slot&&w*item.height/item.width>h);
     decoded.dispose();
    }
    const [file]=await submissionImages(blob,[spec],settings,{preview:true,iconMode});
    if(assets.get(slot)!==asset)return;
    if(file.blob.size>PNG_LIMIT)throw new Error('1 MBの上限を超えています');
    url=URL.createObjectURL(file.blob);
    const image=new Image();
    image.src=url;
    await image.decode();
    if(assets.get(slot)!==asset){URL.revokeObjectURL(url);return;}
    asset.url=url;
   }catch(error){
    if(url)URL.revokeObjectURL(url);
    if(assets.get(slot)!==asset)return;
    asset.error=error.message||'画像の読み込みに失敗しました';
   }
   updateView();
  });
 }

 function refresh(){
  const os=previewOS();
  const prefix=os==='android'?'a':'i';
  let names=[];
  if(active&&currentProject){
   if(panel==='main')names=['store_thumbnail.png'];
   if(panel==='talk')names=[prefix+'_22.png'];
   if(panel==='passcode')names=Array.from({length:individual(currentProject)?8:2},(_,i)=>prefix+'_'+(12+i)+'.png');
   if(panel==='profile')names=[prefix+'_20.png',prefix+'_21.png'];
   if(panel==='menu'){
    const iconWidth=os==='ios26'?80:128;
    names=[prefix+'_20.png',prefix+'_21.png',...(os==='ios26'?[]:['i_11.png']),...menuButtons.map(({index})=>{
     const slot=menuSlot(index);
     return OUTPUT_FILES.find(spec=>spec.slot===slot&&spec.width===iconWidth).name;
    })];
   }
  }
  const specs=new Map(outputFiles(currentProject).map(spec=>[spec.name,spec]));
  const wanted=names.map(name=>specs.get(name));
  for(const slot of assets.keys()){
   if(!wanted.some(spec=>spec.slot===slot))release(slot);
  }
  for(const spec of wanted){
   replace(spec,outputImage(currentProject,spec.slot)?.blob,currentProject.exportSettings,currentProject.iconMode);
  }
  updateView();
 }

 function renderProject(project){
  currentProject=project;
  if(projectId!==project?.id){
   projectId=project?.id;
   for(const slot of assets.keys())release(slot);
   pressed.fill(false);
   selectedMenu='home';
   }
  refresh();
 }

 function renderSkin(skin){
  selectedSkin=skin;
  const android=platform.value==='android';
  const sample=android?color(skin,'androidHomeHeader')??color(skin,'header'):color(skin,'homeHeader')??color(skin,'header');
  home.style.backgroundColor=sample;
  home.style.color=color(skin,'headerText')??readableHeaderText(sample);
  const homeBody=home.querySelector('.preview-home-body');
  if(homeBody&&sample){
   const body=(android?color(skin,'androidHomeBody'):color(skin,'homeBody'))??sample;
   homeBody.style.backgroundColor=body;
   homeBody.style.color=readableHeaderText(body);homeBody.style.setProperty('--home-sub-ink',color(skin,'homeSubText')??readableHeaderText(body));
   const search=homeBody.querySelector('.preview-home-search');
   if(search)search.style.backgroundColor=(android?color(skin,'androidHomeSearch'):color(skin,'homeSearch'))??color(skin,'tileSurface')??body;
  }
  menuScroll.style.backgroundColor=verifiedSkins.has(skin.id)?'#FFFFFF':'';
  // ラベルの実測値はないため、確認済みの連動を採取済みのヘッダー色で参考表示する。
  menuScroll.style.setProperty('--menu-label-ink',color(skin,'menuLabel')??'#282521');
  talk.style.setProperty('--talk-meta-ink',color(skin,'talkMeta')??'#282521');
  for(const bubble of document.querySelectorAll('#talk-area .own .bubble'))bubble.style.backgroundColor=(android?color(skin,'androidOwnBubble'):color(skin,'ownBubble'))??'';
  const footer=document.querySelector('.talk-footer');if(footer){footer.style.backgroundColor=color(skin,'talkFooter')??'';footer.style.color=color(skin,'headerText')??'';}
  updateView();
  for(const [element,key] of [[upper,'passcodeBackgroundUpper'],[keypad,'passcodeBackgroundKeypad']]){
   const background=color(skin,key);
   element.style.backgroundColor=background??'';
   element.style.setProperty('--preview-ink',key==='passcodeBackgroundKeypad'?(color(skin,'passcodeKeyText')??readableHeaderText(background)):readableHeaderText(background));
  }
 }
 function retryFailed(){
  const failed=[...assets].filter(([,asset])=>asset.error);
  if(!failed.length)return;
  for(const [slot] of failed)assets.delete(slot);
  refresh();
 }
 return {renderProject,renderSkin,retryFailed,
  select(tab){panel=tab;refresh();},
  showMenuIcon(slot,os){
   const feature=slot.replace(/^menu-/,'').replace(/-(off|on)$/,'');
   platform.value=normalizePreviewOS(os);
   menuExample.value=feature==='call'?'calls'
    :['voom','today'].includes(feature)||(feature==='wallet'&&platform.value!=='ios')?'voom'
    :feature==='apps'&&platform.value==='ios'?'shopping':'default';
   selectedMenu=feature;
   refresh();
  },
  setActive(visible){active=visible;refresh();}
 };
}
