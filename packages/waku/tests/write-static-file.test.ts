import { tmpdir } from 'node:os';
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
