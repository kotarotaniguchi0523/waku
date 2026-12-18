import {build} from 'vite'
import {writeFileSync} from 'node:fs'
import {gzipSync,brotliCompressSync} from 'node:zlib'
for(const minify of [false,true]){
const result=await build({configFile:false,logLevel:'error',esbuild:{jsx:'automatic'},build:{write:false,minify,rollupOptions:{input:'src/minimal/client.ts',preserveEntrySignatures:'strict',external:/^(react|react-server-dom-webpack|@vitejs)(\/|$)/}}})
const s=result.output.map(x=>x.code).join('')
writeFileSync(''+process.argv[2]+minify+'.js',s)
console.log(minify,s.length,gzipSync(s,{level:9}).length,brotliCompressSync(s).length,s.match(/etagEpoch|\.epoch|\.stale|dispatching|RELOAD_LISTENERS/g)?.length??0)
}
