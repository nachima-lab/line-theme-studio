// 余白は出力解像度で補う。原画を何倍にも拡張せず、端の細い帯だけを
// 折り返すことで、中央のモチーフを余白に複製しない。
function reflectedIndex(index,size){
 const depth=Math.max(1,Math.round(size*.02));
 const distance=index<0?-1-index:index-size;
 const phase=distance%(2*depth);
 const offset=Math.min(phase,2*depth-1-phase);
 return index<0?offset:size-1-offset;
}

export function extendTalkEdges(pixels,rect){
 const {width,height,data}=pixels;
 const {x,y,width:w,height:h}=rect;
 const colors=new Uint32Array(data.buffer,data.byteOffset,width*height);
 for(let row=y;row<y+h;row++){
  const start=row*width+x;
  for(let i=-x;i<width-x;i++){
   if(i>=0&&i<w)continue;
   colors[start+i]=colors[start+reflectedIndex(i,w)];
  }
 }
 for(let row=0;row<height;row++){
  if(row>=y&&row<y+h)continue;
  const start=(y+reflectedIndex(row-y,h))*width;
  colors.copyWithin(row*width,start,start+width);
 }
}

export function drawReducedTalk(context,image,bounds){
 const {width,height}=context.canvas;
 const sx=width/bounds.width,sy=height/bounds.height;
 const w=Math.max(1,Math.round(image.naturalWidth*sx));
 const h=Math.max(1,Math.round(image.naturalHeight*sy));
 const x=Math.round(-bounds.x*sx),y=Math.round(-bounds.y*sy);
 context.imageSmoothingQuality='high';
 context.drawImage(image,x,y,w,h);
 const pixels=context.getImageData(0,0,width,height);
 const top=Math.max(0,y);
 extendTalkEdges(pixels,{x,y:top,width:w,height:Math.min(height,y+h)-top});
 context.putImageData(pixels,0,0);
}
