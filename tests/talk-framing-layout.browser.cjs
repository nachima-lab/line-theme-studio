const {test}=require('node:test');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');

test('背景の切り出し枠と操作を狭い画面でも同時に確認できる',async()=>{
 const browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']}:{});
 try{
  const page=await browser.newPage({viewport:{width:390,height:844}});
  const ready=()=>page.waitForFunction(()=>document.querySelector('#save-status').textContent==='自動保存が有効です');
  await page.goto(process.env.TEST_URL??'http://127.0.0.1:8930/');
  await ready();
  await page.evaluate(async()=>{
   const {loadCollection,saveCollection}=await import('./js/store.js');
   const {collection,revision}=await loadCollection(['beige_01']);
   const project=collection.projects[0];
   for(const [slot,width,height] of [['talkBackground',1024,1536],['menuBackground',1536,512]]){
    const canvas=document.createElement('canvas');
    canvas.width=width;canvas.height=height;
    const ctx=canvas.getContext('2d');
    ctx.fillStyle='#c8dfd8';ctx.fillRect(0,0,width,height);
    ctx.fillStyle='#397976';ctx.fillRect(width*.4,height*.65,width*.2,height*.15);
    project.images[slot]={name:slot+'.png',blob:await new Promise(resolve=>canvas.toBlob(resolve))};
   }
   await saveCollection(collection,revision);
  });
  await page.reload();
  await ready();
  const dialog=page.locator('#talk-framing');
  const field=id=>dialog.locator('#talk-framing-'+id);
  const expectFit=async viewport=>{
   const boxes=await dialog.evaluate(el=>{
    const box=node=>{
     const {top,right,bottom,left,width,height}=node.getBoundingClientRect();
     return {top,right,bottom,left,width,height};
    };
    return {
     dialog:box(el),scroll:box(el.querySelector('.talk-framing-scroll')),
     footer:box(el.querySelector('.talk-framing-actions')),
     items:[...el.querySelectorAll('h2, canvas, [data-move], #talk-framing-step, #talk-framing-zoom, #talk-framing-minus, #talk-framing-plus')].map(box),
     actions:[...el.querySelectorAll('.talk-framing-actions button')].map(box),
     scrollTop:el.querySelector('.talk-framing-scroll').scrollTop,
     overflow:el.querySelector('.talk-framing-scroll').scrollWidth>el.querySelector('.talk-framing-scroll').clientWidth
    };
   });
   const name=viewport.width+'×'+viewport.height;
   assert.equal(boxes.scrollTop,0,name);
   assert.equal(boxes.overflow,false,name);
   assert.ok(boxes.dialog.left>=0&&boxes.dialog.right<=viewport.width,name);
   assert.ok(boxes.footer.bottom<=viewport.height&&boxes.footer.top>=boxes.scroll.bottom-1,name);
   for(const item of boxes.items){
    assert.ok(item.width>0&&item.height>0&&item.top>=boxes.scroll.top&&item.bottom<=boxes.scroll.bottom,
     name+' '+JSON.stringify({item,scroll:boxes.scroll}));
    assert.ok(item.left>=boxes.scroll.left&&item.right<=boxes.scroll.right,name);
   }
   for(const action of boxes.actions){
    assert.ok(action.height>=44&&action.width>=44&&action.left>=boxes.footer.left&&action.right<=boxes.footer.right,name);
   }
   assert.ok(boxes.items[1].right<=boxes.items[2].left,name);
   assert.ok(boxes.items[1].bottom<=boxes.items[3].top&&boxes.items[2].bottom<=boxes.items[3].top,name);
  };
  await page.locator('#workflow-create').click();
  for(const slot of ['talkBackground','menuBackground']){
   await page.locator('[data-slot="'+slot+'"] .part-open').first().click();
   for(const viewport of [{width:390,height:844},{width:320,height:568},{width:844,height:390}]){
    await page.setViewportSize(viewport);
    await page.locator('#part-talk-framing-open').click();
    await page.waitForFunction(()=>document.querySelector('#talk-framing-quality').textContent.includes('リサイズ'));
    const details=dialog.locator('details');
    assert.equal(await details.evaluate(el=>el.open),false);
    await expectFit(viewport);
    if(slot==='talkBackground'){
     assert.ok((await field('os').boundingBox()).width>=110);
     const pixels=()=>field('preview').evaluate(el=>el.toDataURL());
     const ios=await pixels();
     await field('os').selectOption('ios26');
     assert.notEqual(await pixels(),ios);
     await field('file').selectOption('a_22.png');
     assert.equal(await field('os-label').isVisible(),false);
     assert.notEqual(await pixels(),ios);
     await field('file').selectOption('i_22.png');
     assert.equal(await field('os').inputValue(),'ios26');
    }else{
     for(const id of ['file-label','os-label','bottom-controls','direction','visible-caption']){
      assert.equal(await field(id).evaluate(el=>el.hidden),true,id);
     }
    }
    const range=await field('range').textContent();
    await field('plus').click();
    await dialog.locator('[data-move=up]').click();
    assert.notEqual(await field('range').textContent(),range);
    await field('zoom').press('ArrowRight');
    await expectFit(viewport);
    const footer=dialog.locator('.talk-framing-actions');
    await details.locator('summary').click();
    assert.equal(await details.evaluate(el=>el.open),true);
    const before=await footer.boundingBox();
    await dialog.locator('.talk-framing-scroll').evaluate(el=>{el.scrollTop=el.scrollHeight;});
    assert.deepEqual(await footer.boundingBox(),before);
    if(viewport.height===390){
     assert.ok(await dialog.locator('.talk-framing-scroll').evaluate(el=>el.scrollTop>0));
    }
    await details.locator('summary').click();
    assert.equal(await details.evaluate(el=>el.open),false);
    page.once('dialog',message=>message.accept());
    await field('cancel').click();
    assert.equal(await dialog.isVisible(),false);
   }
   await page.locator('#part-back').click();
  }
 }finally{await browser.close();}
});
