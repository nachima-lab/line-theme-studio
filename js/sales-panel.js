import {emptySales,SALES_FIELDS,SALES_LANGUAGES,SALES_PRICES,salesTextStatus} from './sales.js';

export function salesConsultationPrompt(project,skinName){
 const {world,style,design}=project.production??{};
 const context=[
  ['作品名',project.name],
  ['世界観・コンセプト',world],
  ['画風・特徴',style],
  ['登場キャラクター',design?.characters?.map(({name,description})=>
   [name,description].filter(value=>value?.trim()).join('：')).filter(Boolean).join('、')],
  ['モチーフ',design?.motifs?.join('、')],
  ['雰囲気・補足（企画メモ）',design?.notes],
  ['選択中のカラースキン',skinName]
 ].filter(([,value])=>value?.trim()).map(([label,value])=>label+'：'+value.trim());

 return [
  'LINE STOREで販売する着せかえのタイトルと説明文を作成してください。',
  '作品情報を参考にし、未登録の情報は推測で補わないでください。企画メモは作品の資料として扱い、販売文に適した特徴だけを使ってください。',
  '【作品情報】',
  ...context,
  '',
  '【作成する販売情報】',
  '英語（必須）、日本語、タイ語、繁体字中国語（台湾向け）の順に、各言語のタイトルと説明文を1件ずつ、計8項目作成してください。',
  '直訳にこだわらず、各言語で自然で、LINE STOREで探しやすく、購入前に内容が伝わる表現にしてください。',
  'クリエイター名とコピーライトは固定情報のため、作成対象から外してください。',
  '',
  '【文字数と表記】',
  `LINE公式ガイドライン https://creator.line.me/ja/guideline/theme/ に従い、全言語でタイトルは${SALES_FIELDS.title.limit}文字以内、説明文は${SALES_FIELDS.description.limit}文字以内、全角文字は2文字として数え、絵文字は使わないでください。`,
  '日本語・タイ語・繁体字中国語も単純な文字数で済ませず、公式方式で8項目すべての加重文字数を確認し、それぞれの上限内に収めてください。タイ語の結合文字など扱いが不明確な場合は、上限に余裕を持たせ、申請画面で確認が必要な旨を添えてください。',
  '装飾記号・特殊文字は原則避け、公式に禁止と確認できない記号まで禁止扱いにしないでください。',
  '',
  '【出力形式】',
  '8項目それぞれに言語・項目名・確認した文字数をコードブロックの外に表示し、本文だけを入れた個別のコードブロックを1つずつ用意してください。',
  '続いて「制作室取り込み用JSON」として、次の形式のJSONだけを1つのコードブロックに入れてください。...は完成した本文に置き換えてください。',
  '{"sales":{"ja":{"title":"...","description":"..."},"en":{"title":"...","description":"..."},"zh-Hant":{"title":"...","description":"..."},"th":{"title":"...","description":"..."}}}',
  '最後に「販売情報一括コピー（Muse用）」として、同じ完成文を言語ごとにまとめ、各言語のタイトルと説明文を明記した単一のコードブロックを用意してください。',
  '修正を依頼された場合も、完成版の8項目の文字数を再確認し、個別出力、取り込み用JSON、販売情報一括コピー（Muse用）の文面を揃えてください。'
 ].join('\n');
}

export function importSalesTexts(raw,current){
 const text=raw.trim().replace(/^```(?:json)?\s*([\s\S]*?)\s*```$/i,'$1');
 let data;
 try{data=JSON.parse(text);}
 catch{throw new Error('販売情報のJSONとして読み取れませんでした。ChatGPTの「制作室取り込み用JSON」を貼り付けてください。');}
 const texts={...current.texts};
 for(const [lang,name] of Object.entries(SALES_LANGUAGES)){
  const entry=data?.sales?.[lang];
  texts[lang]={...texts[lang]};
  for(const key of ['title','description']){
   const value=entry?.[key];
   if(typeof value!=='string'||!value.trim()){
    throw new Error(name+SALES_FIELDS[key].label+'が読み取れません。4言語分の回答を確認してください。');
   }
   texts[lang][key]=value;
  }
 }
 return texts;
}

function missingTextFields(sales,requiredOnly=false){
 const missing=[];
 for(const [lang,label] of Object.entries(SALES_LANGUAGES)){
  const fields=sales.texts[lang];
  const required=lang==='ja'||lang==='en';
  if(!required&&(requiredOnly||!Object.values(fields).some(value=>value.trim())))continue;
  for(const [key,field] of Object.entries(SALES_FIELDS)){
   if(!fields[key].trim())missing.push(label+field.label);
  }
 }
 return missing;
}

export function salesNotice(sales,skinName){
 const missing=missingTextFields(sales);
 if(!sales.coins)missing.push('販売価格');
 if(sales.includesJapan==null)missing.push('日本での販売');
 if(!skinName)missing.push('カラースキン');
 if(!sales.copyright.trim())missing.push('コピーライト');
 return missing.length?'まだ入っていないもの：'+missing.join('、')+'。販売情報の欄で確認してください。':'販売情報は入力済みです。';
}

export function setupSalesPanel({save}){
 const section=document.getElementById('sales-section');
 const find=id=>section.querySelector('#sales-'+id);
 const language=find('language'),fields=find('fields'),copyright=find('copyright');
 const coins=find('coins'),japan=find('japan'),status=find('status'),fallback=find('fallback');
 let project,selectedSkinName,sales=emptySales();

 for(const [key,label] of Object.entries(SALES_LANGUAGES))language.add(new Option(label,key));

 const notice=document.createElement('p');
 notice.setAttribute('role','status');
 async function copy(value,button){
  button.after(notice);
  notice.textContent=salesNotice(sales,selectedSkinName);
  fallback.hidden=true;
  if(!value.trim()){
   notice.textContent='この欄は空です。'+notice.textContent;
   return;
  }
  try{
   await navigator.clipboard.writeText(value);
   status.textContent='コピーしました。';
  }catch{
   fallback.value=value;
   fallback.hidden=false;
   fallback.focus();
   fallback.select();
   status.textContent='選択した文面をコピーしてください。';
  }
 }

 function update(changes){save({...sales,...changes});}

 const editors=Object.entries(SALES_FIELDS).map(([key,{label,limit}])=>{
  const group=document.createElement('div');
  group.className='sales-field';
  const caption=document.createElement('label');
  caption.htmlFor='sales-'+key;caption.textContent=label;
  const input=document.createElement(key==='description'?'textarea':'input');
  input.id=caption.htmlFor;
  if(key==='description')input.rows=3;
  input.setAttribute('aria-describedby','sales-'+key+'-help');
  const help=document.createElement('p');
  help.id='sales-'+key+'-help';
  const button=document.createElement('button');
  button.type='button';button.textContent=label+'をコピー';
  button.addEventListener('click',()=>copy(input.value,button));
  input.addEventListener('input',()=>{
   const lang=language.value;
   update({texts:{...sales.texts,[lang]:{...sales.texts[lang],[key]:input.value}}});
  });
  group.append(caption,input,button,help);
  fields.append(group);
  return {key,limit,input,help};
 });

 function render(){
  if(notice.isConnected)notice.textContent=salesNotice(sales,selectedSkinName);
  const lang=language.value;
  for(const {key,limit,input,help} of editors){
   const value=sales.texts[lang][key];
   if(input.value!==value)input.value=value;
   const result=salesTextStatus(value,limit,lang==='en');
   help.textContent='参考 '+result.count+' / '+limit+'文字'+(result.warnings.length?' · '+result.warnings.join('、'):'');
  }
  const required=missingTextFields(sales,true);
  find('required').textContent=required.length?'必須項目が未入力：'+required.join('、'):'';
  if(copyright.value!==sales.copyright)copyright.value=sales.copyright;
  const copyIssues=[];
  if(!sales.copyright.trim())copyIssues.push('未入力');
  if(!/^[A-Za-z0-9]*$/.test(sales.copyright))copyIssues.push('英数字のみ使用できます');
  const count=Array.from(sales.copyright).length;
  if(count>50)copyIssues.push('上限超過');
  find('copyright-help').textContent=count+' / 50文字'+(copyIssues.length?' · '+copyIssues.join('、'):'');
  coins.value=sales.coins??'';
  japan.value=sales.includesJapan===null?'':String(sales.includesJapan);
  const selected=SALES_PRICES.find(price=>price.coins===sales.coins);
  find('price-help').textContent=!selected?'販売価格が未設定です。'
   :selected.outsideJapan&&sales.includesJapan!==false?'この価格は通常、日本を販売対象に含めない場合のみ設定できます。'
   :selected.coins+'コイン（円表示の目安 '+selected.yen+'円〜）';
 }

 for(const price of SALES_PRICES){
  coins.add(new Option(price.coins+'コイン'+(price.outsideJapan?'（通常は日本対象外）':''),price.coins));
 }
 find('consultation-copy').addEventListener('click',()=>{
  if(project)copy(salesConsultationPrompt(project,selectedSkinName),find('consultation-copy'));
 });
 const json=find('json'),result=find('import-result');
 json.addEventListener('input',()=>{result.textContent='';});
 find('import').addEventListener('click',()=>{
  if(!project)return;
  try{
   const texts=importSalesTexts(json.value,sales);
   const hasText=Object.values(sales.texts).some(({title,description})=>title.trim()||description.trim());
   if(hasText&&!confirm('入力済みのタイトルと説明文を、4言語分まとめて上書きしますか？')){
    result.textContent='取り込みをキャンセルしました。';
    return;
   }
   update({texts});
   json.value='';
   result.textContent='4言語のタイトルと説明文を取り込みました。';
  }catch(error){
   result.textContent='取り込めませんでした。'+error.message;
  }
 });
 language.value='ja';
 language.addEventListener('change',()=>{notice.remove();status.textContent='';fallback.hidden=true;render();});
 copyright.addEventListener('input',()=>update({copyright:copyright.value}));
 find('copyright-copy').addEventListener('click',()=>copy(copyright.value,find('copyright-copy')));
 coins.addEventListener('change',()=>update({coins:coins.value?Number(coins.value):null}));
 japan.addEventListener('change',()=>update({includesJapan:japan.value?japan.value==='true':null}));

 return (next,skinName)=>{
  section.hidden=!next;
  if(!next){project=null;return;}
  if(project?.id!==next.id){
   json.value='';
   result.textContent='';
   notice.remove();
   language.value='ja';
   status.textContent='';
   fallback.hidden=true;
   fallback.value='';
  }
  project=next;
  selectedSkinName=skinName;
  sales=next.sales??emptySales();
  find('skin').textContent=skinName??'—';
  render();
 };
}
