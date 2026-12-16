import { choice, expect, host, test, type Choice } from '@anomaly/tear/mbt';
import { createSliceCache } from '../../packages/waku/src/router/client-core-utils/slice-cache.ts';

type Elements = Record<string, unknown>;
type Action = { op: 'start'; replace: boolean } | { op: 'resolve'; id: number };
type Request = { id: number; replace: boolean; callers: number[] };
type State = {
  nextCaller: number;
  requests: Request[];
  current: number | null;
  pending: number[];
  merged: string[];
};

const slice = host({
  open: () => {
    const pending = new Map<number, (value: Elements) => void>();
    let nextRequest = 0;
    const cache = createSliceCache(
      () =>
        new Promise<Elements>((resolve) => {
          pending.set(nextRequest++, resolve);
        }),
    );
    return { cache, pending, nextCaller: 0, merged: [] as string[] };
  },
  act: async (app, action: Action) => {
    if (action.op === 'start') {
      const caller = app.nextCaller++;
      app.cache.fetchSlice(
        'a',
        async (value) => {
          app.merged.push(caller + ':' + value.id);
          return value;
        },
        action.replace,
      );
    } else {
      const resolve = app.pending.get(action.id);
      app.pending.delete(action.id);
      resolve?.({ id: action.id });
    }
    for (let i = 0; i < 8; i++) await Promise.resolve();
  },
  observe: (app) => ({
    inFlight: app.cache.getInFlightSliceCount(),
    pending: [...app.pending.keys()],
    merged: app.merged.slice(),
  }),
});

export default test<Action, State, { slice: typeof slice }>({
  id: 'slice-replacement',
  maxSteps: 24,
  hosts: { slice },
  state: () => ({
    nextCaller: 0,
    requests: [],
    current: null,
    pending: [],
    merged: [],
  }),
  choices(w): Choice<Action>[] {
    return [
      choice<Action>({ op: 'start', replace: false }),
      choice<Action>({ op: 'start', replace: true }),
      ...w.state.pending.map((id) => choice<Action>({ op: 'resolve', id })),
    ];
  },
  act(w, action) {
    const s = w.state;
    if (action.op === 'start') {
      const caller = s.nextCaller++;
      let current = s.current === null ? undefined : s.requests[s.current];
      if (!current || (action.replace && !current.replace)) {
        current = {
          id: s.requests.length,
          replace: action.replace,
          callers: [],
        };
        s.requests.push(current);
        s.pending.push(current.id);
        s.current = current.id;
      }
      current.callers.push(caller);
    } else {
      s.pending = s.pending.filter((id) => id !== action.id);
      if (s.current === action.id) {
        for (const caller of s.requests[action.id]!.callers)
          s.merged.push(caller + ':' + action.id);
        s.current = null;
      }
    }
    w.hosts.slice.send(action);
  },
  check(w) {
    const s = w.state;
    expect(w.snapshots.slice.inFlight, 'current-count').toEqual(
      s.current === null ? 0 : 1,
    );
    expect(w.snapshots.slice.pending, 'network-requests').toEqual(s.pending);
    expect(w.snapshots.slice.merged, 'merged-callers').toEqual(s.merged);
  },
});
