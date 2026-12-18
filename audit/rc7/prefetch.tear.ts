import { choice, expect, host, test, type Choice } from '@anomaly/tear/mbt';
import { createPrefetchManager } from '../../packages/waku/src/router/client-core-utils/prefetch-cache.ts';

type Key = 'a' | 'b';
type Action =
  | { op: 'start'; key: Key; once: boolean }
  | { op: 'reject' | 'resolve'; key: Key }
  | { op: 'clear' };
type Elements = Record<string, unknown>;
type Snapshot = { entries: Record<Key, boolean>; stored: boolean };
type Model = {
  entries: Record<Key, 'none' | 'pending' | 'resolved'>;
  stored: boolean;
};
const keys = ['a', 'b'] as const;
const queue = host({
  open: () => ({
    manager: createPrefetchManager(),
    requests: new Map<
      Key,
      { resolve: (value: Elements) => void; reject: (error: Error) => void }
    >(),
  }),
  act: async (app, action: Action) => {
    if (action.op === 'start') {
      app.manager.prefetch(
        '/p',
        action.key,
        () =>
          new Promise<Elements>((resolve, reject) => {
            app.requests.set(action.key, { resolve, reject });
          }),
        { mode: action.once ? 'once' : 'always' },
      );
    } else if (action.op === 'clear') {
      app.manager.clear();
      app.requests.clear();
    } else {
      const request = app.requests.get(action.key);
      if (request) {
        app.requests.delete(action.key);
        if (action.op === 'resolve') request.resolve({ [action.key]: true });
        else request.reject(new Error('network'));
      }
    }
    for (let i = 0; i < 6; i++) await Promise.resolve();
  },
  observe: (app): Snapshot => ({
    entries: {
      a: !!app.manager.get('/p', 'a'),
      b: !!app.manager.get('/p', 'b'),
    },
    stored: !!app.manager.getElements('/p'),
  }),
});
export default test<Action, Model, { queue: typeof queue }>({
  id: 'prefetch-state',
  maxSteps: 24,
  hosts: { queue },
  state: () => ({ entries: { a: 'none', b: 'none' }, stored: false }),
  choices(w): Choice<Action>[] {
    return [
      ...keys.flatMap((key) => [
        choice<Action>({ op: 'start', key, once: false }),
        choice<Action>({ op: 'start', key, once: true }),
        ...(w.state.entries[key] === 'pending'
          ? [
              choice<Action>({ op: 'resolve', key }),
              choice<Action>({ op: 'reject', key }),
            ]
          : []),
      ]),
      choice<Action>({ op: 'clear' }),
    ];
  },
  act(w, a) {
    const s = w.state;
    if (a.op === 'clear') {
      s.entries = { a: 'none', b: 'none' };
      s.stored = false;
    } else if (a.op === 'start') {
      if (
        s.entries[a.key] === 'none' &&
        !(a.once && (s.stored || keys.some((k) => s.entries[k] === 'pending')))
      )
        s.entries[a.key] = 'pending';
    } else if (s.entries[a.key] === 'pending') {
      s.entries[a.key] = a.op === 'resolve' ? 'resolved' : 'none';
      if (a.op === 'resolve') s.stored = true;
    }
    w.hosts.queue.send(a);
  },
  check(w) {
    const s = w.state;
    expect(w.snapshots.queue.entries, 'query-entries').toEqual({
      a: s.entries.a !== 'none',
      b: s.entries.b !== 'none',
    });
    expect(w.snapshots.queue.stored, 'path-elements').toEqual(s.stored);
  },
});
