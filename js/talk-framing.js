import {drawReducedTalk} from './talk-zoom.js';
import {backgroundFrame,backgroundFrameField,backgroundZoomLimits,cropBounds,CROP_FILES} from './export-spec.js';
import {loadDecodedImage,loadImageFromCopy} from './image-preview.js';
import {outputImage} from './talk-padding.js';
import {recommendedTalkZoom,talkDisplayLayout,talkPngRectangle} from './talk-display.js';

export function setupBackgroundFraming(commit){
 const get=id=>document.getElementById('talk-framing'+(id?'-'+id:''));
 const dialog=get(), controls=dialog.querySelector('fieldset'), file=get('file'), os=get('os');
 const fileLabel=get('file-label'),visibleCaption=get('visible-caption');
 const advice=get('advice'),recommend=get('recommend'),zoomNote=get('zoom-note');
 const slider=get('zoom'), status=get('status'), save=get('save');
 const bottom=get('bottom'),both=get('both'),range=get('range');
 const source=get('source'), preview=get('preview');
 const buttons=[...dialog.querySelectorAll('[data-move]')];
 let session;

 function draftSettings(settings,name,frame){
  const field=backgroundFrameField(session.slot);
  const next={...settings,[field]:{...settings?.[field]}};
  if(frame)next[field][name]=frame;
  else{
   delete next[field][name];
   if(session.slot==='talkBackground')delete next[name];
  }
  if(!Object.keys(next[field]).length)delete next[field];
  return next;
 }

 function state(spec=CROP_FILES.find(item=>item.name===file.value)){
  const image=session.decoded.image;
  const width=image.naturalWidth,height=image.naturalHeight;
  const changed=session.drafts.has(spec.name);
  const saved=backgroundFrame(spec,session.settings);
  let frame=changed?session.drafts.get(spec.name):saved;
  const recommended=spec.slot==='talkBackground'?recommendedTalkZoom(width,height,spec,frame??undefined):null;
  // An automatic preview is not a manual edit on the other device.
  const automatic=!changed&&!saved&&spec.name===file.value&&recommended!==null;
  if(automatic)frame={x:.5,y:1,zoom:recommended};
  const settings=changed||automatic?draftSettings(session.settings,spec.name,frame):session.settings;
  const limits=backgroundZoomLimits(width,height,spec);
  const fit=Math.ceil(100*width*spec.height/spec.width/height);
  // 原画内に収まる倍率がないときも、縮小側で調整を続けられるようにする。
  if(spec.slot==='talkBackground'&&fit>limits.max)limits.max=99;
  const initial=Math.max(100,fit);
  const zoom=Math.max(limits.min,Math.min(limits.max,frame?.zoom??initial));
  // 横長原画に旧全幅枠が収まらない場合は、原画内の最小倍率を編集用の目安にする。
  const needsFrame=!frame&&width*spec.height/spec.width>height;
  const previewSettings=needsFrame?draftSettings(settings,spec.name,{x:.5,y:.5,zoom}):settings;
  const bounds=cropBounds(width,height,spec,previewSettings);
  return {image,width,height,spec,frame,automatic,recommended,limits,zoom,bounds,needsFrame,previewSettings};
 }

 function outline(context,x,y,width,height,color){
  context.save();
  context.shadowColor='#222';context.shadowBlur=3;
  context.strokeStyle=color;context.lineWidth=2;
  const left=Math.max(1,x),top=Math.max(1,y);
  const right=Math.min(context.canvas.width-1,x+width),bottom=Math.min(context.canvas.height-1,y+height);
  if(right>left&&bottom>top)context.strokeRect(left,top,right-left,bottom-top);
  context.restore();
 }

 function render(){
  if(!session?.decoded)return;
  get('os-label').hidden=file.value!=='i_22.png';
  visibleCaption.hidden=session.slot!=='talkBackground';
  try{
   const {image,width,height,spec,limits,zoom,bounds,needsFrame,previewSettings,automatic,recommended}=state();
   const scale=Math.min(1,320/Math.max(width,height));
   source.width=Math.max(1,Math.round(width*scale));source.height=Math.max(1,Math.round(height*scale));
   const original=source.getContext('2d');
   original.drawImage(image,0,0,source.width,source.height);
   outline(original,bounds.x*scale,bounds.y*scale,bounds.width*scale,bounds.height*scale,'#fff');
   preview.width=320;preview.height=Math.round(320*spec.height/spec.width);
   const output=preview.getContext('2d');
   output.imageSmoothingQuality='high';
   if(bounds.reduced)drawReducedTalk(output,image,bounds);
   else output.drawImage(image,bounds.x,bounds.y,bounds.width,bounds.height,0,0,preview.width,preview.height);
   if(session.slot==='talkBackground'){
    const selectedOS=spec.name==='a_22.png'?'android':os.value;
    const visible=talkPngRectangle(selectedOS);
    let allSettings=previewSettings;
    for(const [name,frame] of session.drafts){
     if(name!==spec.name)allSettings=draftSettings(allSettings,name,frame);
    }
    const layout=talkDisplayLayout(width,height,allSettings);
    const selected={x:bounds.x+visible.x*bounds.width/spec.width,y:bounds.y+visible.y*bounds.height/spec.height,
     width:visible.width*bounds.width/spec.width,height:visible.height*bounds.height/spec.height};
    for(const [rect,color] of [[selected,'#ffdb37'],[layout.visible,'#16a038']]){
     if(rect)outline(original,rect.x*scale,rect.y*scale,rect.width*scale,rect.height*scale,color);
    }
    const dx=preview.width/spec.width,dy=preview.height/spec.height;
    outline(output,visible.x*dx,visible.y*dy,visible.width*dx,visible.height*dy,'#ffdb37');
   }else if(session.slot==='menuBackground'){
    const iosEdge=preview.width*0.43,androidEdge=preview.width*0.48;
    output.save();
    output.fillStyle='rgba(0,0,0,0.24)';
    output.fillRect(iosEdge,0,preview.width-iosEdge,preview.height);
    output.fillRect(androidEdge,0,preview.width-androidEdge,preview.height);
    output.setLineDash([4,3]);
    output.lineWidth=2;
    for(const [x,color] of [[iosEdge,'#fff'],[androidEdge,'#ffdb37']]){
     output.strokeStyle=color;
     output.beginPath();
     output.moveTo(x,0);
     output.lineTo(x,preview.height);
     output.stroke();
    }
    output.restore();
   }
   const usage=(part,total)=>Math.round(100*part/total);
   range.textContent='切り出し範囲：横'+usage(bounds.x,width)+'〜'+usage(bounds.x+bounds.width,width)+
    '%／縦'+usage(bounds.y,height)+'〜'+usage(bounds.y+bounds.height,height)+'%';
   const resize=100*spec.width/bounds.width;
   get('quality').textContent='原画の使用範囲：幅'+usage(bounds.width,width)+'% × 高さ'+usage(bounds.height,height)+
    '%。提出PNGへのリサイズ：'+resize.toFixed(1)+'%'+(resize>100+1e-7?'（補間拡大あり）':'（補間拡大なし）')+'。';
   const nativeZoom=Math.floor(100*width/spec.width);
   get('native').disabled=nativeZoom<limits.min;
   slider.min=limits.min;slider.max=limits.max;slider.value=zoom;slider.disabled=limits.min===limits.max;
   get('percent').value=zoom+'%';
   get('minus').disabled=zoom<=limits.min;
   get('plus').disabled=zoom>=limits.max;
   const edges=bounds.reduced?{
    up:bounds.y<=Math.min(0,bounds.maxY),down:bounds.y>=Math.max(0,bounds.maxY),
    left:bounds.x<=width-bounds.width,right:bounds.x>=0
   }:{up:bounds.y<=1e-7,down:bounds.y+bounds.height>=height-1e-7,
    left:bounds.x<=1e-7,right:bounds.x+bounds.width>=width-1e-7};
   for(const button of buttons)button.disabled=edges[button.dataset.move];
   get('limits').textContent='倍率 '+limits.min+'〜'+limits.max+'%。'+
    (session.slot==='talkBackground'?'100%未満では原画の端の背景を折り返して余白を埋めます。':'原画の端を越える移動・縮小と、画質を保てる範囲を超える拡大はできません。');
   bottom.disabled=false;
   advice.hidden=recommended===null;
   if(!advice.hidden){
    recommend.hidden=automatic;
    recommend.disabled=zoom>=recommended;
    recommend.textContent='おすすめ '+recommended+'%';
    if(automatic)zoomNote.textContent='おすすめ倍率（'+recommended+'%）で表示しています。「この設定で確定」を押すと保存されます。';
    else if(zoom<recommended)zoomNote.textContent='この倍率では、折り返しの縞がLINE画面の端に見える場合があります（おすすめ '+recommended+'%）。';
    else zoomNote.textContent='おすすめ'+recommended+'%以上です。';
    zoomNote.classList.toggle('zoom-warning',zoom<recommended);
   }
   save.disabled=!automatic&&!session.applyBoth&&!session.drafts.has(spec.name)&&!needsFrame;
   save.textContent=session.applyBoth?'両方の設定を確定':'この設定で確定';
   if(needsFrame)get('limits').textContent+=' 旧設定は原画に収まらないため、調整用の枠を仮表示しています。';
  }catch(error){
   advice.hidden=true;
   source.width=preview.width=1;
   get('quality').textContent=range.textContent='';
   bottom.disabled=true;
   slider.disabled=get('native').disabled=get('minus').disabled=get('plus').disabled=save.disabled=true;
   for(const button of buttons)button.disabled=true;
   get('percent').value='';
   get('limits').textContent=error.message;
  }
 }

 function adjust(horizontal,vertical,newZoom){
  const {width,height,spec,limits,zoom,bounds,frame:current}=state();
  const step=get('step').value==='fine'?1:Math.max(1,Math.round(Math.min(width,height)*.02));
  const nextZoom=Math.min(limits.max,Math.max(limits.min,newZoom??zoom));
  const frame={x:Math.min(1,Math.max(0,(bounds.x+bounds.width/2+horizontal*step)/width)),
   y:Math.min(1,Math.max(0,(bounds.y+bounds.height/2+vertical*step)/height)),zoom:nextZoom};
  if(spec.slot==='talkBackground'&&nextZoom<100){
   const clamp=value=>Math.max(0,Math.min(1,value));
   const dx=width-bounds.width,dy=height-bounds.height;
   frame.x=dx?clamp((bounds.x+horizontal*step)/dx):.5;
   frame.y=dy?clamp((bounds.y+vertical*step)/dy):(current?.y??1);
  }
  session.drafts.set(spec.name,frame);
  status.textContent='';
  render();
 }

 for(const button of buttons){
  const [x,y]={up:[0,-1],down:[0,1],left:[-1,0],right:[1,0]}[button.dataset.move];
  button.addEventListener('click',()=>adjust(x,y));
 }
 recommend.addEventListener('click',()=>{
  const {frame,recommended,spec,zoom}=state();
  if(recommended===null||zoom>=recommended)return;
  session.drafts.set(spec.name,{...frame,zoom:recommended});
  status.textContent='';
  render();
 });
 slider.addEventListener('input',()=>adjust(0,0,slider.valueAsNumber));
 get('minus').addEventListener('click',()=>adjust(0,0,state().zoom-5));
 get('plus').addEventListener('click',()=>adjust(0,0,state().zoom+5));
 bottom.addEventListener('click',()=>{
  const selected=state();
  const targets=both.checked?session.specs:[selected.spec];
  for(const spec of targets){
   const {min,max}=state(spec).limits;
   if(selected.zoom<min||selected.zoom>max){
    const platform=spec.name==='i_22.png'?'iOS':'Android';
    const reason=min>max?'原画に収まる倍率がありません。':
     '倍率 '+selected.zoom+'% を使えません（許容範囲 '+min+'〜'+max+'%）。';
    status.textContent=platform+'用は'+reason+'下書きは変更していません。';
    return;
   }
  }
  const frames=targets.map(spec=>{
   const {bounds,width,frame}=state(spec);
   return [spec.name,{x:frame?.x??(bounds.x+bounds.width/2)/width,y:1,zoom:selected.zoom}];
  });
  for(const [name,frame] of frames)session.drafts.set(name,frame);
  if(both.checked)session.applyBoth=true;
  status.textContent=both.checked?'iOS・Android両方を下端に揃えました。確定すると両方を保存します。':'選択中の切り出し枠を下端に揃えました。';
  render();
 });
 get('native').addEventListener('click',()=>{
  const {width,spec}=state();
  adjust(0,0,Math.floor(100*width/spec.width));
 });
 file.addEventListener('change',render);
 os.addEventListener('change',render);
 get('reset').addEventListener('click',()=>{
  session.drafts.set(file.value,null);
  status.textContent='';
  render();
 });

 function leave(){
  if(session.saving)return;
  if(session.drafts.size&&!confirm('確定していない調整を破棄しますか？'))return;
  const {opener,decoded,onClose}=session;
  session=null;
  decoded?.dispose();
  source.width=source.height=preview.width=preview.height=1;
  dialog.close();
  onClose?.();
  if(opener?.isConnected)opener.focus();
 }
 get('cancel').addEventListener('click',leave);
 dialog.addEventListener('cancel',event=>{event.preventDefault();leave();});

 save.addEventListener('click',()=>{
  const editing=session,name=file.value;
  const names=editing.applyBoth?editing.specs.map(spec=>spec.name):[name];
  if([...editing.drafts.keys()].some(key=>!names.includes(key))&&
   !confirm('もう一方の端末の未確定の変更を破棄して、表示中の設定だけを確定しますか？'))return;
  let next=editing.settings;
  for(const filename of names){
   const {needsFrame,zoom,frame}=state(editing.specs.find(spec=>spec.name===filename));
   next=draftSettings(next,filename,needsFrame?{x:.5,y:.5,zoom}:frame);
  }
  editing.saving=true;controls.disabled=true;
  status.textContent='設定を保存中…';
  commit(editing.id,project=>{
   if(outputImage(project,editing.slot)?.blob!==editing.blob||project.exportSettings!==editing.settings){
    throw new Error('原画または設定が変わりました。編集画面を開き直してください。');
   }
   return {...project,exportSettings:next};
  },(success,error)=>{
   editing.saving=false;controls.disabled=false;
   if(success){
    editing.drafts.clear();
    leave();
    editing.result.textContent=(editing.slot==='talkBackground'?'トーク背景':'メニュー背景')+'の調整を反映しました。';
    return;
   }
   status.textContent=error?.message??'設定を保存できませんでした。';
   render();
  });
 });

 return async (project,slot,device,opener=document.activeElement,onClose)=>{
  const blob=outputImage(project,slot)?.blob;
  if(!blob||session)return;
  const specs=CROP_FILES.filter(spec=>spec.slot===slot);
  const editing={id:project.id,slot,specs,blob,settings:project.exportSettings,drafts:new Map(),opener,onClose};
  editing.result=document.getElementById(onClose?'theme-sheet-status':device?'theme-sheet-check-status':'part-frame-result');
  editing.result.textContent='';
  session=editing;
  file.replaceChildren(...specs.map(spec=>
   new Option(spec.name==='i_22.png'?'iOS用':spec.name==='a_22.png'?'Android用':'メニュー背景',spec.name)));
  fileLabel.hidden=file.options.length<2;
  advice.hidden=true;
  get('source-caption').hidden=slot!=='talkBackground';
  get('menu-legend').hidden=slot!=='menuBackground';
  get('legend').hidden=get('bottom-controls').hidden=get('direction').hidden=slot!=='talkBackground';
  both.checked=false;
  range.textContent='';
  save.textContent='この設定で確定';
  get('title').textContent=(slot==='menuBackground'?'メニュー背景':'トーク背景')+'の切り出し枠';
  if(device&&slot==='talkBackground')file.value=device==='android'?'a_22.png':'i_22.png';
  get('cancel').textContent=onClose?'下書きの一覧に戻る':device?'確認に戻る':'キャンセル';
  os.value=device==='ios26'?'ios26':'ios';get('step').value='normal';
  get('quality').textContent='';
  get('limits').textContent='';
  const loading=dialog.querySelectorAll('fieldset button:not(#talk-framing-cancel),fieldset input,fieldset select');
  loading.forEach(control=>{control.disabled=true;});
  status.textContent='原画を読み込み中…';
  dialog.querySelector('.talk-framing-details').open=false;
  dialog.showModal();
  dialog.querySelector('.talk-framing-scroll').scrollTop=0;
  try{
   let decoded;
   try{decoded=await loadDecodedImage(blob);}
   catch(error){
    if(session!==editing)return;
    decoded=await loadImageFromCopy(blob);
   }
   if(session!==editing){decoded.dispose();return;}
   editing.decoded=decoded;
   loading.forEach(control=>{control.disabled=false;});
   status.textContent='';
   render();
  }catch(error){
   if(session===editing)status.textContent='原画を読み込めませんでした。'+error.message;
  }
 };
}
