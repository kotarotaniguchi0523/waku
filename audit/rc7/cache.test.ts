import assert from 'node:assert/strict';
import { gen, property } from '@anomaly/tear/pbt';
import { propTest } from '@anomaly/tear/pbt/node';
import { createPrefetchManager } from '../../packages/waku/src/router/client-core-utils/prefetch-cache.ts';
propTest('once skips a route with another query still in flight after rejection', {maxRuns:200,seed:2510}, property(gen.bool(),gen.constantFrom('/p','/blog','/a/b'), async (reverse,path)=>{
 const manager=createPrefetchManager();
 let rejectA!: (reason:unknown)=>void;
 const q1=reverse?'q=b':'q=a',q2=reverse?'q=a':'q=b';
 manager.prefetch(path,q1,()=>new Promise((_,reject)=>{rejectA=reject}),{mode:'always'});
 manager.prefetch(path,q2,()=>new Promise(()=>{}),{mode:'always'});
 rejectA(new Error('network'));
 await Promise.resolve(); await Promise.resolve();
 assert.ok(manager.get(path,q2));
 let calls=0;
 manager.prefetch(path,'q=c',()=>{calls++;return new Promise(()=>{})},{mode:'once'});
 assert.equal(calls,0);
}));
