import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {prepareUpdate,updateReloadUrl,updateStatus} from '../js/app-update.js';
import {buildPages} from '../scripts/build-pages.mjs';

test('版が取得できた場合だけ最新版か更新ありかを判定する',()=>{
 const running='a'.repeat(64);
 assert.equal(updateStatus(running,running),'current');
 assert.equal(updateStatus(running,'b'.repeat(64)),'available');
 assert.equal(updateStatus(running,undefined),null);
 assert.equal(updateStatus('',running),null);
 assert.equal(updateStatus(running,'invalid'),null);
});

test('更新用URLは同じオリジン、パス、既存のクエリとフラグメントを保つ',()=>{
 const url=updateReloadUrl('https://example.test/studio/?mode=edit#section','fresh');
 assert.equal(url.origin,'https://example.test');
 assert.equal(url.pathname,'/studio/');
 assert.equal(url.searchParams.get('mode'),'edit');
 assert.equal(url.searchParams.get('_line_theme_update'),'fresh');
 assert.equal(url.hash,'#section');
});

test('読み直しは保存を待ち、編集中や保存エラー、下書き保存失敗では止まる',async()=>{
 let editing=false,saveError=false,draftSaved=true,resolveSave;
 const queue=new Promise(resolve=>{resolveSave=resolve;});
 const options={
  isBusy:()=>editing, waitForQueues:()=>queue,
  hasSaveError:()=>saveError, keepDrafts:()=>draftSaved
 };
 let completed=false;
 const first=prepareUpdate(options).then(result=>{completed=true;return result;});
 await Promise.resolve();
 assert.equal(completed,false);
 editing=true;
 resolveSave();
 assert.equal(await first,'editing');
 editing=false;
 saveError=true;
 assert.equal(await prepareUpdate(options),'saving');
 saveError=false;
 draftSaved=false;
 assert.match(await prepareUpdate(options),/保存するか閉じて/);
 draftSaved=true;
 assert.equal(await prepareUpdate(options),'ready');
});

test('公開用HTMLと版ファイルが一致し、依存JSも同じ版のディレクトリに置く',async t=>{
 const output=await mkdtemp(join(tmpdir(),'line-theme-pages-'));
 t.after(()=>rm(output,{recursive:true,force:true}));
 const version=await buildPages(process.cwd(),output);
 const read=path=>readFile(join(output,path),'utf8');
 const html=await read('index.html');
 assert.equal(JSON.parse(await read('app-version.json')).version,version);
 assert.ok(html.includes('name="app-version" content="'+version+'"'));
 assert.ok(html.includes('./releases/'+version+'/js/app.js'));
 assert.ok(html.includes('./releases/'+version+'/css/style.css'));
 assert.equal(await read('releases/'+version+'/js/menu-icon-sheets.js'),await read('js/menu-icon-sheets.js'));
 assert.equal(await read('releases/'+version+'/js/app.js'),await read('js/app.js'));
 assert.equal(await buildPages(process.cwd(),output),version);
});
