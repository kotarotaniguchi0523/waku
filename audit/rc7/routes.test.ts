import assert from 'node:assert/strict';
import { gen, property } from '@anomaly/tear/pbt';
import { propTest } from '@anomaly/tear/pbt/node';
import { encodeRscPath, decodeRscPath } from '../../packages/waku/src/lib/utils-isomorphic/rsc-path.ts';
import { buildRouteHref } from '../../packages/waku/src/router/isomorphic-utils/build-route-href.ts';
import { matchRouteParams } from '../../packages/waku/src/router/isomorphic-utils/match-route-params.ts';
const opts = {maxRuns: 2000, seed: 2510};
propTest('RSC path round trip', opts, property(gen.array(gen.constantFrom('a','/','_','é','%','.', '😀'),{maxLength:20}), (parts) => {
 const p = parts.join(''); assert.equal(decodeRscPath(encodeRscPath(p)),p);
}));
propTest('named slug round trip including object prototype names', opts, property(gen.constantFrom('id','constructor','toString','__proto__'),gen.constantFrom('a','é','a/b','%',' '),(name,value)=>{
 const pattern = '/item/['+name+']'; const href = buildRouteHref(pattern,{[name]:value}); const actual = matchRouteParams(pattern,href);
 assert.ok(actual && Object.hasOwn(actual,name), JSON.stringify({pattern,href,actual})); assert.equal(actual[name],value);
}));
propTest('named wildcard round trip including object prototype names', opts, property(gen.constantFrom('id','constructor','toString','__proto__'),gen.array(gen.constantFrom('a','é','a/b','%',' '),{minLength:1,maxLength:4}),(name,values)=>{
 const pattern = '/item/[...'+name+']'; const href = buildRouteHref(pattern,{[name]:values}); const actual = matchRouteParams(pattern,href);
 assert.ok(actual && Object.hasOwn(actual,name), JSON.stringify({pattern,href,actual,prototype: Object.getPrototypeOf(actual)})); assert.deepEqual(actual[name],values);
}));
