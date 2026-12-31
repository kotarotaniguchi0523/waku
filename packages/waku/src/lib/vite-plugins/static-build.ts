import { mkdir, open } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { getPluginApi } from '@vitejs/plugin-rsc';
import pc from 'picocolors';
import type { Plugin, Rollup } from 'vite';
import { createProgressLogger } from '../utils-build/progress-logger.js';
import { pruneBuildOutput } from '../utils-build/prune-build.js';
import { joinPath } from '../utils-isomorphic/path.js';
import type { PreviewServer } from '../vite-rsc/preview.js';

const WRITE_BATCH_BYTES = 64 * 1024;

const toBytes = (value: unknown): Uint8Array => {
  if (value instanceof Uint8Array) {
    return value;
  }
  if (typeof value === 'string') {
    return Buffer.from(value);
  }
  if (ArrayBuffer.isView(value)) {
    return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
  }
  throw new TypeError(`Unexpected stream chunk type: ${typeof value}`);
};

const writeStreamToFile = async (
  destFile: string,
  body: ReadableStream,
  ensureDir: (dir: string) => Promise<unknown>,
) => {
  const reader = body.getReader();
  let readDone = false;
  try {
    await ensureDir(joinPath(destFile, '..'));
    const file = await open(destFile, 'w');
    try {
      const chunks: Uint8Array[] = [];
      let bufferedBytes = 0;
      const flush = async () => {
        if (bufferedBytes === 0) {
          return;
        }
        const bytes = chunks.length === 1 ? chunks[0]! : Buffer.concat(chunks, bufferedBytes);
        chunks.length = 0;
        bufferedBytes = 0;
        await file.writeFile(bytes);
      };
      while (true) {
        const { done, value } = await reader.read();
        if (done) {
          readDone = true;
          break;
        }
        const chunk = toBytes(value);
        if (chunk.byteLength === 0) {
          continue;
        }
        chunks.push(chunk);
        bufferedBytes += chunk.byteLength;
        if (bufferedBytes >= WRITE_BATCH_BYTES) {
          await flush();
        }
      }
      await flush();
    } finally {
      await file.close();
    }
  } catch (error) {
    if (!readDone) {
      // Awaiting cancel on a tee branch deadlocks while its sibling is open,
      // while leaving it uncancelled deadlocks the sibling's cancel().
      void reader.cancel(error).catch(() => {});
    }
    throw error;
  } finally {
    reader.releaseLock();
  }
};

const resolveModuleId = (moduleId: string, rootDir: string) => {
  if (moduleId.startsWith('file://')) {
    return moduleId;
  }
  if (moduleId.startsWith('/')) {
    return pathToFileURL(joinPath(rootDir, moduleId.slice(1))).href;
  }
  const require = createRequire(joinPath(rootDir, 'DUMMY.js'));
  return pathToFileURL(require.resolve(moduleId)).href;
};

export function staticBuildPlugin({
  srcDir,
  distDir,
  startPreviewServer = async () => {
    throw new Error('Preview server is not available.');
  },
}: {
  srcDir: string;
  distDir: string;
  startPreviewServer?: () => Promise<PreviewServer>;
}): Plugin {
  let rscBundle: Rollup.OutputBundle | undefined;
  return {
    name: 'waku:vite-plugins:static-build',
    generateBundle(_options, bundle) {
      if (this.environment.name === 'rsc' && this.environment.mode === 'build') {
        rscBundle = bundle;
      }
    },
    buildApp: {
      async handler(builder) {
        const viteConfig = builder.config;
        const rootDir = viteConfig.root;
        const progress = createProgressLogger();
        const mkdirPromiseByDir = new Map<string, Promise<unknown>>();
        const ensureDir = (dir: string) => {
          let promise = mkdirPromiseByDir.get(dir);
          if (!promise) {
            promise = mkdir(dir, { recursive: true }).catch((error) => {
              mkdirPromiseByDir.delete(dir);
              throw error;
            });
            mkdirPromiseByDir.set(dir, promise);
          }
          return promise;
        };
        const emitFile = async (filePath: string, body: ReadableStream) => {
          const destFile = joinPath(rootDir, distDir, filePath);
          const rel = path.relative(rootDir, destFile);
          if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) {
            throw new Error('Invalid filePath: ' + filePath);
          }
          progress.update(`generating a file ${pc.dim(filePath)}`);
          await writeStreamToFile(destFile, body, ensureDir);
        };
        const entryPath = path.join(viteConfig.environments.rsc!.build.outDir, 'index.js');
        console.log(pc.blue('[ssg] processing static generation...'));
        const startTime = performance.now();
        const entry: typeof import('../vite-entries/entry.server.js') = await import(
          pathToFileURL(entryPath).href
        );
        const serverEntry = entry.unstable_serverEntry;
        entry.INTERNAL_setAllEnv(process.env);
        let build = serverEntry.build;
        for (const enhancer of serverEntry.buildEnhancers || []) {
          const mod = await import(resolveModuleId(enhancer, rootDir));
          build = await mod.default(build);
        }
        const prunableFiles = new Set<string>();
        await build(
          {
            emitFile,
            unstable_registerPrunableFile: (srcPath) => {
              prunableFiles.add(srcPath);
            },
            unstable_startPreviewServer: startPreviewServer,
          },
          serverEntry.buildOptions || {},
        );
        if (prunableFiles.size && rscBundle) {
          const { stubbedChunks, deletedAssets } = await pruneBuildOutput({
            rootDir,
            srcDir,
            distDir,
            rscBundle,
            prunableFiles: Array.from(prunableFiles),
            serverReferenceModuleIds: new Set(
              getPluginApi(viteConfig)!.manager.serverReferences.metaMap.keys(),
            ),
          });
          console.log(
            pc.blue(
              `[prune] removed static-only ${stubbedChunks.length} chunk(s) and ${deletedAssets.length} asset(s) from server bundle`,
            ),
          );
        }
        progress.done();
        const fileCount = progress.getCount();
        console.log(
          pc.green(
            `✓ ${fileCount} file${fileCount !== 1 ? 's' : ''} generated in ${Math.ceil(performance.now() - startTime)}ms`,
          ),
        );
      },
    },
  };
}
