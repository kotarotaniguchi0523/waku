import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {writeFileSync} from 'node:fs';
const variants=['full','shared'];
if(process.argv[2]==='worker'){
 const [v,count,op]=process.argv.slice(3),n=Number(count);
 const {adoptElements,combineElements,collectEtags,invalidateEtags,isImmutableElement}=await import(new URL('./packages/waku/.measure-variants/'+v+'/minimal/client-utils/element-etags.js',import.meta.url));
 const {serializeClientEtags}=await import(new URL('./packages/waku/.measure-variants/'+v+'/lib/utils-isomorphic/etags.js',import.meta.url));
 const data=(start,end)=>({...Object.fromEntries(Array.from({length:end-start},(_,i)=>['slot'+(start+i),i])),_etags:Object.fromEntries(Array.from({length:end-start},(_,i)=>['slot'+(start+i),i%2?'v'+i:1]))});
 const a=adoptElements(data(0,n)); invalidateEtags();
 const b=adoptElements(data(n/2,n)),mixed=combineElements(a,b);
 assert.equal(Object.keys(collectEtags(mixed)).length,n/2);
 assert.equal(Object.keys(collectEtags(a)).length,0);
 assert.equal(isImmutableElement(mixed,'slot0'),true);
 const fn=op==='combine'?()=>combineElements(a,b):op==='mixed-header'?()=>serializeClientEtags(collectEtags(mixed)):()=>collectEtags(a);
 const iterations=Math.max(300,Math.ceil(200000/n));
 let sink=0;const run=()=>{const start=process.hrtime.bigint();for(let i=0;i<iterations;i++){const d=fn();sink+=typeof d==='string'?d.length:d.slot0===undefined?0:1;}return Number(process.hrtime.bigint()-start)/iterations/1000;};
 run();run();global.gc();console.log(JSON.stringify({v,n,op,us:run(),sink}));
}else{
 const raw=[],median=a=>a.toSorted((a,b)=>a-b)[Math.floor(a.length/2)];
 for(const n of [10,100,1000]) for(const op of ['combine','mixed-header','obsolete-collect'])for(let r=0;r<7;r++)for(let i=0;i<2;i++){
 const v=variants[(r+i)%2],p=spawnSync(process.execPath,['--expose-gc',process.argv[1],'worker',v,String(n),op],{encoding:'utf8'});if(p.status!==0)throw Error(p.stderr);raw.push({...JSON.parse(p.stdout),rep:r});
 }
 const stats=[10,100,1000].flatMap(n=>['combine','mixed-header','obsolete-collect'].flatMap(op=>variants.map(v=>{const x=raw.filter(s=>s.n===n&&s.v===v&&s.op===op).map(s=>s.us);return {n,op,v,median:median(x),min:Math.min(...x),max:Math.max(...x),mad:median(x.map(y=>Math.abs(y-median(x))))};})));
 writeFileSync('/tmp/measure-results/mixed-results.json',JSON.stringify({raw,stats},null,2));console.log(JSON.stringify(stats));
}
