const {test}=require('node:test');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');

test('下端揃えは切り出し枠の下書きだけを更新し、両OSをまとめて確定できる',async()=>{
 const browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']}:{});
 try{
  const page=await browser.newPage({viewport:{width:320,height:740}});
  const ready=()=>page.waitForFunction(()=>document.querySelector('#save-status').textContent==='自動保存が有効です');
  await page.goto(process.env.TEST_URL??'http://127.0.0.1:8930/');
  await ready();
  const initial=await page.evaluate(async()=>{
   const {loadCollection,saveCollection}=await import('./js/store.js');
   const {collection,revision}=await loadCollection(['beige_01']);
   const project=collection.projects[0];
   const canvas=document.createElement('canvas');canvas.width=1000;canvas.height=1800;
   const ctx=canvas.getContext('2d');ctx.fillStyle='#759E9D';ctx.fillRect(0,0,1000,1800);
   project.images.talkBackground={name:'scene.png',blob:await new Promise(resolve=>canvas.toBlob(resolve))};
   project.exportSettings={'i_11.png':19,talkFrames:{
    'i_22.png':{x:.49,y:.6,zoom:105},'a_22.png':{x:.52,y:.65,zoom:110}
   }};
   await saveCollection(collection,revision);
   return project.exportSettings;
  });
  await page.reload();
  await ready();
  const field=id=>page.locator('#talk-framing-'+id);
  const saved=()=>page.evaluate(async()=>{
   const {loadCollection}=await import('./js/store.js');
   return (await loadCollection(['beige_01'])).collection.projects[0].exportSettings;
  });
  const open=async()=>{
   await page.locator('#part-talk-framing-open').click();
   await page.waitForFunction(()=>document.querySelector('#talk-framing-quality').textContent.includes('リサイズ'));
  };
  const cancel=async()=>{
   page.once('dialog',dialog=>dialog.accept());
   await field('cancel').click();
  };
  const setZoom=zoom=>field('zoom').evaluate((el,zoom)=>{
   el.value=zoom;el.dispatchEvent(new Event('input',{bubbles:true}));
  },zoom);
  const checkBottom=async(os,zoom)=>{
   const [outWidth,outHeight]=os==='i_22.png'?[1482,1334]:[1300,1300];
   const top=Math.round(100*(1-1000*100/zoom*outHeight/outWidth/1800));
   assert.match(await field('range').textContent(),new RegExp('縦'+top+'〜100%'));
  };
  await page.locator('#workflow-create').click();
  await page.locator('[data-slot="talkBackground"] .part-open').click();
  await open();
  assert.equal(await field('both').isChecked(),false);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),320);
  for(const os of ['i_22.png','a_22.png']){
   await field('file').selectOption(os);
   for(const zoom of [100,105,110]){
    await setZoom(zoom);
    const horizontal=(await field('range').textContent()).split('／')[0];
    await field('bottom').click();
    assert.equal(await field('zoom').inputValue(),String(zoom));
    assert.equal((await field('range').textContent()).split('／')[0],horizontal);
    await checkBottom(os,zoom);
   }
   const range=await field('range').textContent();
   await page.locator('#talk-framing [data-move=up]').click();
   assert.notEqual(await field('range').textContent(),range);
  }
  assert.deepEqual(await saved(),initial);
  await cancel();

  await open();
  await field('file').selectOption('a_22.png');
  await setZoom(125);
  await field('both').check();
  const beforeRejected=await field('range').textContent();
  await field('bottom').click();
  assert.match(await field('status').textContent(),/iOS用は倍率 125% を使えません/);
  assert.equal(await field('range').textContent(),beforeRejected);
  await field('file').selectOption('i_22.png');
  assert.equal(await field('zoom').inputValue(),'105');
  await field('bottom').click();
  await checkBottom('i_22.png',105);
  await field('file').selectOption('a_22.png');
  await checkBottom('a_22.png',105);
  await cancel();
  assert.deepEqual(await saved(),initial);

  await open();
  await field('both').check();
  await field('bottom').click();
  await field('save').click();
  await page.getByText('設定を確定しました。',{exact:true}).waitFor();
  const applied=await saved();
  assert.deepEqual(applied,{'i_11.png':19,talkFrames:{
   'i_22.png':{x:.49,y:1,zoom:105},'a_22.png':{x:.52,y:1,zoom:105}
  }});
  await field('both').uncheck();
  await field('file').selectOption('a_22.png');
  await setZoom(110);
  await field('bottom').click();
  await field('save').click();
  await page.getByText('設定を確定しました。',{exact:true}).waitFor();
  assert.deepEqual((await saved()).talkFrames['i_22.png'],applied.talkFrames['i_22.png']);
  assert.equal((await saved()).talkFrames['a_22.png'].zoom,110);
 }finally{await browser.close();}
});
