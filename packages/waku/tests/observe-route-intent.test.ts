import { expect, test, vi } from 'vitest';
import {
  getRouteIntentOutcome,
  observeRouteIntent,
} from '../src/router/client-core-utils/observe-route-intent.js';

test('a settled result is shared by later readers and observers', async () => {
  const promise = Promise.resolve(undefined);
  const then = vi.spyOn(promise, 'then');
  expect(await getRouteIntentOutcome(promise)).toEqual({ value: undefined });
  const listener = vi.fn();
  const unsubscribe = observeRouteIntent(promise, listener);
  expect(listener).toHaveBeenCalledExactlyOnceWith({ value: undefined });
  unsubscribe();
  expect(then).toHaveBeenCalledOnce();
});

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

test('rejections are shared without resubscribing', async () => {
  const { promise, reject } = Promise.withResolvers<string>();
  const then = vi.spyOn(promise, 'then');
  const error = new Error('disconnected');
  const listener = vi.fn();
  observeRouteIntent(promise, listener);
  reject(error);
  expect(await getRouteIntentOutcome(promise)).toEqual({ error });
  expect(listener).toHaveBeenCalledExactlyOnceWith({ error });
  const later = vi.fn();
  observeRouteIntent(promise, later);
  expect(later).toHaveBeenCalledExactlyOnceWith({ error });
  expect(then).toHaveBeenCalledOnce();
});
