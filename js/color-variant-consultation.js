import {HEX_COLOR} from './production-data.js';

export function colorVariantConsultation(project,fields){
 const fixedColors=project.production.colors;
 const sourceColors=project.colorVariant?.sourceColors;
 const oldColors=sourceColors??fixedColors;
 const example={
  name:'新しい作品名',
  colors:oldColors.length?[{from:oldColors[0],to:'#112233'}]:[{from:null,to:'#112233'}],
  rewrites:fields.slice(0,1).map(({path})=>({path,text:'配色だけを書き換えた全文'}))
 };
 return [
  '以下のLINE着せかえについて、色違いの配色を一緒に決めてください。最初に配色の第一候補とその理由を示してください。技術的な方式やJSONの仕様を利用者に選ばせず、配色の希望を聞いてください。',
  '構図・モチーフ・配置や作品の世界観、画風、禁止事項は維持してください。変更するのは配色と色を表す言葉だけです。モチーフや世界観そのものを変える場合は色替えでは対応できないため、その希望が出たら色替えJSONを出さず、正式な設計JSONで置き換える方法を案内してください。',
  '配色が決まったら、下記の形式でJSONを1つ出力してください。nameは新しい作品名、colorsは旧色から新色への対応、rewritesは変更対象のpathと書き換え後の全文です。pathは入力データからそのまま転記し、変更しない項目は書き換えに含めないでください。色は #RRGGBB で指定してください。固定色に空きがあり新しく1色追加する場合は from を null にしてください。',
  '元作品の固定色（sourceColors）がある場合は、旧色としてその色を使い、変えない色は同じ色を指定してください。',
  '旧画像の色替え対応を補う場合は、現在の固定色にない旧画像の色を from に書けます。この対応だけでは現在の固定色は変わりません。',
  '書き換え後の全文には新しい配色で使うHEXコードを記載してください。対象の設計文が空の場合は rewrites を空配列にしてください。',
  '【入力データ】\n'+JSON.stringify({
   name:project.name,fixedColors,sourceColors,design:fields.map(({path,label,value})=>({path,label,text:value}))
  },null,2),
  '【回答のJSON形式】\n'+JSON.stringify(example,null,2)
 ].join('\n\n');
}

function hasFields(value,keys){
 return value!==null&&typeof value==='object'&&!Array.isArray(value)&&
  Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key));
}

export function parseColorVariantConsultation(raw,fixedColors,fields,variant){
 if(raw.length>512*1024)throw new Error('回答が長すぎます。JSON部分だけを貼り付けてください。');
 const source=raw.trim();
 const fenced=source.match(/^```(?:json)?[ \t]*\r?\n([\s\S]*?)\r?\n```$/i);
 let response;
 try{response=JSON.parse(fenced?.[1]??source);}
 catch{throw new Error('回答をJSONとして読み取れません。JSON部分だけを貼り付けてください。');}
 if(!hasFields(response,['name','colors','rewrites'])||!Array.isArray(response.colors)||!Array.isArray(response.rewrites)){
  throw new Error('作品名（name）、色の対応（colors）、設計文（rewrites）を指定してください。');
 }
 if(typeof response.name!=='string'||!response.name.trim()||response.name.trim().length>120){
  throw new Error('作品名は1〜120文字で指定してください。');
 }
 const palette=fixedColors.map(hex=>hex.toUpperCase());
 const colors=new Map(),mapped=new Set(),recovery=new Map(),explicitPairs=[];
 for(const pair of response.colors){
  if(!hasFields(pair,['from','to'])||typeof pair.to!=='string'||!HEX_COLOR.test(pair.to)||
    pair.from!==null&&(typeof pair.from!=='string'||!HEX_COLOR.test(pair.from))){
   throw new Error('色の対応は from と to を使い、色コードを #RRGGBB 形式で指定してください。');
  }
  const from=pair.from?.toUpperCase()??null;
  if(mapped.has(from))throw new Error('同じ旧色の対応が複数あります。');
  if(from===null&&palette.length>=8)throw new Error('固定色が8色あるため追加できません。');
  mapped.add(from);
  const to=pair.to.toUpperCase();
  if(from===null){colors.set(palette.length,to);continue;}
  explicitPairs.push([from,to]);
  const current=variant?.sourceColors?.includes(from)?variant.paletteMap?.find(([old])=>old===from)?.[1]??from:from;
  if(!palette.includes(current))recovery.set(from,to);
  else palette.forEach((color,index)=>{if(color===current)colors.set(index,to);});
 }
 const allowed=new Set(fields.map(({path})=>JSON.stringify(path)));
 const edits=new Map();
 for(const item of response.rewrites){
  if(!hasFields(item,['path','text'])||!Array.isArray(item.path)||typeof item.text!=='string'){
   throw new Error('設計文の書き換えは path と text を指定してください。');
  }
  const key=JSON.stringify(item.path);
  if(!allowed.has(key))throw new Error('この画面にない設計項目が指定されています。');
  if(edits.has(key))throw new Error('同じ設計項目の書き換えが複数あります。');
  edits.set(key,item.text);
 }
 return {name:response.name.trim(),colors,edits,recovery,explicitPairs};
}

export function applyColorVariantConsultation(draft,response){
 const colors=[...draft.colors];
 for(const [index,color] of response.colors)colors[index]=color;
 return {
  name:response.name,colors,explicitPairs:response.explicitPairs,recovery:[...new Map([
   ...(draft.recovery??[]).filter(([from])=>from.trim()).map(([from,to])=>[from.trim().toUpperCase(),to]),
   ...response.recovery
  ])],edits:new Map([...draft.edits,...response.edits]),
  finalEdits:new Set([...draft.finalEdits,...response.edits.keys()])
 };
}
