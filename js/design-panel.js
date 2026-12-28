import {readPartState,writePartState} from './part-workspace-state.js';
import {MENU_ICON_MODE_GUIDANCE, MENU_ICON_MODES, parseDesignSheet,designDiff,applyDesignDiff,validateDesign,serializeDesignSheet} from './design-sheet.js';

export function commonConsultation(nextStep){
 return `LINE着せかえの企画を一緒に考えてください。

決まった順番にこだわらず、私のアイデアや好みを聞きながら自由に相談してください。

【企画相談で必ず確認する項目】

1. 作品名
2. 世界観・コンセプト
3. 画風・表現方法
4. 主な題材・モチーフ（最大24個）
5. キャラクターの有無（登場させる場合は名前・造形、最大16人）
6. 固定色（最大8色、HEXコード）
7. 補足事項・禁止事項

上記7項目は、必ず一度は相談してください。

各項目について「確定」「相談したうえで保留」「未相談」を区別してください。未相談の項目が残っている間は、企画を完成扱いにしたり、JSON化を提案したり、個別設計や画像生成に進んだりしないでください。

私が答えていない項目を、あなたの判断で決めて先に進めないでください。分からない点や選択肢がある場合は、決めつけずに質問してください。

${nextStep}と提案するときは、その前に7項目それぞれの状態（確定／相談したうえで保留／未相談）と内容を一覧で示してください。一覧に「未相談」が1つでもある場合は、提案せず、その項目の相談を続けてください。

固定色は色の方向性だけで終わらせず、具体的なHEXコードを提案して確認してください。提案の際は、LINEのカラースキンとの相性も一言添えてください。ただし、私が保留を希望した場合は無理に確定しないでください。

相談は決まった順番で進める必要はありません。私が途中で出したアイデアや変更希望を反映し、すでに確定した項目を不必要に聞き直さないでください。

全部を私に質問して決める必要はありません。項目ごとに、あなたの第一候補とその理由を提案してください。私が「それでいい」と答えたら確定、「違う」と答えたら代替案を出してください。私が特にこだわりを示していない項目は、提案を中心に進めて構いません。ただし、提案しただけで確定扱いにせず、私の返事を待ってください。

【状態の定義】

- 「確定」は、私が内容に同意した項目だけです。あなたが提案しただけ、私が反対しなかっただけでは確定にしないでください。
- 「相談したうえで保留」は、その項目について質問や選択肢を提示し、私が「保留」「後で決める」などと答えた項目だけです。まだ聞いていない項目を保留にしないでください。
- 上記以外はすべて「未相談」です。私が別の項目の話をしても、関係のない項目を確定・保留に変えないでください。

【作品ごとに相談して決めること】

メニューアイコンのモチーフをLINEの機能名（トーク・通話・ニュース・ウォレット等）に関連づけるかどうかは、作品ごとに相談して決めてください。機能を連想させるモチーフにするか、作品の世界観・デザインの統一感・視認性を優先して自由に選ぶか、どちらか一方を前提にせず、相談の中で確認してください。

OFF／ONの作り方（別々の画像にするか、片方から派生させるか）は、作品ごとに相談して決めてください。どちらか一方を前提に設計を進めないでください。

【企画相談の完了条件】

7項目すべてが「確定」または「相談したうえで保留」になり、企画全体の方向性に矛盾がないことを確認してください。`;
}

export const DESIGN_CONSULTATION=`${commonConsultation('「制作室用にまとめようか？」')}

その段階で自然に一度だけ「制作室用にまとめようか？」と提案してください。

私が了承するまでは相談を続けてください。相談の途中で取り込みを何度も求めないでください。

メイン画像、トーク背景、メニューアイコン、パスコード、プロフィールなどの個別設計は、この企画相談で必ず決める必要はありません。私が希望した場合は相談して構いませんが、個別設計が未完成であることを理由に企画の保存を遅らせないでください。

${MENU_ICON_MODE_GUIDANCE}

【JSON出力】

私が了承した場合だけ、最新の合意内容を次の形式のJSONだけで一度に出力してください。

例の値をそのまま使わず、未決定の内容は勝手に確定せず、項目を省略してください。保留した項目については、決まっている方向性だけを notes に残してください（例：固定色を保留した場合は colors を省略し、色の方向性を notes に書く）。

{"sheetVersion":1,"menuIconMode":"separate","workName":"作品名","worldview":"世界観","style":"画風","colors":["#112233"],"characters":[{"id":"hero","name":"名前","description":"造形の説明"}],"motifs":["題材"],"notes":"補足・禁止事項","parts":{"mainImage":{"composition":"構図","characterIds":["hero"],"motifs":["題材"],"placement":"配置","expression":"表情","stateNotes":"OFF／ONの違い"}}}

固定色は #112233 のような # 付き6桁の色コードの文字列だけを最大8色。色名や説明を混ぜないでください。

モチーフは最大24個、キャラクターは最大16人までです。

キャラクターを登場させないことが決まった場合は characters を空配列にしてください。

画像ごとの設定（parts）は、決まっている場合だけ入れ、characterIds は characters にあるIDを使ってください。

パスコードは全桁共通なら passcodeMode を common とし、桁ごとに違う画像なら individual とします。individual では passcodeOff / passcodeOn の代わりに passcodeOff1、passcodeOff2、passcodeOff3、passcodeOff4、passcodeOn1、passcodeOn2、passcodeOn3、passcodeOn4 を使います。OFFとONそれぞれ2×2で左上・右上・左下・右下の順です。

画像枠のIDは次から選んでください。

mainImage（メイン画像）、talkBackground（トーク背景）、menuBackground（メニュー背景）、passcodeOff（パスコード OFF）、passcodeOn（パスコード ON）、profilePersonal（プロフィール 個人）、profileGroup（プロフィール グループ）、menu-talk-off（メニューアイコン トーク OFF）、menu-talk-on（メニューアイコン トーク ON）、menu-call-off（メニューアイコン 通話 OFF）、menu-call-on（メニューアイコン 通話 ON）、menu-news-off（メニューアイコン ニュース OFF）、menu-news-on（メニューアイコン ニュース ON）、menu-wallet-off（メニューアイコン ウォレット OFF）、menu-wallet-on（メニューアイコン ウォレット ON）、menu-home-off（メニューアイコン ホーム OFF）、menu-home-on（メニューアイコン ホーム ON）、menu-today-off（メニューアイコン TODAY OFF）、menu-today-on（メニューアイコン TODAY ON）、menu-voom-off（メニューアイコン VOOM OFF）、menu-voom-on（メニューアイコン VOOM ON）、menu-shopping-off（メニューアイコン ショッピング OFF）、menu-shopping-on（メニューアイコン ショッピング ON）、menu-apps-off（メニューアイコン アプリ OFF）、menu-apps-on（メニューアイコン アプリ ON）。

【制作の順序】

制作室で企画を取り込み保存する前に、キャラクター参照表や個別画像の生成に進まないでください。

保存後に、必要に応じてキャラクター参照表や各画像の個別設計・生成へ進んでください。
`;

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
 get('copy').addEventListener('click',()=>copyText(DESIGN_CONSULTATION,'相談開始文'));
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
    const describeMode=value=>row.key==='menuIconMode'?(MENU_ICON_MODES[value]??value):value;
    item.append(label,displayValue('現在 ',describeMode(row.before)),displayValue('取り込み案 ',describeMode(row.after)));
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
  remove.className='auxiliary';remove.type='button';remove.textContent='このキャラクターを外す';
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

 function render(next){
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
 }
 render.prepareReload=()=>!editDirty&&storeDraft();
 return render;
}
