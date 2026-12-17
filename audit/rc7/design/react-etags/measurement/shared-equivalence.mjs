import assert from 'node:assert/strict';
const load=v=>import(new URL('./packages/waku/.measure-variants/'+v+'/minimal/client-utils/element-etags.js',import.meta.url));
const pair=await load('full'),shared=await load('shared');
const keys=['a','b','c','d']; let checked=0,steps=0,seed=0x49a49b;
const random=n=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return (seed>>>0)%n;};
for(let example=0;example<1000;example++){
 let current=pair.getEtagEpoch(),oldest=current;assert.equal(shared.getEtagEpoch(),current);
 const records=Array.from({length:4},()=>[pair.adoptElements({}),shared.adoptElements({})]);
 for(let step=0;step<30;step++){
  const op=random(5),a=random(4),b=random(4),c=random(4);
  if(op===0){pair.invalidateEtags();shared.invalidateEtags();current++;}
  else if(op<=2){
   const data={},tags={};
   for(const k of keys){if(random(3)===0)continue;data[k]=random(100);const tag=[undefined,'',1,'v'+random(5),'invalid\nheader'][random(5)];if(tag!==undefined)tags[k]=tag;}
   data._etags=tags;const origin=oldest+random(current-oldest+1);
   records[a]=[pair.adoptElements(data,origin),shared.adoptElements(data,origin)];
  }else{
   const mask=random(16),filter=k=>!!(mask&(1<<keys.indexOf(k)));
   records[c]=[pair.combineElements(records[a][0],records[b][0],{filter}),shared.combineElements(records[a][1],records[b][1],{filter})];
  }
  for(const [p,s] of records){
   assert.deepEqual(p,s);
   assert.deepEqual(pair.collectEtags(p),shared.collectEtags(s));
   for(const k of keys)assert.equal(pair.isImmutableElement(p,k),shared.isImmutableElement(s,k));
   checked++;
  }
  steps++;
 }
}
console.log(JSON.stringify({examples:1000,steps,recordComparisons:checked,status:'pass',seed:'0x49a49b'}));
