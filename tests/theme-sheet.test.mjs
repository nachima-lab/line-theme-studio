import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createProject} from '../js/store.js';
import {clearSheetBackground} from '../js/menu-icon-sheets.js';
import {hasSheetWorkspace,profileSurface,detailPlacement,menuPlacement,SHEET_CONSULTATION,detailCells,mainArtworkBounds,themeProject,themePrompts,THEME_GROUPS,themePreviewSlots,syncThemePreviewRows} from '../js/theme-sheet.js';

test('設計JSONの取り込み時に登録先と設計を決定し、既存作品を変更しない',()=>{
 const base=createProject('過去作品');
 base.production.world='喫茶店';
 const raw=JSON.stringify({sheetVersion:1,workName:'花の庭',style:'淡い水彩',menuIconMode:'separate',
  parts:{mainImage:{composition:'右に青い花'},'menu-talk-on':{motifs:['リボン']}}});
 const next=themeProject({id:base.id,raw},base);
 assert.equal(next.id,base.id);
 assert.equal(next.name,'花の庭');
 assert.equal(next.production.world,'喫茶店');
 assert.equal(next.production.style,'淡い水彩');
 assert.equal(base.name,'過去作品');
 assert.deepEqual(base.images,{});
 assert.equal(base.production.design,undefined);
 assert.throws(()=>themeProject({id:'new',raw:'{"sheetVersion":1}'}),/workName/);
 assert.equal(themeProject({id:'new',raw}).id,'new');
});

test('4往復の指示文に原画とメニューの設計を反映する',()=>{
 const project=themeProject({id:'new',raw:JSON.stringify({sheetVersion:1,workName:'花',menuIconMode:'separate',
  parts:{mainImage:{composition:'右に青い花'},'menu-talk-on':{motifs:['リボン']},
   talkBackground:{composition:'下部に花束'}}})});
 const prompts=themePrompts(project);
 assert.equal(THEME_GROUPS.length,4);
 assert.equal(Object.keys(prompts).length,5);
 assert.match(prompts.on,/リボン/);
 assert.match(prompts.off,/添付したONシート/);
 assert.match(prompts.details,/3列×2行[\s\S]*右下は白一色[\s\S]*右に青い花/);
 assert.match(prompts.details,/パスコードOFF／ONの2マスだけ背景を純白.*メイン画像とプロフィール個人・グループには背景を描いて構いません/);
 assert.match(prompts.details,/プロフィール個人・グループ.*小さめ.*中央.*丸い表示.*四隅.*背景だけ/);
 assert.match(prompts.talkBackground,/下部に花束/);
 assert.match(prompts.menuBackground,/3:1[\s\S]*1472×150/);
 project.production.design.menuIconMode='derived';
 assert.equal(themePrompts(project).off,undefined);
});

test('3列×2行の右下を除いて画像枠を割り当てる',()=>{
 const cells=detailCells(13,9);
 assert.deepEqual(cells.map(({id,x,y,width,height})=>[id,x,y,width,height]),[
  ['mainImage',0,0,4,5],['passcodeOff',4,0,5,5],['passcodeOn',9,0,4,5],
  ['profilePersonal',0,5,4,4],['profileGroup',4,5,5,4]
 ]);
 assert.throws(()=>detailCells(2,9),/3列×2行/);
});

test('メイン画像の外周の白余白を除き、絵柄内の白を含む縦長範囲を選ぶ',()=>{
 const width=9,height=9,data=new Uint8ClampedArray(width*height*4).fill(255);
 assert.throws(()=>mainArtworkBounds({width,height,data}),/メイン画像/);
 for(let y=1;y<8;y++)for(let x=2;x<7;x++){
  if(x===2||x===6||y===1||y===7)data.set([30,44,150,255],(y*width+x)*4);
 }
 assert.deepEqual(mainArtworkBounds({width,height,data}),{x:2,y:1,width:5,height:7});
});

test('登録プレビューの対象はプロフィールと背景を含む25枠で、同じ原画の表示を維持する',()=>{
 const ids=THEME_GROUPS.flatMap(({inputs})=>themePreviewSlots(inputs));
 assert.equal(new Set(ids).size,25);
 const displayed=new Map(),removed=[];
 const idsToShow=['mainImage','passcodeOff','passcodeOn','profilePersonal','profileGroup','talkBackground','menuBackground'];
 const items=Object.fromEntries(idsToShow.map(id=>[id,{blob:new Blob([id]),preview:new Blob(['縮小用'])}]));
 const add=(id,item)=>{
  assert.equal(item.blob,items[id].blob);
  assert.equal(item.preview,undefined);
  return {blob:item.blob,remove:()=>removed.push(id)};
 };
 syncThemePreviewRows(displayed,ids,items,add);
 assert.deepEqual([...displayed.keys()],idsToShow);
 const before=displayed.get('profilePersonal');
 items.talkBackground={blob:new Blob(['新しい背景'])};
 syncThemePreviewRows(displayed,ids,items,add);
 assert.equal(displayed.get('profilePersonal'),before);
 assert.deepEqual(removed,['talkBackground']);
 assert.equal(displayed.get('talkBackground').blob,items.talkBackground.blob);
});

test('下段のプロフィールは上段が10%はみ出しても混ざらない',()=>{
 const profiles=detailCells(1500,1000).slice(3);
 for(const cell of profiles){
  assert.ok(cell.y>550);
  assert.equal(cell.width,cell.height);
 }
});

test('パスコードは外周の白を消して内部の白とベージュを残す',()=>{
 const width=9,height=9,data=new Uint8ClampedArray(width*height*4);
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const distance=Math.max(Math.abs(x-4),Math.abs(y-4));
  const color=distance===2?[60,35,25,255]:[255,255,255,255];
  data.set(distance===0?[231,213,180,255]:color,4*(y*width+x));
 }
 assert.ok(clearSheetBackground({width,height,data}));
 assert.deepEqual([...data.slice(156,160)],[255,255,255,255]);
 assert.equal(data[3],0);
 assert.deepEqual([...data.slice(160,164)],[231,213,180,255]);
});

test('トーク背景の配置を相談し、合意した配置と薄めの色を生成指示に含める',()=>{
 assert.match(SHEET_CONSULTATION,/必ず私と相談[\s\S]*必ず確認[\s\S]*parts\.talkBackground\.placement/);
 const raw=JSON.stringify({sheetVersion:1,workName:'喫茶',parts:{talkBackground:{placement:'左下にコーヒー'}}});
 const prompt=themePrompts(themeProject({id:'cafe',raw})).talkBackground;
 assert.match(prompt,/左下にコーヒー/);
 assert.match(prompt,/薄めの色.*既読表示.*時刻.*吹き出し/);
});

test('メニュー背景は左43%に収め、下部の文字領域を空ける',()=>{
 const menu=menuPlacement({width:1000,height:100});
 assert.deepEqual([menu.width,menu.height],[1472,150]);
 assert.ok(menu.x>=0&&menu.x+menu.w<=1472*.43);
 assert.ok(menu.y+menu.h<=100);
});

test('位置と大きさが違うパスコードを同じ長辺で中央に配置する',()=>{
 for(const [x,y,size] of [[6,49,40],[30,10,64]]){
  const data=new Uint8ClampedArray(100*100*4);
  for(let row=y;row<y+size;row++){
   for(let col=x;col<x+size;col++)data[(row*100+col)*4+3]=255;
  }
  const draw=detailPlacement({width:100,height:100,data},false);
  const scale=draw.size/100;
  assert.ok(Math.abs(size*scale-78)<1);
  assert.ok(Math.abs(draw.x+(x+size/2)*scale-50)<=.5);
  assert.ok(Math.abs(draw.y+(y+size/2)*scale-50)<=.5);
 }
});

test('下寄りのプロフィールを下端の飾りまで円内に収める',()=>{
 const data=new Uint8ClampedArray(100*100*4);
 for(let y=0;y<100;y++)for(let x=0;x<100;x++){
  const motif=(x>=32&&x<68&&y>=18&&y<94)||(y===94&&x>=8&&x<92);
  data.set(motif?[50,25,20,255]:[231,210,185,255],(y*100+x)*4);
 }
 const draw=detailPlacement({width:100,height:100,data},true);
 const scale=draw.size/100;
 assert.ok(Math.abs(draw.x+50*scale-50)<=.5);
 assert.ok(Math.abs(draw.y+56.5*scale-50)<=.5);
 for(const x of [8,92])assert.ok(Math.hypot(draw.x+x*scale-50,draw.y+95*scale-50)<50);
});

test('プロフィールの紙目を余白になじませ、外周の白帯とモチーフの反射を防ぐ',()=>{
 const side=120;
 const data=new Uint8ClampedArray(side*side*4);
 for(let y=0;y<side;y++)for(let x=0;x<side;x++){
  const grain=(x*3+y*5)%9-4;
  const color=[230+grain,203+grain,167+grain,255];
  if(y>=114)color.fill(255);
  if(x>=12&&x<108&&y>=14&&y<112)color.splice(0,3,60,35,20);
  data.set(color,(y*side+x)*4);
 }
 const surface=profileSurface({width:side,height:side,data});
 assert.ok(surface.size<side);
 const texture=new Set();
 let painted=0;
 for(let y=0;y<side;y++)for(let x=0;x<side;x++){
  const i=(y*side+x)*4;
  assert.equal(surface.background[i+3],255);
  const red=surface.background[i];
  assert.ok(red>=225&&red<=235);
  if(x<5)texture.add(red);
  if(data[i+3]){
   painted++;
   const dx=surface.x+(x+.5)*surface.size/side-side/2;
   const dy=surface.y+(y+.5)*surface.size/side-side/2;
   assert.ok(Math.hypot(dx,dy)<side/2);
  }
 }
 assert.equal(painted,96*98);
 assert.ok(texture.size>1);
});

test('円内に収まるモチーフは中心からずれていても再配置しない',()=>{
 const side=100,data=new Uint8ClampedArray(side*side*4);
 for(let y=0;y<side;y++)for(let x=0;x<side;x++){
  const motif=Math.hypot(x-45,y-54)<37;
  data.set(motif?[32,64,50,255]:[231,210,185,255],(y*side+x)*4);
 }
 assert.equal(profileSurface({width:side,height:side,data}),null);
});

test('取り込み前の全グループに最新の標準指示文がある',()=>{
 const prompts=themePrompts();
 for(const {inputs} of THEME_GROUPS){
  for(const [id] of inputs)assert.ok(prompts[id]?.trim(),id);
 }
 assert.match(prompts.details,/パスコードOFF／ONの2マスだけ背景を純白/);
 assert.match(prompts.details,/小さめ.*直径65%.*四隅と上端15%/);
});

test('登録済み作品は下書きの復元前や取り消し後にも制作へ移動できる',()=>{
 const project=createProject('喫茶店');
 assert.equal(hasSheetWorkspace(null),false);
 assert.equal(hasSheetWorkspace(project),false);
 assert.equal(hasSheetWorkspace(project,project.id),true);
 project.images.mainImage={blob:new Blob(['image'])};
 assert.equal(hasSheetWorkspace(project),true);
 assert.equal(hasSheetWorkspace(project,project.id),true);
 assert.equal(hasSheetWorkspace(project,'another'),false);
});
