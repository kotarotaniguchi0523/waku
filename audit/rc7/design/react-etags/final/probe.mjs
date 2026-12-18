import {Window} from 'happy-dom';
import {readFileSync,writeFileSync,unlinkSync} from 'node:fs';
import assert from 'node:assert/strict';
const window=new Window();Object.assign(globalThis,{window,document:window.document});
const {createRoot}=await import('react-dom/client');
const {flushSync}=await import('react-dom');
const {createElement:h}=await import('react');
const file='./prod-check.mjs';
writeFileSync(file,readFileSync(process.argv[2],'utf8').replace('"react-server-dom-webpack/client"','"./prod-flight.mjs"'));
writeFileSync('prod-flight.mjs',`export default {createTemporaryReferenceSet:()=>new Map(),encodeReply:async()=>'',createFromFetch:async(r,o)=>{await r;globalThis.action=o.callServer;return globalThis.payload}}`);
try{
const {Root_UNSTABLE:Root,useMergeElements_UNSTABLE:useMerge,useFetchRsc_UNSTABLE:useFetch}=await import(file);
globalThis.fetch=async()=>new Response();globalThis.payload={};
let merge;
function Probe(){merge=useMerge();return null}
const held=[], refs=[];
const tick=()=>new Promise(r=>setImmediate(r));
async function sample(){
const marker=new Array(8192).fill(7);
refs.push(new WeakRef(marker));
const enhancer=next=>{if(!marker.length)throw Error();return next};
const root=createRoot(document.createElement('div'));
flushSync(()=>root.render(h(Root,{rscEnhancers:[enhancer]},h(Probe))));
await tick();
const item=Promise.withResolvers();
held.push(item);
flushSync(()=>{process.argv[3]==="default"?merge(item.promise):process.argv[3]==="isolated"?merge({},()=>item.promise):merge(item.promise,(_,v)=>v)});
await tick();root.unmount();merge=null;
}
async function gc(){for(let j=0;j<5;j++){await tick();global.gc()}return process.memoryUsage().heapUsed}
for(let i=0;i<10;i++)await sample();
held.splice(0);refs.splice(0);
const base=await gc();
for(let i=0;i<200;i++)await sample();
const pending=await gc();
const alive=()=>refs.filter(r=>r.deref()).length;
const count=alive();
for(const x of held)x.resolve({});
await tick();const settled=await gc();
console.log(process.argv[2],process.argv[3],count,alive(),pending-base,settled-base);
}finally{unlinkSync(file);unlinkSync('prod-flight.mjs')}
