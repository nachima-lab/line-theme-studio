const centers={'左下':410,'中央下':512,'右下':614};

export const landscape='全面風景型';
const talkCanvas={width:1024,height:1536,blue:[256,717,512,819]};

export function backgroundGuide(id,placement=''){
 if(id==='menuBackground')return {
  name:'メニュー背景',width:1536,height:512,blue:[0,262,1536,157],red:[0,262,660,157]
 };
 if(id!=='talkBackground')return;
 placement=String(placement??'').replace(/\s/g,'');
 if(placement.includes(landscape))return {...talkCanvas,name:landscape,red:[291,891,442,573]};
 if(/全面|総柄|敷き詰め|背景のみ|無地|全体に模様|繰り返し柄|モチーフ(は|を)?(なし|無し|置かない|描かない|不要)/.test(placement))return;
 const name=placement.match(/左下|右下|中央下/)?.[0]??'中央下';
 // 1024×1536の16%×10%を実機で確認した59%に縮小。
 return {name,...talkCanvas,red:[centers[name]-48,1306,97,91]};
}

export function setupGuideButton(button,id,placement){
 const guide=backgroundGuide(id,placement);
 button.hidden=!guide;
 if(!guide)return;
 button.textContent=guide.name+'ガイド画像を保存';
 const name=guide.name+'ガイド.png';
 button.onclick=async()=>{
  const canvas=document.createElement('canvas');
  canvas.width=guide.width;
  canvas.height=guide.height;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#fff';
  ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.lineWidth=4;
  for(const [color,[x,y,w,h],inset] of [['blue',guide.blue,2],['red',guide.red,id==='menuBackground'?6:2]]){
   ctx.strokeStyle=color;
   ctx.strokeRect(x+inset,y+inset,w-2*inset,h-2*inset);
  }
  const url=canvas.toDataURL('image/png');
  if(navigator.share&&navigator.canShare&&typeof File==='function'){
   try{
    const bytes=Uint8Array.from(atob(url.split(',')[1]),c=>c.charCodeAt(0));
    const files=[new File([bytes],name,{type:'image/png'})];
    if(navigator.canShare({files})){
     await navigator.share({files});
     return;
    }
   }catch(error){
    if(error.name==='AbortError')return;
   }
  }
  const download=document.createElement('a');
  download.href=url;
  download.download=name;
  download.click();
 };
}


export const talkPositions=[...Object.keys(centers),landscape];

// The sheet has a placement selector. An undecorated ground can still have a focal motif.
export function sheetTalkGuide(placement='',choice){
 const text=String(placement??'').replace(/\s/g,'');
 if(text.includes(landscape))return backgroundGuide('talkBackground',talkPositions.includes(choice)?choice:landscape);
 if(/模様全面|全面(に)?(模様|柄)|総柄|敷き詰め|背景のみ|全体に模様|繰り返し柄|モチーフ(は|を)?(なし|無し|置かない|描かない|不要)/.test(text))return null;
 const position=talkPositions.includes(choice)?choice:text.match(/左下|中央下|右下/)?.[0];
 return backgroundGuide('talkBackground',position);
}
