import {editOriginal,exteriorMask} from './export-images.js';

export function removeExteriorWhite(blob,threshold){
 return editOriginal(blob,pixels=>{
  const mask=exteriorMask(pixels,threshold);
  for(let p=0;p<mask.length;p++){
   if(mask[p])pixels.data[p*4+3]=0;
  }
 });
}

function rgb(hex){
 return [1,3,5].map(index=>parseInt(hex.slice(index,index+2),16));
}

export function replaceColor(blob,from,to,tolerance){
 const [r,g,b]=rgb(from),[red,green,blue]=rgb(to);
 return editOriginal(blob,({data})=>{
  for(let i=0;i<data.length;i+=4){
   if(!data[i+3]||Math.max(Math.abs(data[i]-r),Math.abs(data[i+1]-g),Math.abs(data[i+2]-b))>tolerance)continue;
   data[i]=red;
   data[i+1]=green;
   data[i+2]=blue;
  }
 });
}

// 出力寸法を変えず、元画像のアルファを使って状態違いを作る。
export function deriveStatePixels({data,width,height},settings){
 const {mode,saturation=.25,lightness=.12,opacity=1,color='#382A21',marker='disc',iconColor='#FFFFFF',shapeSize=.84}=settings;
 const icon=rgb(iconColor);
 const tint=rgb(color);
 const radius=Math.min(width,height)*.4;
 for(let i=0;i<data.length;i+=4){
  const alpha=data[i+3]/255;
  if(mode==='inverted'){
   const pixel=i/4,x=pixel%width+.5,y=Math.floor(pixel/width)+.5;
   const half=Math.min(width,height)*shapeSize/2;
   let coverage;
   if(marker==='rounded'){
    const qx=Math.abs(x-width/2)-(half-half*.5),qy=Math.abs(y-height/2)-(half-half*.5);
    const dist=Math.hypot(Math.max(qx,0),Math.max(qy,0))+Math.min(Math.max(qx,qy),0)-half*.5;
    coverage=Math.min(1,Math.max(0,.5-dist));
   }else{
    const distance=Math.hypot(x-width/2,y-height/2);
    coverage=Math.min(1,Math.max(0,half-distance+.5));
   }
   const luminance=(data[i]+data[i+1]+data[i+2])/3;
   const ink=alpha*Math.min(1,Math.max(0,(245-luminance)/80));
   const behind=coverage*(1-ink),combined=ink+behind;
   for(let c=0;c<3;c++)data[i+c]=combined?(icon[c]*ink+tint[c]*behind)/combined:0;
   data[i+3]=combined*255;
  }else if(mode==='recolor'){
   const luminance=(data[i]+data[i+1]+data[i+2])/3;
   const ink=alpha*Math.min(1,Math.max(0,(245-luminance)/80));
   for(let c=0;c<3;c++)data[i+c]=tint[c];
   data[i+3]=ink*255;
  }else if(mode==='marker'){
   if(alpha===1)continue;
   const pixel=i/4;
   const distance=Math.hypot(pixel%width+.5-width/2,Math.floor(pixel/width)+.5-height/2);
   const edge=Math.min(1,Math.max(0,radius-distance+.5));
   const coverage=marker==='ring'?Math.min(edge,Math.max(0,Math.min(1,distance-radius*.78+.5))):edge;
   const behind=coverage*(1-alpha),combined=alpha+behind;
   if(!behind)continue;
   for(let c=0;c<3;c++)data[i+c]=(data[i+c]*alpha+tint[c]*behind)/combined;
   data[i+3]=combined*255;
  }else if(alpha){
   if(mode==='silhouette'){
    for(let c=0;c<3;c++)data[i+c]=tint[c];
   }else{
    const highest=Math.max(data[i],data[i+1],data[i+2])/255;
    const lowest=Math.min(data[i],data[i+1],data[i+2])/255;
    const delta=highest-lowest,light=(highest+lowest)/2;
    const nextLight=Math.min(1,Math.max(0,light+lightness));
    const chroma=delta?(1-Math.abs(2*nextLight-1))*Math.min(1,saturation*delta/(1-Math.abs(2*light-1))):0;
    for(let c=0;c<3;c++){
     const position=delta?(data[i+c]/255-lowest)/delta-.5:0;
     data[i+c]=(nextLight+chroma*position)*255;
    }
    data[i+3]*=opacity;
   }
  }
 }
}

export function deriveStateImage(blob,settings){
 return editOriginal(blob,pixels=>{
  if(settings.mode==='inverted'){
   const {data,width,height}=pixels,source=new Uint8ClampedArray(data),scale=.85;
   data.fill(0);
   for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const sx=(x+.5-width/2)/scale+width/2-.5,sy=(y+.5-height/2)/scale+height/2-.5;
    const x0=Math.floor(sx),y0=Math.floor(sy),fx=sx-x0,fy=sy-y0;
    for(let c=0;c<4;c++){
     let value=0;
     for(const [dx,dy,w] of [[0,0,(1-fx)*(1-fy)],[1,0,fx*(1-fy)],[0,1,(1-fx)*fy],[1,1,fx*fy]]){
      const px=x0+dx,py=y0+dy;
      if(px>=0&&px<width&&py>=0&&py<height)value+=source[(py*width+px)*4+c]*w;
     }
     data[(y*width+x)*4+c]=value;
    }
   }
  }
  deriveStatePixels(pixels,settings);
 });
}
