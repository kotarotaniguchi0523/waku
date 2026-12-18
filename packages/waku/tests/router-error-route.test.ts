/** @vitest-environment happy-dom */
import { beforeEach, describe, expect, test, vi } from 'vitest';
import {
  MAX_FOLLOWS_PER_NAVIGATION,
  decideRouteIntent,
  getRouteIntentDecision,
} from '../src/router/client-core-utils/route-follow.js';
import {
  HAS404_ID,
  ROUTE_ID,
} from '../src/router/isomorphic-utils/router-protocol.js';
import { parseRoute } from '../src/router/client-core-utils/route-url.js';

beforeEach(() => {
  vi.stubEnv('WAKU_CONFIG_BASE_PATH', '/');
});

const options = { has404: false, maxFollows: MAX_FOLLOWS_PER_NAVIGATION };
const at = (href: string, follows = 0) => {
  const url = new URL(href, window.location.href);
  return { route: parseRoute(url), url, follows };
};
const redirect = (location: string, href = '/from', follows = 0) =>
  decideRouteIntent({ status: 307, location }, at(href, follows), options);

describe('route intents', () => {
  test('ignores absent and undefined intents, and propagates observation errors', () => {
    const requested = at('/from');
    expect(getRouteIntentDecision(undefined, {}, requested)).toBeUndefined();
    expect(
      getRouteIntentDecision({ value: undefined }, {}, requested),
    ).toBeUndefined();
    const error = new Error('intent failed');
    expect(() => getRouteIntentDecision({ error }, {}, requested)).toThrow(
      error,
    );
  });

  test('requires custom 404 availability from either source', () => {
    const requested = at('/missing?q=1');
    const intent = { value: JSON.stringify({ status: 404 }) };
    expect(() => getRouteIntentDecision(intent, {}, requested)).toThrow(
      'Not Found',
    );
    try {
      getRouteIntentDecision(intent, {}, requested);
    } catch (error) {
      expect((error as Error).cause).toMatchObject({ status: 404 });
    }
    const decision = {
      type: 'follow',
      target: { path: '/404', query: 'q=1', hash: '' },
      url: requested.url,
    };
    expect(
      getRouteIntentDecision(intent, { [HAS404_ID]: true }, requested),
    ).toEqual(decision);
    expect(getRouteIntentDecision(intent, {}, requested, true)).toEqual(
      decision,
    );
    expect(
      getRouteIntentDecision(intent, { [ROUTE_ID]: ['/404', ''] }, requested),
    ).toBeUndefined();
    expect(
      getRouteIntentDecision(
        { value: JSON.stringify({ status: 307, location: '/next' }) },
        { [ROUTE_ID]: ['/404', ''] },
        requested,
      ),
    ).toMatchObject({ type: 'follow', target: { path: '/next' } });
  });

  test('enforces the follow budget for observed intents', () => {
    const intent = {
      value: JSON.stringify({ status: 307, location: '/next' }),
    };
    expect(getRouteIntentDecision(intent, {}, at('/from', 19))).toMatchObject({
      type: 'follow',
    });
    expect(() => getRouteIntentDecision(intent, {}, at('/from', 20))).toThrow(
      'too many redirect or 404 follows',
    );
  });

  test('an app path retains its query and hash and restores the base path', () => {
    vi.stubEnv('WAKU_CONFIG_BASE_PATH', '/docs/');
    expect(redirect('/next?a=1#frag', '/docs/from')).toEqual({
      type: 'follow',
      target: { path: '/next', query: 'a=1', hash: '#frag' },
      url: new URL('/docs/next?a=1#frag', window.location.href),
    });
  });

  test.each([
    'https://other.example/next',
    window.location.origin + '/next',
    '//other.example/next',
  ])('a document destination leaves: %s', (location) => {
    expect(redirect(location).type).toBe('leave');
  });

  test('credentials never reach the address bar', () => {
    expect(redirect('https://user:pw@example.com/next')).toEqual({
      type: 'leave',
      url: new URL('https://example.com/next'),
    });
  });

  test.each(['javascript:alert(1)', 'https://[', 'ftp://user:pw@host/x'])(
    'an unsafe destination stops without exposing credentials: %s',
    (location) => {
      const decision = redirect(location);
      expect(decision).toMatchObject({
        type: 'stop',
        error: expect.any(Error),
      });
      if (decision.type === 'stop') {
        expect(String(decision.error)).toContain('cannot follow a redirect to');
        expect(String(decision.error)).not.toContain('user:pw');
      }
    },
  );

  test('a 404 follows the custom page with the requested query and URL', () => {
    const requested = at('/missing?foo=bar#frag');
    expect(
      decideRouteIntent({ status: 404 }, requested, {
        ...options,
        has404: true,
      }),
    ).toEqual({
      type: 'follow',
      target: { path: '/404', query: 'foo=bar', hash: '' },
      url: requested.url,
    });
    expect(decideRouteIntent({ status: 404 }, requested, options)).toEqual({
      type: 'none',
    });
  });

  test('a redirect back to the same route and URL stops as a loop', () => {
    expect(redirect('/here#frag', '/here#frag')).toMatchObject({
      type: 'stop',
      error: { message: 'detected a navigation loop' },
    });
  });

  test.each(['/here?q=2', '/here?q=2#frag'])(
    'a changed query is a new destination: %s',
    (location) => {
      expect(redirect(location, '/here').type).toBe('follow');
    },
  );

  test('follows share a bounded budget, with loops reported first', () => {
    expect(redirect('/next', '/from', 19).type).toBe('follow');
    expect(redirect('/next', '/from', 20)).toMatchObject({
      type: 'stop',
      error: { message: 'too many redirect or 404 follows' },
    });
    expect(redirect('/here', '/here', 20)).toMatchObject({
      type: 'stop',
      error: { message: 'detected a navigation loop' },
    });
  });
});
