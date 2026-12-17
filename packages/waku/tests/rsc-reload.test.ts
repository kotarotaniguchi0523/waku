import { expect, it, vi } from 'vitest';
import type { RootStore } from '../src/minimal/client-utils/root-store.js';
import {
  registerRootRscReloadListener,
  reloadRsc,
} from '../src/minimal/client-utils/rsc-reload.js';

const store: RootStore = {
  setElements: vi.fn(),
  fetchRsc: vi.fn(),
  rscEnhancers: [],
};

it('continues notifying other listeners after a listener removes itself', () => {
  const next = vi.fn();
  const stop = registerRootRscReloadListener(store, () => stop());
  const stopNext = registerRootRscReloadListener(store, next);
  try {
    reloadRsc();
    expect(next).toHaveBeenCalledTimes(1);
  } finally {
    stop();
    stopNext();
  }
});

it('defers a removed and re-registered callback until the next reload', () => {
  const next = vi.fn();
  const stop = registerRootRscReloadListener(store, () => {
    stopNext();
    stopNext = registerRootRscReloadListener(store, next);
  });
  let stopNext = registerRootRscReloadListener(store, next);
  try {
    reloadRsc();
    expect(next).not.toHaveBeenCalled();
    stop();
    reloadRsc();
    expect(next).toHaveBeenCalledTimes(1);
  } finally {
    stop();
    stopNext();
  }
});
