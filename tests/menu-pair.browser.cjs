const {test}=require('node:test');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');

test('メニューアイコンの一画面でペア相談・取り込み・生成・画像登録を行う',async()=>{
 const browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']}:{});
 try{
  const page=await browser.newPage({viewport:{width:320,height:750},permissions:['clipboard-read','clipboard-write']});
  const find=id=>page.locator('#'+id);
  const card=id=>page.locator('[data-slot="'+id+'"]');
  const wait=(id,value)=>page.waitForFunction(([id,value])=>document.getElementById(id).textContent.includes(value),[id,value]);
  const copy=async id=>{
   await page.evaluate(()=>navigator.clipboard.writeText(''));
   await find(id).click();
   await wait('part-status','コピーしました');
   return page.evaluate(()=>navigator.clipboard.readText());
  };
  const saved=()=>page.evaluate(async()=>{
   const {loadCollection}=await import('./js/store.js');
   const {collection}=await loadCollection(['beige_01']);
   const p=collection.projects.find(p=>p.id===collection.activeId);
   return {parts:p.production.design?.parts,images:Object.fromEntries(Object.entries(p.images)
    .map(([id,item])=>[id,item.name]))};
  });
  const upload=async(id,color,name)=>{
   const data=await page.evaluate(color=>{
    const c=document.createElement('canvas');c.width=c.height=24;
    const ctx=c.getContext('2d');ctx.fillStyle=color;ctx.fillRect(0,0,24,24);
    return c.toDataURL().split(',')[1];
   },color);
   await card(id).locator('input[type=file]').setInputFiles({name,mimeType:'image/png',buffer:Buffer.from(data,'base64')});
   await card(id).locator('.asset-filename').getByText(name).waitFor();
   await wait('save-status','自動保存済み');
  };
  await page.goto(process.env.TEST_URL??'http://127.0.0.1:8930/');
  await wait('save-status','自動保存が有効です');
  await find('workflow-create').click();
  await page.locator('.menu-assets > summary').click();
  const off='menu-talk-off',on='menu-talk-on';
  await card(on).locator('.part-open').click();
  assert.match(await find('part-heading').textContent(),/トーク（OFF／ON）/);
  await find('part-import-input').waitFor({state:'visible'});
  assert.ok((await find('part-pair-options').boundingBox()).y<(await card(off).boundingBox()).y);
  assert.ok((await card(off).boundingBox()).y<(await card(on).boundingBox()).y);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),320);

  const consultation=await copy('part-copy-consultation');
  assert.match(consultation,/OFF／ONをセットで相談/);
  assert.match(consultation,/私が了承したら/);
  assert.deepEqual(Object.keys(JSON.parse(consultation.trim().split('\n').at(-1)).parts),[off,on]);

  const importParts=async parts=>{
   await find('part-import-input').fill(JSON.stringify({sheetVersion:1,parts}));
   await find('part-import-preview').click();
  };
  await importParts({[off]:{composition:'正面の器',stateNotes:'空のカップ'},[on]:{stateNotes:'コーヒー入り',characterIds:[]}});
  await wait('part-import-changes','ON');
  assert.equal((await saved()).parts,undefined);
  await find('part-import-apply').click();
  await wait('part-import-status','取り込みました');
  assert.match(await find('part-pair-saved').innerText(),/空のカップ[\s\S]*コーヒー入り/);

  await importParts({[off]:{placement:'中央'}});
  await find('part-import-apply').click();
  await wait('part-import-status','取り込みました');
  await importParts({[on]:{expression:'湯気を追加'}});
  await find('part-import-apply').click();
  await wait('part-import-status','取り込みました');
  const snapshot=await saved();
  assert.equal(snapshot.parts[off].stateNotes,'空のカップ');
  assert.equal(snapshot.parts[off].placement,'中央');
  assert.equal(snapshot.parts[on].stateNotes,'コーヒー入り');
  assert.equal(snapshot.parts[on].expression,'湯気を追加');
  await importParts({[off]:{placement:'左端'},'menu-call-on':{composition:'別機能'}});
  await wait('part-import-status','開いているOFF／ONペアと一致しません');
  assert.deepEqual(await saved(),snapshot);

  const offPrompt=await copy('part-copy');
  assert.match(offPrompt,/空のカップ/);
  assert.doesNotMatch(offPrompt,/コーヒー入り/);
  const onPrompt=await copy('part-copy-on');
  assert.match(onPrompt,/コーヒー入り/);
  assert.match(onPrompt,/湯気を追加/);
  assert.match(onPrompt,/ONを基準にOFFを派生する取り決めがある場合/);
  assert.equal(await find('part-off-reference-field').isVisible(),false);
  assert.doesNotMatch(onPrompt,/空のカップ/);
  await upload(off,'#f16622','off.png');
  assert.equal(await find('part-off-reference-field').isVisible(),true);
  assert.doesNotMatch(await copy('part-copy-on'),/登録済みのOFF画像を添付/);
  await find('part-off-reference').check();
  assert.match(await copy('part-copy-on'),/ONの姿勢・構図・大きさは個別設計を優先[\s\S]*登録済みのOFF画像を添付/);
  await upload(on,'#6b331d','on.png');
  assert.deepEqual((await saved()).images,{[off]:'off.png',[on]:'on.png'});
  await page.reload();
  await wait('save-status','自動保存が有効です');
  assert.match(await find('part-pair-saved').innerText(),/空のカップ[\s\S]*コーヒー入り/);
  assert.deepEqual((await saved()).parts,snapshot.parts);

  await find('part-back').click();
  await find('menu-set-consult').click();
  await wait('menu-set-status','コピーしました');
  const menuSet=await page.evaluate(()=>navigator.clipboard.readText());
  assert.match(menuSet,/空のカップ[\s\S]*コーヒー入り/);
  assert.equal(Object.keys(JSON.parse(menuSet.split('\n').at(-1)).parts).length,18);
  assert.deepEqual((await saved()).parts,snapshot.parts);
  const news='menu-news-on';
  await find('workflow-prepare').click();
  await find('design-input').fill(JSON.stringify({sheetVersion:1,parts:{[news]:{motifs:['モンブラン']}}}));
  await find('design-preview').click();
  assert.deepEqual((await saved()).parts,snapshot.parts);
  await find('design-apply').click();
  await page.waitForFunction(()=>document.querySelector('#design-review').hidden);
  assert.deepEqual((await saved()).parts,{...snapshot.parts,[news]:{motifs:['モンブラン']}});
  assert.deepEqual((await saved()).images,{[off]:'off.png',[on]:'on.png'});
  await find('workflow-create').click();
  if(!await card(news).isVisible())await page.locator('.menu-assets > summary').click();
  await card(news).locator('.part-open').click();
  assert.match(await copy('part-copy-on'),/この枠で使うモチーフ：モンブラン/);
 }finally{await browser.close();}
});
