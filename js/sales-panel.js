import {emptySales,SALES_FIELDS,japaneseSalesReady,salesTextStatus} from './sales.js';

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
  '続いて「制作室取り込み用JSON」として、日本語のタイトルと説明文だけを次の形式で出力し、JSONだけを1つのコードブロックに入れてください。取り込み用JSONにはカラースキンを含めないでください。...は完成した本文に置き換えてください。',
  '{"sales":{"ja":{"title":"...","description":"..."}}}',
  '最後に「販売情報一括コピー（Muse用）」として、同じ完成文を言語ごとにまとめ、各言語のタイトルと説明文を明記した単一のコードブロックを用意してください。',
  'Muse用コードブロックの1行目には必ず「カラースキン：'+(skinName?.trim()||'選択中のカラースキン名')+'」と記載してください。作品情報の「選択中のカラースキン」をそのまま使い、推測で変更しないでください。記載がない場合は出力前に私に確認してください。',
  '修正を依頼された場合も、完成版の8項目の文字数を再確認し、個別出力、取り込み用JSON、販売情報一括コピー（Muse用）の文面を揃えてください。'
 ].join('\n');
}

export function importSalesTexts(raw,current){
 const text=raw.trim().replace(/^```(?:json)?\s*([\s\S]*?)\s*```$/i,'$1');
 let data;
 try{data=JSON.parse(text);}
 catch{throw new Error('販売情報のJSONとして読み取れませんでした。ChatGPTの「制作室取り込み用JSON」を貼り付けてください。');}
 const ja=data?.sales?.ja;
 if(!['title','description'].every(key=>typeof ja?.[key]==='string'&&ja[key].trim())){
  throw new Error('販売情報のJSONとして読み取れませんでした。日本語タイトルと説明文を確認してください。');
 }
 return {...current.texts,ja:{...current.texts.ja,title:ja.title,description:ja.description}};
}

export function salesNotice(sales){
 if(japaneseSalesReady(sales))return '販売情報は入力済みです。';
 const missing=['title','description'].filter(key=>!sales.texts.ja[key].trim());
 return 'まだ入っていないもの：'+missing.map(key=>'日本語'+SALES_FIELDS[key].label).join('、')+'。';
}

export function setupSalesPanel({save}){
 const section=document.getElementById('sales-section');
 const find=id=>section.querySelector('#sales-'+id);
 const registration=find('registration'),fields=find('fields');
 const status=find('status'),fallback=find('fallback');
 let project,selectedSkinName,sales=emptySales();

 registration.addEventListener('input',()=>update({registrationId:registration.value}));
 const notice=document.createElement('p');
 notice.setAttribute('role','status');
 async function copy(value,button){
  button.after(notice);
  notice.textContent=salesNotice(sales);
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

 const editors=['title','description'].map(key=>{
  const {label,limit}=SALES_FIELDS[key];
  const group=document.createElement('div');
  group.className='sales-field';
  const caption=document.createElement('label');
  caption.htmlFor='sales-'+key;caption.textContent='登録'+label+'（日本語）';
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
   update({texts:{...sales.texts,ja:{...sales.texts.ja,[key]:input.value}}});
  });
  group.append(caption,input,button,help);
  fields.append(group);
  return {key,limit,input,help};
 });

 function render(){
  if(notice.isConnected)notice.textContent=salesNotice(sales);
  const id=sales.registrationId??'';
  if(registration.value!==id)registration.value=id;
  for(const {key,limit,input,help} of editors){
   const value=sales.texts.ja[key];
   if(input.value!==value)input.value=value;
   const result=salesTextStatus(value,limit,false);
   help.textContent='参考 '+result.count+' / '+limit+'文字'+(result.warnings.length?' · '+result.warnings.join('、'):'');
  }
  find('required').textContent=salesNotice(sales);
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
   const hasText=sales.texts.ja.title.trim()||sales.texts.ja.description.trim();
   if(hasText&&!confirm('日本語の登録タイトルと登録説明文を上書きしますか？')){
    result.textContent='取り込みをキャンセルしました。';
    return;
   }
   update({texts});
   json.value='';
   result.textContent='日本語の登録タイトルと登録説明文を取り込みました。';
  }catch(error){
   result.textContent='取り込めませんでした。'+error.message;
  }
 });
 return (next,skinName)=>{
  section.hidden=!next;
  if(!next){project=null;return;}
  if(project?.id!==next.id){
   json.value='';
   result.textContent='';
   notice.remove();
   status.textContent='';
   fallback.hidden=true;
   fallback.value='';
  }
  project=next;
  selectedSkinName=skinName;
  sales=next.sales??emptySales();
  render();
 };
}
