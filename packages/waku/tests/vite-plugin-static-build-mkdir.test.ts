import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { ViteBuilder } from 'vite';
import { expect, test, vi } from 'vitest';
import { staticBuildPlugin } from '../src/lib/vite-plugins/static-build.js';

const runBuildWithServerEntry = async (rootDir: string, entrySource: string): Promise<void> => {
  const rscOutDir = path.join(rootDir, 'dist', 'server');
  mkdirSync(rscOutDir, { recursive: true });
  writeFileSync(
    path.join(rscOutDir, 'index.js'),
    `export const INTERNAL_setAllEnv = () => {};\n${entrySource}`,
  );
  const plugin = staticBuildPlugin({ srcDir: 'src', distDir: 'dist' });
  const buildApp = plugin.buildApp;
  if (!buildApp || typeof buildApp !== 'object' || !('handler' in buildApp)) {
    throw new Error('staticBuildPlugin buildApp handler missing');
  }
  const builder = {
    config: {
      root: rootDir,
      environments: {
        rsc: {
          build: { outDir: rscOutDir },
        },
      },
    },
  } as unknown as ViteBuilder;
  await buildApp.handler.call({} as never, builder);
};

vi.mock('node:fs/promises', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs/promises')>();
  return { ...actual, mkdir: vi.fn(actual.mkdir) };
});

test('creates a shared output directory only once per build', async ({ onTestFinished }) => {
  const rootDir = mkdtempSync(path.join(tmpdir(), 'waku-static-build-'));
  onTestFinished(() => rmSync(rootDir, { recursive: true, force: true }));

  await runBuildWithServerEntry(
    rootDir,
    `
export const unstable_serverEntry = {
  async build({ emitFile }) {
    const body = (text) => new ReadableStream({
      start(c) {
        c.enqueue(new TextEncoder().encode(text));
        c.close();
      },
    });
    await Promise.all([
      emitFile('public/shared/a.txt', body('a')),
      emitFile('public/shared/b.txt', body('b')),
      emitFile('public/other/c.txt', body('c')),
    ]);
    await emitFile('public/shared/d.txt', body('d'));
  },
};
`,
  );

  const calls = vi.mocked(mkdir).mock.calls;
  expect(calls.filter(([dir]) => dir === path.join(rootDir, 'dist/public/shared'))).toHaveLength(1);
  expect(calls.filter(([dir]) => dir === path.join(rootDir, 'dist/public/other'))).toHaveLength(1);
  expect(readFileSync(path.join(rootDir, 'dist/public/shared/a.txt'), 'utf8')).toBe('a');
  expect(readFileSync(path.join(rootDir, 'dist/public/shared/b.txt'), 'utf8')).toBe('b');
  expect(readFileSync(path.join(rootDir, 'dist/public/shared/d.txt'), 'utf8')).toBe('d');
  expect(readFileSync(path.join(rootDir, 'dist/public/other/c.txt'), 'utf8')).toBe('c');
});

test('retries directory creation after a failed mkdir', async ({ onTestFinished }) => {
  const rootDir = mkdtempSync(path.join(tmpdir(), 'waku-static-build-'));
  onTestFinished(() => rmSync(rootDir, { recursive: true, force: true }));

  await runBuildWithServerEntry(
    rootDir,
    `
import { unlink } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
export const unstable_serverEntry = {
  async build({ emitFile }) {
    const empty = () => new ReadableStream({ start(c) { c.close(); } });
    await emitFile('public/clash', empty());
    try {
      await emitFile('public/clash/child.txt', empty());
      throw new Error('Expected mkdir failure');
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
    }
    await unlink(fileURLToPath(new URL('../public/clash', import.meta.url)));
    await emitFile('public/clash/child.txt', empty());
  },
};
`,
  );

  expect(readFileSync(path.join(rootDir, 'dist/public/clash/child.txt'))).toEqual(Buffer.alloc(0));
});
