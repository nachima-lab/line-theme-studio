import {test} from 'node:test';
import assert from 'node:assert/strict';
import {setupIconEditor} from '../js/icon-editor.js';
import {IMAGE_SLOTS} from '../js/store.js';
import {OUTPUT_FILES,iconPlacement} from '../js/export-spec.js';

const icons=IMAGE_SLOTS.filter(item=>item.id.startsWith('menu-'));

function editorFixture(t){
 const nodes=new Map();
 function get(id){
  if(!nodes.has(id))nodes.set(id,{
   addEventListener(type,handler){this[type]=handler;},
   after(node){this.feedback=node;},
   replaceChildren(...children){this.children=children;},
   removeAttribute(){}
  });
  return nodes.get(id);
 }
 const previous={document:globalThis.document,Option:globalThis.Option,confirm:globalThis.confirm};
 t.after(()=>Object.assign(globalThis,previous));
 globalThis.document={getElementById:get};
 globalThis.Option=class {constructor(label,value){this.label=label;this.value=value;}};
 const iconSettings=Object.fromEntries(icons.map(({id})=>[id,{scale:90,dx:3,dy:-4,gScale:80,gdx:-2,gdy:6}]));
 const state={project:{id:'work',images:{},iconMode:'box',exportSettings:{iconSettings,passcodeWidth:77}}};
 const render=setupIconEditor((id,build,complete)=>{
  state.project=build(state.project);
  complete(true);
 },{selectOutput(){},autoplace(project,targets){state.targets=targets;}});
 return {state,render,get};
}

test('確認の表示枠と制作のペアのどちらからも全18枠を選べ、自動配置は選択画像だけに適用する',t=>{
 const {state,render,get}=editorFixture(t);
 const home=icons.find(item=>item.id==='menu-home-on');
 const slot=get('icon-slot');
 for(const source of [[home,...icons.slice(0,4)],icons.slice(0,2)]){
  render(state.project,source,source[0].id);
  assert.equal(slot.value,source[0].id);
  assert.deepEqual(slot.children.map(item=>item.value),icons.map(item=>item.id));
  slot.value=icons.at(-1).id;
  slot.change();
  assert.ok(get('icon-autoplace').textContent.includes(icons.at(-1).label));
  get('icon-autoplace').click();
  assert.deepEqual(state.targets,[icons.at(-1)]);
 }
 render({...state.project,iconMode:'circle'},icons);
 assert.equal(get('icon-editor').hidden,true);
});

test('全体リセットは中止で元の設定を保ち、了承で標準・iOS 26以降の両方だけを初期化する',t=>{
 const {state,render,get}=editorFixture(t);
 const before=structuredClone(state.project);
 render(state.project,icons.slice(0,2));
 globalThis.confirm=message=>{
  assert.equal(message,'メニューアイコン18枠すべての倍率と位置を最初の配置に戻しますか？');
  return false;
 };
 get('icon-reset-all').click();
 assert.deepEqual(state.project,before);
 globalThis.confirm=()=>true;
 get('icon-reset-all').click();
 assert.deepEqual(state.project.exportSettings,{passcodeWidth:77});
 for(const spec of OUTPUT_FILES.filter(file=>file.kind==='icon')){
  assert.deepEqual(iconPlacement(spec,state.project.exportSettings),{scale:100,dx:0,dy:0});
 }
 assert.equal(get('icon-reset-all').feedback,get('icon-feedback'));
});

test('一括倍率は選択中の画像・端末・リセット・保存後の値に追従する',t=>{
 const {state,render,get}=editorFixture(t);
 const home='menu-home-on';
 state.project.exportSettings.iconSettings[home].scale=136;
 const show=()=>render(state.project,icons,home);
 const current=()=>get('icon-bulk-current').textContent;
 const shrink=()=>{
  get('icon-bulk').click({target:{closest:()=>({dataset:{scale:'-5'}})}});
  show();
 };
 show();
 assert.equal(current(),'今：ホームON 136%（画像ごとに違います）');
 shrink();shrink();shrink();
 assert.equal(current(),'今：ホームON 121%（画像ごとに違います）');
 assert.match(get('icon-status').textContent,/ホームONは121%/);
 const slot=get('icon-slot'),platform=get('icon-platform');
 slot.value='menu-talk-off';
 slot.change();
 assert.match(current(),/トークOFF 75%/);
 platform.value='ios26';
 platform.change();
 assert.equal(current(),'今：全部80%');
 globalThis.confirm=()=>true;
 get('icon-reset-all').click();
 show();
 assert.equal(current(),'今：全部100%');
 shrink();shrink();shrink();
 assert.equal(current(),'今：全部85%');
 assert.match(get('icon-status').textContent,/全部85%/);
});
