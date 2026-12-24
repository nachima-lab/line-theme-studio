import {OUTPUT_FILES,iconPlacement,readIconSettings} from './export-spec.js';

const modernIcons=OUTPUT_FILES.filter(file=>file.kind==='icon'&&file.width===80);

export function scaleAllIcons(settings,modern,delta){
 const iconSettings={...settings?.iconSettings};
 for(const spec of modernIcons){
  const entry=readIconSettings(iconSettings[spec.slot]);
  // 標準に連動していた項目も変更前の実効値で固定する。
  const {scale,dx,dy}=iconPlacement(spec,settings);
  const next=(modern?scale:entry.scale)+delta;
  if(next<50||next>400)return null;
  iconSettings[spec.slot]={...entry,scale:modern?entry.scale:next,
   gScale:modern?next:scale,gdx:dx,gdy:dy};
 }
 return {...settings,iconSettings};
}
