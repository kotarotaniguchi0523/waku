import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const variants = ['base','layout','full'];
const scenarios = ['adopt','combine','collect','header'];
const sizes = [1,10,100,1000];
const reps = 7;
if (process.argv[2] === 'worker') {
  const [variant,op,count] = process.argv.slice(3);
  const n=Number(count);
  const root= new URL(`./packages/waku/.measure-variants/${variant}/`, import.meta.url);
  const {adoptElements,combineElements,collectEtags} = await import(new URL('minimal/client-utils/element-etags.js',root));
  const {serializeClientEtags} = await import(new URL('lib/utils-isomorphic/etags.js',root));
  const data = Object.fromEntries(Array.from({length:n},(_,i)=>['slot'+i,i]));
  data._etags = Object.fromEntries(Array.from({length:n},(_,i)=>['slot'+i, i%2?'v'+i:1]));
  const base=adoptElements(data);
  const incoming=adoptElements({...data,slot0:42});
  const f = op==='adopt'?()=>adoptElements(data):op==='combine'?()=>combineElements(base,incoming):op==='collect'?()=>collectEtags(base):()=>serializeClientEtags(collectEtags(base));
  const iterations=Math.max(300,Math.ceil(200000/n));
  let sink=0;
  const run=()=>{
    const start=process.hrtime.bigint();
    for(let i=0;i<iterations;i++){
      const result=f();
      sink += typeof result==='string'?result.length:result.slot0===undefined?0:1;
    }
    return Number(process.hrtime.bigint()-start)/iterations/1000;
  };
  run(); run();
  global.gc?.();
  const ms=run();
  console.log(JSON.stringify({variant,op,n,us:ms,sink}));
} else {
  const results=[];
  for(const n of sizes) for(const op of scenarios) for(let r=0;r<reps;r++){
    for(let i=0;i<variants.length;i++){
      const v=variants[(i+r)%variants.length];
      const p=spawnSync(process.execPath,['--expose-gc',process.argv[1],'worker',v,op,String(n)],{encoding:'utf8'});
      if(p.status!==0)throw Error(p.stderr);
      results.push({...JSON.parse(p.stdout),rep:r});
    }
  }
  const med=a=>{const s=a.toSorted((a,b)=>a-b);return s[Math.floor(s.length/2)]};
  const stats=sizes.flatMap(n=>scenarios.map(op=>{
    const row={n,op};
    for(const v of variants){const a=results.filter(x=>x.n===n&&x.op===op&&x.variant===v).map(x=>x.us);row[v]={median:med(a),min:Math.min(...a),max:Math.max(...a),mad:med(a.map(x=>Math.abs(x-med(a))))};}
    return row;
  }));
  writeFileSync('/tmp/metadata-results.json',JSON.stringify({results,stats},null,2));
  console.log(JSON.stringify(stats));
}
