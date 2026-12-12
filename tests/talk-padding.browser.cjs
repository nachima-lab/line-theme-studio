const {test}=require('node:test');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');

test('トーク背景の余白と表示範囲を確認し、原画を保持して確定・復元する',async()=>{
 const browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']}:{});
 try{
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  const ready=()=>page.waitForFunction(()=>document.querySelector('#save-status').textContent==='自動保存が有効です');
  await page.goto(process.env.TEST_URL??'http://127.0.0.1:8930/');
  await ready();
  await page.evaluate(async()=>{
   const {loadCollection,saveCollection}=await import('./js/store.js');
   const {collection,revision}=await loadCollection(['beige_01']);
   const project=collection.projects[0];
   const canvas=document.createElement('canvas');
   canvas.width=1024;canvas.height=1536;
   const ctx=canvas.getContext('2d');
   ctx.fillStyle='#a8bbc1';ctx.fillRect(0,0,1024,1536);
   ctx.fillStyle='#993311';ctx.fillRect(220,1150,80,100);
   project.images.talkBackground={name:'left.png',blob:await new Promise(resolve=>canvas.toBlob(resolve))};
   project.exportSettings={'i_11.png':40,talkFrames:{'i_22.png':{zoom:100,x:.5,y:.5}}};
   await saveCollection(collection,revision);
  });
  const inspect=()=>page.evaluate(async()=>{
   const {loadCollection}=await import('./js/store.js');
   const {exportZip,importZip}=await import('./js/backup-zip.js');
   const {outputImage}=await import('./js/talk-padding.js');
   const {CROP_FILES}=await import('./js/export-spec.js');
   const {submissionImages}=await import('./js/submission-images.js');
   const {collection,revision}=await loadCollection(['beige_01']);
   const project=collection.projects[0];
   const hash=async blob=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer())));
   const files=await submissionImages(outputImage(project,'talkBackground').blob,CROP_FILES.filter(file=>file.slot==='talkBackground'),project.exportSettings);
   const {collection:restored}=await importZip(await exportZip(collection,['beige_01']),['beige_01']);
   const other=restored.projects[0];
   const padding=project.talkPadding;
   if(padding){
    if(JSON.stringify({...other.talkPadding,image:null})!==JSON.stringify({...padding,image:null}))throw new Error('余白の設定が一致しません');
    if(String(await hash(other.talkPadding.image.blob))!==String(await hash(padding.image.blob)))throw new Error('余白付き画像が一致しません');
   }
   return {settings:project.exportSettings,original:await hash(project.images.talkBackground.blob),revision,
    pngs:await Promise.all(files.map(file=>hash(file.blob))),padding:padding&&{...padding,image:null}};
  });
  await page.reload();
  await ready();
  await page.locator('#workflow-create').click();
  await page.locator('[data-slot="talkBackground"] .part-open').click();
  const guide=page.locator('#part-talk-guide');
  assert.equal(await guide.isVisible(),true);
  const guideSize=await guide.evaluate(async el=>{
   const bitmap=await createImageBitmap(await (await fetch(el.href)).blob());
   return [bitmap.width,bitmap.height];
  });
  assert.deepEqual(guideSize,[1024,1536]);
  const before=await inspect();
  const open=async()=>{
   await page.locator('#part-talk-padding-open').tap();
   await page.waitForFunction(()=>document.querySelector('#talk-padding-source').dataset.common);
  };
  const add=async()=>{
   const right=page.getByRole('button',{name:'右の余白を5%増やす'});
   for(let i=0;i<2;i++)await right.tap();
   for(let i=0;i<8;i++)await page.getByRole('button',{name:'左の余白を5%増やす'}).tap();
   assert.equal(await page.getByRole('button',{name:'左の余白を5%増やす'}).isDisabled(),true);
  };
  await open();
  const initialArea=await page.locator('#talk-padding-source').evaluate(el=>JSON.parse(el.dataset.common));
  assert.ok(initialArea.x>220);
  await add();
  const area=await page.locator('#talk-padding-source').evaluate(el=>JSON.parse(el.dataset.common));
  assert.ok(area.x<=220+410&&area.x+area.width>=300+410&&area.y<=1150&&area.y+area.height>=1250);
  assert.equal(await page.locator('#talk-padding').evaluate(el=>el.scrollWidth<=el.clientWidth),true);
  const previews=new Set();
  for(const os of ['ios','ios26','android']){
   await page.locator('#talk-padding-os').selectOption(os);
   previews.add(await page.locator('#talk-padding-view').evaluate(el=>el.toDataURL()));
  }
  assert.equal(previews.size,3);
  await page.locator('#talk-padding-fill').selectOption('color');
  assert.equal(await page.locator('#talk-padding-color').inputValue(),'#a8bbc1');
  await page.locator('#talk-padding-cancel').tap();
  assert.deepEqual(await inspect(),before);

  await open();
  await add();
  page.once('dialog',dialog=>dialog.dismiss());
  await page.locator('#talk-padding-save').tap();
  assert.deepEqual(await inspect(),before);
  page.once('dialog',dialog=>dialog.accept());
  await page.locator('#talk-padding-save').tap();
  await page.locator('#talk-padding').waitFor({state:'hidden'});
  const after=await inspect();
  assert.deepEqual(after.original,before.original);
  assert.notDeepEqual(after.pngs,before.pngs);
  assert.deepEqual(after.settings,{'i_11.png':40});
  assert.equal(after.padding.left,410);
  assert.equal(after.padding.right,102);
  await page.locator('#part-talk-framing-open').click();
  await page.waitForFunction(()=>document.getElementById('talk-framing-quality').textContent.includes('リサイズ'));
  const outlinePixels=await page.locator('#talk-framing-source').evaluate(el=>{
   const pixels=el.getContext('2d').getImageData(0,0,el.width,el.height).data;
   const colors=new Set();
   for(let i=0;i<pixels.length;i+=4)colors.add(pixels[i]+','+pixels[i+1]+','+pixels[i+2]);
   return ['22,160,56','255,219,55','255,255,255'].map(color=>colors.has(color));
  });
  assert.deepEqual(outlinePixels,[true,true,true]);
  await page.locator('#talk-framing-cancel').click();
  await open();
  for(const [side,count] of [['左',8],['右',2]]){
   for(let i=0;i<count;i++)await page.getByRole('button',{name:side+'の余白を5%減らす'}).tap();
  }
  await page.locator('#talk-padding-save').tap();
  await page.locator('#talk-padding').waitFor({state:'hidden'});
  const reset=await inspect();
  const resetBaseline=await page.evaluate(async()=>{
   const {loadCollection}=await import("./js/store.js");
   const {CROP_FILES}=await import("./js/export-spec.js");
   const {submissionImages}=await import("./js/submission-images.js");
   const {collection}=await loadCollection(["beige_01"]);
   const project=collection.projects[0];
   const files=await submissionImages(project.images.talkBackground.blob,CROP_FILES.filter(file=>file.slot==="talkBackground"),{});
   return Promise.all(files.map(async file=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",await file.blob.arrayBuffer())))));
  });
  assert.equal(reset.padding,undefined);
  assert.deepEqual(reset.pngs,resetBaseline);
  assert.deepEqual(reset.original,before.original);
 }finally{await browser.close();}
});

test('新規作品は切り出し設定なしで余白を変更・取消・確定できる',async()=>{
 const browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']}:{});
 try{
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto(process.env.TEST_URL??'http://127.0.0.1:8930/');
  await page.waitForFunction(()=>document.querySelector('#save-status').textContent==='自動保存が有効です');
  page.once('dialog',dialog=>dialog.accept('余白の新規作品'));
  await page.locator('#new-project').click();
  const saved=()=>page.waitForFunction(()=>document.querySelector('#save-status').textContent==='自動保存済み');
  await saved();
  await page.locator('#workflow-create').click();
  await page.locator('[data-slot="talkBackground"] .part-open').click();
  const png=await page.evaluate(()=>{
   const canvas=document.createElement('canvas');
   canvas.width=100;canvas.height=160;
   return canvas.toDataURL('image/png').split(',')[1];
  });
  await page.locator('#background-input').setInputFiles({
   name:'new-talk.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')
  });
  await page.waitForFunction(()=>document.querySelector('#background-status').textContent.includes('new-talk.png'));
  await saved();
  const inspect=()=>page.evaluate(async()=>{
   const {loadCollection}=await import('./js/store.js');
   const {collection,revision}=await loadCollection(['beige_01']);
   const project=collection.projects.find(item=>item.id===collection.activeId);
   return {name:project.name,revision,padding:project.talkPadding?.left,originalName:project.images.talkBackground?.name};
  });
  const before=await inspect();
  assert.equal(before.name,'余白の新規作品');
  assert.equal(before.padding,undefined);
  const dialog=page.locator('#talk-padding');
  const open=async()=>{
   await page.locator('#part-talk-padding-open').tap();
   await page.waitForFunction(()=>!document.querySelector('#talk-padding-fields').disabled&&
    document.querySelector('#talk-padding-area').textContent.includes('目安'));
  };
  const plus=page.getByRole('button',{name:'左の余白を5%増やす'});
  const amount=dialog.locator('[data-padding-side=left] output');
  await open();
  await plus.tap();
  assert.equal(await amount.textContent(),'5%');
  await page.getByRole('button',{name:'左の余白を5%減らす'}).tap();
  assert.equal(await amount.textContent(),'0%');
  await plus.tap();
  await page.locator('#talk-padding-cancel').tap();
  assert.deepEqual(await inspect(),before);
  await open();
  assert.equal(await amount.textContent(),'0%');
  await plus.tap();
  await page.locator('#talk-padding-save').tap();
  await dialog.waitFor({state:'hidden'});
  const after=await inspect();
  assert.deepEqual(after,{...before,padding:5,revision:before.revision+1});
  assert.deepEqual(errors,[]);
 }finally{await browser.close();}
});
