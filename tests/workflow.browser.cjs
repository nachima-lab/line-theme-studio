const {test}=require('node:test');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');

test('制作工程・作品切替・プレビュー・狭い画面',async()=>{
 const browser=await chromium.launch(process.env.CHROMIUM_PATH?{
  executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']
 }:{});
 try{
  const page=await browser.newPage({viewport:{width:320,height:680}});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto(process.env.TEST_URL??'http://127.0.0.1:8930/');
  const open=page.getByRole('button',{name:'Open the page'});
  if(await open.count())await open.click();
  await page.waitForFunction(()=>document.querySelector('#save-status').textContent==='自動保存が有効です');
  const tab=id=>page.locator('#workflow-'+id);
  const select=id=>tab(id).click();
  const visible=selector=>page.locator(selector).waitFor({state:'visible'});
  for(const [id,selector] of [['prepare','#new-project'],['create','#asset-slots'],['check','#panel-talk'],['apply','#sales-section']]){
   await select(id);
   await visible(selector);
   assert.equal(await page.locator('.workflow-panel:visible').count(),1);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),320);
  }
  await select('check');
  for(const preview of ['passcode','menu','talk']){
   await page.locator('#tab-'+preview).click();
   await visible('#panel-'+preview);
  }
  await page.locator('#tab-menu').click();
  await visible('#preview-home-content');
  assert.equal(await page.locator('#menu-preview-items button').count(),5);
  assert.match(await page.locator('#menu-preview-items button').first().getAttribute('aria-label'),/未登録・仮画像/);
  assert.match(await page.locator('#menu-background-state').textContent(),/メニュー背景なし/);
  const firstMenu=page.locator('#menu-preview-items button').first();
  await page.locator('#preview-platform').selectOption('ios');
  const placeholder=await firstMenu.locator('.preview-placeholder').boundingBox();
  assert.ok(Math.abs(placeholder.width-(await firstMenu.boundingBox()).width*108/128)<.5);
  assert.ok(Math.abs(placeholder.height-placeholder.width*130/108)<.5);
  assert.equal(await firstMenu.locator('.preview-placeholder').evaluate(el=>getComputedStyle(el).borderStyle),'dashed');
  const previewColors=()=>page.evaluate(()=>['.menu-preview-scroll','#passcode-keypad'].map(selector=>
   getComputedStyle(document.querySelector(selector)).backgroundColor));
  let beige;
  for(const skin of ['beige_01','blue_02']){
   await page.locator('#palette-toggle').click();
   await page.locator('[data-skin-id="'+skin+'"]').click();
   if(skin==='beige_01')beige=await previewColors();
   else{
    const blue=await previewColors();
    assert.equal(blue[0],beige[0]);
    assert.equal(blue[0],'rgb(255, 255, 255)');
    assert.notEqual(blue[1],beige[1]);
   }
  }
  await select('apply');
  const field=page.locator('#sales-title');
  await field.scrollIntoViewIfNeeded();
  await field.fill('試験販売');
  await page.waitForFunction(()=>document.querySelector('#save-status').textContent==='自動保存済み');
  assert.ok(await field.evaluate(el=>el.getBoundingClientRect().top>=document.querySelector('.workflow-bar').getBoundingClientRect().bottom));
  await select('prepare');
  const list=page.locator('#project-list');
  const first=await list.inputValue();
  page.once('dialog',dialog=>dialog.accept('別作品'));
  await page.locator('#new-project').click();
  await page.waitForFunction(()=>document.querySelector('#project-list').selectedOptions[0]?.text==='別作品');
  assert.notEqual(await list.inputValue(),first);
  await select('apply');
  assert.equal(await field.inputValue(),'');
  await list.selectOption(first);
  await page.waitForFunction(()=>document.querySelector('#sales-title').value==='試験販売');
  assert.equal(await field.inputValue(),'試験販売');
  assert.equal(await tab('apply').getAttribute('aria-selected'),'true');
  assert.match(await page.locator('#progress-images').textContent(),/0\/25/);
  assert.match(await page.locator('#workflow-next').textContent(),/企画を相談するか/);
  const png=await page.evaluate(()=>document.createElement('canvas').toDataURL().split(',')[1]);
  const file={name:'test.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')};
  await select('prepare');
  await page.locator('#production-character-input').setInputFiles(file);
  await page.waitForFunction(()=>document.querySelector('#progress-sheet').textContent.includes('登録済み'));
  assert.match(await page.locator('#workflow-next').textContent(),/企画を相談するか/);
  await select('create');
  await page.locator('[data-slot="mainImage"] input').setInputFiles(file);
  await page.waitForFunction(()=>document.querySelector('#progress-images').textContent.includes('1/25'));
  await list.selectOption({label:'別作品'});
  await page.waitForFunction(()=>document.querySelector('#progress-images').textContent.includes('0/25'));
  assert.match(await page.locator('#workflow-next').textContent(),/企画を相談するか/);
  assert.equal(await tab('create').getAttribute('aria-selected'),'true');
  assert.equal(await page.locator('[data-slot]').count(),25);
  await page.locator('.menu-assets > summary').click();
  assert.equal(await page.locator('.menu-pair').count(),9);
  for(const pair of await page.locator('.menu-pair').all()){
   assert.deepEqual(await pair.locator('h4').allTextContents(),['OFF','ON']);
  }
  assert.equal(await page.locator('.skin-tile:visible').count(),0);
  await select('check');
  assert.equal(await page.locator('.skin-tile:visible').count(),0);
  assert.equal(await page.locator('#palette-toggle').getAttribute('aria-expanded'),'false');
  await page.locator('#palette-toggle').click();
  assert.equal(await page.locator('#palette-toggle').getAttribute('aria-expanded'),'true');
  assert.equal(await page.locator('.skin-tile:visible').count(),50);
  await page.locator('#skin-filter').selectOption('Green');
  assert.equal(await page.locator('#skin-groups > section:visible').count(),1);
  assert.match(await page.locator('#skin-groups > section:visible h3').textContent(),/Green/);
  await page.locator('#skin-filter').selectOption('');
  assert.equal(await page.locator('.skin-tile:visible').count(),50);
  const oldColor=await page.locator('#talk-header').evaluate(el=>el.style.backgroundColor);
  await page.locator('[data-skin-id="green_03"]').click();
  await page.waitForFunction(()=>document.querySelector('#selected-name').textContent==='Green 03');
  assert.notEqual(await page.locator('#talk-header').evaluate(el=>el.style.backgroundColor),oldColor);
  assert.equal(await page.locator('.skin-tile:visible').count(),0);
  await page.locator('#tab-passcode').click();
  assert.equal(await page.locator('#passcode-upper').evaluate(el=>el.style.backgroundColor),'rgb(250, 252, 242)');
  await page.waitForFunction(()=>document.querySelector('#save-status').textContent==='自動保存済み');
  await page.reload();
  await page.waitForFunction(()=>document.querySelector('#save-status').textContent==='自動保存が有効です');
  await select('check');
  assert.equal(await page.locator('#selected-name').textContent(),'Green 03');
  assert.equal(await page.locator('.skin-tile:visible').count(),0);
  await select('create');
  assert.equal(await page.locator('#workflow-progress').isVisible(),false);
  assert.match(await page.locator('#production-image-count').textContent(),/0\/25点/);
  assert.equal(await page.locator('#choose-background').isVisible(),false);
  assert.equal(await page.locator('#production-tools details').evaluate(el=>el.open),false);
  await page.locator('[data-slot="talkBackground"] .part-open').click();
  const fileChooser=page.waitForEvent('filechooser');
  await page.locator('#choose-background').click();
  const portrait=await page.evaluate(()=>{
   const canvas=document.createElement('canvas');
   canvas.width=32;canvas.height=64;
   const context=canvas.getContext('2d');
   context.fillStyle='#efd0ab';context.fillRect(0,0,32,64);
   return canvas.toDataURL().split(',')[1];
  });
  await (await fileChooser).setFiles({...file,buffer:Buffer.from(portrait,'base64')});
  await page.waitForFunction(()=>{
   const image=document.querySelector('#part-submission img');
   return !image.hidden&&image.complete&&image.naturalWidth===1482;
  });
  await page.waitForFunction(()=>document.querySelector('#progress-images').textContent.includes('1/25'));
  await page.waitForFunction(()=>document.querySelector('#background-thumbnail').style.backgroundImage.startsWith('url'));
  await page.locator('#part-back').click();
  const fixture=process.env.FULL_BACKUP;
  if(fixture){
   await select('prepare');
   page.once('dialog',dialog=>dialog.accept());
   await page.locator('#import-backup').setInputFiles(fixture);
   await page.waitForFunction(()=>document.querySelector('#save-status').textContent.includes('バックアップを復元しました'));
   assert.match(await page.locator('#progress-images').textContent(),/25\/25/);
   await select('check');
   const views=new Map();
   const previewTab=name=>page.locator('#tab-'+name).click();
   const platform=name=>page.locator('#preview-platform').selectOption(name);
   const capture=async (name,selector,background=false)=>{
    const handle=await page.waitForFunction(({selector,background})=>{
     const node=document.querySelector(selector);
     if(!node)return false;
     return background?node.style.backgroundImage.match(/url\("(.+)"\)/)?.[1]:node.getAttribute('src');
    },{selector,background});
    const url=await handle.jsonValue();
    const hash=await page.evaluate(async url=>{
     const bytes=await (await fetch(url)).arrayBuffer();
     return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)));
    },url);
    views.set(name,hash);
    return hash;
   };
   await select('create');
   const openPart=id=>page.locator('[data-slot="'+id+'"] .part-open').click();
   const partOutput=page.locator('#part-submission select');
   const submitted='#part-submission img';
   await openPart('mainImage');
   assert.deepEqual(await partOutput.locator('option').evaluateAll(options=>options.map(option=>option.value)),
    ['ios_thumbnail.png','android_thumbnail.png','store_thumbnail.png']);
   await capture('ios_thumbnail.png',submitted);
   await partOutput.selectOption('android_thumbnail.png');
   await capture('android_thumbnail.png',submitted);
   await partOutput.selectOption('store_thumbnail.png');
   await capture('store_thumbnail.png',submitted);
   await page.locator('#part-back').click();
   await openPart('talkBackground');
   await capture('i_22.png',submitted);
   assert.match(await page.locator('#part-submission [role=status]').textContent(),/原画の高さの約51%.*両OSに見える目安/);
   await partOutput.selectOption('a_22.png');
   await capture('a_22.png',submitted);
   await page.locator('#part-back').click();
   await select('check');
   await previewTab('talk');
   const productionIOS=views.get('i_22.png');
   assert.deepEqual(await capture('i_22.png','#talk-area',true),productionIOS);
   assert.equal(await page.locator('#talk-area').evaluate(el=>getComputedStyle(el).backgroundPosition),'50% 100%');
   await platform('android');
   const productionAndroid=views.get('a_22.png');
   assert.deepEqual(await capture('a_22.png','#talk-area',true),productionAndroid);
   await previewTab('passcode');
   await capture('a_12.png','#passcode-positions button:first-child img');
   await page.locator('#passcode-positions button:first-child').click();
   await capture('a_13.png','#passcode-positions button:first-child img');
   await page.locator('#passcode-keys').getByRole('button',{name:'消去'}).click();
   await previewTab('profile');
   await capture('a_20.png','#profile-comparison-images figure:first-child img');
   await capture('a_21.png','#profile-comparison-images figure:last-child img');
   const profile=page.locator('#profile-comparison-images figure:first-child button');
   await profile.click();
   assert.equal(await profile.getAttribute('aria-pressed'),'true');
   await profile.click();
   assert.equal(await profile.getAttribute('aria-pressed'),'false');
   assert.equal(await page.locator('#talk-area .preview-sample-avatar').first().textContent(),'は');
   await previewTab('menu');
   const editSection=page.getByRole('region',{name:'直したい画像'});
   await editSection.waitFor({state:'visible'});
   assert.equal(await editSection.getByRole('heading').textContent(),'直したい画像');
   assert.ok(await editSection.evaluate(section=>{
    const menu=document.getElementById('panel-menu').getBoundingClientRect();
    return section.getBoundingClientRect().top-menu.bottom>=20&&getComputedStyle(section).borderTopStyle==='solid';
   }));
   const fifth=page.locator('#menu-preview-items button:nth-child(5)');
   for(const [os,label,off,on] of [
    ['ios','ウォレット','i_27.png','i_28.png'],
    ['ios26','アプリ','i_37_g.png','i_38_g.png'],
    ['android','アプリ','i_37.png','i_38.png']
   ]){
    await platform(os);
    assert.deepEqual(await page.locator('#menu-preview-items button').evaluateAll(buttons=>
     buttons.map(button=>button.querySelector('.preview-menu-badge')?.textContent??null)),
     [null,null,'2','3','4']);
    assert.equal(await fifth.locator('.menu-label').textContent(),label);
    await capture(off,'#menu-preview-items button:nth-child(5) img');
    const imageBox=await fifth.locator('img').boundingBox();
    const cell=await fifth.boundingBox();
    const badge=fifth.locator('.preview-menu-badge');
    const badgeBox=await badge.boundingBox();
    const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<.5,`${actual} ≠ ${expected}`);
    near(imageBox.width,cell.width*({ios:1,android:.89,ios26:.59}[os]));
    near(imageBox.height,imageBox.width*(os==='ios26'?56/80:150/128));
    near(badgeBox.width,imageBox.width*(os==='ios26'?.4:.258));
    near(imageBox.x+imageBox.width-badgeBox.x-badgeBox.width,imageBox.width*(os==='ios26'?0:.164));
    near(badgeBox.y-imageBox.y,imageBox.height*(os==='ios26'?0:.327));
    await page.locator('#preview-menu-badges').uncheck();
    assert.equal(await badge.isVisible(),false);
    await page.locator('#preview-menu-badges').check();
    assert.equal(await badge.isVisible(),true);
    await fifth.click();
    await capture(on,'#menu-preview-items button:nth-child(5) img');
    const selectedBox=await fifth.locator('img').boundingBox();
    near(selectedBox.width,imageBox.width);
    near(selectedBox.height,imageBox.height);
    assert.equal(await fifth.getAttribute('aria-pressed'),'true');
    await fifth.click();
   }
   const example=page.locator('#preview-menu-example');
   const labels=()=>page.locator('#menu-preview-items .menu-label').allTextContents();
   await example.selectOption('voom');
   for(const [os,suffix] of [['android','.png'],['ios','.png'],['ios26','_g.png']]){
    await platform(os);
    assert.deepEqual(await labels(),['ホーム','トーク','VOOM','TODAY','ウォレット']);
    await capture('i_33'+suffix,'#menu-preview-items button:nth-child(3) img');
    await page.locator('#menu-preview-items button:nth-child(3)').click();
    await capture('i_34'+suffix,'#menu-preview-items button:nth-child(3) img');
    await page.locator('#menu-preview-items button:nth-child(3)').click();
   }
   await platform('ios');
   await example.selectOption('shopping');
   assert.deepEqual(await labels(),['ホーム','トーク','ショッピング','ニュース','アプリ']);
   await capture('i_37.png','#menu-preview-items button:nth-child(5) img');
   await example.selectOption('calls');
   assert.deepEqual(await labels(),['ホーム','トーク','ショッピング','通話','ウォレット']);
   await capture('i_07.png','#menu-preview-items button:nth-child(4) img');
   await page.locator('#menu-preview-items button:nth-child(4)').click();
   await capture('i_08.png','#menu-preview-items button:nth-child(4) img');
   await example.selectOption('default');
   assert.equal(await fifth.locator('.menu-label').textContent(),'ウォレット');
   await platform('ios26');
   const menu='.menu-preview-scroll';
   assert.equal(await page.locator(menu).evaluate(el=>el.style.backgroundImage),'none');
   assert.equal(await page.locator(menu).evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(255, 255, 255)');
   await capture('i_03_g.png','#menu-preview-items button:nth-child(2) img');
   await page.locator('#menu-preview-items button:nth-child(2)').click();
   await capture('i_04_g.png','#menu-preview-items button:nth-child(2) img');
   await platform('ios');
   const oldBackground=await capture('i_11.png',menu,true);
   const style=await page.locator(menu).evaluate(el=>{
    const css=getComputedStyle(el);
    return [css.backgroundPositionX,css.backgroundSize,el.clientWidth,el.scrollWidth];
   });
   assert.deepEqual(style.slice(0,2),['0%','auto 100%']);
   assert.equal(style[2],style[3]);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),320);
   await select('apply');
   await page.locator('#export-adjustments > summary').click();
   await page.locator('#export-menu-framing').click();
   await page.waitForFunction(()=>document.querySelector('#talk-framing-quality').textContent.includes('提出PNG'));
   const up=page.locator('#talk-framing [data-move=up]');
   await (await up.isEnabled()?up:page.locator('#talk-framing [data-move=down]')).click();
   await page.locator('#talk-framing-save').click();
   await page.getByText('設定を確定しました。',{exact:true}).waitFor();
   await page.locator('#talk-framing-cancel').click();
   await select('check');
   assert.notDeepEqual(await capture('i_11.png',menu,true),oldBackground);
   await select('create');
   const priorMenu=await capture('i_11.png',submitted);
   const replacement=await page.evaluate(()=>{
    const canvas=document.createElement('canvas');
    canvas.width=300;canvas.height=150;
    const context=canvas.getContext('2d');
    context.fillStyle='#43a771';context.fillRect(0,0,300,150);
    return canvas.toDataURL().split(',')[1];
   });
   await page.locator('[data-slot="menuBackground"] input').setInputFiles({
    name:'replacement.png',mimeType:'image/png',buffer:Buffer.from(replacement,'base64')
   });
   await page.waitForFunction(()=>document.querySelector('[data-slot="menuBackground"] .asset-filename').textContent==='replacement.png');
   const newMenu=await capture('i_11.png',submitted);
   assert.notDeepEqual(newMenu,priorMenu);
   assert.match(await page.locator('#part-submission [role=status]').textContent(),/原画の高さの約20%/);
   await select('check');
   assert.deepEqual(await capture('i_11.png',menu,true),newMenu);
   assert.equal(await page.locator(submitted).getAttribute('src'),null);
   await select('apply');
   assert.equal(await page.locator('#submission-export').evaluate(zip=>Boolean(zip.compareDocumentPosition(document.querySelector('#sales-section'))&Node.DOCUMENT_POSITION_FOLLOWING)),true);
   await page.locator('#submission-generate').click();
   const download=page.locator('#submission-download');
   await download.waitFor({state:'visible',timeout:120000});
   const href=await download.getAttribute('href');
   assert.equal(await page.locator('#submission-results tbody tr').count(),62);
   const zipHashes=async url=>page.evaluate(async ({url,names})=>{
    const {readZip}=await import('./js/zip.js');
    const files=await readZip(await (await fetch(url)).blob());
    return Promise.all(names.map(async name=>{
     const bytes=await files.get(name).arrayBuffer();
     return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)));
    }));
   },{url,names:[...views.keys()]});
   assert.deepEqual(await zipHashes(href),[...views.values()]);
   assert.match(await page.locator('#progress-zip').textContent(),/生成済み/);
   await select('check');
   await select('apply');
   assert.equal(await download.getAttribute('href'),href);
   const event=page.waitForEvent('download');
   await download.click();
   assert.match((await event).suggestedFilename(),/\.zip$/);
   await page.reload();
   await page.waitForFunction(()=>document.querySelector('#save-status').textContent==='自動保存が有効です');
   await select('apply');
   await page.locator('#submission-generate').click();
   await download.waitFor({state:'visible',timeout:120000});
   const coldZip=await download.getAttribute('href');
   assert.deepEqual(await zipHashes(coldZip),[...views.values()]);
   const fullHashes=await page.evaluate(async url=>{
    const {readZip}=await import('./js/zip.js');
    const entries=await readZip(await (await fetch(url)).blob());
    entries.delete('i_11.png');
    return Promise.all([...entries].map(async ([name,blob])=>[name,Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer())))]));
   },coldZip);
   await select('create');
   if(!await page.locator('[data-slot="menuBackground"] .asset-remove').isVisible())await openPart('menuBackground');
   await page.locator('[data-slot="menuBackground"] .asset-remove').click();
   await page.waitForFunction(()=>document.querySelector('#save-status').textContent==='自動保存済み');
   await select('check');
   await previewTab('menu');
   assert.match(await page.locator('#menu-background-state').textContent(),/メニュー背景なし/);
   assert.equal(await page.locator(menu).evaluate(el=>el.style.backgroundImage),'none');
   await select('apply');
   await page.locator('#submission-generate').click();
   await download.waitFor({state:'visible',timeout:120000});
   const withoutMenu=await page.evaluate(async url=>{
    const {readZip}=await import('./js/zip.js');
    const entries=await readZip(await (await fetch(url)).blob());
    return Promise.all([...entries].map(async ([name,blob])=>[name,Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer())))]));
   },await download.getAttribute('href'));
   assert.equal(withoutMenu.length,61);
   assert.deepEqual(withoutMenu,fullHashes);
  }
  await select('apply');
  await page.setViewportSize({width:320,height:300});
  assert.equal(await page.locator('.workflow-bar').evaluate(el=>getComputedStyle(el).position),'static');
  await field.fill('短い表示領域でも入力');
  assert.deepEqual(errors,[]);
  assert.equal(await page.locator('#image-diagnostic-link').isVisible(),false);
  await page.addInitScript(()=>{
   indexedDB.open=()=>{throw new DOMException('読み込み失敗のテスト','UnknownError');};
  });
  await page.reload();
  await visible('#load-error');
  await visible('#image-diagnostic-link');
  assert.equal(await page.locator('#image-diagnostic-link').getAttribute('href'),'./diagnostic.html');
 }finally{await browser.close();}
});
