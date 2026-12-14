import { statSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { expect, it } from 'vitest';
import { writeStaticFile } from '../src/lib/utils-build/write-static-file.js';

it('rejects a failed write without waiting for the other tee branch', async () => {
  const [body, sibling] = new ReadableStream<Uint8Array>().tee();
  try {
    await expect(writeStaticFile(tmpdir(), body)).rejects.toThrow();
    expect(body.locked).toBe(false);
  } finally {
    await sibling.cancel();
  }
});

it('reads the body no faster than it writes the file', async () => {
  const chunk = new Uint8Array(64 * 1024);
  const chunkCount = 64;
  const dir = await mkdtemp(path.join(tmpdir(), 'waku-write-static-file-'));
  const osPath = path.join(dir, 'file');
  let readCount = 0;
  let maxUnwrittenChunkCount = 0;
  const body = new ReadableStream<Uint8Array>(
    {
      pull(controller) {
        if (readCount === chunkCount) {
          controller.close();
          return;
        }
        const writtenChunkCount =
          (statSync(osPath, { throwIfNoEntry: false })?.size ?? 0) /
          chunk.length;
        readCount += 1;
        maxUnwrittenChunkCount = Math.max(
          maxUnwrittenChunkCount,
          readCount - writtenChunkCount,
        );
        controller.enqueue(chunk);
      },
    },
    { highWaterMark: 0 },
  );
  try {
    await writeStaticFile(osPath, body);
    expect((await readFile(osPath)).length).toBe(chunkCount * chunk.length);
    expect(maxUnwrittenChunkCount).toBeLessThanOrEqual(2);
  } finally {
    await rm(dir, { recursive: true });
  }
});
