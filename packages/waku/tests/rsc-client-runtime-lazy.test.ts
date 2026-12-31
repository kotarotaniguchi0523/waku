import { expect, test, vi } from 'vitest';

const decoder = new TextDecoder();
const encoder = new TextEncoder();

// Sentinel modules that record evaluation. Mock factories are lazy, so these
// counters only move when something actually pulls the module in.
const evaluated = vi.hoisted(() => ({ client: 0, server: 0 }));
const decoderExport = vi.hoisted(() => vi.fn());

vi.mock('@vitejs/plugin-rsc/react/rsc/client', () => {
  evaluated.client += 1;
  const createFromReadableStream = vi.fn(async (stream: ReadableStream<Uint8Array>) =>
    decoder.decode(new Uint8Array(await new Response(stream).arrayBuffer())),
  );
  return {
    get createFromReadableStream() {
      decoderExport();
      return createFromReadableStream;
    },
  };
});

vi.mock('react-server-dom-webpack/server.edge', () => {
  evaluated.server += 1;
  return {
    renderToReadableStream: vi.fn(
      (element: unknown) =>
        new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(encoder.encode(String(element)));
            controller.close();
          },
        }),
    ),
  };
});

// This file must import nothing else from the package, so the counters stay
// meaningful. Import order within the test is significant.
test('the RSC client runtime is evaluated only when deserializing', async () => {
  const { deserializeRsc, serializeRsc } = await import('../src/server.js');

  // Importing `waku/server` pulls the server runtime but not the client one.
  expect(evaluated.server).toBe(1);
  expect(evaluated.client).toBe(0);

  const bytes = await serializeRsc('cached element');
  expect(evaluated.client).toBe(0);

  // Deserializing loads it on demand, and still works.
  await expect(deserializeRsc(bytes)).resolves.toBe('cached element');
  expect(evaluated.client).toBe(1);

  // Concurrent calls have independent streams and can reuse the resolved export.
  const reads = decoderExport.mock.calls.length;
  expect(reads).toBeGreaterThan(0);
  await expect(Promise.all([deserializeRsc(bytes), deserializeRsc(bytes)])).resolves.toEqual([
    'cached element',
    'cached element',
  ]);
  expect(evaluated.client).toBe(1);
  expect(decoderExport).toHaveBeenCalledTimes(reads);
});
