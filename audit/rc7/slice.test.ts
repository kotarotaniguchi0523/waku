import assert from 'node:assert/strict';
import { gen, property } from '@anomaly/tear/pbt';
import { propTest } from '@anomaly/tear/pbt/node';
import { createSliceCache } from '../../packages/waku/src/router/client-core-utils/slice-cache.ts';
type Elements = Record<string, unknown>;
const defer = () => {
  let resolve!: (v: Elements) => void;
  const promise = new Promise<Elements>((r) => {
    resolve = r;
  });
  return { promise, resolve };
};
const flush = async () => {
  for (let i = 0; i < 6; i++) await Promise.resolve();
};
propTest(
  'replacement ignores stale success in either settlement order',
  { maxRuns: 300, seed: 2510 },
  property(
    gen.bool(),
    gen.constantFrom('a', 'b', 'x/y'),
    async (newFirst, id) => {
      const old = defer(),
        fresh = defer();
      let calls = 0;
      const seen: unknown[] = [];
      const cache = createSliceCache(
        () => (++calls === 1 ? old : fresh).promise,
      );
      const merge = async (data: Elements) => {
        seen.push(data);
        return data;
      };
      cache.fetchSlice(id, merge);
      cache.fetchSlice(id, merge, true);
      assert.equal(calls, 2);
      if (newFirst) {
        fresh.resolve({ value: 'fresh' });
        await flush();
        old.resolve({ value: 'old' });
      } else {
        old.resolve({ value: 'old' });
        await flush();
        assert.equal(cache.getInFlightSliceCount(), 1);
        fresh.resolve({ value: 'fresh' });
      }
      await flush();
      assert.deepEqual(seen, [{ value: 'fresh' }]);
      assert.equal(cache.getInFlightSliceCount(), 0);
    },
  ),
);
