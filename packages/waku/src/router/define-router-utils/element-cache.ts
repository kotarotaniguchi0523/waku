import type { ReactNode } from 'react';
import type { Unstable_ElementSource as ElementSource } from 'waku/minimal/server';
import { deserializeRsc, serializeRsc } from 'waku/server';
import { runImmutableRender } from './request-store.js';

const bytesToBase64 = (bytes: Uint8Array) => {
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary);
};

const base64ToBytes = (base64: string) =>
  Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));

type CacheId = string;

export function createElementCache(onSerialize?: (cacheId: CacheId, data: string) => void) {
  const cache = new Map<CacheId, Promise<Uint8Array>>();
  let preloaded: Record<CacheId, string> | undefined;
  const has = (cacheId: CacheId) =>
    cache.has(cacheId) || Boolean(preloaded && Object.hasOwn(preloaded, cacheId));
  return {
    preload: (entries: Record<CacheId, string>) => {
      preloaded = entries;
    },
    has,
    get: (cacheId: CacheId) => {
      let entry = cache.get(cacheId);
      if (!entry && preloaded && Object.hasOwn(preloaded, cacheId)) {
        entry = Promise.resolve(base64ToBytes(preloaded[cacheId]!));
        cache.set(cacheId, entry);
        delete preloaded[cacheId];
      }
      return entry?.then((result) => deserializeRsc(result) as Promise<ReactNode>);
    },
    set: async (cacheId: CacheId, render: ElementSource['render']) => {
      if (has(cacheId)) {
        return;
      }
      const entry = runImmutableRender(cacheId, async () => serializeRsc(await render())).catch(
        (error) => {
          if (cache.get(cacheId) === entry) {
            cache.delete(cacheId);
          }
          throw error;
        },
      );
      cache.set(cacheId, entry);
      const result = await entry;
      onSerialize?.(cacheId, bytesToBase64(result));
    },
  };
}

export type ElementCache = ReturnType<typeof createElementCache>;

export function cacheElementSource(
  source: ElementSource,
  cacheId: CacheId,
  cache: ElementCache,
  populate = true,
): ElementSource {
  return source.immutable
    ? {
        ...source,
        render: async () => {
          if (!cache.has(cacheId)) {
            if (!populate) {
              return source.render();
            }
            await cache.set(cacheId, source.render);
          }
          return cache.get(cacheId);
        },
      }
    : source;
}

const getSlotCacheId = (slotId: string): CacheId => `slot/${slotId}`;
export const getSlotCacheIdForTest = getSlotCacheId;

export function getElementCacheId(slotId: string, source: ElementSource & { cacheKey?: string }) {
  return source.cacheKey === undefined ? getSlotCacheId(slotId) : `key/${source.cacheKey}`;
}
