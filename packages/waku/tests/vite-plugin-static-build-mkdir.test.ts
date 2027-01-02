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
    const body = (text) => new Response(text).body;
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

  const dirs = vi.mocked(mkdir).mock.calls.map(([dir]) => path.normalize(String(dir)));
  expect(dirs.filter((dir) => dir === path.join(rootDir, 'dist/public/shared'))).toHaveLength(1);
  for (const file of ['shared/a', 'shared/b', 'shared/d', 'other/c']) {
    expect(readFileSync(path.join(rootDir, 'dist/public', file + '.txt'), 'utf8')).toBe(
      file.at(-1),
    );
  }
});

test('retries directory creation after a failed mkdir', async ({ onTestFinished }) => {
  const rootDir = mkdtempSync(path.join(tmpdir(), 'waku-static-build-'));
  onTestFinished(() => rmSync(rootDir, { recursive: true, force: true }));

  await runBuildWithServerEntry(
    rootDir,
    `
import { rejects } from 'node:assert/strict';
import { unlink } from 'node:fs/promises';
export const unstable_serverEntry = {
  async build({ emitFile }) {
    const empty = () => new ReadableStream({ start(c) { c.close(); } });
    await emitFile('public/clash', empty());
    await rejects(emitFile('public/clash/child.txt', empty()), { code: 'EEXIST' });
    await unlink(new URL('../public/clash', import.meta.url));
    await emitFile('public/clash/child.txt', empty());
  },
};
`,
  );

  expect(readFileSync(path.join(rootDir, 'dist/public/clash/child.txt'))).toEqual(Buffer.alloc(0));
});
