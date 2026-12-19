import {createHash} from 'node:crypto';
import {cp,mkdir,readFile,readdir,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const assets=['js','css','data'];
const pages=['index.html','diagnostic.html'];

async function files(root,directory){
 const entries=await readdir(join(root,directory),{withFileTypes:true});
 const paths=await Promise.all(entries.map(entry=>{
  const path=join(directory,entry.name);
  return entry.isDirectory()?files(root,path):[path];
 }));
 return paths.flat();
}

export async function buildPages(root,output){
 const inputs=[...pages,...(await Promise.all(assets.map(directory=>files(root,directory)))).flat()].sort();
 const hash=createHash('sha256');
 for(const file of inputs){
  const bytes=await readFile(join(root,file));
  hash.update(JSON.stringify([file,bytes.length])+'\n').update(bytes);
 }
 const version=hash.digest('hex');
 const assetRoot='releases/'+version;
 await mkdir(join(output,assetRoot),{recursive:true});
 await Promise.all(assets.map(directory=>cp(join(root,directory),join(output,assetRoot,directory),{recursive:true})));
 // Assets loaded by unversioned URLs in older pages can still be used until those tabs reload.
 await Promise.all(assets.map(directory=>cp(join(root,directory),join(output,directory),{recursive:true})));
 for(const file of pages){
  let html=await readFile(join(root,file),'utf8');
  html=html.replace(/((?:href|src)=")\.\/(css|js)\//g,'$1./'+assetRoot+'/$2/');
  if(file==='index.html')html=html.replace('<head>','<head><meta name="app-version" content="'+version+'">');
  await writeFile(join(output,file),html);
 }
 await writeFile(join(output,'app-version.json'),JSON.stringify({version})+'\n');
 await writeFile(join(output,'.nojekyll'),'');
 return version;
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const output=process.argv[2];
 if(!output)throw new Error('Usage: node scripts/build-pages.mjs OUTPUT_DIRECTORY');
 console.log(await buildPages(process.cwd(),output));
}
