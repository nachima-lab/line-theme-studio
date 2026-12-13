const {test}=require('node:test');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');

test('メニュー背景の旧位置、補間拡大なしの枠、確定と復元を確認する',async()=>{
 const browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']}:{});
 try{
  const page=await browser.newPage({viewport:{width:320,height:740}});
  const find=id=>page.locator('#'+id);
  const ready=()=>page.waitForFunction(()=>document.querySelector('#save-status').textContent==='自動保存が有効です');
  const active=()=>page.evaluate(async()=>{
   const {loadCollection}=await import('./js/store.js');
   const {collection}=await loadCollection(['beige_01']);
   const project=collection.projects.find(p=>p.id===collection.activeId);
   const bytes=await project.images.menuBackground?.blob.arrayBuffer();
   return {settings:project.exportSettings,image:bytes&&Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)))};
  });
  await page.goto(process.env.TEST_URL??'http://127.0.0.1:8930/');
  await ready();
  await page.evaluate(async()=>{
   const {loadCollection,saveCollection,createProject}=await import('./js/store.js');
   const {collection,revision}=await loadCollection(['beige_01']);
   const canvas=document.createElement('canvas');canvas.width=2048;canvas.height=500;
   const ctx=canvas.getContext('2d');ctx.fillStyle='#447788';ctx.fillRect(200,70,1200,230);
   const blob=await new Promise(resolve=>canvas.toBlob(resolve));
   const first=collection.projects[0], second=createProject('別作品');
   first.images.menuBackground={name:'transparent.png',blob};
   first.exportSettings={'i_11.png':110,'a_22.png':519};
   second.images.menuBackground={name:'other.png',blob};
   collection.projects.push(second);
   await saveCollection(collection,revision);
  });
  await page.reload();
  await ready();
  const before=await active();
  const open=async()=>{
   await find('workflow-apply').click();
   const adjustments=find('export-adjustments');
   if(!await adjustments.evaluate(el=>el.open))await adjustments.locator('summary').click();
   await find('export-menu-framing').click();
   await page.waitForFunction(()=>document.querySelector('#talk-framing-quality').textContent.includes('リサイズ'));
  };
  await open();
  assert.equal(await find('talk-framing-zoom').inputValue(),'100');
  assert.equal(await find('talk-framing-file-label').isVisible(),false);
  assert.equal(await find('talk-framing-os-label').isVisible(),false);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),320);
  assert.match(await find('talk-framing-menu-legend').textContent(),/従来iOS（約43%）.*Android（約48%）/);
  assert.equal(await find('talk-framing-menu-legend').isVisible(),true);
  assert.deepEqual(await find('talk-framing-preview').evaluate(canvas=>{
   const ctx=canvas.getContext('2d');
   return [0.43,0.48].map(fraction=>Array.from(ctx.getImageData(Math.floor(canvas.width*fraction),2,1,1).data));
  }),[[255,255,255,255],[255,219,55,255]]);
  const beforePixels=await find('talk-framing-preview').evaluate(canvas=>canvas.toDataURL());
  await find('talk-framing-native').click();
  assert.match(await find('talk-framing-quality').textContent(),/補間拡大なし/);
  const right=page.locator('#talk-framing [data-move=right]');
  await right.click();
  await find('talk-framing-save').click();
  await page.getByText('設定を確定しました。',{exact:true}).waitFor();
  const after=await active();
  assert.equal(after.settings.menuFrames['i_11.png'].zoom,139);
  assert.ok(after.settings.menuFrames['i_11.png'].x>.5);
  assert.equal(after.settings['i_11.png'],110);
  assert.equal(after.settings['a_22.png'],519);
  assert.deepEqual(after.image,before.image);
  await find('talk-framing-cancel').click();
  await find('part-talk-framing-open').click();
  await page.waitForFunction(()=>document.querySelector('#talk-framing-zoom').value==='139');
  await find('talk-framing-reset').click();
  assert.equal(await find('talk-framing-preview').evaluate(canvas=>canvas.toDataURL()),beforePixels);
  page.once('dialog',dialog=>dialog.accept());
  await find('talk-framing-cancel').click();
  assert.deepEqual(await active(),after);

  const roundtrip=await page.evaluate(async()=>{
   const {loadCollection}=await import('./js/store.js');
   const {exportZip,importZip}=await import('./js/backup-zip.js');
   const ids=['beige_01'];
   const {collection}=await loadCollection(ids);
   return (await importZip(await exportZip(collection,ids),ids)).collection.projects[0].exportSettings;
  });
  assert.deepEqual(roundtrip,after.settings);
  await find('project-list').selectOption({index:1});
  await page.waitForFunction(()=>document.querySelector('#save-status').textContent==='自動保存済み');
  assert.equal((await active()).settings.menuFrames,undefined);
  await find('project-list').selectOption({index:0});
  await page.waitForFunction(()=>document.querySelector('#save-status').textContent==='自動保存済み');
  assert.deepEqual(await active(),after);
  await open();
  await find('talk-framing-cancel').click();
  const png=await page.evaluate(()=>document.createElement('canvas').toDataURL().split(',')[1]);
  await page.locator('[data-slot="menuBackground"] input[type=file]').setInputFiles({
   name:'replacement.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')
  });
  await page.locator('[data-slot="menuBackground"] .asset-filename').getByText('replacement.png').waitFor();
  await page.waitForFunction(()=>document.querySelector('#save-status').textContent==='自動保存済み');
  assert.deepEqual((await active()).settings,{'a_22.png':519});
 }finally{await browser.close();}
});
