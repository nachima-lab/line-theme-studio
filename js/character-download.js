export function downloadCharacterSheet(sheet){
 if(!sheet?.blob?.size)return;
 const extension={ 'image/png':'png','image/jpeg':'jpg','image/webp':'webp','image/heic':'heic','image/heif':'heif' }[sheet.blob.type];
 const url=URL.createObjectURL(sheet.blob);
 const link=document.createElement('a');
 link.href=url;
 link.download='キャラ表'+(extension?'.'+extension:'');
 document.body.append(link);
 link.click();
 link.remove();
 setTimeout(()=>URL.revokeObjectURL(url),60_000);
}
