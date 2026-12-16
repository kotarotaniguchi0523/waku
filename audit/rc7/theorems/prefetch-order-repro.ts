import assert from 'node:assert/strict';
import { createPrefetchManager } from '../../../packages/waku/src/router/client-core-utils/prefetch-cache.ts';

const manager = createPrefetchManager();
const deferred = () => {
  let resolve!: (value: Record<string, unknown>) => void;
  const promise = new Promise<Record<string, unknown>>(r => { resolve = r; });
  return { promise, resolve };
};
const first = deferred(), second = deferred();
const originalNow = Date.now;
let now = 1000;
Date.now = () => now;
try {
  manager.prefetch('/p', 'a', () => first.promise, { ttl: 1 });
  now += 1;
  manager.prefetch('/p', 'a', () => second.promise, { ttl: 1 });
  const flush = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };
  second.resolve({ page: 'new' });
  await flush();
  assert.equal(manager.getElements('/p')?.page, 'new');
  first.resolve({ page: 'old' });
  await flush();
  assert.equal(manager.getElements('/p')?.page, 'old');
  assert.equal(manager.get('/p', 'a')?.resolved?.page, 'new');
  console.log('Confirmed: path store=old, query entry=new');
} finally {
  Date.now = originalNow;
}
