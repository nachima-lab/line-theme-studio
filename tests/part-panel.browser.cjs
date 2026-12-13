const {test}=require('node:test');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');

const base=process.env.TEST_URL??'http://127.0.0.1:8940/';
const wait=(page,id,text)=>page.waitForFunction(([id,text])=>
 document.getElementById(id).textContent.includes(text),[id,text]);

test('個別設計を編集・保存・再表示し、相談文とキャラ表のヒントをコピーする',async()=>{
 const browser=await chromium.launch(process.env.CHROMIUM_PATH?{
  executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']
 }:{});
 try{
  const page=await browser.newPage({viewport:{width:320,height:680},permissions:['clipboard-read','clipboard-write']});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto(base);
  await wait(page,'save-status','自動保存が有効');
  const find=id=>page.locator('#'+id);
  const clipboard=()=>page.evaluate(()=>navigator.clipboard.readText());
  const png=await page.evaluate(()=>document.createElement('canvas').toDataURL().split(',')[1]);
  const file={name:'reference.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')};
  await find('production-character-input').setInputFiles(file);
  await wait(page,'save-status','自動保存済み');
  await find('design-input').fill(JSON.stringify({sheetVersion:1,style:'水彩',characters:[
   {id:'bird',name:'鳥',description:'青い帽子'}
  ]}));
  await find('design-preview').click();
  await find('design-apply').click();
  await wait(page,'design-status','取り込みました');
  await find('workflow-create').click();
  assert.equal(await page.locator('.part-open').count(),25);
  const card=page.locator('[data-slot="talkBackground"]');
  await card.locator('.part-open').click();
  assert.equal(await find('part-options').evaluate(el=>el.open),true);
  await find('part-copy-consultation').click();
  await wait(page,'part-status','コピーしました');
  assert.match(await clipboard(),/まだ画像は生成せず/);
  assert.match(await clipboard(),/登録済みのキャラ表/);
  await page.getByLabel('構図',{exact:true}).fill('上半分に余白');
  assert.equal(await find('part-reference').isChecked(),true);
  await find('part-save').click();
  await wait(page,'part-status','保存しました');
  await find('part-copy').click();
  await wait(page,'part-status','添付してください');
  assert.match(await clipboard(),/登録済みのキャラ表/);
  assert.match(await clipboard(),/構図：上半分に余白/);
  const download=page.waitForEvent('download');
  await find('part-download-character').click();
  assert.equal((await download).suggestedFilename(),'キャラ表.png');
  await find('part-character-selection').selectOption('specified');
  await find('part-save').click();
  await wait(page,'part-status','保存しました');
  await find('part-copy').click();
  await wait(page,'part-status','コピーしました');
  assert.match(await clipboard(),/キャラクターは登場させない/);
  assert.doesNotMatch(await clipboard(),/reference.png/);
  await find('part-save').click();
  await wait(page,'part-status','個別設計を保存しました');
  await page.reload();
  await wait(page,'save-status','自動保存が有効');
  await find('part-workspace').waitFor({state:'visible'});
  assert.equal(await find('part-options').evaluate(el=>el.open),false);
  await page.locator('#part-options > summary').click();
  assert.equal(await page.getByLabel('構図',{exact:true}).inputValue(),'上半分に余白');
  assert.equal(await find('part-character-selection').inputValue(),'specified');
  await find('part-back').click();
  await find('background-input').setInputFiles({...file,name:'background.png'});
  await wait(page,'background-status','background.png');
  await wait(page,'save-status','自動保存済み');
  await find('background-input').setInputFiles({...file,name:'replacement.png'});
  await wait(page,'background-status','replacement.png');
  assert.deepEqual(errors,[]);
 }finally{await browser.close();}
});

test('参照シート作成の用途を切り替え、コピーと手動コピーで保存済みデータを保持する',async()=>{
 const browser=await chromium.launch(process.env.CHROMIUM_PATH?{
  executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']
 }:{});
 try{
  const page=await browser.newPage({viewport:{width:390,height:844},permissions:['clipboard-read','clipboard-write']});
  const find=id=>page.locator('#'+id);
  const clipboard=()=>page.evaluate(()=>navigator.clipboard.readText());
  await page.goto(base);
  await wait(page,'save-status','自動保存が有効');
  for(const characters of [[],[{id:'hero',name:'人物サンプル',description:'青い服'}]]){
   await page.evaluate(async characters=>{
    const {loadCollection,saveCollection}=await import('./js/store.js');
    const {collection,revision}=await loadCollection(['beige_01']);
    const p=collection.projects[0].production;
    Object.assign(p,{referencePurpose:'character',style:'繊細な水彩',world:'穏やかな暮らし',colors:['#123456'],
     design:{characters,motifs:['木の家具','陶器'],notes:'文字を入れない',parts:{mainImage:{composition:'窓の近く'}}}});
    const blob=await new Promise(resolve=>document.createElement('canvas').toBlob(resolve));
    p.characterSheet={name:'saved.png',blob};
    await saveCollection(collection,revision);
   },characters);
   await page.reload();
   await wait(page,'save-status','自動保存が有効');
   await find('character-reference').evaluate(el=>{
    for(let parent=el;parent;parent=parent.parentElement)if(parent.tagName==='DETAILS')parent.open=true;
   });
   const revision=()=>page.evaluate(async()=>{
    const {loadCollection}=await import('./js/store.js');
    return (await loadCollection(['beige_01'])).revision;
   });
   const open=async label=>{
    assert.equal(await find('design-character-prompt').textContent(),label);
    await find('design-character-prompt').click();
    assert.equal(await find('part-heading').textContent(),label);
    await find('part-copy').click();
   };
   const beforeCharacter=await revision();
   await open('キャラ表作成の指示文');
   if(characters.length){
    await wait(page,'part-status','コピーしました');
    assert.match(await clipboard(),/人物サンプル（青い服）/);
    assert.match(await clipboard(),/顔・全身・衣装/);
   }else await wait(page,'part-status','先に準備でキャラクターを含む企画を保存してください。');
   assert.equal(await revision(),beforeCharacter);
   await find('part-close').click();
   await find('production-reference-purpose').selectOption('style');
   await wait(page,'save-status','自動保存済み');
   const beforeStyle=await revision();
   await open('画風参照シート作成の指示文');
   await wait(page,'part-status','コピーしました');
   const text=await clipboard();
   for(const term of ['繊細な水彩','穏やかな暮らし','#123456','木の家具、陶器','文字を入れない',
    '描線・筆づかい','塗り方・陰影','素材の質感','個別設計で指定されたモチーフ・構図・配置を優先']){
    assert.ok(text.includes(term),term);
   }
   assert.doesNotMatch(text,/顔・全身・衣装|人物サンプル|窓の近く/);
   await page.evaluate(()=>Object.defineProperty(navigator.clipboard,'writeText',{
    value:async()=>{throw new Error('Clipboard permission denied');}
   }));
   await find('part-copy').click();
   await wait(page,'part-status','手動でコピー');
   assert.equal(await find('part-fallback').inputValue(),text);
   assert.equal(await revision(),beforeStyle);
  }
 }finally{await browser.close();}
});
