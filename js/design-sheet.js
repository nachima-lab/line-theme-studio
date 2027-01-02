import {HEX_COLOR} from './production-data.js';

const MAX_SHEET_BYTES=64*1024;
const own=Object.hasOwn;
const encoder=new TextEncoder();
const fields={
 workName:'作品名',worldview:'世界観',style:'画風',colors:'固定色',
 characters:'キャラクター',motifs:'モチーフ',notes:'補足・禁止事項',passcodeMode:'パスコード方式',menuIconMode:'メニューアイコンのOFF／ON方式',offTonePercent:'OFFの色の残り具合（%）',silhouetteIcon:'メニューのシルエット色',passcodeSilhouette:'パスコードのシルエット色',invertedIcon:'反転方式の設定'
};

export const MENU_ICON_MODES={separate:'別画像方式',derived:'色味落とし方式',silhouette:'シルエット方式',inverted:'反転方式'};
export const MENU_ICON_MODE_GUIDANCE='OFF／ONの表現から作品共通の方式を決め、設計JSONの menuIconMode に記録してください。OFFがONと同じ外形で内部の線・陰影なしの単色なら silhouette を優先し、例 "menuIconMode":"silhouette","silhouetteIcon":{"color":"#B6A99A"} の形で記録。パスコードも独立して適用時のみ "passcodeSilhouette":{"color":"#B6A99A"} を追加。色は固定色または合意した#RRGGBB。OFFに別の絵柄・構図・状態の指定があれば separate（別画像方式）、同じ絵柄から制作室で色味を落としてOFFを作るなら derived（色味落とし方式）、同じ単色線画を使い線画色と背景図形で区別するなら inverted（反転方式）です。inverted の場合は invertedIcon に offColor（省略可）、onIconColor、onBackgroundColor、shape（circle または rounded）、backgroundSizePercent（省略可）を記録してください。derived でOFFの淡さが合意済みなら、ONの色をどの程度残すかを offTonePercent に0〜100の整数で記録してください（例：55%相当なら55）。未設定や separate の場合は省略してください。技術的な方式の選択や確認をユーザーに求めず、相談で合意した表現に基づいて決めてください。';
function passcodeMode(value){
 if(value!=='common'&&value!=='individual')fail('passcodeMode','common または individual を指定してください');
 return value;
}
function menuIconMode(value){
 if(typeof value!=='string'||!own(MENU_ICON_MODES,value))fail('menuIconMode','separate（別画像方式）、derived（色味落とし方式）、inverted（反転方式）、silhouette（シルエット方式）のいずれかを指定してください');
 return value;
}
function silhouette(value){
 object(value,'シルエット',['color']);
 if(typeof value.color!=='string'||!HEX_COLOR.test(value.color))fail('シルエット色','#RRGGBB形式で入力してください');
 return {color:value.color.toUpperCase()};
}
function invertedIcon(value){
 object(value,'invertedIcon',['offColor','onIconColor','onBackgroundColor','shape','backgroundSizePercent']);
 const result={};
 for(const key of ['offColor','onIconColor','onBackgroundColor']){
  if(own(value,key)){
   if(typeof value[key]!=='string'||!HEX_COLOR.test(value[key]))fail('invertedIcon.'+key,'#RRGGBB形式で入力してください');
   result[key]=value[key].toUpperCase();
  }
 }
 if(own(value,'shape')){
  if(!['circle','rounded'].includes(value.shape))fail('invertedIcon.shape','circle または rounded を指定してください');
  result.shape=value.shape;
 }
 if(own(value,'backgroundSizePercent')){
  if(!Number.isInteger(value.backgroundSizePercent)||value.backgroundSizePercent<60||value.backgroundSizePercent>96)fail('invertedIcon.backgroundSizePercent','60〜96の整数を指定してください');
  result.backgroundSizePercent=value.backgroundSizePercent;
 }
 return result;
}
function offTonePercent(value){
 if(!Number.isInteger(value)||value<0||value>100)fail('offTonePercent','0〜100の整数を指定してください');
 return value;
}
function fail(path,message){throw new Error(path+'：'+message);}
function object(value,path,allowed){
 if(!value||typeof value!=='object'||Array.isArray(value))fail(path,'項目を持つ形式で入力してください');
 if(allowed){
  for(const key of Object.keys(value))if(!allowed.includes(key))fail(path+'.'+key,'未対応の項目です');
 }
 return value;
}
function text(value,path,max=2000,required=false){
 if(typeof value!=='string'||value.length>max||(required&&!value.trim()))fail(path,'有効な'+max+'文字以下の文面を入力してください');
 return value;
}
function array(value,path,max,read){
 if(!Array.isArray(value)||value.length>max)fail(path,max+'件以下のリストを入力してください');
 return value.map((item,index)=>read(item,path+'['+index+']'));
}
function id(value,path){
 if(typeof value!=='string'||!/^[a-z0-9][a-z0-9_-]{0,39}$/.test(value))fail(path,'半角小文字・数字・記号（-、_）で指定してください');
 return value;
}
function characters(value,path){
 const seen=new Set();
 return array(value,path,16,(item,key)=>{
  object(item,key,['id','name','description']);
  const identifier=id(item.id,key+'.id');
  if(seen.has(identifier))fail(key+'.id','キャラクターIDが重複しています');
  seen.add(identifier);
  return {id:identifier,name:text(item.name,key+'.name',80,true),description:text(item.description,key+'.description',800,true)};
 });
}
const motifs=(value,path)=>array(value,path,24,(item,key)=>text(item,key,120,true));
export const PART_FIELDS=['composition','characterIds','motifs','placement','expression','stateNotes','backgroundColor'];

function parts(value,path,slots){
 const spec=PART_FIELDS;
 return Object.fromEntries(Object.entries(object(value,path,slots)).map(([slot,item])=>{
  const key=path+'.'+slot;
  object(item,key,spec);
  return [slot,Object.fromEntries(spec.filter(field=>own(item,field)).map(field=>[
   field,field==='characterIds'?array(item[field],key+'.'+field,16,id)
    :field==='motifs'?motifs(item[field],key+'.'+field)
    :field==='backgroundColor'?(typeof item[field]==='string'&&HEX_COLOR.test(item[field])?item[field].toUpperCase():fail(key+'.'+field,'#RRGGBB形式で入力してください'))
    :text(item[field],key+'.'+field,1000)
  ]))];
 }));
}

export function parseDesignSheet(raw,slots){
 if(typeof raw!=='string'||raw.length>MAX_SHEET_BYTES||encoder.encode(raw).length>MAX_SHEET_BYTES)fail('設計シート','64 KiB以内で貼り付けてください');
 const source=raw.trim();
 const fenced=source.match(/^```(?:json)?[ \t]*\r?\n([\s\S]*?)\r?\n```$/i);
 let data;
 try{data=JSON.parse(fenced?.[1]??source);}
 catch{fail('設計シート','JSONとして読み取れません');}
 object(data,'設計シート',['sheetVersion',...Object.keys(fields),'parts']);
 if(data.sheetVersion!==1)fail('sheetVersion','対応する値は1です');
 const readers={
  workName:value=>text(value,'workName',120,true),
  worldview:value=>text(value,'worldview'),
  style:value=>text(value,'style'),
  colors:value=>array(value,'colors',8,(color,key)=>{
   if(typeof color!=='string'||!HEX_COLOR.test(color))fail(key,'#RRGGBB形式で入力してください');
   return color.toUpperCase();
  }),
  characters:value=>characters(value,'characters'),
  motifs:value=>motifs(value,'motifs'),
  notes:value=>text(value,'notes',4000),
  passcodeMode,menuIconMode,offTonePercent,invertedIcon,silhouetteIcon:silhouette,passcodeSilhouette:silhouette,
  parts:value=>parts(value,'parts',slots)
 };
 return Object.fromEntries(Object.entries(readers).filter(([key])=>own(data,key)).map(([key,read])=>[key,read(data[key])]));
}

export function parsePartSheet(raw,slotId,slots){
 const sheet=parseDesignSheet(raw,slots);
 if(Object.keys(sheet).some(key=>key!=='parts')){
  fail('設計シート','1枠分の parts だけを貼り付けてください');
 }
 const entries=Object.entries(sheet.parts??{});
 if(entries.length!==1)fail('parts','画像枠を1つだけ指定してください');
 const [[id,part]]=entries;
 if(id!==slotId)fail('parts.'+id,'開いている画像枠（'+slotId+'）と一致しません');
 if(!Object.keys(part).length)fail('parts.'+id,'取り込む設計項目を指定してください');
 return part;
}

export function parseMenuPairSheet(raw,pairIds,slots){
 const sheet=parseDesignSheet(raw,slots);
 if(Object.keys(sheet).some(key=>key!=='parts'))fail('設計シート','ペアの parts だけを貼り付けてください');
 const entries=Object.entries(sheet.parts??{});
 if(!entries.length)fail('parts','OFFまたはONの画像枠を指定してください');
 for(const [id,part] of entries){
  if(!pairIds.includes(id))fail('parts.'+id,'開いているOFF／ONペアと一致しません');
  if(!Object.keys(part).length)fail('parts.'+id,'取り込む設計項目を指定してください');
 }
 return entries;
}

export function serializeDesignSheet(project,slots){
 const {world,style,colors,design}=project.production;
 const sheet={
  sheetVersion:1,workName:project.name,worldview:world,style,colors,
  characters:design?.characters??[],motifs:design?.motifs??[],notes:design?.notes??'',
  ...(design?.passcodeMode===undefined?{}:{passcodeMode:design.passcodeMode}),
  ...(design?.menuIconMode===undefined?{}:{menuIconMode:design.menuIconMode}),
  ...(design?.offTonePercent===undefined?{}:{offTonePercent:design.offTonePercent}),
  ...(design?.silhouetteIcon?{silhouetteIcon:design.silhouetteIcon}:{}),
  ...(design?.passcodeSilhouette?{passcodeSilhouette:design.passcodeSilhouette}:{}),
  ...(design?.invertedIcon===undefined?{}:{invertedIcon:design.invertedIcon}),
  parts:design?.parts??{}
 };
 const indented=JSON.stringify(sheet,null,2);
 const json=encoder.encode(indented).length<=MAX_SHEET_BYTES?indented:JSON.stringify(sheet);
 parseDesignSheet(json,slots);
 return json;
}

export function validateDesign(value,slots){
 object(value,'制作設計',['characters','motifs','notes','parts','redo','lastImport','passcodeMode','menuIconMode','offTonePercent','invertedIcon','silhouetteIcon','passcodeSilhouette']);
 const result={
  ...(own(value,'passcodeMode')?{passcodeMode:passcodeMode(value.passcodeMode)}:{}),
  ...(own(value,'menuIconMode')?{menuIconMode:menuIconMode(value.menuIconMode)}:{}),
  ...(own(value,'offTonePercent')?{offTonePercent:offTonePercent(value.offTonePercent)}:{}),
  ...(own(value,'silhouetteIcon')?{silhouetteIcon:silhouette(value.silhouetteIcon)}:{}),
  ...(own(value,'passcodeSilhouette')?{passcodeSilhouette:silhouette(value.passcodeSilhouette)}:{}),
  ...(own(value,'invertedIcon')?{invertedIcon:invertedIcon(value.invertedIcon)}:{}),
  characters:characters(own(value,'characters')?value.characters:[],'characters'),
  motifs:motifs(own(value,'motifs')?value.motifs:[],'motifs'),
  notes:text(own(value,'notes')?value.notes:'','notes',4000),
  parts:parts(own(value,'parts')?value.parts:{},'parts',slots),
  redo:[...new Set(array(own(value,'redo')?value.redo:[],'redo',slots.length,(slot,path)=>{
   if(!slots.includes(slot))fail(path,'未対応の画像枠です');
   return slot;
  }))]
 };
 const ids=new Set(result.characters.map(character=>character.id));
 for(const [slot,part] of Object.entries(result.parts)){
  for(const identifier of part.characterIds??[]){
   if(!ids.has(identifier))fail('parts.'+slot,'キャラクター「'+identifier+'」の定義がありません');
  }
 }
 if(own(value,'lastImport')){
  const {raw,importedAt}=object(value.lastImport,'lastImport',['raw','importedAt']);
  parseDesignSheet(raw,slots);
  if(typeof importedAt!=='string'||importedAt.length!==24||Number.isNaN(Date.parse(importedAt))){
   fail('lastImport.importedAt','取り込み日時が正しくありません');
  }
  result.lastImport={raw,importedAt};
 }
 return result;
}

export function designDiff(project,sheet,slots){
 const {world,style,colors,design}=project.production;
 const current={workName:project.name,worldview:world,style,colors,
  characters:design?.characters??[],motifs:design?.motifs??[],notes:design?.notes??'',passcodeMode:design?.passcodeMode??null,menuIconMode:design?.menuIconMode??null,
  offTonePercent:design?.offTonePercent??null,silhouetteIcon:design?.silhouetteIcon??null,passcodeSilhouette:design?.passcodeSilhouette??null,invertedIcon:design?.invertedIcon??null};
 const rows=[];
 function add(key,label,before,after){
  if(JSON.stringify(before)===JSON.stringify(after))return;
  const empty=before===null||before===''||(Array.isArray(before)&&!before.length);
  rows.push({key,label,before,after,suggested:empty});
 }
 for(const [key,label] of Object.entries(fields))if(own(sheet,key))add(key,label,current[key],sheet[key]);
 for(const {id,label} of slots){
  if(own(sheet.parts??{},id))add('parts.'+id,label,design?.parts[id]??null,sheet.parts[id]);
 }
 return rows;
}

export function applyDesignDiff(project,rows,selected,raw,slots){
 const production={...project.production};
 const design={...production.design,parts:{...production.design?.parts}};
 let name=project.name;
 for(const {key,after} of rows){
  if(!selected.has(key))continue;
  if(key==='workName')name=after;
  else if(key==='worldview')production.world=after;
  else if(['style','colors'].includes(key))production[key]=after;
  else if(key.startsWith('parts.'))design.parts[key.slice(6)]=after;
  else design[key]=after;
 }
 design.lastImport={raw,importedAt:new Date().toISOString()};
 return {...project,name,production:{...production,design:validateDesign(design,slots)}};
}
