export function offToneSliderValues(percent){
 if(percent===undefined)return [25,12,85];
 // 55%相当で合意した目安を基準に、暗い側・明るい側をそれぞれ補間する。
 const reference=[70,10,65];
 const endpoint=percent<55?[0,25,1]:[100,0,100];
 const distance=percent<55?(55-percent)/55:(percent-55)/45;
 return reference.map((value,index)=>Math.round(value+(endpoint[index]-value)*distance));
}
