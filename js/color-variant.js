import {HEX_COLOR} from './production-data.js';

export function validateColorVariant(value,slotIds,images){
 if(!value||!Array.isArray(value.replaced)||value.replaced.some(id=>!slotIds.includes(id))){
  throw new Error('色違いの進捗データが正しくありません。');
 }
 const {paletteMap}=value;
 if(paletteMap!==undefined&&(!Array.isArray(paletteMap)||paletteMap.length>8||
   paletteMap.some(pair=>!Array.isArray(pair)||pair.length!==2||pair.some(hex=>typeof hex!=='string'||!HEX_COLOR.test(hex))))){
  throw new Error('色違いの固定色対応が正しくありません。');
 }
 return {replaced:[...new Set(value.replaced)].filter(id=>images[id]?.blob),
  ...(paletteMap===undefined?{}:{paletteMap})};
}

export function resetVariantPalette(previous,next){
 if(!next.colorVariant||JSON.stringify(previous.production.colors)===JSON.stringify(next.production.colors))return next;
 const {paletteMap,...progress}=next.colorVariant;
 // 設定画面以外で固定色が変わったときは、古い対応表を再利用しない。
 return {...next,colorVariant:{...progress,replaced:[],
  ...(paletteMap!==previous.colorVariant?.paletteMap&&paletteMap!==undefined?{paletteMap}:{})}};
}

export function variantImageProgress(project,entries,{imported=false,derivedFrom}={}){
 if(!project.colorVariant)return {};
 const replaced=new Set(project.colorVariant.replaced);
 for(const [id,item] of entries){
  const derivedOff=project.production.design?.menuIconMode==='derived'&&/^menu-.+-off$/.test(id);
  const trustedDerivation=derivedOff&&derivedFrom===id.replace(/-off$/,'-on')&&replaced.has(derivedFrom);
  if(item&&(imported||trustedDerivation))replaced.add(id);
  else replaced.delete(id);
  if(project.production.design?.menuIconMode==='derived'&&/^menu-.+-on$/.test(id)){
   replaced.delete(id.replace(/-on$/,'-off'));
  }
 }
 return {colorVariant:{...project.colorVariant,replaced:[...replaced]}};
}

export function variantMissing(project,slots){
 if(!project?.colorVariant)return [];
 const replaced=new Set(project.colorVariant.replaced);
 return slots.filter(({id})=>!replaced.has(id)||!project.images[id]?.blob).map(slot=>({
  ...slot,reason:project.images[slot.id]?.blob?'旧画像・未差し替え':'新しい画像が未登録'
 }));
}

const colorWord=/(?:赤|青|緑|白|黒|黄|紫|橙|藍|紺|茶色|水色|灰色|桃色|金色|銀色|ピンク|オレンジ|ベージュ|グレー|クリーム|パステル|ターコイズ|ブラウン|ネイビー|ホワイト|ブラック|カーキ|生成り|シアン|マゼンタ|グリーン|ブルー|アイボリー|ラベンダー|\b(?:red|blue|green|white|black|yellow|purple|pink|orange|beige|gr[ae]y|brown|cream|navy|teal|gold|silver)\b)/i;

export function variantDesignFields(production){
 const fields=[];
 function add(path,label,value){
  if(typeof value==='string'&&value.trim())fields.push({path,label,value,hasColorWord:colorWord.test(value)});
 }
 add(['world'],'世界観',production.world);
 add(['style'],'画風',production.style);
 for(const [key,value] of Object.entries(production.templates))add(['templates',key],'指示文のひな型（'+key+'）',value);
 const {design}=production;
 if(!design)return fields;
 add(['design','notes'],'補足・禁止事項',design.notes);
 design.motifs.forEach((value,index)=>add(['design','motifs',index],'共通モチーフ '+(index+1),value));
 design.characters.forEach(({name,description},index)=>{
  add(['design','characters',index,'name'],'キャラクター名 '+(index+1),name);
  add(['design','characters',index,'description'],'キャラクターの造形 '+(index+1),description);
 });
 for(const [slot,part] of Object.entries(design.parts)){
  for(const [key,value] of Object.entries(part)){
   if(key==='characterIds')continue;
   if(Array.isArray(value))value.forEach((motif,index)=>add(['design','parts',slot,key,index],slot+'・モチーフ '+(index+1),motif));
   else add(['design','parts',slot,key],slot+'・'+key,value);
  }
 }
 return fields;
}

export function configureColorVariant(project,{name,colors,edits=new Map(),finalEdits=new Set()}){
 const original=project.production;
 const palette=colors.map(color=>color.trim().toUpperCase());
 if(!name.trim()||palette.length>8||palette.some(color=>color&&!HEX_COLOR.test(color)))throw new Error('作品名と #RRGGBB 形式の固定色を確認してください。');
 const replacements=new Map();
 for(const [index,color] of original.colors.entries()){
  const next=palette[index];
  if(!next)continue;
  const key=color.toUpperCase();
  if(replacements.has(key)&&replacements.get(key)!==next)throw new Error('同じ旧色には、同じ新色を指定してください。');
  replacements.set(key,next);
 }
 const production={...original,colors:palette.filter(Boolean),templates:{...original.templates},
  design:original.design?structuredClone(original.design):undefined};
 for(const {path,value} of variantDesignFields(original)){
  const text=edits.get(JSON.stringify(path))??value;
  const target=path.slice(0,-1).reduce((parent,key)=>parent[key],production);
  target[path.at(-1)]=finalEdits.has(JSON.stringify(path))?text:text.replace(/(?<![A-Za-z0-9_])#[0-9a-f]{6}(?![A-Za-z0-9_])/gi,
   hex=>replacements.get(hex.toUpperCase())??hex);
 }
 const changed=JSON.stringify(original.colors)!==JSON.stringify(production.colors);
 const colorVariant=changed?{...project.colorVariant,paletteMap:[...replacements]}:project.colorVariant;
 return resetVariantPalette(project,{...project,name:name.trim(),production,colorVariant});
}
