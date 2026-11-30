import {cropLayout} from './export-spec.js';

// iOSの縦向き幅は公式詳細。高さとAndroidの入力欄は制作室の縦画面モデル。
export const IOS_PORTRAIT_WIDTH=640;
const reference={width:320,height:360,composer:45};

export function talkDisplayLayout(width,height,settings,viewport=reference){
 const {files,common}=cropLayout('talkBackground',width,height,settings);
 const views=files.map(({file,bounds})=>{
  if(!bounds)return {file,visible:null};
  const ios=file.name==='i_22.png';
  const frameHeight=viewport.height+(ios?0:viewport.composer);
  const scale=ios?viewport.width/IOS_PORTRAIT_WIDTH:
   Math.max(viewport.width/file.width,frameHeight/file.height);
  const visibleWidth=Math.min(file.width,viewport.width/scale);
  const bottom=Math.max(0,file.height-(ios?0:viewport.composer/scale));
  const top=Math.max(0,file.height-frameHeight/scale);
  const sourceScale=width/file.width;
  return {file,visible:{
   x:(file.width-visibleWidth)*sourceScale/2,
   y:bounds.y+top*sourceScale,
   width:visibleWidth*sourceScale,
   height:Math.max(0,bottom-top)*sourceScale
  }};
 });
 let visible=null;
 if(views.every(view=>view.visible)){
  const left=Math.max(...views.map(({visible})=>visible.x));
  const top=Math.max(...views.map(({visible})=>visible.y));
  const right=Math.min(...views.map(({visible})=>visible.x+visible.width));
  const bottom=Math.min(...views.map(({visible})=>visible.y+visible.height));
  if(right>left&&bottom>top)visible={x:left,y:top,width:right-left,height:bottom-top};
 }
 return {png:common,visible};
}

export function talkSafeAreaText(area,width,height){
 if(!area)return '縦画面の参考モデルでは、両OSに共通して見える範囲がありません。';
 const percent=(n,total)=>Math.round(n/total*100);
 return '縦画面の参考モデルで両OSに見える目安は、原画の左から'+percent(area.x,width)+'〜'+percent(area.x+area.width,width)+'%、上から'+percent(area.y,height)+'〜'+percent(area.y+area.height,height)+'%です。端末・LINEの版によって変わります。';
}
