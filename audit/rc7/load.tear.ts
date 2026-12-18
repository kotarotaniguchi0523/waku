import { choice, expect, host, test, type Choice } from '@anomaly/tear/mbt';
import {
  load,
  type LoadOutcome,
} from '../../packages/waku/src/router/client-core-utils/load.ts';
import { INTENT_ID } from '../../packages/waku/src/router/isomorphic-utils/router-protocol.ts';

type Reply = 'loaded' | 'reused' | 'failed' | 'aborted';
type Action =
  | { op: 'start' }
  | { op: 'abort' }
  | {
      op: 'settle';
      kind: 'success' | 'empty' | 'reuse' | 'error' | 'redirect';
    };
type Elements = Record<string, unknown>;
type State = {
  pending: boolean;
  requests: number;
  path: string;
  outcome: Reply | null;
  follows: number;
};
const initial = (): State => ({
  pending: false,
  requests: 0,
  path: '/start',
  outcome: null,
  follows: 0,
});

const loader = host({
  open: () => {
    Object.assign(globalThis, {
      window: { location: new URL('http://localhost/') },
    });
    return {
      controller: new AbortController(),
      deferred: undefined as
        | {
            resolve: (value: Elements | undefined) => void;
            reject: (error: Error) => void;
          }
        | undefined,
      requests: 0,
      path: '/start',
      outcome: null as LoadOutcome | null,
    };
  },
  act: async (app, action: Action) => {
    if (action.op === 'start') {
      app.controller = new AbortController();
      app.outcome = null;
      app.requests = 0;
      void load(
        (attempt) => {
          app.requests++;
          app.path = attempt.route.path;
          return new Promise<Elements | undefined>((resolve, reject) => {
            app.deferred = { resolve, reject };
          });
        },
        { path: '/start', query: '', hash: '' },
        {
          signal: app.controller.signal,
          has404: false,
          url: new URL('http://localhost/start'),
        },
      ).then((outcome) => {
        app.outcome = outcome;
      });
    } else if (action.op === 'abort') {
      app.controller.abort();
    } else {
      const deferred = app.deferred!;
      if (action.kind === 'error') deferred.reject(new Error('network'));
      else if (action.kind === 'empty') deferred.resolve({});
      else if (action.kind === 'reuse') deferred.resolve(undefined);
      else if (action.kind === 'redirect')
        deferred.resolve({
          [INTENT_ID]: Promise.resolve(
            JSON.stringify({
              status: 307,
              location: app.path === '/start' ? '/next' : '/start',
            }),
          ),
        });
      else deferred.resolve({ page: 'ok' });
    }
    for (let i = 0; i < 24; i++) await Promise.resolve();
  },
  observe: (app) => ({
    requests: app.requests,
    path: app.path,
    outcome: app.outcome?.type ?? null,
    follows:
      app.outcome && 'follows' in app.outcome ? app.outcome.follows : null,
  }),
});

export default test<Action, State, { loader: typeof loader }>({
  id: 'load-lifecycle',
  maxSteps: 32,
  hosts: { loader },
  state: initial,
  choices(w): Choice<Action>[] {
    return w.state.pending
      ? [
          choice<Action>({ op: 'abort' }),
          ...(['success', 'empty', 'reuse', 'error', 'redirect'] as const).map(
            (kind) => choice<Action>({ op: 'settle', kind }),
          ),
        ]
      : [choice<Action>({ op: 'start' })];
  },
  act(w, a) {
    const s = w.state;
    if (a.op === 'start') {
      Object.assign(s, initial(), { pending: true, requests: 1 });
    } else if (a.op === 'abort') {
      s.pending = false;
      s.outcome = 'aborted';
    } else if (a.kind === 'redirect' && s.follows < 20) {
      s.follows++;
      s.requests++;
      s.path = s.path === '/start' ? '/next' : '/start';
    } else {
      s.pending = false;
      s.outcome =
        a.kind === 'success'
          ? 'loaded'
          : a.kind === 'reuse'
            ? 'reused'
            : a.kind === 'empty'
              ? 'aborted'
              : 'failed';
    }
    w.hosts.loader.send(a);
  },
  check(w) {
    const s = w.state,
      actual = w.snapshots.loader;
    expect(actual.requests, 'fetch-count').toEqual(s.requests);
    expect(actual.path, 'last-attempt').toEqual(s.path);
    expect(actual.outcome, 'outcome').toEqual(s.outcome);
    expect(actual.follows, 'follow-count').toEqual(
      s.outcome && s.outcome !== 'aborted' ? s.follows : null,
    );
  },
});
