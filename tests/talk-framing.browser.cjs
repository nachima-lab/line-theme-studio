const {test}=require('node:test');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');

test('トーク背景の下書き・確定・保存失敗・再読み込みとバックアップ',async()=>{
 const browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']}:{});
 try{
  const page=await browser.newPage({viewport:{width:390,height:844}});
  const url=process.env.TEST_URL??'http://127.0.0.1:8930/';
  const open=async()=>{
   await page.goto(url);
   await page.waitForFunction(()=>document.querySelector('#save-status').textContent==='自動保存が有効です');
  };
  await open();
  const png=Buffer.from(await page.evaluate(async()=>{
   const c=document.createElement('canvas');c.width=2000;c.height=3200;
   const ctx=c.getContext('2d');ctx.fillStyle='#fff7e5';ctx.fillRect(0,0,2000,2800);
   ctx.fillStyle='#bd753c';ctx.beginPath();ctx.ellipse(1000,2160,170,100,0,0,2*Math.PI);ctx.fill();
   ctx.fillStyle='#3a2c2a';ctx.fillRect(1180,2070,24,240);
   return [...new Uint8Array(await (await new Promise(resolve=>c.toBlob(resolve))).arrayBuffer())];
  }));
  const settings=()=>page.evaluate(async()=>{
   const {loadCollection}=await import('./js/store.js');
   const {collection}=await loadCollection(['beige_01']);
   return collection.projects.find(project=>project.id===collection.activeId).exportSettings;
  });
  const imageHashes=()=>page.evaluate(async()=>{
   const {loadCollection}=await import('./js/store.js');
   const {OUTPUT_FILES}=await import('./js/export-spec.js');
   const {submissionImages}=await import('./js/submission-images.js');
   const {collection}=await loadCollection(['beige_01']);
   const project=collection.projects.find(item=>item.id===collection.activeId);
   const digest=async blob=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer())));
   const main=project.images.mainImage.blob;
   const files=await submissionImages(main,OUTPUT_FILES.filter(file=>file.slot==='mainImage'),project.exportSettings);
   return {original:await digest(project.images.talkBackground.blob),main:await digest(main),
    mainPngs:await Promise.all(files.map(async file=>[file.name,await digest(file.blob)]))};
  });
  const loadEditor=async()=>{
   await page.locator('#workflow-apply').click();
   await page.locator('#export-adjustments summary').click();
   await page.locator('#export-talk-framing').click();
   await page.locator('#talk-framing-preview').waitFor({state:'visible'});
   await page.waitForFunction(()=>document.querySelector('#talk-framing-status').textContent==='');
  };
  const click=name=>page.locator('#talk-framing-'+name).click();
  const accept=()=>page.once('dialog',dialog=>dialog.accept());
  await page.locator('#workflow-create').click();
  await page.locator('[data-slot="mainImage"] .part-open').click();
  await page.locator('[data-slot="mainImage"] input[type=file]').setInputFiles({name:'main.png',mimeType:'image/png',buffer:png});
  await page.locator('[data-slot="mainImage"] .asset-filename').getByText('main.png').waitFor();
  await page.waitForFunction(()=>document.querySelector('#save-status').textContent==='自動保存済み');
  await page.locator('#part-back').click();
  await page.locator('[data-slot="talkBackground"] .part-open').click();
  await page.locator('[data-slot="talkBackground"] input[type=file]').setInputFiles({name:'pasta.png',mimeType:'image/png',buffer:png});
  await page.waitForFunction(()=>document.querySelector('#background-status').textContent.includes('pasta.png'));
  await page.waitForFunction(()=>document.querySelector('#save-status').textContent==='自動保存済み');
  const originalHashes=await imageHashes();
  await loadEditor();
  await click('plus');
  assert.equal((await settings()).talkFrames,undefined);
  accept();
  await click('cancel');
  await page.locator('#part-talk-framing-open').click();
  await page.waitForFunction(()=>document.querySelector('#talk-framing-status').textContent==='');
  assert.equal(await page.locator('#talk-framing-zoom').inputValue(),'100');
  await click('plus');
  await page.locator('#talk-framing [data-move=right]').click();
  await click('save');
  await page.getByText('設定を確定しました。',{exact:true}).waitFor();
  const saved=await settings();
  assert.equal(saved.talkFrames['i_22.png'].zoom,105);
  assert.ok(saved.talkFrames['i_22.png'].x>.5);
  assert.equal(saved.talkFrames['a_22.png'],undefined);
  const previewPixels=()=>page.locator('#talk-framing-preview').evaluate(canvas=>canvas.toDataURL());
  const savedIOSPreview=await previewPixels();
  await page.locator('#talk-framing-file').selectOption('a_22.png');
  await click('plus');
  await page.evaluate(()=>{
   const put=IDBObjectStore.prototype.put;
   window.restoreFramingPut=()=>{IDBObjectStore.prototype.put=put;};
   IDBObjectStore.prototype.put=function(...args){
    if(this.name==='project_meta_v2')throw new DOMException('検証用保存失敗','QuotaExceededError');
    return put.apply(this,args);
   };
  });
  await click('save');
  await page.waitForFunction(()=>document.querySelector('#talk-framing-status').textContent.includes('空き容量'));
  assert.equal(await page.locator('#talk-framing-zoom').inputValue(),'105');
  assert.deepEqual(await settings(),saved);
  await page.evaluate(()=>window.restoreFramingPut());
  await click('save');
  await page.getByText('設定を確定しました。',{exact:true}).waitFor();
  const both=await settings();
  assert.deepEqual(both.talkFrames['i_22.png'],saved.talkFrames['i_22.png']);
  assert.equal(both.talkFrames['a_22.png'].zoom,105);
  await click('cancel');
  await page.locator('#part-talk-framing-open').click();
  await page.waitForFunction(()=>document.querySelector('#talk-framing-status').textContent==='');
  assert.equal(await page.locator('#talk-framing-zoom').inputValue(),'105');
  assert.equal(await previewPixels(),savedIOSPreview);
  await click('plus');
  await page.locator('#talk-framing [data-move=left]').click();
  assert.notEqual(await previewPixels(),savedIOSPreview);
  accept();
  await click('cancel');
  assert.deepEqual(await settings(),both);
  await page.locator('#part-talk-framing-open').click();
  await page.waitForFunction(()=>document.querySelector('#talk-framing-status').textContent==='');
  assert.equal(await previewPixels(),savedIOSPreview);
  await page.locator('#talk-framing-file').selectOption('a_22.png');
  await click('reset');
  await click('save');
  await page.getByText('設定を確定しました。',{exact:true}).waitFor();
  const afterReset=await settings();
  assert.deepEqual(afterReset.talkFrames,{'i_22.png':saved.talkFrames['i_22.png']});
  assert.deepEqual(await imageHashes(),originalHashes);
  const roundtrip=await page.evaluate(async()=>{
   const {loadCollection}=await import('./js/store.js');
   const {exportZip,importZip}=await import('./js/backup-zip.js');
   const ids=['beige_01'];
   const {collection}=await loadCollection(ids);
   const restored=await importZip(await exportZip(collection,ids),ids);
   return restored.collection.projects[0].exportSettings;
  });
  assert.deepEqual(roundtrip,afterReset);
  await click('cancel');
  const submitted=await page.waitForFunction(()=>document.querySelector('#part-submission img').getAttribute('src'));
  const hash=async url=>page.evaluate(async url=>{
   const bytes=await (await fetch(url)).arrayBuffer();
   return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)));
  },url);
  const productionHash=await hash(await submitted.jsonValue());
  await page.locator('#workflow-check').click();
  const confirmed=await page.waitForFunction(()=>document.querySelector('#talk-area').style.backgroundImage.match(/url\("(.+)"\)/)?.[1]);
  assert.deepEqual(await hash(await confirmed.jsonValue()),productionHash);
  await open();
  await loadEditor();
  assert.equal(await page.locator('#talk-framing-zoom').inputValue(),'105');
  await click('reset');
  assert.equal(await page.locator('#talk-framing-zoom').inputValue(),'100');
  assert.deepEqual(await settings(),afterReset);
  accept();
  await click('cancel');
  await page.locator('[data-slot="talkBackground"] input[type=file]').setInputFiles({name:'replacement.png',mimeType:'image/png',buffer:png});
  await page.waitForFunction(()=>document.querySelector('#save-status').textContent==='自動保存済み');
  assert.equal((await settings()).talkFrames,undefined);
 }finally{await browser.close();}
});
