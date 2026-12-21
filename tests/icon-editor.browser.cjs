const {test}=require('node:test');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');

test('従来の点線円は各OSの画像幅に収まり、箱方式の調整と作品単位の往復ができる',async()=>{
 const browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']}:{});
 try{
  const page=await browser.newPage({viewport:{width:320,height:700}});
  const $=id=>page.locator('#'+id);
  const ready=()=>page.waitForFunction(()=>document.querySelector('#save-status').textContent==='自動保存が有効です');
  await page.goto(process.env.TEST_URL??'http://127.0.0.1:8930/');
  await ready();
  assert.equal(await page.evaluate(async()=>{
   const {loadCollection}=await import('./js/store.js');
   return (await loadCollection(['beige_01'])).collection.projects[0].iconMode;
  }),'box');
  await page.evaluate(async()=>{
   const {loadCollection,saveCollection}=await import('./js/store.js');
   const {collection,revision}=await loadCollection(['beige_01']);
   const project=collection.projects[0];
   delete project.iconMode;
   const canvas=document.createElement('canvas');
   canvas.width=canvas.height=80;
   const ctx=canvas.getContext('2d');
   ctx.fillStyle='#963400';ctx.fillRect(0,0,80,80);
   project.images['menu-talk-off']={name:'icon.png',blob:await new Promise(resolve=>canvas.toBlob(resolve))};
   await saveCollection(collection,revision);
  });
  await page.reload();
  await ready();
  const read=()=>page.evaluate(async()=>{
   const {loadCollection}=await import('./js/store.js');
   const {exportZip,importZip}=await import('./js/backup-zip.js');
   const {submissionImages}=await import('./js/submission-images.js');
   const {OUTPUT_FILES}=await import('./js/export-spec.js');
   const ids=['beige_01'];
   const {collection,revision}=await loadCollection(ids);
   const project=collection.projects[0],slot='menu-talk-off';
   const specs=OUTPUT_FILES.filter(file=>file.slot===slot);
   const result=await submissionImages(project.images[slot].blob,specs,project.exportSettings,{iconMode:project.iconMode});
   const bounds=[];
   for(const {blob} of result){
    const image=await createImageBitmap(blob);
    const canvas=document.createElement('canvas');canvas.width=image.width;canvas.height=image.height;
    const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0);
    const data=ctx.getImageData(0,0,canvas.width,canvas.height).data;
    let left=Infinity,top=Infinity,right=0,bottom=0;
    for(let y=0;y<canvas.height;y++)for(let x=0;x<canvas.width;x++){
     if(data[(y*canvas.width+x)*4+3]){
      left=Math.min(left,x);top=Math.min(top,y);right=Math.max(right,x);bottom=Math.max(bottom,y);
     }
    }
    bounds.push([left,top,right,bottom]);
    image.close();
   }
   const {collection:restored}=await importZip(await exportZip(collection,ids),ids);
   const copy=restored.projects[0];
   const hash=async blob=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer())));
   return {revision,mode:project.iconMode,settings:project.exportSettings.iconSettings,copyMode:copy.iconMode,
    copySettings:copy.exportSettings.iconSettings,bounds,hashes:await Promise.all(result.map(file=>hash(file.blob))),
    original:await hash(project.images[slot].blob)};
  });
  await $('workflow-check').click();
  await $('tab-menu').click();
  assert.equal(await $('menu-autoplace-guide').isVisible(),false);
  const glyph=page.locator('#menu-preview-items .preview-glyph').first();
  for(const [os,ratio] of [['ios',108/128],['android',108/128],['ios26',52/80]]){
   await $('preview-platform').selectOption(os);
   const circle=await glyph.locator('.preview-placeholder').boundingBox();
   const width=(await glyph.boundingBox()).width;
   assert.ok(Math.abs(circle.width-width*ratio)<.5);
   assert.ok(Math.abs(circle.width-circle.height)<.5);
  }
  const legacy=await read();
  assert.equal(legacy.mode,undefined);
  assert.equal(legacy.copyMode,undefined);
  await $('workflow-create').click();
  await page.locator('.menu-assets > summary').click();
  await page.locator('[data-slot="menu-talk-off"] .part-open').click();
  assert.equal(await $('icon-editor').isVisible(),false);
  assert.equal(await $('icon-mode-notice').isVisible(),true);
  const openCompare=async()=>{
   await $('icon-switch').click();
   await page.waitForFunction(()=>!document.querySelector('#icon-comparison-apply').disabled);
   assert.equal(await $('icon-comparison-rows').locator('img').count(),4);
  };
  await openCompare();
  await $('icon-comparison-cancel').click();
  assert.deepEqual(await read(),legacy);
  const waitMode=text=>page.waitForFunction(text=>document.querySelector('#icon-switch').textContent===text,text);
  const switchMode=async text=>{
   await openCompare();
   await $('icon-comparison-apply').click();
   await $('icon-comparison').waitFor({state:'hidden'});
   await waitMode(text);
  };
  await switchMode('従来方式に戻す');
  assert.equal(await $('icon-mode-notice').isVisible(),false);
  assert.equal(await $('icon-editor').isVisible(),true);
  const box=await read();
  assert.equal(box.copyMode,'box');
  assert.deepEqual(box.bounds,[[10,21,117,128],[18,6,61,49]]);
  assert.notDeepEqual(box.hashes,legacy.hashes);
  const act=async action=>{
   await page.locator('[data-icon-action="'+action+'"]').click();
   await page.waitForFunction(()=>document.querySelector('#icon-status').textContent==='保存しました。');
  };
  for(let i=0;i<6;i++)await act('scale:5');
  await act('dx:2');
  const adjusted=await read();
  assert.deepEqual(adjusted.settings,{'menu-talk-off':{scale:130,dx:2,dy:0}});
  assert.deepEqual(adjusted.bounds,[[0,5,127,144],[13,0,69,55]]);
  await $('icon-platform').selectOption('android');
  assert.ok(Math.abs((await $('icon-frame').boundingBox()).width-128*.89)<.5);
  await $('icon-platform').selectOption('ios26');
  assert.match(await $('icon-values').textContent(),/130%.*横 1px/);
  await act('dy:2');
  const independent=await read();
  assert.deepEqual(independent.settings,independent.copySettings);
  assert.deepEqual(independent.settings['menu-talk-off'],{scale:130,dx:2,dy:0,gScale:130,gdx:1,gdy:2});
  assert.equal(await $('icon-independent').isVisible(),true);
  await act('match');
  assert.deepEqual((await read()).settings,adjusted.settings);
  await switchMode('新方式の見え方を確認する');
  const reverted=await read();
  assert.deepEqual(reverted.hashes,legacy.hashes);
  assert.deepEqual(reverted.settings,adjusted.settings);
  await switchMode('従来方式に戻す');
  assert.deepEqual((await read()).hashes,adjusted.hashes);
  await act('reset');
  const reset=await read();
  assert.deepEqual(reset.hashes,box.hashes);
  assert.deepEqual(reset.original,legacy.original);
  assert.equal(reset.settings,undefined);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),320);
 }finally{await browser.close();}
});

test('メニュー全体への移動と提出PNGの自動選択を制作画面から使える',async()=>{
 const browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']}:{});
 try{
  const page=await browser.newPage({viewport:{width:320,height:700}});
  const $=id=>page.locator('#'+id);
  const base=process.env.TEST_URL??'http://127.0.0.1:8930/';
  const ready=()=>page.waitForFunction(()=>document.querySelector('#save-status').textContent==='自動保存が有効です');
  await page.goto(base);
  await ready();
  await page.evaluate(async()=>{
   const {loadCollection,saveCollection}=await import('./js/store.js');
   const {collection,revision}=await loadCollection(['beige_01']);
   const project=collection.projects[0];
   const canvas=document.createElement('canvas');
   canvas.width=80;canvas.height=80;
   const ctx=canvas.getContext('2d');
   ctx.fillStyle='#963400';ctx.fillRect(0,0,80,80);
   const blob=await new Promise(resolve=>canvas.toBlob(resolve));
   for(const state of ['on','off'])project.images['menu-call-'+state]={name:state+'.png',blob};
   await saveCollection(collection,revision);
  });
  await page.reload();
  await ready();
  const revision=()=>page.evaluate(async()=>{
   const {loadCollection}=await import('./js/store.js');
   return (await loadCollection(['beige_01'])).revision;
  });
  const before=await revision();
  await $('workflow-create').click();
  await page.locator('.menu-assets > summary').click();
  await page.locator('[data-slot="menu-call-off"] .part-open').click();
  const output=$('part-submission').locator('select');
  await $('icon-platform').selectOption('ios26');
  assert.equal(await output.inputValue(),'i_07_g.png');
  await $('icon-slot').selectOption('menu-call-on');
  assert.equal(await output.inputValue(),'i_08_g.png');
  await output.selectOption('i_07.png');
  assert.equal(await output.inputValue(),'i_07.png');
  await $('icon-open-menu-preview').click();
  assert.equal(await $('workflow-check').getAttribute('aria-selected'),'true');
  assert.equal(await $('tab-menu').getAttribute('aria-selected'),'true');
  assert.equal(await $('preview-menu-example').inputValue(),'calls');
  assert.equal(await $('preview-platform').inputValue(),'ios26');
  assert.equal(await $('preview-source-slot').inputValue(),'menu-call-on');
  assert.equal(await $('menu-autoplace-guide').isVisible(),true);
  const menu=$('menu-preview-items');
  const call=menu.getByRole('button',{name:/通話/});
  const talk=menu.getByRole('button',{name:/トーク/});
  assert.equal(await call.getAttribute('aria-pressed'),'true');
  const states=$('menu-preview-states').locator('span');
  assert.deepEqual(await states.allTextContents(),['OFF','OFF','OFF','ON','OFF']);
  const badge=call.locator('.preview-menu-badge');
  assert.equal(await badge.textContent(),'3');
  assert.equal(await badge.isVisible(),true);
  await $('preview-menu-badges').uncheck();
  assert.equal(await badge.isVisible(),false);
  await $('preview-menu-badges').check();
  await talk.click();
  assert.deepEqual(await states.allTextContents(),['OFF','ON','OFF','OFF','OFF']);
  assert.equal(await menu.locator('[aria-pressed=true]').count(),1);
  await talk.click();
  assert.equal(await menu.locator('[aria-pressed=true]').count(),0);
  assert.deepEqual(await states.allTextContents(),Array(5).fill('OFF'));
  await $('preview-source-jump').click();
  assert.equal(await $('workflow-create').getAttribute('aria-selected'),'true');
  assert.equal(await $('icon-slot').inputValue(),'menu-call-on');
  await $('icon-open-menu-preview').click();
  await $('preview-source-jump').click();
  assert.equal(await $('workflow-create').getAttribute('aria-selected'),'true');
  assert.equal(await revision(),before);
 }finally{await browser.close();}
});

test('自動配置の候補を比較し、やめると無変更で確定後は微調整できる',async()=>{
 const browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']}:{});
 try{
  const page=await browser.newPage({viewport:{width:320,height:700}});
  const $=id=>page.locator('#'+id);
  const ready=()=>page.waitForFunction(()=>document.querySelector('#save-status').textContent==='自動保存が有効です');
  await page.goto(process.env.TEST_URL??'http://127.0.0.1:8930/');
  await ready();
  await page.evaluate(async()=>{
   const {loadCollection,saveCollection}=await import('./js/store.js');
   const {collection,revision}=await loadCollection(['beige_01']);
   const project=collection.projects[0];
   const canvas=document.createElement('canvas');canvas.width=canvas.height=256;
   const ctx=canvas.getContext('2d');
   ctx.fillStyle='#1766b3';ctx.fillRect(93,40,70,178);
   project.images['menu-call-off']={name:'off.png',blob:await new Promise(resolve=>canvas.toBlob(resolve))};
   ctx.fillRect(160,52,55,50);
   project.images['menu-call-on']={name:'on.png',blob:await new Promise(resolve=>canvas.toBlob(resolve))};
   await saveCollection(collection,revision);
  });
  await page.reload();
  await ready();
  const read=()=>page.evaluate(async()=>{
   const {loadCollection}=await import('./js/store.js');
   const {revision,collection}=await loadCollection(['beige_01']);
   return [revision,collection.projects[0].exportSettings.iconSettings];
  });
  const before=await read();
  await $('workflow-create').click();
  await page.locator('.menu-assets > summary').click();
  await page.locator('[data-slot="menu-call-on"] .part-open').click();
  const dialog=$('icon-autoplace-dialog');
  const open=async()=>{
   await $('icon-autoplace-shortcut').click();
   await page.waitForFunction(()=>!document.getElementById('icon-autoplace-apply').disabled);
   assert.equal(await dialog.locator('img').count(),8);
   assert.ok(await dialog.locator('text=下部が切れます').count());
  };
  await open();
  assert.deepEqual(await read(),before);
  await $('icon-autoplace-cancel').click();
  assert.deepEqual(await read(),before);
  await open();
  await dialog.locator('input[name="placement-i_08_g.png"][value="a"]').check();
  await $('icon-autoplace-apply').click();
  await dialog.waitFor({state:'hidden'});
  const after=await read();
  assert.equal(after[0],before[0]+1);
  for(const slot of ['menu-call-off','menu-call-on'])assert.ok(after[1][slot].gScale>0);
  await page.locator('[data-icon-action="dx:2"]').click();
  await page.waitForFunction(()=>document.getElementById('icon-status').textContent==='保存しました。');
  const moved=await read();
  assert.equal(moved[1]['menu-call-on'].dx,after[1]['menu-call-on'].dx+2);
  assert.deepEqual(moved[1]['menu-call-off'],after[1]['menu-call-off']);
 }finally{await browser.close();}
});
