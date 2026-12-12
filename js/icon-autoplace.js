import {ICON_BOXES,iconDrawRect,readIconSettings} from './export-spec.js';

export function detectIcon({data,width,height}){
 const rows=new Uint32Array(height),cols=new Uint32Array(width);
 const mask=new Uint8Array(width*height);
 let total=0;
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const i=y*width+x;
  if(data[i*4+3]<128)continue;
  mask[i]=1;rows[y]++;cols[x]++;total++;
 }
 if(total===width*height)return {reason:'透明部分がないため余白を詰められません'};
 const included=mass=>mass>0&&mass>=total*.001;
 const x0=cols.findIndex(included),x1=cols.findLastIndex(included)+1;
 const y0=rows.findIndex(included),y1=rows.findLastIndex(included)+1;
 if(x0<0||y0<0)return {reason:'不透明な絵柄を検出できません'};
 let sum=0,count=0;
 for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){
  const i=y*width+x;
  if(!included(rows[y])||!included(cols[x]))mask[i]=0;
  if(mask[i]&&y+.5>=y0+(y1-y0)*.4){sum+=x+.5;count++;}
 }
 return {width,height,mask,x0,x1,y0,y1,anchor:count?sum/count:(x0+x1)/2};
}

export function iconCandidates(art,originalWidth,originalHeight,width){
 const box=ICON_BOXES[width],height=width===80?56:150;
 const {x0,x1,y0,y1,anchor}=art;
 const bw=(x1-x0)*originalWidth/art.width,bh=(y1-y0)*originalHeight/art.height;
 const anchorX=anchor/art.width,centerY=(y0+y1)/2/art.height;
 const base=Math.min(box.width/originalWidth,box.height/originalHeight);
 const fitWidth=2*Math.max(anchor-x0,x1-anchor)*originalWidth/art.width;
 function placement(ratio,upper=false){
  const scale=readIconSettings({scale:Math.floor(100*ratio/base)}).scale;
  const dw=Math.max(1,Math.round(originalWidth*base*scale/100));
  const dh=Math.max(1,Math.round(originalHeight*base*scale/100));
  const dx=(.5-anchorX)*dw;
  const dy=upper?2-box.height/2+(.5-y0/art.height)*dh:(.5-centerY)*dh;
  return readIconSettings({scale,dx,dy});
 }
 function describes(id,label,value,unresolved=false){
  const r=iconDrawRect(box,originalWidth,originalHeight,value);
  const cuts=[
   ['左側',r.x+x0/art.width*r.width<-.5],['右側',r.x+x1/art.width*r.width>width+.5],
   ['上部',r.y+y0/art.height*r.height<-.5],['下部',r.y+y1/art.height*r.height>height+.5]
  ].filter(([,cut])=>cut).map(([side])=>side);
  return {id,label,value,note:[
   cuts.length?cuts.join('・')+'が切れます':'',
   unresolved?'調整範囲内ではバッジ域の重なりを解消できません':''
  ].filter(Boolean).join('。')};
 }
 const all=describes('a','全身',placement(Math.min(box.width/fitWidth,box.height/bh)));
 if(width===128)return {options:[all],recommended:'a'};
 const upper=placement(Math.min(box.width*.95/bw,box.height*1.7/bh),true);
 const options=[all,describes('b','上半身',upper)];
 function overlap(value){
  const r=iconDrawRect(box,originalWidth,originalHeight,value);
  let count=0;
  for(let y=0;y<32;y++){
   const sy=Math.floor((y+.5-r.y)/r.height*art.height);
   if(sy<y0||sy>=y1)continue;
   for(let x=48;x<80;x++){
    const sx=Math.floor((x+.5-r.x)/r.width*art.width);
    if(sx>=x0&&sx<x1)count+=art.mask[sy*art.width+sx];
   }
  }
  return count;
 }
 if(overlap(upper)>32*32*.05){
  let best=upper,bestCount=overlap(upper),resolved=false;
  // 左への移動を先に試し、それだけで足りなければ下にも移動する。
  for(let dy=upper.dy;dy<=40&&!resolved;dy++){
   for(let dx=upper.dx;dx>=-40;dx--){
    const value={...upper,dx,dy},count=overlap(value);
    if(count<bestCount){best=value;bestCount=count;}
    if(count<32*32*.05){best=value;resolved=true;break;}
   }
  }
  options.push(describes('c','バッジ回避',best,!resolved));
 }
 return {options,recommended:bh/bw>=1.2?(options.at(-1).id):'a'};
}
