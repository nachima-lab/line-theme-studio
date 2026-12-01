const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFile}=require('node:fs/promises');
const {chromium}=require('playwright');

test('トーク背景色の優先順位・保存・バックアップと画面切り替え',async()=>{
 const browser=await chromium.launch(process.env.CHROMIUM_PATH?
  {executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']}:{});
 try{
  const page=await browser.newPage({viewport:{width:320,height:660}});
  const by=id=>page.locator('#'+id);
  const stage=id=>by('workflow-'+id).click();
  const saved=()=>page.waitForFunction(()=>document.querySelector('#save-status').textContent==='自動保存済み');
  const bg=()=>by('talk-area').evaluate(el=>el.style.backgroundColor);
  await page.goto(process.env.TEST_URL??'http://127.0.0.1:18968/prepare/');
  await page.waitForFunction(()=>!document.querySelector('#new-project').disabled);
  await stage('check');
  const enabled=by('talk-color-enabled'),hex=by('talk-color-hex'),picker=by('talk-color-picker');
  assert.equal(await enabled.isChecked(),false);
  assert.equal(await hex.isDisabled(),true);
  await enabled.check();
  await hex.fill('#bad');
  await hex.blur();
  assert.match(await by('talk-color-error').textContent(),/色コード/);
  await hex.fill('#FF0000');
  await hex.blur();
  await saved();
  assert.equal((await picker.inputValue()).toLowerCase(),'#ff0000');
  await stage('check');
  assert.equal(await bg(),'rgb(255, 0, 0)');
  for(const skin of ['bw_05','bw_01','bw_02']){
   await by('palette-toggle').click();
   await page.locator('[data-skin-id="'+skin+'"]').click();
   assert.equal(await page.locator('#talk-area .message-row small').first().evaluate(el=>getComputedStyle(el).color),'rgb(133, 133, 133)');
  }
  for(const hex of ['#FFFFFF','#101010']){
   await by('talk-color-hex').fill(hex);
   await by('talk-color-hex').blur();
   const styles=await page.locator('#talk-area .message-row small').evaluateAll(nodes=>nodes.map(node=>{
    const rule=getComputedStyle(node);
    return {ink:rule.color,shadow:rule.textShadow,background:rule.backgroundColor};
   }));
   for(const style of styles){
    assert.equal(style.ink,'rgb(133, 133, 133)');
    assert.equal(style.shadow,'none');
    assert.equal(style.background,'rgba(0, 0, 0, 0)');
   }
  }
  await by('talk-color-hex').fill('#FF0000');
  await by('talk-color-hex').blur();

  await by('talk-view-full').click();
  assert.equal(await by('other-bubble').isVisible(),false);
  assert.match(await by('talk-full-note').textContent(),/登録されていません/);
  await by('talk-view-line').click();
  assert.equal(await by('other-bubble').isVisible(),true);
  await by('preview-platform').selectOption('android');
  assert.equal(await bg(),'rgb(255, 0, 0)');
  await stage('create');
  const png=await page.evaluate(()=>{
   const canvas=document.createElement('canvas');canvas.width=40;canvas.height=60;
   const context=canvas.getContext('2d');
   for(let y=0;y<60;y+=5)for(let x=0;x<40;x+=5){
    context.fillStyle='rgb('+(x*6)+','+(y*4)+',40)';
    context.fillRect(x,y,5,5);
   }
   return canvas.toDataURL().split(',')[1];
  });
  await by('background-input').setInputFiles({name:'background.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
  await saved();
  await stage('check');
  await page.waitForFunction(()=>document.querySelector('#talk-area').style.backgroundImage.includes('blob:'));
  assert.equal(await bg(),'');
  for(const [os,left,top,width,height,pngWidth] of [
   ['ios',421/1482,.30,640/1482,.70,1482],
   ['ios26',.25,.20,.50,.80,1482],
   ['android',.25,.20,.50,.73,1300]
  ]){
   await by('preview-platform').selectOption(os);
   await by('talk-view-full').click();
   await page.waitForFunction(width=>document.querySelector('#talk-full-image').naturalWidth===width&&!document.querySelector('#talk-full-image').hidden,pngWidth);
   const source=await by('talk-full-image').getAttribute('src');
   await by('talk-view-line').click();
   assert.ok((await by('talk-area').evaluate(el=>el.style.backgroundImage)).includes(source));
   for(const screenWidth of [280,390]){
    await page.setViewportSize({width:screenWidth,height:660});
    const shot=(await by('talk-area').screenshot()).toString('base64');
    const samples=await page.evaluate(async ({shot,source,left,top,width,height})=>{
     async function sample(url,x,y){
      const image=new Image();image.src=url;await image.decode();
      const canvas=document.createElement('canvas');canvas.width=canvas.height=1;
      const context=canvas.getContext('2d');
      context.drawImage(image,Math.floor(x*image.naturalWidth),Math.floor(y*image.naturalHeight),1,1,0,0,1,1);
      return [...context.getImageData(0,0,1,1).data];
     }
     return [await sample('data:image/png;base64,'+shot,.02,.85),await sample(source,left+width*.02,top+height*.85)];
    },{shot,source,left,top,width,height});
    assert.ok(samples[0].every((value,i)=>Math.abs(value-samples[1][i])<=5),JSON.stringify({os,screenWidth,samples}));
   }
  }
  await page.setViewportSize({width:320,height:660});
  const list=by('project-list');
  const originalId=await list.inputValue();
  await stage('prepare');
  page.once('dialog',dialog=>dialog.accept('切り替え検証用の空作品'));
  await by('new-project').click();
  await page.waitForFunction(id=>document.querySelector('#project-list').value!==id,originalId);
  const emptyId=await list.inputValue();
  await list.selectOption(originalId);
  await saved();
  await stage('check');
  await by('talk-view-full').click();
  await page.evaluate(emptyId=>{
   const platform=document.querySelector('#preview-platform');
   const projects=document.querySelector('#project-list');
   for(const value of ['ios','android','ios26']){
    platform.value=value;platform.dispatchEvent(new Event('change'));
   }
   projects.value=emptyId;projects.dispatchEvent(new Event('change'));
  },emptyId);
  await page.waitForFunction(()=>document.querySelector('#talk-full-note').textContent.includes('登録されていません'));
  assert.equal(await by('talk-full-image').getAttribute('src'),null);
  await list.selectOption(originalId);
  await page.waitForFunction(()=>document.querySelector('#talk-full-image').naturalWidth===1482);
  await by('talk-view-line').click();
  await stage('create');
  await page.locator('[data-slot=talkBackground] .part-open').click();
  await by('remove-background').click();
  await saved();
  await stage('check');
  assert.equal(await bg(),'rgb(255, 0, 0)');
  await enabled.uncheck();
  await saved();
  await stage('check');
  assert.equal(await bg(),'');
  await page.reload();
  await page.waitForFunction(()=>!document.querySelector('#new-project').disabled);
  await stage('check');
  assert.equal(await enabled.isChecked(),false);
  assert.equal(await hex.inputValue(),'#FF0000');
  await stage('prepare');
  const download=page.waitForEvent('download');
  await page.locator('#project-backup-toggle').click();
  await by('export-backup').click();
  const zip=await readFile(await (await download).path());
  await stage('check');
  await enabled.check();
  await hex.fill('#123456');
  await hex.blur();
  await saved();
  await stage('prepare');
  page.once('dialog',dialog=>dialog.accept());
  await by('import-backup').setInputFiles({name:'color.zip',mimeType:'application/zip',buffer:zip});
  await page.waitForFunction(()=>document.querySelector('#save-status').textContent.includes('バックアップを復元しました'));
  await stage('check');
  assert.equal(await enabled.isChecked(),false);
  assert.equal(await hex.inputValue(),'#FF0000');
  await enabled.check();
  await stage('check');
  assert.equal(await bg(),'rgb(255, 0, 0)');
  await by('preview-platform').selectOption('ios26');
  await by('tab-menu').click();
  assert.equal(await page.locator('.menu-preview-scroll').evaluate(el=>el.classList.contains('preview-ios26-menu')),true);
  await by('palette-toggle').click();
  await page.locator('[data-skin-id=brown_02]').click();
  assert.match(await by('preview-os-color-note').textContent(),/iOSの実測色が未取得/);
  await by('preview-platform').selectOption('android');
  assert.equal(await by('preview-os-color-note').isVisible(),false);
  assert.equal(await page.locator('.menu-preview-scroll').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(255, 255, 255)');
  await by('tab-talk').click();
  assert.equal(await by('other-bubble').evaluate(el=>getComputedStyle(el).color),'rgb(0, 0, 0)');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),320);
 }finally{await browser.close();}
});
