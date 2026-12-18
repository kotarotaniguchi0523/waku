import {spawnSync} from 'node:child_process';
import {writeFileSync} from 'node:fs';
const variants=['base','layout','full'];
if(process.argv[2]==='worker'){
 const [v,count]=process.argv.slice(3); const n=Number(count),records=Math.max(100,Math.floor(200000/n));
 const {adoptElements}=await import(new URL('./packages/waku/.measure-variants/'+v+'/minimal/client-utils/element-etags.js',import.meta.url));
 const input=Object.fromEntries(Array.from({length:n},(_,i)=>['slot'+i,i]));
 input._etags=Object.fromEntries(Array.from({length:n},(_,i)=>['slot'+i,i%2?'v'+i:1]));
 const gc=()=>{global.gc();global.gc();global.gc();return process.memoryUsage().heapUsed;};
 for(let j=0;j<1000;j++)adoptElements(input);
 const before=gc(),keep=[];
 for(let i=0;i<records;i++)keep.push(adoptElements(input));
 const after=gc();
 console.log(JSON.stringify({v,n,records,bytes:after-before,bytesPerSlot:(after-before)/(records*n),check:keep.at(-1).slot0}));
}else{
 const raw=[];
 const median=a=>a.toSorted((a,b)=>a-b)[Math.floor(a.length/2)];
 for(const n of [10,100,1000])for(let r=0;r<7;r++)for(let i=0;i<3;i++){
 const v=variants[(r+i)%3],p=spawnSync(process.execPath,['--expose-gc',process.argv[1],'worker',v,String(n)],{encoding:'utf8'});if(p.status!==0)throw Error(p.stderr);raw.push({...JSON.parse(p.stdout),rep:r});
 }
 const stats=[10,100,1000].flatMap(n=>variants.map(v=>{const x=raw.filter(s=>s.n===n&&s.v===v).map(s=>s.bytesPerSlot);return {n,v,median:median(x),min:Math.min(...x),max:Math.max(...x),raw:x}}));
 writeFileSync('/tmp/measure-results/heap-results.json',JSON.stringify({raw,stats},null,2));console.log(JSON.stringify(stats));
}
