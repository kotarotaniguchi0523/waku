import { createWriteStream } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { Writable } from 'node:stream';

export async function writeStaticFile(
  osPath: string,
  body: ReadableStream<Uint8Array | string>,
) {
  await mkdir(path.dirname(osPath), { recursive: true });
  if (body.locked) {
    throw new TypeError('ReadableStream is locked');
  }
  try {
    await body.pipeTo(Writable.toWeb(createWriteStream(osPath)), {
      preventCancel: true,
    });
  } catch (error) {
    // Waiting for tee cancellation can block on the other branch.
    void body.cancel(error).catch(() => {});
    throw error;
  }
}
