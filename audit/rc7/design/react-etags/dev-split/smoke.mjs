import {Window} from 'happy-dom';
import {readFileSync,writeFileSync,unlinkSync} from 'node:fs';
import assert from 'node:assert/strict';
const window=new Window();Object.assign(globalThis,{window,document:window.document});
const {createRoot}=await import('react-dom/client');
const {flushSync}=await import('react-dom');
const {createElement:h}=await import('react');
const file='./prod-check.mjs';
writeFileSync(file,readFileSync('finaltrue.js','utf8').replace('"react-server-dom-webpack/client"','"./prod-flight.mjs"'));
writeFileSync('prod-flight.mjs',`export default {createTemporaryReferenceSet:()=>new Map(),encodeReply:async()=>'',createFromFetch:async(r,o)=>{await r;globalThis.action=o.callServer;return globalThis.payload}}`);
try{
const {Root_UNSTABLE:Root,useMergeElements_UNSTABLE:useMerge,useFetchRsc_UNSTABLE:useFetch}=await import(file);
let header,merge,get;
globalThis.fetch=async(_,opts)=>{header=JSON.parse(opts.headers['X-Waku-Etags']);return new Response()};
globalThis.payload={page:1,_etags:{page:'old'}};
function Probe(){merge=useMerge();get=useFetch();return null}
const root=createRoot(document.createElement('div'));
flushSync(()=>root.render(h(Root,null,h(Probe))));
const tick=()=>new Promise(r=>setTimeout(r,10));await tick();
async function check(expected){globalThis.payload={_value:'ok'};await action('actions#do',[]);assert.deepEqual(header,expected)}
await check({page:'old'});
const a=Promise.withResolvers();
flushSync(()=>{void merge(a.promise,(_,v)=>v)});await tick();await check({});
globalThis.payload={page:2,_etags:{page:'new'}};
const next=await get('fresh');
flushSync(()=>{void merge(next,(_,v)=>v)});await tick();await check({page:'new'});
a.resolve({});await tick();await check({page:'new'});
await get('again',undefined,{unstable_base:next});assert.deepEqual(header,{page:'new'});
root.unmount();await check({});console.log('6 passed')
}finally{unlinkSync(file);unlinkSync('prod-flight.mjs')}
