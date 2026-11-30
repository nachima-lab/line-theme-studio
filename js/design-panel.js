import {readPartState,writePartState} from './part-workspace-state.js';
import {parseDesignSheet,designDiff,applyDesignDiff,validateDesign,serializeDesignSheet} from './design-sheet.js';

export function setupDesignPanel({slots,commit,canCopySaved,openProduction}){
 const get=id=>document.getElementById('design-'+id);
 const section=get('panel'),input=get('input'),review=get('review'),status=get('status');
 const apply=get('apply'),list=get('differences'),original=get('original');
 const additions=get('addition-list'),overview=get('overview');
 const check=get('preview');
 const draftKey=id=>'planning:'+id;
 const selectedKeys=()=>new Set([...review.querySelectorAll('input:checked')].map(box=>box.value));
 const slotIds=slots.map(slot=>slot.id);
 let project,proposal,editDirty=false;
 const advice=`LINE着せかえの企画を一緒に考えてください。決まった順番にこだわらず、私のアイデアや好みを聞きながら自由に相談してください。キャラクター、題材、画風、世界観、固定色などがある程度まとまったら、自然に一度だけ「制作室用にまとめようか？」と提案してください。制作室で企画を取り込み保存する前に、キャラ表や個別画像の生成に進まないでください。保存後に必要に応じてキャラ表を作る流れです。相談の途中で取り込みを何度も求めず、私が了承するまでは相談を続けてください。
私が了承した場合だけ、最新の合意内容を次の形式のJSONだけで一度に出力してください。例の値をそのまま使わず、未決定の内容は勝手に確定せず、項目を省略してください。
{"sheetVersion":1,"workName":"作品名","worldview":"世界観","style":"画風","colors":["#112233"],"characters":[{"id":"hero","name":"名前","description":"造形の説明"}],"motifs":["題材"],"notes":"補足・禁止事項","parts":{"mainImage":{"composition":"構図","characterIds":["hero"],"motifs":["題材"],"placement":"配置","expression":"表情","stateNotes":"OFF／ONの違い"}}}
固定色は #112233 のような # 付き6桁の色コードの文字列だけを最大8色。色名や説明を混ぜないでください。キャラクターを登場させないことが決まった場合は characters を空配列にしてください。画像ごとの設定（parts）は、決まっている場合だけ入れ、characterIds は characters にあるIDを使ってください。画像枠のIDは次から選んでください。
`+slots.map(({id,label})=>id+'（'+label+'）').join('、');
 get('character-next').addEventListener('click',()=>{
  document.getElementById('character-reference').open=true;
 });
 get('start-production').addEventListener('click',openProduction);

 function resetReview(){
  proposal=null;
  review.hidden=true;
  list.replaceChildren();
  additions.replaceChildren();
  overview.replaceChildren();
 }
 const describe=value=>{
  if(value===null||value===''||(Array.isArray(value)&&!value.length))return '（未入力）';
  return typeof value==='string'?value:JSON.stringify(value,null,2);
 };
 function displayValue(label,value){
  const block=document.createElement('p');
  const title=document.createElement('strong');
  title.textContent=label;
  block.append(title,document.createTextNode(describe(value)));
  return block;
 }

 async function copyText(value,label){
  const fallback=get('copy-text');
  fallback.hidden=true;
  try{
   await navigator.clipboard.writeText(value);
   status.textContent=label+'をコピーしました。ChatGPTに貼り付けてください。';
  }catch{
   fallback.value=value;
   fallback.hidden=false;
   fallback.focus();
   fallback.select();
   status.textContent='選択した'+label+'を手動でコピーしてください。';
  }
 }
 get('copy').addEventListener('click',()=>copyText(advice,'相談開始文'));
 get('copy-current').addEventListener('click',()=>{
  get('copy-text').hidden=true;
  if(!project)return;
  if(!canCopySaved()){
   status.textContent='保存が完了してから、もう一度コピーしてください。';
   return;
  }
  try{copyText(serializeDesignSheet(project,slotIds),'現在の設計シート');}
  catch(error){status.textContent='設計シートをコピーできません。'+error.message;}
 });
 function storeDraft(){
  if(!project)return true;
  check.disabled=!input.value.trim();
  return writePartState(draftKey(project.id),input.value||null);
 }
 input.addEventListener('input',()=>{
  resetReview();
  status.textContent=storeDraft()?'':'下書きを保存できません。この画面を閉じる前に回答を控えてください。';
 });
 get('cancel').addEventListener('click',()=>{
  resetReview();status.textContent='確認を取り消しました。貼り付けた文面は残っています。';
  check.focus();
 });
 const blank=value=>value==null||value===''||(typeof value==='object'&&!Object.keys(value).length);
 function removesValue(before,after){
  if(blank(before))return false;
  if(blank(after))return true;
  if(Array.isArray(before)){
   return before.some(item=>!after.some(next=>typeof item==='object'?item.id===next.id:item===next));
  }
  return typeof before==='object'&&Object.keys(before).some(key=>removesValue(before[key],after[key]));
 }
 function reviewDraft(){
  resetReview();
  if(!project||!input.value.trim())return;
  try{
   const sheet=parseDesignSheet(input.value,slotIds);
   const rows=designDiff(project,sheet,slots);
   if(!rows.length){status.textContent='反映する差分はありません。';return;}
   proposal={id:project.id,sheet,rows,raw:input.value};
   const {colors,design}=project.production;
   const palette=sheet.colors??colors;
   const totals={added:0,changed:0,removed:0};
   for(const row of rows){
    const removed=removesValue(row.before,row.after);
    const added=blank(row.before);
    totals[removed?'removed':added?'added':'changed']++;
    const item=document.createElement('li');
    const label=document.createElement('label');
    const box=document.createElement('input');
    box.type='checkbox';box.value=row.key;box.checked=row.suggested&&!removed;
    label.append(box,document.createTextNode(row.label+'を反映'));
    item.append(label,displayValue('現在 ',row.before),displayValue('取り込み案 ',row.after));
    if(removed)item.prepend(document.createTextNode('現在の値の一部が削除されます。'));
    (added?additions:list).append(item);
   }
   overview.append(displayValue('作品名 ',sheet.workName??project.name),
    displayValue('固定色 ',palette.length+'色'),
    displayValue('キャラクター ',(sheet.characters??design?.characters??[]).length+'人'),
    displayValue('画像設定 ',Object.keys({...design?.parts,...sheet.parts}).length+'件'),
    displayValue('差分 ', '追加 '+totals.added+'件・変更 '+totals.changed+'件・削除を含む '+totals.removed+'件'));
   for(const color of palette){
    const swatch=document.createElement('span');
    swatch.className='design-color-swatch';
    swatch.style.backgroundColor=color;
    swatch.setAttribute('role','img');swatch.setAttribute('aria-label',color);
    overview.append(swatch);
   }
   get('additions').hidden=!additions.children.length;
   get('additions').open=false;
   review.hidden=false;
   apply.disabled=!selectedKeys().size;
   status.textContent='反映する項目を選んでください。';
  }catch(error){
   const color=error.message.match(/^colors\[(\d+)\]/);
   status.textContent=color?'固定色の'+(Number(color[1])+1)+'色目を #112233 のようにしてください。貼り付けた内容は残っています。':error.message;
  }
 }
 check.addEventListener('click',reviewDraft);
 review.addEventListener('change',()=>{apply.disabled=!selectedKeys().size;});
 apply.addEventListener('click',async()=>{
  if(editDirty){
   status.textContent='先にキャラクター・モチーフ・補足の編集内容を保存してください。';
   return;
  }
  const pending=proposal;
  if(!pending)return;
  const selected=selectedKeys();
  if(!selected.size)return;
  apply.disabled=true;
  await commit(pending.id,current=>{
   const latest=designDiff(current,pending.sheet,slots);
   if(JSON.stringify(latest)!==JSON.stringify(pending.rows)){
    throw new Error('確認後に作品が変わりました。もう一度差分を確認してください。');
   }
   return applyDesignDiff(current,latest,selected,pending.raw,slotIds);
  },result=>{
   if(result){
    const remaining=designDiff(project,pending.sheet,slots).length;
    if(!remaining)input.value='';
    storeDraft();
    if(remaining)reviewDraft();
    else resetReview();
    status.textContent='選んだ設計情報を取り込みました。'+(remaining?'未反映の項目は下書きに残っています。':'必要に応じてキャラ表を作るか、画像制作へ進んでください。');
    status.focus();
   }else if(proposal===pending){
    apply.disabled=false;
    status.textContent='取り込めませんでした。上部の保存状況を確認してください。';
   }
  });
 });

 const characterList=get('characters');
 function characterRow(character){
  const row=document.createElement('li');
  row.dataset.id=character.id;
  for(const [key,label,tag,max] of [['name','名前','input',80],['description','造形の説明','textarea',800]]){
   const wrapper=document.createElement('label');
   const control=document.createElement(tag);
   control.name=key;control.maxLength=max;control.value=character[key];
   wrapper.append(label,control);row.append(wrapper);
  }
  const remove=document.createElement('button');
  remove.type='button';remove.textContent='このキャラクターを外す';
  remove.addEventListener('click',()=>{row.remove();editDirty=true;});
  row.append(remove);characterList.append(row);
 }
 function showDesign(design){
  editDirty=false;
  characterList.replaceChildren();
  for(const character of design?.characters??[])characterRow(character);
  get('motifs').value=(design?.motifs??[]).join('\n');
  get('notes').value=design?.notes??'';
  original.value=design?.lastImport?.raw??'';
  get('original-details').hidden=!design?.lastImport;
  get('parts').replaceChildren(...slots.flatMap(({id,label})=>{
   if(!Object.hasOwn(design?.parts??{},id))return [];
   const li=document.createElement('li');
   li.append(displayValue(label+' ',design.parts[id]));
   return [li];
  }));
  get('parts-details').hidden=!get('parts').children.length;
 }
 get('add-character').addEventListener('click',()=>{
  if(characterList.children.length>=16){
   get('edit-status').textContent='キャラクターは16件まで追加できます。';
   return;
  }
  editDirty=true;
  characterRow({id:'char-'+crypto.randomUUID().slice(0,12),name:'',description:''});
  characterList.lastElementChild.querySelector('input').focus();
 });
 for(const id of ['characters','motifs','notes']){
  get(id).addEventListener('input',()=>{editDirty=true;});
 }
 get('discard-edit').addEventListener('click',()=>{
  showDesign(project?.production.design);
  get('edit-status').textContent='保存済みの設計情報に戻しました。';
 });
 get('save').addEventListener('click',async()=>{
  if(!project)return;
  const base=project.production.design;
  const characters=[...characterList.children].map(row=>({
   id:row.dataset.id,name:row.querySelector('[name=name]').value,description:row.querySelector('[name=description]').value
  }));
  const motifs=get('motifs').value.split('\n').map(line=>line.trim()).filter(Boolean);
  const notes=get('notes').value;
  await commit(project.id,current=>{
   if(current.production.design!==base)throw new Error('設計情報が更新されました。内容を確認してください。');
   const design=validateDesign({...base,characters,motifs,notes},slotIds);
   return {...current,production:{...current.production,design}};
  },success=>{
   get('edit-status').textContent=success?'設計情報を保存しました。':'保存できませんでした。上部の保存状況を確認してください。';
  });
 });

 return next=>{
  section.hidden=!next;
  const switched=next?.id!==project?.id;
  if(switched){
   input.value=next?(readPartState(draftKey(next.id))??''):'';
   check.disabled=!input.value.trim();
   status.textContent='';
   get('edit-status').textContent='';
   get('copy-text').hidden=true;
   resetReview();
  }
  if(next?.production.design!==project?.production.design||next?.id!==project?.id)showDesign(next?.production.design);
  project=next;
  get('character-next').hidden=!next?.production.design?.characters.length;
  if(switched&&input.value.trim())reviewDraft();
 };
}
