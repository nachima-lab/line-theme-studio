export const PADDING_SIDES=['top','right','bottom','left'];

export function validTalkPadding(value){
 return value?.image?.blob instanceof Blob&&value.image.blob.type==='image/png'&&typeof value.image.name==='string'
  &&PADDING_SIDES.every(side=>Number.isSafeInteger(value[side])&&value[side]>=0)
  &&PADDING_SIDES.some(side=>value[side]>0)
  &&['edge','color'].includes(value.fill)&&/^#[0-9a-f]{6}$/i.test(value.color);
}

export function outputImage(project,slot){
 return (slot==='talkBackground'&&project?.talkPadding?.image)||project?.images[slot];
}

export function paintPadding(canvas,image,padding,maxEdge=Infinity){
 const {naturalWidth:width,naturalHeight:height}=image;
 const {top,right,bottom,left,fill,color}=padding;
 const fullWidth=left+width+right,fullHeight=top+height+bottom;
 const scale=Math.min(1,maxEdge/Math.max(fullWidth,fullHeight));
 if(scale===1&&(fullWidth*fullHeight>16_000_000||Math.max(fullWidth,fullHeight)>8192)){
  throw new Error('余白を含めた画像が大きすぎます。余白を減らすか、小さい原画をお使いください。');
 }
 canvas.width=Math.max(1,Math.round(fullWidth*scale));
 canvas.height=Math.max(1,Math.round(fullHeight*scale));
 const ctx=canvas.getContext('2d');
 if(!ctx)throw new Error('画像を描画できませんでした。');
 ctx.scale(canvas.width/fullWidth,canvas.height/fullHeight);
 if(fill==='color'){
  ctx.fillStyle=color;
  for(const rect of [[0,0,fullWidth,top],[0,top+height,fullWidth,bottom],[0,top,left,height],[left+width,top,right,height]]){
   ctx.fillRect(...rect);
  }
 }else{
  const xs=[[0,1,0,left],[0,width,left,width],[width-1,1,left+width,right]];
  const ys=[[0,1,0,top],[0,height,top,height],[height-1,1,top+height,bottom]];
  for(const [sx,sw,dx,dw] of xs)for(const [sy,sh,dy,dh] of ys){
   if(!dw||!dh||(dw===width&&dh===height&&dx===left&&dy===top))continue;
   ctx.drawImage(image,sx,sy,sw,sh,dx,dy,dw,dh);
  }
 }
 ctx.drawImage(image,left,top);
 return {width:fullWidth,height:fullHeight};
}

export function averageEdgeColor(image){
 const canvas=document.createElement('canvas');
 canvas.width=64;canvas.height=4;
 const ctx=canvas.getContext('2d',{willReadFrequently:true});
 const {naturalWidth:w,naturalHeight:h}=image;
 [[0,0,w,1],[0,h-1,w,1],[0,0,1,h],[w-1,0,1,h]].forEach((rect,i)=>ctx.drawImage(image,...rect,0,i,64,1));
 const data=ctx.getImageData(0,0,64,4).data;
 const sums=[0,0,0];
 let weight=0;
 for(let i=0;i<data.length;i+=4){
  const alpha=data[i+3];
  weight+=alpha;
  for(let channel=0;channel<3;channel++)sums[channel]+=data[i+channel]*alpha;
 }
 return weight?'#'+sums.map(sum=>Math.round(sum/weight).toString(16).padStart(2,'0')).join(''):'#ffffff';
}

export function resetTalkFrames(settings){
 const {talkFrames,...rest}=settings??{};
 delete rest['i_22.png'];
 delete rest['a_22.png'];
 return rest;
}
