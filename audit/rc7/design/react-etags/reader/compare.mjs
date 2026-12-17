import * as a from './local-a2/minimal/client-utils/element-etags.js'
import * as b from './waku-authority/packages/waku/dist/minimal/client-utils/element-etags.js'
import {serializeClientEtags as encode} from './waku-authority/packages/waku/dist/lib/utils-isomorphic/etags.js'
let sink=0,holder
for(const n of [10,100,1000]){
 const obj=Object.fromEntries(Array.from({length:n},(_,i)=>['slot'+i,'v'+i]))
 const data={...obj,_etags:obj},x=a.adoptElements(data),y=b.adoptElements(data)
 const old=()=>[a.getEtagEpoch(),a.collectEtags(x)], fresh=()=>b.getEtagReader(y)
 if(encode(old()[1])!==encode(fresh()())||Object.keys(old()[1]).length!==n)throw Error()
 for(const count of [0,1,5]){
 const times=[[],[]],iters=Math.max(50,Math.ceil(20000/n/(count+1)))
 for(let r=0;r<11;r++) for(const k of r%2?[1,0]:[0,1]){
 const start=performance.now()
 for(let i=0;i<iters;i++){
 if(k){const read=holder=fresh();for(let j=0;j<count;j++)sink+=encode(read()).length}
 else{const pair=holder=old();for(let j=0;j<count;j++)sink+=encode(pair[0]===a.getEtagEpoch()?pair[1]:{}).length}
 }
 if(r>=2)times[k].push((performance.now()-start)*1000/iters)
 }
 console.log(n,count,...times.map(t=>t.sort((x,y)=>x-y)[4].toFixed(3)))
 }
}
console.log(sink,typeof holder)
