import { expect, test, vi } from 'vitest';
import {
  getRouteIntentOutcome,
  observeRouteIntent,
} from '../src/router/client-core-utils/observe-route-intent.js';

test('an observer can unsubscribe before settlement', async () => {
  const { promise, resolve } = Promise.withResolvers<string>();
  const cancelled = vi.fn();
  const active = vi.fn();
  observeRouteIntent(promise, cancelled)();
  observeRouteIntent(promise, active);
  resolve('intent');
  expect(await getRouteIntentOutcome(promise)).toEqual({ value: 'intent' });
  expect(cancelled).not.toHaveBeenCalled();
  expect(active).toHaveBeenCalledExactlyOnceWith({ value: 'intent' });
});

test('notification uses the listeners present at settlement', async () => {
  const { promise, resolve } = Promise.withResolvers<string>();
  const later = vi.fn();
  const reentrant = vi.fn();
  let unsubscribe = () => {};
  observeRouteIntent(promise, () => {
    unsubscribe();
    observeRouteIntent(promise, reentrant);
  });
  unsubscribe = observeRouteIntent(promise, later);
  resolve('intent');
  await getRouteIntentOutcome(promise);
  expect(later).toHaveBeenCalledExactlyOnceWith({ value: 'intent' });
  expect(reentrant).toHaveBeenCalledExactlyOnceWith({ value: 'intent' });
});
