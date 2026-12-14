import { mkdir, open } from 'node:fs/promises';
import path from 'node:path';

export async function writeStaticFile(
  osPath: string,
  body: ReadableStream<Uint8Array | string>,
) {
  await mkdir(path.dirname(osPath), { recursive: true });
  if (body.locked) {
    throw new TypeError('ReadableStream is locked');
  }
  try {
    const file = await open(osPath, 'w');
    try {
      for await (const chunk of body.values({ preventCancel: true })) {
        await file.writeFile(chunk);
      }
    } finally {
      await file.close();
    }
  } catch (error) {
    // Waiting for tee cancellation can block on the other branch.
    void body.cancel(error).catch(() => {});
    throw error;
  }
}
