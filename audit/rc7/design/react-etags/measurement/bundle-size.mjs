import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { gzipSync, brotliCompressSync, constants } from 'node:zlib';
const root = process.argv[2];
const walk = path => readdirSync(path,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(join(path,e.name)):e.name.endsWith('.js')?[join(path,e.name)]:[]);
const files=walk(root).sort().map(name=>{const b=readFileSync(name);return {name:relative(root,name),raw:b.length,gzip:gzipSync(b,{level:9}).length,brotli:brotliCompressSync(b,{params:{[constants.BROTLI_PARAM_QUALITY]:11}}).length}});
console.log(JSON.stringify({count:files.length,...Object.fromEntries(['raw','gzip','brotli'].map(k=>[k,files.reduce((s,f)=>s+f[k],0)])),files},null,2));
