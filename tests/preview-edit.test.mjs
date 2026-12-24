import {test} from 'node:test';
import assert from 'node:assert/strict';
import {previewEdits,setupPreviewEdits} from '../js/preview-edit.js';

const loaded=(...ids)=>new Map(ids.map(id=>[id,{url:'blob:'+id}]));

test('仮画像、読み込み失敗、従来方式のアイコンには調整入口を出さない',()=>{
 const assets=loaded('menu-home-on','mainImage');
 assets.set('menuBackground',{error:'decode'});
 assert.deepEqual(previewEdits({iconMode:'circle'},assets),[]);
 assert.deepEqual(previewEdits(null,loaded('talkBackground')),[]);
 const [icons]=previewEdits({iconMode:'box'},assets);
 assert.deepEqual(icons.icons,['menu-home-on']);
 assert.deepEqual(previewEdits({},loaded('profilePersonal'))[0].keys,['profileWhite']);
 assert.deepEqual(previewEdits({},loaded('passcodeOff','passcodeOn')).map(e=>e.keys),
  [['passcodeWidth','passcodeWhite']]);
});

test('確認から同じ端末の背景調整を直接開き、戻り先を起点ボタンにする',t=>{
 const project={id:'work',iconMode:'box'};
 let focused,opened,returnToPreview;
 const bar={children:[],querySelector:()=>null,replaceChildren(...buttons){this.children=buttons;}};
 const close={},dialog={querySelector:key=>key==='button'?close:{},showModal(){this.open=true;},
  close(){this.open=false;this.onclose();}};
 const before=globalThis.document;
 t.after(()=>{globalThis.document=before;});
 globalThis.document={getElementById:id=>id==='preview-edits'?bar:dialog,
  createElement:()=>({focus(){focused=this;}})};
 const render=setupPreviewEdits({activeProject:()=>project,openFrame:(...args)=>{opened=args;},
  openIcons:(ids,os,label,done)=>{returnToPreview={ids,os,label,done};}});
 render(project,loaded('talkBackground'),'android');
 const [button]=bar.children;
 assert.equal(button.textContent,'トーク背景を直す');
 button.onclick();
 assert.deepEqual(opened,[project,'talkBackground','android',button]);
 render(project,new Map(),'android');
 render(project,loaded('talkBackground'),'android');
 assert.equal(bar.children[0],opened[3]);
 render(project,loaded('menu-home-on'),'ios');
 bar.children[0].onclick();
 assert.ok(!dialog.open);
 assert.deepEqual(returnToPreview.ids,['menu-home-on']);
 assert.equal(returnToPreview.os,'ios');
 assert.equal(returnToPreview.label,'確認に戻る');
 returnToPreview.done();
 assert.equal(focused,bar.children[0]);
 render({id:'other'},loaded('talkBackground'),'ios');
 assert.ok(bar.hidden);
 assert.equal(bar.children.length,0);
 let editing=false;
 const sheet=setupPreviewEdits({bar,activeProject:()=>project,
  onOpen(){editing=true;},onClose(){editing=false;},openIcons:(ids,os,label,done)=>{returnToPreview={label,done};}});
 sheet(project,['menu-home-on','profilePersonal'],'ios');
 assert.equal(bar.children.length,2);
 const icons=bar.children.find(button=>button.id==='sheet-edit-icons');
 icons.onclick();
 assert.ok(editing);
 assert.equal(returnToPreview.label,'下書きの一覧に戻る');
 returnToPreview.done();
 assert.equal(editing,false);
 assert.equal(focused,icons);
});
