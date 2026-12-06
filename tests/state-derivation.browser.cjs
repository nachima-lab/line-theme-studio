const {test}=require('node:test');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');

test('OFF／ONの派生では下書きを確認し、選択したペアだけ採用する',async()=>{
 const browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']}:{});
 try{
  const page=await browser.newPage({viewport:{width:320,height:720}});
  const go=async()=>{
   await page.goto(process.env.TEST_URL??'http://127.0.0.1:8930/');
   await page.waitForFunction(()=>document.querySelector('#save-status').textContent==='自動保存が有効です');
  };
  await go();
  await page.evaluate(async()=>{
   const {loadCollection,saveCollection}=await import('./js/store.js');
   const {collection,revision}=await loadCollection(['beige_01']);
   const project=collection.projects[0];
   const canvas=document.createElement('canvas');canvas.width=canvas.height=24;
   const ctx=canvas.getContext('2d');ctx.fillStyle='#d94523';ctx.fillRect(6,6,12,12);
   const blob=await new Promise(resolve=>canvas.toBlob(resolve));
   project.images={'menu-talk-on':{name:'talk.png',blob},'menu-call-off':{name:'call.png',blob},passcodeOn:{name:'pass.png',blob}};
   project.production.colors=['#ABCDEF'];
   await saveCollection(collection,revision);
  });
  await go();
  const find=id=>page.locator('#derive-'+id);
  const saved=()=>page.evaluate(async()=>{
   const {loadCollection}=await import('./js/store.js');
   const {collection}=await loadCollection(['beige_01']);
   return Object.fromEntries(Object.entries(collection.projects[0].images).map(([id,item])=>[id,item.name]));
  });
  const preview=async()=>{
   await find('preview').click();
   await page.waitForFunction(()=>!document.querySelector('#derive-preview').disabled);
  };
  await page.locator('#workflow-create').click();
  await page.locator('#state-derivation summary').click();
  assert.equal(await find('mode').inputValue(),'muted');
  const original=await saved();
  await preview();
  assert.equal(await find('grid').locator('article').count(),2);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),320);
  assert.deepEqual(await saved(),original);
  const call=find('grid').locator('article').filter({hasText:'通話'});
  await call.getByRole('checkbox').uncheck();
  await find('apply').click();
  await page.waitForFunction(()=>document.querySelector('#derive-status').textContent.includes('採用しました'));
  assert.deepEqual(await saved(),{...original,'menu-talk-off':'talk-off.png'});
  page.once('dialog',dialog=>dialog.dismiss());
  await call.getByRole('button',{name:'このペアを採用'}).click();
  assert.equal((await saved())['menu-call-on'],undefined);
  page.once('dialog',dialog=>dialog.accept());
  await call.getByRole('button',{name:'このペアを採用'}).click();
  await page.waitForFunction(()=>document.querySelector('#derive-status').textContent.includes('採用しました'));
  const menu=await saved();
  assert.equal(menu['menu-call-on'],'call.png');
  assert.equal(menu['menu-call-off'],'call-off.png');
  await find('group').selectOption('passcode');
  assert.equal(await find('mode').inputValue(),'silhouette');
  assert.equal(await find('color').inputValue(),'#ABCDEF');
  await preview();
  const sizes=await find('grid').locator('img').evaluateAll(async images=>Promise.all(images.map(async image=>{
   await image.decode();return [image.naturalWidth,image.naturalHeight];
  })));
  assert.deepEqual(sizes,[[24,24],[24,24]]);
  await find('apply').click();
  await page.waitForFunction(()=>document.querySelector('#derive-status').textContent.includes('採用しました'));
  assert.deepEqual(await saved(),{...menu,passcodeOff:'pass-off.png'});
 }finally{await browser.close();}
});
