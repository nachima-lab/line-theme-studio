import {digitSlots} from './passcode.js';
import {ALL_SLOTS} from './store.js';
import {DETAIL_SLOTS,themePreviewSlots} from './theme-sheet.js';

const labels=new Map(ALL_SLOTS.map(({id,label})=>[id,label]));
const groups=[
 ...['Off','On'].map(state=>({title:'パスコード'+state.toUpperCase()+'（2列×2行）',ids:digitSlots(state).map(slot=>slot.id)})),
 {title:'メニューアイコン9組（ON）',ids:themePreviewSlots([['on']])},
 {title:'メニューアイコン9組（OFF）',ids:themePreviewSlots([['off']])},
 {title:'パスコード・プロフィール（2列×2行）',ids:DETAIL_SLOTS},
 ...['mainImage','talkBackground','menuBackground'].map(id=>({title:labels.get(id),ids:[id]}))
];
const allowed=new Set(groups.flatMap(group=>group.ids));

export function sheetOnly(draft){
 if(!draft?.items)return draft;
 const items=Object.fromEntries(Object.entries(draft.items).filter(([id])=>allowed.has(id)));
 const adjustments={};
 for(const [key,value] of Object.entries(draft.adjustments??{})){
  if(key==='talkFrames'&&items.talkBackground||key==='menuFrames'&&items.menuBackground)adjustments[key]=value;
  if(['passcodeWidth','passcodeWhite','profileWhite','iconSettings'].includes(key))adjustments[key]=value;
 }
 return {...draft,items,adjustments};
}

export function reviewGroups(items){
 return groups.map(({title,ids})=>({title,ids:ids.filter(id=>items?.[id])})).filter(group=>group.ids.length);
}

export function reviewText(name,items){
 const lines=reviewGroups(items).map(({title,ids})=>
  title+' '+ids.length+'枚'+(title===labels.get(ids[0])?'':'　'+ids.map(id=>labels.get(id).replace('メニューアイコン ','')).join('、')));
 return lines.length?'「'+name+'」の下書き（計'+Object.keys(items).length+'枚）\n'+lines.join('\n'):'';
}

async function fingerprint(image){
 if(!image)return null;
 try{
  const hash=await crypto.subtle.digest('SHA-256',await image.blob.arrayBuffer());
  return Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('');
 }catch{return undefined;}
}

export async function captureTargets(images,ids){
 const targets={};
 for(const id of ids)targets[id]=await fingerprint(images?.[id]);
 return targets;
}

export async function confirmReplacement(draft,project){
 const changed=[],unknown=[],unchanged=[];
 for(const id of Object.keys(draft.items)){
  const image=project?.images[id];
  if(!image)continue;
  const before=draft.targets?.[id],now=await fingerprint(image);
  const destination=before===undefined||now===undefined?unknown:before!==now?changed:unchanged;
  destination.push(labels.get(id));
 }
 const lines=[];
 if(changed.length)lines.push('取り込み後に変更された画像を上書きします。\n'+changed.join('、'));
 if(unknown.length)lines.push('変更の有無を確認できない画像を上書きします。\n'+unknown.join('、'));
 if(unchanged.length)lines.push('入れ替える画像　'+unchanged.join('、'));
 return !lines.length||confirm('「'+project.name+'」\n'+lines.join('\n')+'\nこの内容で作品に入れますか？');
}

export function updatePaletteAction(button,note,pending){
 button.hidden=false;
 button.disabled=Boolean(pending);
 note.hidden=!pending;
 note.textContent=pending?'シートの下書きを作品に入れると、配色を変更できます。':'';
}

export function changedTargetMessage(name,exists){
 const retained='シートの下書きはこの画面に残っています。';
 if(!exists)return '「'+name+'」が作品一覧に見つかりません。'+retained+'画面を閉じずに「作品一覧・管理」で対象の作品を確認してください。';
 return '「'+name+'」の画像を入れる前に作品が変わりました。'+retained+
  '画面を閉じずに「作品一覧・管理」から「'+name+'」を開き、シートタブで「この内容で作品に入れる」を押してください。';
}
