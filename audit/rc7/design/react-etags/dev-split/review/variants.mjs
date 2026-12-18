import {readFileSync,writeFileSync,unlinkSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
const dir='../waku-authority/packages/waku/dist/minimal/client-utils/';
const source=readFileSync(dir+'rsc-reload.js','utf8');
const before='globalThis.__WAKU_RSC_RELOAD_LISTENERS__?.forEach((listener)=>listener());';
if(!source.includes(before)) throw Error(source.split('\n').filter(x=>x.includes('forEach')).join(''));
for(const [name,change] of Object.entries({live:before,snapshot:'globalThis.__WAKU_RSC_RELOAD_LISTENERS__?.slice().forEach(l=>l());',checked:'const ls=globalThis.__WAKU_RSC_RELOAD_LISTENERS__;ls?.slice().forEach(l=>{if(ls.includes(l))l()});'})){
const temp=dir+'probe-'+name+'.js';
writeFileSync(temp,source.replace(before,change),{flag:'wx'});
try{
const {registerRootRscReloadListener:on,reloadRsc}=await import(pathToFileURL(temp));
for(const mode of ['self','other','replace','throw','same']){
const log=[],store={};let stopB,stopC;
const b=()=>log.push('B');
const stopA=on(store,()=>{log.push('A');if(mode==='self')stopA();if(mode==='other')stopB();if(mode==='replace'||mode==='same'){stopB();stopC=on(store,mode==='same'?b:()=>log.push('C'))}if(mode==='throw')throw Error('A')});
stopB=on(store,b);
try{reloadRsc()}catch(e){log.push('error')}
console.log(name,mode,log.join(','));stopA();stopB();stopC?.();
}
}finally{unlinkSync(temp)}
}
