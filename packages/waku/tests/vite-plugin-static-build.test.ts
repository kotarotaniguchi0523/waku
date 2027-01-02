import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { ViteBuilder } from 'vite';
import { describe, expect, test } from 'vitest';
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

describe('staticBuildPlugin emitFile', () => {
  test('writes empty and multi-batch files', async ({ onTestFinished }) => {
    const rootDir = mkdtempSync(path.join(tmpdir(), 'waku-static-build-'));
    onTestFinished(() => rmSync(rootDir, { recursive: true, force: true }));

    await runBuildWithServerEntry(
      rootDir,
      `
export const unstable_serverEntry = {
  async build({ emitFile }) {
    const empty = new ReadableStream({ start(c) { c.close(); } });
    const large = new ReadableStream({
      start(c) {
        c.enqueue(new Uint8Array(40 * 1024).fill(0x61));
        c.enqueue(new Uint8Array(0));
        c.enqueue(new Uint8Array(40 * 1024).fill(0x62));
        c.enqueue(new Uint8Array(10 * 1024).fill(0x63));
        c.close();
      },
    });
    await Promise.all([
      emitFile('public/shared/empty.txt', empty),
      emitFile('public/shared/large.bin', large),
    ]);
  },
};
`,
    );

    expect(readFileSync(path.join(rootDir, 'dist/public/shared/empty.txt'))).toEqual(
      Buffer.alloc(0),
    );
    expect(readFileSync(path.join(rootDir, 'dist/public/shared/large.bin'))).toEqual(
      Buffer.concat([
        Buffer.alloc(40 * 1024, 0x61),
        Buffer.alloc(40 * 1024, 0x62),
        Buffer.alloc(10 * 1024, 0x63),
      ]),
    );
  });

  test('propagates EISDIR immediately when a tee sibling branch remains open', async ({
    onTestFinished,
  }) => {
    const rootDir = mkdtempSync(path.join(tmpdir(), 'waku-static-build-'));
    onTestFinished(() => rmSync(rootDir, { recursive: true, force: true }));

    await expect(
      runBuildWithServerEntry(
        rootDir,
        `
export const unstable_serverEntry = {
  async build({ emitFile }) {
    const empty = new ReadableStream({ start(c) { c.close(); } });
    await emitFile('public/occupied/file.txt', empty);
    let cancelled = false;
    const [body, sibling] = new ReadableStream({
      cancel() { cancelled = true; },
    }).tee();
    try {
      await emitFile('public/occupied', body);
    } finally {
      await sibling.cancel();
      if (!cancelled || body.locked) throw new Error('The stream was not cleaned up');
    }
  },
};
`,
      ),
    ).rejects.toMatchObject({ code: 'EISDIR' });
  });

  test('rejects a locked stream without modifying an existing file', async ({ onTestFinished }) => {
    const rootDir = mkdtempSync(path.join(tmpdir(), 'waku-static-build-'));
    onTestFinished(() => rmSync(rootDir, { recursive: true, force: true }));

    await expect(
      runBuildWithServerEntry(
        rootDir,
        `
export const unstable_serverEntry = {
  async build({ emitFile }) {
    await emitFile('public/existing.txt', new Response('keep-me').body);
    const locked = new ReadableStream({ start() {} });
    const reader = locked.getReader();
    try {
      await emitFile('public/existing.txt', locked);
    } finally {
      reader.releaseLock();
    }
  },
};
`,
      ),
    ).rejects.toThrow(TypeError);

    expect(readFileSync(path.join(rootDir, 'dist/public/existing.txt'), 'utf8')).toBe('keep-me');
  });
});
