import {exteriorMask} from './export-images.js';

// Warnings belong to the current review only, never to stored image records.
const notices=new WeakMap();
export const sheetWarning=blob=>notices.get(blob);
export function rememberWarning(blob,message){
 if(message)notices.set(blob,message);
}

export function components({width,height,data},visit){
 const n=width*height,seen=new Uint8Array(n),queue=new Uint32Array(n);
 for(let start=0;start<n;start++){
  if(seen[start]||data[start*4+3]<128)continue;
  let size=1;
  queue[0]=start;
  seen[start]=1;
  for(let j=0;j<size;j++){
   const p=queue[j],x=p%width;
   const left=x===0?0:-1,right=x===width-1?0:1;
   for(let row=p-width;row<=p+width;row+=width){
    if(row<0||row>=n)continue;
    for(let q=row+left;q<=row+right;q++){
     if(!seen[q]&&data[q*4+3]>=128){
      seen[q]=1;
      queue[size++]=q;
     }
    }
   }
  }
  visit(queue,size);
 }
 return queue;
}

export function assignArtwork(pixels,cells){
 const {width,height,data}=pixels,n=width*height;
 const outer=exteriorMask(pixels,245);
 const cellAt=new Uint8Array(n),owner=new Uint8Array(n);
 const warnings=cells.map(()=>new Set());
 cells.forEach(({x,y,width:w,height:h},i)=>{
  for(let row=y;row<y+h;row++)cellAt.fill(i,row*width+x,row*width+x+w);
 });
 for(let p=0;p<n;p++)if(outer[p])data[p*4+3]=0;
 const counts=new Uint32Array(cells.length),central=new Uint32Array(cells.length);
 const threshold=Math.ceil(n*.000004);
 const queue=components(pixels,(points,size)=>{
  if(size<=threshold)return;
  counts.fill(0);central.fill(0);
  let sx=0,sy=0;
  for(let j=0;j<size;j++){
   const p=points[j],x=p%width+.5,y=Math.floor(p/width)+.5;
   const i=cellAt[p],cell=cells[i];
   counts[i]++;
   sx+=x;sy+=y;
   if(Math.abs(x-cell.x-cell.width/2)<cell.width*.3&&Math.abs(y-cell.y-cell.height/2)<cell.height*.3)central[i]++;
  }
  let winner=0,best=Infinity;
  const touched=[];
  for(let i=0;i<cells.length;i++){
   const c=cells[i];
   const distance=(sx/size-c.x-c.width/2)**2+(sy/size-c.y-c.height/2)**2;
   if(counts[i]>counts[winner]||counts[i]===counts[winner]&&distance<best){
    winner=i;best=distance;
   }
   if(counts[i]>=size*.2&&central[i]>=size*.05)touched.push(i);
  }
  // A substantial core in two cells suggests joined motifs, not a protruding tip.
  const joined=touched.length>1;
  for(let j=0;j<size;j++){
   const p=points[j],id=joined?cellAt[p]:winner;
   owner[p]=id+1;
   if(joined)warnings[id].add('絵柄同士がくっついている可能性があります');
  }
 });
 // Grow only through semi-transparent edges, without joining opaque components.
 let end=0;
 for(let p=0;p<n;p++){
  const a=data[p*4+3];
  if(!a||a>=128)continue;
  const x=p%width;
  for(let dy=-1;dy<=1&&!owner[p];dy++)for(let dx=-1;dx<=1;dx++){
   const q=p+dy*width+dx;
   if(x+dx>=0&&x+dx<width&&owner[q]&&data[q*4+3]>=128){
    owner[p]=owner[q];queue[end++]=p;break;
   }
  }
 }
 for(let j=0;j<end;j++){
  const p=queue[j],x=p%width;
  for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
   const q=p+dy*width+dx,a=data[q*4+3];
   if(x+dx>=0&&x+dx<width&&!owner[q]&&a>0&&a<128){
    owner[q]=owner[p];queue[end++]=q;
   }
  }
 }
 const boxes=cells.map(()=>({left:width,top:height,right:-1,bottom:-1}));
 for(let p=0;p<n;p++){
  if(!owner[p])continue;
  const id=owner[p]-1,b=boxes[id],x=p%width,y=Math.floor(p/width);
  b.left=Math.min(b.left,x);b.right=Math.max(b.right,x);
  b.top=Math.min(b.top,y);b.bottom=Math.max(b.bottom,y);
  if(!x||x===width-1||!y||y===height-1)warnings[id].add('端が切れている可能性があります');
 }
 return {owner,boxes,warnings};
}

async function analyse(pixels,cells){
 if(typeof Worker==='undefined'||pixels.width*pixels.height<250000)return assignArtwork(pixels,cells);
 let worker;
 try{
  worker=new Worker(new URL('./sheet-worker.js',import.meta.url),{type:'module'});
  return await new Promise((resolve,reject)=>{
   worker.onmessage=event=>resolve(event.data);
   worker.onerror=reject;
   worker.onmessageerror=reject;
   // Keep the full-resolution source for extraction and for browsers without module workers.
   worker.postMessage({pixels,cells});
  });
 }catch{
  return assignArtwork(pixels,cells);
 }finally{worker?.terminate();}
}

export async function splitArtwork(image,cells,width,height,slots,passcode=false){
 const canvas=document.createElement('canvas'),source=document.createElement('canvas');
 try{
  canvas.width=width;canvas.height=height;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  ctx.drawImage(image,0,0);
  const pixels=ctx.getImageData(0,0,width,height);
  canvas.width=canvas.height=1;
  await new Promise(resolve=>setTimeout(resolve,0));
  const {owner,boxes,warnings}=await analyse(pixels,cells);
  const entries=[];
  for(const [i,cell] of cells.entries()){
   const {id,label}=slots[i],box=boxes[i];
   if(box.right<0)throw new Error(label+'のセルに絵柄が見つかりません。');
   const w=box.right-box.left+1,h=box.bottom-box.top+1;
   const side=cell.side??Math.max(cell.width,cell.height);
   canvas.width=canvas.height=side;
   const cut=ctx.createImageData(w,h);
   const src=new Uint32Array(pixels.data.buffer),dst=new Uint32Array(cut.data.buffer);
   for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const p=(y+box.top)*width+x+box.left;
    if(owner[p]===i+1)dst[y*w+x]=src[p];
   }
   const ratio=side*(passcode ? .78 : .8)/Math.max(w,h);
   if(!passcode&&ratio>=1)ctx.putImageData(cut,Math.floor((side-w)/2),Math.floor((side-h)/2));
   else{
    source.width=w;source.height=h;
    source.getContext('2d').putImageData(cut,0,0);
    ctx.imageSmoothingQuality='high';
    ctx.drawImage(source,(side-w*ratio)/2,(side-h*ratio)/2,w*ratio,h*ratio);
   }
   const blob=await new Promise((resolve,reject)=>canvas.toBlob(
    value=>value?resolve(value):reject(new Error('PNGを作成できませんでした。')),'image/png'));
   rememberWarning(blob,[...warnings[i]].join('。'));
   entries.push([id,{name:id+'.png',blob}]);
  }
  return entries;
 }finally{canvas.width=canvas.height=source.width=source.height=1;}
}
