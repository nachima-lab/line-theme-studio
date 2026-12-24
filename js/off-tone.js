export function offToneSliderValues(percent){
 if(percent===undefined)return [25,12,100];
 const lightness=percent<=55?30-12*percent/55:18*(100-percent)/45;
 return [percent,Math.round(lightness),100];
}
