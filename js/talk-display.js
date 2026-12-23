import {cropLayout,OUTPUT_FILES} from './export-spec.js';

// 640pxは公式ガイド。残りはCreators Marketでの測定範囲を代表する近似値。
export const IOS_PORTRAIT_WIDTH=640;
export const TALK_DISPLAY_MODELS=Object.freeze({
 ios:Object.freeze({file:'i_22.png',widthPixels:IOS_PORTRAIT_WIDTH,top:.30,bottom:1}),
 ios26:Object.freeze({file:'i_22.png',widthRatio:.50,estimatedTopRange:Object.freeze([.15,.20]),bottom:1}),
 android:Object.freeze({file:'a_22.png',widthRatio:.50,estimatedTopRange:Object.freeze([.15,.20]),bottom:.93})
});

export function normalizePreviewOS(os){
 return Object.hasOwn(TALK_DISPLAY_MODELS,os)?os:'ios';
}

export function talkPngRectangle(os){
 const model=TALK_DISPLAY_MODELS[normalizePreviewOS(os)];
 const file=OUTPUT_FILES.find(spec=>spec.name===model.file);
 const width=model.widthPixels??file.width*model.widthRatio;
 // 15〜20%の範囲では、より保守的な20%を表示・安全範囲の両方に使う。
 const top=model.top??model.estimatedTopRange[1];
 return {file,x:(file.width-width)/2,y:file.height*top,width,height:file.height*(model.bottom-top)};
}

export function talkDisplayLayout(width,height,settings){
 const {files,common}=cropLayout('talkBackground',width,height,settings);
 const views=Object.keys(TALK_DISPLAY_MODELS).map(os=>{
  const png=talkPngRectangle(os);
  const bounds=files.find(({file})=>file.name===png.file.name).bounds;
  if(!bounds)return {os,png,source:null};
  const scale=bounds.width/png.file.width;
  return {os,png,source:{x:bounds.x+png.x*scale,y:bounds.y+png.y*scale,width:png.width*scale,height:png.height*scale}};
 });
 let visible=null;
 if(views.every(view=>view.source)){
  const left=Math.max(...views.map(({source})=>source.x));
  const top=Math.max(...views.map(({source})=>source.y));
  const right=Math.min(...views.map(({source})=>source.x+source.width));
  const bottom=Math.min(...views.map(({source})=>source.y+source.height));
  if(right>left&&bottom>top)visible={x:left,y:top,width:right-left,height:bottom-top};
 }
 return {png:common,visible,views};
}

export function talkSafeAreaText(area,width,height){
 if(!area)return '縦画面の参考モデルでは、3つの端末設定に共通して見える範囲がありません。';
 const percent=(n,total)=>Math.round(n/total*100);
 return '縦画面の参考モデルで両OSに見える目安は、原画の左から'+percent(area.x,width)+'〜'+percent(area.x+area.width,width)+'%、上から'+percent(area.y,height)+'〜'+percent(area.y+area.height,height)+'%です。端末・LINEの版によって変わります。';
}

// Test the original image footprint in submission pixels, before edge reflection.
export function recommendedTalkZoom(width,height,file,{x=.5,y=1}={}){
 const views=Object.keys(TALK_DISPLAY_MODELS)
  .filter(os=>TALK_DISPLAY_MODELS[os].file===file.name)
  .map(talkPngRectangle);
 if(!views.length)return null;
 const epsilon=1e-7;
 for(let zoom=25;zoom<=100;zoom++){
  const w=file.width*zoom/100;
  const h=w*height/width;
  const left=x*(file.width-w),top=y*(file.height-h);
  if(views.every(view=>left<=view.x+epsilon&&top<=view.y+epsilon
   &&left+w+epsilon>=view.x+view.width&&top+h+epsilon>=view.y+view.height))return zoom;
 }
 return null;
}
