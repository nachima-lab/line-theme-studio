export const individual=project=>project?.production?.design?.passcodeMode==='individual';
export const digitSlots=state=>[1,2,3,4].map(n=>({
 id:'passcode'+state+n,label:'パスコード '+n+'桁目 '+state.toUpperCase()
}));
export const digits=['Off','On'].flatMap(digitSlots);
export const isDigit=id=>/^passcode(Off|On)[1-4]$/.test(id);
export function passcodeSlot(project,on,index){
 return (on?'passcodeOn':'passcodeOff')+(individual(project)?String(index+1):'');
}
