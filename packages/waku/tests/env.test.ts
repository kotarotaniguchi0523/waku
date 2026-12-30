import { afterEach, expect, test, vi } from 'vitest';
import { getEnv, setAllEnv } from '../src/lib/env.js';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

test('returns undefined before environment initialization', () => {
  vi.stubGlobal('__WAKU_SERVER_ENV__', undefined);
  expect(getEnv('KEY')).toBeUndefined();
});

test('reads only own enumerable string values', () => {
  vi.stubGlobal('__WAKU_SERVER_ENV__', undefined);
  const env = {
    TEXT: 'value',
    EMPTY: '',
    NUMBER: 1,
    FLAG: false,
    BINDING: { get: () => 'value' },
    NULL: null,
    UNDEFINED: undefined,
  };
  Object.defineProperty(env, 'HIDDEN', { value: 'hidden' });
  Object.setPrototypeOf(env, { INHERITED: 'inherited' });
  setAllEnv(env);
  expect(getEnv('TEXT')).toBe('value');
  expect(getEnv('EMPTY')).toBe('');
  for (const key of [
    'NUMBER',
    'FLAG',
    'BINDING',
    'NULL',
    'UNDEFINED',
    'HIDDEN',
    'INHERITED',
    'MISSING',
    'toString',
  ]) {
    expect(getEnv(key)).toBeUndefined();
  }
});

test('reads the current values without copying the environment', () => {
  vi.stubGlobal('__WAKU_SERVER_ENV__', undefined);
  const env: Record<string, unknown> = { KEY: 'before' };
  setAllEnv(env);
  expect(getEnv('KEY')).toBe('before');
  env.KEY = 'after';
  expect(getEnv('KEY')).toBe('after');
  env.KEY = 1;
  expect(getEnv('KEY')).toBeUndefined();
  delete env.KEY;
  expect(getEnv('KEY')).toBeUndefined();
  env.NEW = 'new';
  expect(getEnv('NEW')).toBe('new');
});

test('replaces the whole environment on each initialization', () => {
  vi.stubGlobal('__WAKU_SERVER_ENV__', undefined);
  setAllEnv({ OLD: 'old', SHARED: 'before' });
  setAllEnv({ NEW: 'new', SHARED: 'after' });
  expect(getEnv('OLD')).toBeUndefined();
  expect(getEnv('NEW')).toBe('new');
  expect(getEnv('SHARED')).toBe('after');
});

test('does not read unused bindings when setting the environment', () => {
  vi.stubGlobal('__WAKU_SERVER_ENV__', undefined);
  const getter = vi.fn(() => 'value');
  const env = {
    get KEY() {
      return getter();
    },
  };
  setAllEnv(env);
  expect(getter).not.toHaveBeenCalled();
  expect(getEnv('KEY')).toBe('value');
  expect(getter).toHaveBeenCalledOnce();
});

test('reads current Node environment values', () => {
  vi.stubGlobal('__WAKU_SERVER_ENV__', undefined);
  vi.stubEnv('WAKU_ENV_TEST', 'before');
  setAllEnv(process.env);
  expect(getEnv('WAKU_ENV_TEST')).toBe('before');
  vi.stubEnv('WAKU_ENV_TEST', 'after');
  expect(getEnv('WAKU_ENV_TEST')).toBe('after');
  vi.stubEnv('WAKU_ENV_TEST', undefined);
  expect(getEnv('WAKU_ENV_TEST')).toBeUndefined();
});
