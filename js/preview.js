import {color} from './skins.js';
const el={header:document.getElementById('talk-header'),other:document.querySelectorAll('#talk-area .other .bubble'),own:document.querySelectorAll('#talk-area .own .bubble'),name:document.getElementById('selected-name')};
// ヘッダーの文字色はJSONにないため、背景色から読みやすい白／黒を計算する。
export function readableHeaderText(hex){
 const match=/^#([0-9a-f]{6})$/i.exec(hex||'');
 if(!match)return '#222222';
 const rgb=[0,2,4].map(i=>parseInt(match[1].slice(i,i+2),16)/255);
 const luminance=rgb.map(v=>v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4).reduce((sum,v,i)=>sum+v*[0.2126,0.7152,0.0722][i],0);
 // WCAGコントラスト比が高い方を採用
 return (1.05/(luminance+0.05))>=((luminance+0.05)/0.05)?'#FFFFFF':'#222222';
}
export const verifiedSkins=new Set(['brown_02','blue_02','beige_01']);

export function renderPreview(skin){
 const header=color(skin,'talkHeader')??color(skin,'header');
 el.header.style.backgroundColor=header; // tileSurfaceではなくheader
 el.header.style.color=color(skin,'talkHeaderText')??readableHeaderText(header);
 for(const bubble of el.other){
  bubble.style.backgroundColor=verifiedSkins.has(skin.id)?'#FFFFFF':color(skin,'otherBubble');
  bubble.style.color=verifiedSkins.has(skin.id)?'#000000':color(skin,'textOnOtherBubble');
 }
 for(const bubble of el.own){
  bubble.style.backgroundColor=color(skin,'ownBubble');
  bubble.style.color=color(skin,'textOnOwnBubble');
 }
 el.name.textContent=skin.displayName;
}
