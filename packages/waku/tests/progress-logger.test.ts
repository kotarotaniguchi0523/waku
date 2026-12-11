import { afterEach, expect, it, vi } from 'vitest';
import { createProgressLogger } from '../src/lib/utils-build/progress-logger.js';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

it('counts files without scheduling progress timers in CI', () => {
  vi.stubEnv('CI', '1');
  vi.useFakeTimers();
  const progress = createProgressLogger();
  progress.update('first');
  progress.update('second');
  expect(progress.getCount()).toBe(2);
  expect(vi.getTimerCount()).toBe(0);
  progress.done();
});
