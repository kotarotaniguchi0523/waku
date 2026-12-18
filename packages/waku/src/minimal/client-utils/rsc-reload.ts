import { invalidateEtags } from './element-etags.js';
import { clearInitialRscEntries } from './initial-rsc-store.js';
import { getDefaultRootStore } from './root-store.js';
import type { RootStore } from './root-store.js';

type Unregister = () => void;

export type RegisterRscReloadListener = (
  listener: () => void,
  options?: { replace?: boolean },
) => Unregister;

type RootReload = {
  fallback?: () => void;
  replacement?: () => void;
  mounted: boolean;
};

const rootReloads = new WeakMap<RootStore, RootReload>();

const replaceRscReloadListener = (
  previous: (() => void) | undefined,
  listener: (() => void) | undefined,
) => {
  const listeners = (globalThis.__WAKU_RSC_RELOAD_LISTENERS__ ||= []);
  const index = previous ? listeners.indexOf(previous) : -1;
  if (listener) {
    if (index === -1) {
      listeners.push(listener);
    } else {
      listeners.splice(index, 1, listener);
    }
  } else if (index !== -1) {
    listeners.splice(index, 1);
  }
};

const activateDefaultRscReloadListener = (): void => {
  const store = getDefaultRootStore();
  const reload = store && rootReloads.get(store);
  globalThis.__WAKU_REFETCH_RSC__ = reload?.replacement ?? reload?.fallback;
};

let dispatching = false;

export function reloadRsc(): void {
  invalidateEtags();
  clearInitialRscEntries();
  const previous = dispatching;
  dispatching = true;
  try {
    const listeners = globalThis.__WAKU_RSC_RELOAD_LISTENERS__;
    listeners?.slice().forEach((listener, index) => {
      if (listeners[index] === listener || listeners.includes(listener)) {
        listener();
      }
    });
  } finally {
    dispatching = previous;
  }
}

const createRscReloadListener =
  (listener: () => void): Unregister =>
  () => {
    if (!dispatching) {
      invalidateEtags();
      clearInitialRscEntries();
    }
    listener();
  };

const addRscReloadListener = (listener: () => void): Unregister => {
  const listeners = (globalThis.__WAKU_RSC_RELOAD_LISTENERS__ ||= []);
  listeners.push(listener);
  return () => {
    const index = listeners.indexOf(listener);
    if (index !== -1) {
      listeners.splice(index, 1);
    }
  };
};

export function registerRootRscReloadListener(
  store: RootStore,
  listener: () => void,
  options?: { replace?: boolean },
): Unregister {
  if (!options?.replace) {
    // Each registration needs its own identity, even for the same callback.
    return addRscReloadListener(() => listener());
  }

  const rootReload = rootReloads.get(store) ?? { mounted: false };
  rootReloads.set(store, rootReload);
  const registered = createRscReloadListener(listener);
  const previous = rootReload.replacement ?? rootReload.fallback;
  rootReload.replacement = registered;
  replaceRscReloadListener(previous, registered);
  if (getDefaultRootStore() === store) {
    globalThis.__WAKU_REFETCH_RSC__ = registered;
  }
  return () => {
    if (rootReload.replacement === registered) {
      delete rootReload.replacement;
      replaceRscReloadListener(
        registered,
        rootReload.mounted ? rootReload.fallback : undefined,
      );
      if (!rootReload.mounted) {
        rootReloads.delete(store);
      }
      activateDefaultRscReloadListener();
    }
  };
}

export function registerRootReload(
  store: RootStore,
  fallback: () => void,
): Unregister {
  const rootReload = rootReloads.get(store) ?? { mounted: false };
  const registered = createRscReloadListener(fallback);
  rootReload.fallback = registered;
  rootReload.mounted = true;
  rootReloads.set(store, rootReload);
  const current = rootReload.replacement ?? registered;
  const listeners = (globalThis.__WAKU_RSC_RELOAD_LISTENERS__ ||= []);
  if (!listeners.includes(current)) {
    listeners.push(current);
  }
  activateDefaultRscReloadListener();
  return () => {
    const current = rootReload.replacement ?? rootReload.fallback;
    replaceRscReloadListener(current, undefined);
    rootReload.mounted = false;
    delete rootReload.fallback;
    if (!rootReload.replacement) {
      rootReloads.delete(store);
    }
    activateDefaultRscReloadListener();
  };
}
