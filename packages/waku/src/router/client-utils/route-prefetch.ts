import { preloadModule } from 'react-dom';
import type {
  PrefetchOptions,
  RouterCache,
} from '../client-core-utils/caches.js';
import type { RouteProps } from '../isomorphic-utils/route-path.js';

export function preloadRouteModules(path: string) {
  const prefetch = globalThis.__WAKU_ROUTER_PREFETCH__;
  if (typeof prefetch === 'function') {
    const nonce = document.querySelector<HTMLMetaElement>(
      'meta[property="csp-nonce"]',
    )?.nonce;
    prefetch(path, (id) => {
      preloadModule(id, { as: 'script', ...(nonce ? { nonce } : {}) });
    });
  }
}

export function prefetchRouteUnlessReusable(
  cache: RouterCache,
  route: RouteProps,
  options: PrefetchOptions | undefined,
  getElements: (() => Record<string, unknown>) | undefined,
) {
  const elements = getElements?.();
  if (elements && cache.canReuseStaticRoute(route, elements)) {
    return;
  }
  cache.prefetchRoute(route, options);
}
