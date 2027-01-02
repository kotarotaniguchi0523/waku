import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { ViteBuilder } from 'vite';
import { expect, test, vi } from 'vitest';
import { staticBuildPlugin } from '../src/lib/vite-plugins/static-build.js';

vi.mock('node:fs/promises', { spy: true });

test('shares directory creation within a build and retries failures', async ({
  onTestFinished,
}) => {
  const root = mkdtempSync(path.join(tmpdir(), 'waku-static-build-'));
  onTestFinished(() => rmSync(root, { recursive: true, force: true }));
  const outDir = path.join(root, 'dist/server');
  mkdirSync(outDir, { recursive: true });
  writeFileSync(
    path.join(outDir, 'index.js'),
    `
import { rejects } from 'node:assert/strict';
import { unlink } from 'node:fs/promises';
export const INTERNAL_setAllEnv = () => {};
export const unstable_serverEntry = {
  async build({ emitFile }) {
    const emit = (name) => emitFile('public/' + name, new Response(name).body);
    await Promise.all([emit('shared/a'), emit('shared/b')]);
    await emit('shared/c');
    await emit('clash');
    await rejects(emit('clash/child'), { code: 'EEXIST' });
    await unlink(new URL('../public/clash', import.meta.url));
    await emit('clash/child');
  },
};
`,
  );
  const { buildApp } = staticBuildPlugin({ srcDir: 'src', distDir: 'dist' });
  if (!buildApp || typeof buildApp !== 'object' || !('handler' in buildApp)) {
    throw new Error('staticBuildPlugin buildApp handler missing');
  }
  const builder = {
    config: { root, environments: { rsc: { build: { outDir } } } },
  } as unknown as ViteBuilder;
  await buildApp.handler.call({} as never, builder);

  const dirs = vi.mocked(mkdir).mock.calls.map(([dir]) => path.normalize(String(dir)));
  expect(dirs.filter((dir) => dir === path.join(root, 'dist/public/shared'))).toHaveLength(1);
  for (const file of ['shared/a', 'shared/b', 'shared/c', 'clash/child']) {
    expect(readFileSync(path.join(root, 'dist/public', file), 'utf8')).toBe(file);
  }
});
