import {nextImage} from './production-list.js';
import {japaneseSalesReady} from './sales.js';
import {activeSlots} from './store.js';

export function setupWorkflowProgress(){
 const root=document.getElementById('workflow-progress');
 const imageTotal=document.getElementById('production-image-count');
 const fields=['progress-sheet','progress-images','progress-sales','progress-zip','workflow-next']
  .map(id=>document.getElementById(id));
 return (project,zipReady)=>{
  root.hidden=!project;
  if(!project)return;
  const sheet=Boolean(project.production.characterSheet);
  const imageCount=activeSlots(project).filter(slot=>project.images[slot.id]).length;
  imageTotal.textContent=imageCount+'/'+activeSlots(project).length+'点 登録済み';
  const salesReady=japaneseSalesReady(project.sales);
  const candidate=nextImage(project);
  const prepared=imageCount||project.production.design||project.production.world||project.production.style||project.production.colors.length;
  const next=!prepared?'準備で企画を相談するか、制作で好きな原画から始めましょう。'
   :candidate?'制作で'+candidate.label+'を'+(candidate.redo?'作り直しましょう。':'作りましょう。')
   :!salesReady?'申請で必須の販売情報を確認しましょう。'
   :!zipReady?'確認で仕上がりを見て、申請で提出用ZIPを生成しましょう。'
   :'申請で提出用ZIPをダウンロードできます。';
  const values=[
   'キャラ表 '+(sheet?'登録済み':'任意・未登録'),
   '画像を登録済み '+imageCount+'/'+activeSlots(project).length,
   '販売情報 '+(salesReady?'入力済み':'要確認'),
   zipReady?'提出用ZIP 生成済み':'提出用ZIP 未生成',
   '次にやること　'+next
  ];
  fields.forEach((element,index)=>{
   if(element.textContent!==values[index])element.textContent=values[index];
  });
 };
}
