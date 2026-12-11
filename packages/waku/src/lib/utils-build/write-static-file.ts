import { createWriteStream } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';

export async function writeStaticFile(
  osPath: string,
  body: ReadableStream<Uint8Array | string>,
) {
  const reader = body.getReader();
  const cancel = (error: unknown) => {
    // Cancellation of a tee branch can wait for its sibling.
    void reader.cancel(error).catch(() => {});
  };
  try {
    await mkdir(path.dirname(osPath), { recursive: true });
    const writable = createWriteStream(osPath);
    writable.once('error', cancel);
    writable.once('close', () => {
      if (!writable.writableFinished) {
        cancel(writable.errored);
      }
    });
    await pipeline(
      { [Symbol.asyncIterator]: () => ({ next: () => reader.read() }) },
      writable,
    );
  } catch (error) {
    cancel(error);
    throw error;
  } finally {
    reader.releaseLock();
  }
}
