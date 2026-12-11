import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { writeStaticFile } from '../src/lib/utils-build/write-static-file.js';

const stream = (chunks: (Uint8Array | string)[]) =>
  new ReadableStream<Uint8Array | string>({
    start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(chunk);
      }
      controller.close();
    },
  });

describe('static file writer', () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), 'waku-static-writer-'));
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it.each(
    [
      [],
      [new Uint8Array([0, 255, 42])],
      [new Uint8Array([1]), new Uint8Array([2, 3])],
      [new Uint8Array(65536).fill(7)],
      Array.from({ length: 128 }, (_, i) => new Uint8Array(1024).fill(i)),
      [new Uint8Array([65]), '日本語', new Uint8Array([66])],
    ].map((chunks) => ({ chunks })),
  )('writes identical bytes for $chunks.length chunks', async ({ chunks }) => {
    const file = path.join(dir, 'nested', 'file');
    const body = stream(chunks);
    await writeStaticFile(file, body);
    expect(await readFile(file)).toEqual(
      Buffer.concat(chunks.map((chunk) => Buffer.from(chunk))),
    );
    expect(body.locked).toBe(false);
  });

  it('writes siblings concurrently and overwrites a file', async () => {
    const a = path.join(dir, 'nested', 'a');
    const b = path.join(dir, 'nested', 'b');
    await Promise.all([
      writeStaticFile(a, stream(['first'])),
      writeStaticFile(b, stream(['second'])),
    ]);
    await writeStaticFile(a, stream(['updated']));
    expect(await readFile(a, 'utf8')).toBe('updated');
    expect(await readFile(b, 'utf8')).toBe('second');
  });

  it('writes a chunk before the source closes', async () => {
    const file = path.join(dir, 'file');
    const chunk = new Uint8Array([42]);
    let controller!: ReadableStreamDefaultController<Uint8Array>;
    const body = new ReadableStream<Uint8Array>({
      start(value) {
        controller = value;
        controller.enqueue(chunk);
      },
    });
    const writing = writeStaticFile(file, body);
    try {
      await vi.waitFor(async () => {
        expect(await readFile(file)).toEqual(Buffer.from(chunk));
      });
    } finally {
      controller.close();
      await writing;
    }
    expect(body.locked).toBe(false);
  });

  it('propagates a source error and releases the lock', async () => {
    const failure = new Error('stream failed');
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.error(failure);
      },
    });
    await expect(writeStaticFile(path.join(dir, 'file'), body)).rejects.toBe(
      failure,
    );
    expect(body.locked).toBe(false);
  });

  it('propagates a source error after writing and releases the lock', async () => {
    const file = path.join(dir, 'file');
    const failure = new Error('stream failed');
    let controller!: ReadableStreamDefaultController<Uint8Array>;
    const chunk = new Uint8Array([42]);
    const body = new ReadableStream<Uint8Array>({
      start(value) {
        controller = value;
        controller.enqueue(chunk);
      },
    });
    const writing = writeStaticFile(file, body);
    const rejected = expect(writing).rejects.toBe(failure);
    try {
      await vi.waitFor(async () => {
        expect(await readFile(file)).toEqual(Buffer.from(chunk));
      });
    } finally {
      controller.error(failure);
      await rejected;
    }
    expect(body.locked).toBe(false);
  });

  it('propagates a directory conflict and can retry after removal', async () => {
    const parent = path.join(dir, 'blocked');
    await writeFile(parent, 'conflict');
    const file = path.join(parent, 'file');
    await expect(writeStaticFile(file, stream(['a']))).rejects.toThrow();
    await rm(parent);
    await writeStaticFile(file, stream(['b']));
    expect(await readFile(file, 'utf8')).toBe('b');
  });

  it('rejects an invalid destination without waiting for the stream to finish', async () => {
    const file = path.join(dir, 'directory');
    await mkdir(file);
    let controller!: ReadableStreamDefaultController<Uint8Array>;
    const source = new ReadableStream<Uint8Array>({
      start(value) {
        controller = value;
      },
    });
    const [body, sibling] = source.tee();
    const writing = writeStaticFile(file, body);
    const rejected = vi.fn();
    void writing.catch(rejected);
    try {
      await vi.waitFor(() => {
        expect(rejected).toHaveBeenCalledWith(expect.any(Error));
      });
      expect(body.locked).toBe(false);
    } finally {
      controller.close();
      await sibling.cancel();
      await writing.catch(() => {});
    }
  });

  it('recreates an output directory removed between writes', async () => {
    const parent = path.join(dir, 'nested');
    const file = path.join(parent, 'file');
    await writeStaticFile(file, stream(['first']));
    await rm(parent, { recursive: true });
    await writeStaticFile(file, stream(['second']));
    expect(await readFile(file, 'utf8')).toBe('second');
  });
});
