import {chromium} from '@playwright/test';
import {spawn} from 'node:child_process';
import {cpSync,mkdirSync,writeFileSync,createWriteStream,rmSync,readFileSync,symlinkSync} from 'node:fs';
import {resolve} from 'node:path';
const variants=['base','layout','full'], fixture=resolve('e2e/fixtures/cache-tag');
const servers=[], raw=[];
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const median=a=>a.toSorted((a,b)=>a-b)[Math.floor(a.length/2)];
let browser;
try{
 for(let i=0;i<variants.length;i++){
  const v=variants[i],port=15490+i,dir=resolve(fixture,'.measure-'+v);
  rmSync(dir,{recursive:true,force:true});mkdirSync(dir,{recursive:true});
  cpSync('/tmp/measure-results/'+v+'-cache-tag',resolve(dir,'dist'),{recursive:true});
  cpSync(resolve(fixture,'package.json'),resolve(dir,'package.json'));
  symlinkSync(resolve(fixture,'node_modules'),resolve(dir,'node_modules'),'dir');
  const cp=spawn(process.execPath,[resolve(dir,'dist','serve-node.js')],{cwd:dir,env:{...process.env,PORT:String(port),HOST:'127.0.0.1'},stdio:['ignore','pipe','pipe']});
  cp.stdout.pipe(createWriteStream('/tmp/measure-results/'+v+'-nav-server.log')); cp.stderr.pipe(createWriteStream('/tmp/measure-results/'+v+'-nav-server.err'));
  const url='http://127.0.0.1:'+port;
  servers.push({v,url,cp});
  for(let retry=0;;retry++){if(retry===100||cp.exitCode!==null)throw Error('server startup '+v);try{const r=await fetch(url);if(r.ok)break;}catch{}await sleep(100);}
 }
 browser=await chromium.launch({headless:true});
 console.log('Chromium',browser.version());
 for(let round=0;round<7;round++) for(let i=0;i<3;i++){
  const {v,url}=servers[(i+round)%3];
  const context=await browser.newContext(),page=await context.newPage();
  const reqs=[],errors=[],scripts=new Set(); let docs=0;
  page.on('pageerror',err=>errors.push(String(err)));
  page.on('request',req=>{if(req.isNavigationRequest())docs++; if(req.url().includes('/RSC/'))reqs.push({url:req.url(),etag:req.headers()['x-waku-etags']});});
  page.on('response',res=>{if(res.ok() && res.url().includes('/assets/') && res.url().endsWith('.js')) scripts.add(new URL(res.url()).pathname.slice(1));});
  await page.goto(url);
  await page.waitForFunction(()=>Object.keys(document.querySelector('[data-testid="to-cached"]')??{}).some(k=>k.startsWith('__reactFiber')),null,{timeout:20000});
  const expected=JSON.parse(readFileSync('/tmp/measure-results/'+v+'-size.json')).files.find(x=>x.name.startsWith('assets/index-')).name;
  if(!scripts.has(expected))throw Error('wrong asset '+v+': '+JSON.stringify([...scripts]));
  const go=async(from,to)=>{
   await page.evaluate(({from,to})=>{
    window.__measure=new Promise((resolve,reject)=>{
     const target=document.querySelector('[data-testid="'+from+'"]');
     const onClick=()=>{
      const start=performance.now();
      const timer=setTimeout(()=>{observer.disconnect();reject(Error('timeout '+to));},10000);
      const finish=()=>{if(document.querySelector('[data-testid="'+to+'"]')){observer.disconnect();clearTimeout(timer);resolve(performance.now()-start);}};
      const observer=new MutationObserver(finish);observer.observe(document.body,{childList:true,subtree:true,attributes:true});queueMicrotask(finish);
     };
     target.addEventListener('click',onClick,{once:true,capture:true});
    });
   },{from,to});
   await page.getByTestId(from).click();
   return await page.evaluate(()=>window.__measure);
  };
  const samples=[];
  for(let j=0;j<30;j++){
    const cached=await go('to-cached','cached-content'),home=await go('to-home','home-heading');
    if(j>=10)samples.push({cached,home});
  }
  if(errors.length||docs!==1||reqs.length===0)throw Error(JSON.stringify({errors,docs,requests:reqs.length}));
  raw.push({v,round,samples,requests:reqs.length,tagged:reqs.filter(r=>r.etag&&r.etag!=='{}').length,asset:expected});
  console.log(v,round,median(samples.map(x=>x.cached)).toFixed(3),median(samples.map(x=>x.home)).toFixed(3),reqs.length);
  await context.close();
 }
 const stats=variants.map(v=>{
  const runs=raw.filter(x=>x.v===v);const calc=key=>{const values=runs.map(r=>median(r.samples.map(x=>x[key])));const m=median(values);return {median:m,min:Math.min(...values),max:Math.max(...values),mad:median(values.map(x=>Math.abs(x-m))),runs:values};};
  return {variant:v,cached:calc('cached'),home:calc('home'),requests:runs.map(r=>r.requests),tagged:runs.map(r=>r.tagged)};
 });
 writeFileSync('/tmp/measure-results/nav-results.json',JSON.stringify({raw,stats},null,2));console.log(JSON.stringify(stats));
}finally{await browser?.close();for(const s of servers)s.cp.kill();}
