export const ROUTER_METADATA = {
  moduleIdsByPrefetchRegExp: 'defineRouter:moduleIdsByPrefetchRegExp',
  staticRouterDefinitionByRoutePath: 'defineRouter:staticRouterDefinitionByRoutePath',
  staticElementIds: 'defineRouter:staticElementIds',
  staticHandlerRoutePaths: 'defineRouter:staticHandlerRoutePaths',
} as const;

export function getCachedElementMetadataKey(cacheId: string) {
  return 'defineRouter:cachedElements/' + cacheId;
}
