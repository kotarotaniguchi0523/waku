import {
  encodePath,
  getPathMapping,
  getPathMappingFromSegments,
  getPathSegments,
} from '../isomorphic-utils/path-spec.js';
import type { PathSpec } from '../isomorphic-utils/path-spec.js';
import type { RuntimeConfig, SliceConfig } from './config.js';
import { assertNonReservedSlotId } from './element-ids.js';

const is404 = (pathSpec: PathSpec) =>
  pathSpec.length === 1 &&
  pathSpec[0]!.type === 'literal' &&
  pathSpec[0]!.name === '404';

export type ConfigRegistry = ReturnType<typeof createConfigRegistry>;

export function createConfigRegistry(
  getConfigs: () => Promise<Iterable<RuntimeConfig>>,
) {
  let cached:
    | {
        configs: RuntimeConfig[];
        slices: SliceConfig[];
        has404: boolean;
      }
    | undefined;

  const initialize = async () => {
    const configs = Array.from(await getConfigs());
    const slices: SliceConfig[] = [];
    configs.forEach((item) => {
      if (item.type === 'route') {
        Object.keys(item.elements).forEach(assertNonReservedSlotId);
      } else if (item.type === 'slice') {
        if (item.isStatic && item.pathSpec) {
          throw new Error(
            `defineRouter: static slice "${item.id}" cannot have a pathSpec`,
          );
        }
        slices.push(item);
      }
    });
    const has404 = configs.some(
      (item) => item.type === 'route' && is404(item.pathSpec),
    );
    cached = { configs, slices, has404 };
  };

  const getRegistry = () => {
    if (!cached) {
      throw new Error('defineRouter: configs not initialized');
    }
    return cached;
  };

  const getAll = () => getRegistry().configs;
  const getSlices = () => getRegistry().slices;

  const findPathConfig = (routePath: string) => {
    const configs = getAll();
    const segments = getPathSegments(routePath);
    if (!segments) {
      return undefined;
    }
    return configs.find(
      (item): item is typeof item & { type: 'route' | 'api' } =>
        (item.type === 'route' || item.type === 'api') &&
        !!getPathMappingFromSegments(item.pathSpec, segments),
    );
  };

  const findSliceConfig = (
    sliceId: string,
  ):
    | { sliceConfig: SliceConfig; params?: Record<string, string | string[]> }
    | undefined => {
    const slicePath = '/' + encodePath(sliceId);
    for (const item of getSlices()) {
      if (item.id === sliceId) {
        return { sliceConfig: item };
      }
      if (item.pathSpec) {
        const params = getPathMapping(item.pathSpec, slicePath);
        if (params) {
          return { sliceConfig: item, params };
        }
      }
    }
    return undefined;
  };

  return {
    initialize,
    getAll,
    getSlices,
    has404: () => getRegistry().has404,
    findPathConfig,
    findSliceConfig,
  };
}
