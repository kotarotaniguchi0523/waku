// @vitest-environment happy-dom
import {
  StrictMode,
  Suspense,
  act,
  use,
  useLayoutEffect,
  useState,
} from 'react';
import type { ReactElement } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
  ETAGS_HEADER,
  ETAGS_ID,
  IMMUTABLE_ETAG,
} from '../src/lib/utils-isomorphic/etags.js';
import { callServerRsc } from '../src/minimal/client-runtime.js';
import type {} from '../src/lib/global-types.js';
import {
  adoptElements,
  invalidateEtags,
} from '../src/minimal/client-utils/element-etags.js';
import { clearInitialRscEntries } from '../src/minimal/client-utils/initial-rsc-store.js';
import { getDefaultRootStore } from '../src/minimal/client-utils/root-store.js';
import {
  Root_UNSTABLE as Root,
  unstable_combineElements as combineElements,
  unstable_isImmutableElement as isImmutableElement,
  useElementsPromise_UNSTABLE,
  useFetchRsc_UNSTABLE,
  useMergeElements_UNSTABLE,
} from '../src/minimal/client.js';

const testHoisted = vi.hoisted(() => ({
  elements: {} as Record<string, unknown>,
  encode: undefined as undefined | Promise<string>,
}));

vi.mock('react-server-dom-webpack/client', () => ({
  default: {
    createFromFetch: vi.fn(async (response: Promise<Response>) => {
      await response;
      return testHoisted.elements;
    }),
    encodeReply: vi.fn(async () => testHoisted.encode ?? ''),
    createTemporaryReferenceSet: vi.fn(() => new Map()),
  },
}));

const deferred = <T,>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
};
const tags = (value: string) =>
  adoptElements({ page: value, [ETAGS_ID]: { page: value } });

const sentEtags = () => {
  const last = vi.mocked(globalThis.fetch).mock.calls.at(-1);
  return JSON.parse(
    new Headers(last?.[1]?.headers).get(ETAGS_HEADER) ?? 'null',
  );
};

const action = async () => {
  testHoisted.elements = { _value: 'ok' };
  await callServerRsc('actions#do', []);
  return sentEtags();
};

const mount = async (element: ReactElement) => {
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  await act(async () => {
    root.render(element);
  });
  return {
    container,
    unmount: async () => {
      await act(async () => {
        root.unmount();
      });
      container.remove();
    },
  };
};

beforeEach(() => {
  (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
  clearInitialRscEntries();
  testHoisted.elements = { page: 'old', [ETAGS_ID]: { page: 'old' } };
  testHoisted.encode = undefined;
  vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response());
});
afterEach(() => {
  vi.restoreAllMocks();
});

it('does not send an old record from a descendant layout effect on commit', async () => {
  let merge!: ReturnType<typeof useMergeElements_UNSTABLE>;
  let layoutAction: Promise<unknown> | undefined;
  const Probe = () => {
    merge = useMergeElements_UNSTABLE();
    const elements = use(useElementsPromise_UNSTABLE());
    useLayoutEffect(() => {
      if (elements.page === 'new') {
        layoutAction = action();
      }
    }, [elements]);
    return <div>{String(elements.page)}</div>;
  };
  const view = await mount(
    <Root>
      <Suspense fallback="loading">
        <Probe />
      </Suspense>
    </Root>,
  );
  try {
    expect(view.container.textContent).toBe('old');
    expect(await action()).toEqual({ page: 'old' });
    await act(async () => {
      await merge(tags('new'), (_prev, incoming) => incoming);
    });
    expect(view.container.textContent).toBe('new');
    expect([{}, { page: 'new' }]).toContainEqual(await layoutAction);
    expect(await action()).toEqual({ page: 'new' });
  } finally {
    await view.unmount();
  }
});

it('does not publish a pending record after its replacement in Strict Mode', async () => {
  let merge!: ReturnType<typeof useMergeElements_UNSTABLE>;
  const Probe = () => {
    merge = useMergeElements_UNSTABLE();
    return null;
  };
  const view = await mount(
    <StrictMode>
      <Root>
        <Probe />
      </Root>
    </StrictMode>,
  );
  try {
    const pending = deferred<ReturnType<typeof adoptElements>>();
    await act(async () => {
      void merge(pending.promise, (_prev, incoming) => incoming);
    });
    expect(await action()).toEqual({});
    await act(async () => {
      await merge(tags('new'), (_prev, incoming) => incoming);
    });
    expect(await action()).toEqual({ page: 'new' });
    await act(async () => {
      pending.resolve(tags('late'));
    });
    expect(await action()).toEqual({ page: 'new' });
  } finally {
    await view.unmount();
  }
});

it('does not send pre-invalidation validators after a hidden Root is revealed', async () => {
  const gate = deferred<void>();
  let setHidden!: (value: boolean) => void;
  const Child = ({ hidden }: { hidden: boolean }) => {
    use(useElementsPromise_UNSTABLE());
    if (hidden) {
      use(gate.promise);
    }
    return <div>visible</div>;
  };
  const App = () => {
    const [hidden, set] = useState(false);
    setHidden = set;
    return (
      <Suspense fallback="hidden">
        <Root>
          <Child hidden={hidden} />
        </Root>
      </Suspense>
    );
  };
  const view = await mount(<App />);
  try {
    expect(await action()).toEqual({ page: 'old' });
    await act(async () => {
      setHidden(true);
    });
    expect(view.container.textContent).toContain('hidden');
    expect(getDefaultRootStore()).toBeUndefined();
    invalidateEtags();
    await act(async () => {
      setHidden(false);
      gate.resolve();
    });
    expect(await action()).toEqual({});
  } finally {
    await view.unmount();
  }
});

it('filters validators of old and late responses but keeps fresh slot provenance', async () => {
  let fetchRsc!: ReturnType<typeof useFetchRsc_UNSTABLE>;
  const Probe = () => {
    fetchRsc = useFetchRsc_UNSTABLE();
    return null;
  };
  const view = await mount(<Probe />);
  try {
    testHoisted.elements = {
      initial: 'old',
      [ETAGS_ID]: { initial: IMMUTABLE_ETAG },
    };
    const old = await fetchRsc('old');
    const wait = deferred<Response>();
    vi.mocked(globalThis.fetch).mockReturnValueOnce(wait.promise);
    const pending = fetchRsc('late');
    invalidateEtags();
    testHoisted.elements = { late: 'late', [ETAGS_ID]: { late: 'late' } };
    wait.resolve(new Response());
    const late = await pending;
    testHoisted.elements = { fresh: 'fresh', [ETAGS_ID]: { fresh: 'fresh' } };
    const fresh = await fetchRsc('fresh');
    const mixed = combineElements(combineElements(old, late), fresh);
    expect(isImmutableElement(mixed, 'initial')).toBe(true);
    testHoisted.elements = {};
    await fetchRsc('next', undefined, { unstable_base: mixed });
    expect(sentEtags()).toEqual({ fresh: 'fresh' });
  } finally {
    await view.unmount();
  }
});

it('does not send invalidated validators when a POST finishes encoding after HMR', async () => {
  const view = await mount(
    <Root>
      <div />
    </Root>,
  );
  try {
    expect(await action()).toEqual({ page: 'old' });
    const wait = deferred<string>();
    testHoisted.encode = wait.promise;
    const pending = action();
    invalidateEtags();
    wait.resolve('');
    expect(await pending).toEqual({});
  } finally {
    await view.unmount();
  }
});

it('invalidates the actual validators of both mounted Roots', async () => {
  const first = await mount(
    <Root initialRscPath="first">
      <div />
    </Root>,
  );
  testHoisted.elements = { page: 'second', [ETAGS_ID]: { page: 'second' } };
  const second = await mount(
    <Root initialRscPath="second">
      <div />
    </Root>,
  );
  try {
    expect(await action()).toEqual({ page: 'second' });
    invalidateEtags();
    expect(await action()).toEqual({});
    await second.unmount();
    expect(await action()).toEqual({});
  } finally {
    await first.unmount();
  }
});

it('does not claim ETags from an embedded SSR stream consumed after invalidation', async () => {
  invalidateEtags();
  globalThis.__WAKU_INITIAL_RSC__ = {
    response: Promise.resolve(new Response()),
  };
  const view = await mount(
    <Root>
      <div />
    </Root>,
  );
  try {
    expect(await action()).toEqual({});
  } finally {
    await view.unmount();
    globalThis.__WAKU_INITIAL_RSC__ = undefined;
  }
});
