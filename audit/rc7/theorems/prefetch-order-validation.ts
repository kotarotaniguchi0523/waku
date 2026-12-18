import assert from 'node:assert/strict';
import { createPrefetchManager } from '../../../packages/waku/src/router/client-core-utils/prefetch-cache.ts';
import { buildElements } from '../../../packages/waku/src/lib/utils-server/build-elements.ts';
import {
  adoptElements,
  collectEtags,
} from '../../../packages/waku/dist/minimal/client-utils/element-etags.js';
import {
  ETAGS_ID,
  IMMUTABLE_ETAG,
} from '../../../packages/waku/src/lib/utils-isomorphic/etags.ts';

type Elements = Record<string, unknown>;
const deferred = () => {
  let resolve!: (value: Elements) => void;
  const promise = new Promise<Elements>((r) => {
    resolve = r;
  });
  return { promise, resolve };
};
const flush = async () => {
  for (let i = 0; i < 8; i++) await Promise.resolve();
};
const response = (value: string) =>
  adoptElements({
    shell: 'immutable shell',
    page: value,
    [ETAGS_ID]: { shell: IMMUTABLE_ETAG, page: value },
  });
const originalNow = Date.now;
let now = 1000;
Date.now = () => now;
try {
  const manager = createPrefetchManager();
  const a = deferred(),
    b = deferred();
  manager.prefetch('/p', 'q=1', () => a.promise, { ttl: 1 });
  now++;
  manager.prefetch('/p', 'q=1', () => b.promise, { ttl: 10 });
  b.resolve(response('new'));
  await flush();
  a.resolve(response('old'));
  await flush();
  const cached = manager.get('/p', 'q=1')!.resolved!;
  const base = manager.getElements('/p')!;
  assert.equal(cached.page, 'new');
  assert.equal(base.page, 'old');
  assert.deepEqual(collectEtags(cached), {
    shell: IMMUTABLE_ETAG,
    page: 'new',
  });
  assert.deepEqual(collectEtags(base), { shell: IMMUTABLE_ETAG, page: 'old' });
  let renders = 0;
  let staticRenders = 0;
  const sources = {
    shell: {
      immutable: true,
      render: () => {
        staticRenders++;
        return 'immutable shell';
      },
    },
    page: {
      getEtag: async () => 'new',
      render: () => {
        renders++;
        return 'new';
      },
    },
  };
  // A current base avoids rendering. The old coherent base causes one render.
  const fresh = await buildElements(collectEtags(cached), sources);
  assert.deepEqual(fresh.elements, {});
  assert.equal(renders, 0);
  manager.expire(() => false);
  assert.equal(manager.get('/p', 'q=1'), undefined);
  manager.prefetch(
    '/p',
    'q=1',
    async (retained) => {
      const patch = await buildElements(collectEtags(retained!), sources);
      return adoptElements({ ...patch.elements, [ETAGS_ID]: patch.etags });
    },
    { ttl: 10 },
  );
  const revalidated = await manager.get('/p', 'q=1')!.promise;
  assert.equal(revalidated.page, 'new');
  assert.equal(revalidated.shell, 'immutable shell');
  assert.deepEqual(collectEtags(revalidated), {
    shell: IMMUTABLE_ETAG,
    page: 'new',
  });
  assert.equal(renders, 1);
  assert.equal(staticRenders, 0);
  console.log(
    'PASS: query reuse=new; path base=old with matching old tag; revalidation=new; dynamic extra render=1; immutable renders=0',
  );
  // A mutation may invalidate a pending entry; a late response must not restore query reuse.
  const late = deferred();
  manager.prefetch('/p', 'q=2', () => late.promise, undefined);
  manager.expire(() => false);
  late.resolve(response('old'));
  await flush();
  assert.equal(manager.get('/p', 'q=2'), undefined);
  console.log(
    'PASS: late pre-mutation response cannot restore invalidated query entry',
  );
} finally {
  Date.now = originalNow;
}
