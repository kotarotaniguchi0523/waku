import { describe, expect, test, vi } from 'vitest';
import { injectRscPayload } from '../src/lib/utils-server/rsc-html-stream.js';

const enc = new TextEncoder();
const dec = new TextDecoder();

const streamFromChunks = (chunks: readonly Uint8Array[], delayMs = 0): ReadableStream<Uint8Array> =>
  new ReadableStream<Uint8Array>({
    async start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(chunk);
        if (delayMs > 0) {
          await new Promise((resolve) => setTimeout(resolve, delayMs));
        }
      }
      controller.close();
    },
  });

const runFlightScripts = (html: string, initialSelf: Record<string, unknown> = {}) => {
  const selfObj: { __FLIGHT_DATA?: unknown } = { ...initialSelf };
  const scripts = [...html.matchAll(/<script(?:[^>]*)>([\s\S]*?)<\/script>/g)];
  for (const [, script] of scripts) {
    new Function('self', script!)(selfObj);
  }
  return selfObj.__FLIGHT_DATA as BlobPart[];
};

const readText = async (stream: ReadableStream<Uint8Array>): Promise<string> =>
  new Response(stream).text();

describe('injectRscPayload', () => {
  test('injects text RSC payload before </body></html>', async () => {
    const html = streamFromChunks([enc.encode('<html><body><h1>hi</h1></body></html>')]);
    const rsc = streamFromChunks([enc.encode('0:"hello"\n')]);
    const out = await readText(html.pipeThrough(injectRscPayload(rsc)));

    expect(out.startsWith('<html><body><h1>hi</h1>')).toBe(true);
    expect(out.endsWith('</body></html>')).toBe(true);
    const flightData = runFlightScripts(out);
    expect(flightData).toEqual(['0:"hello"\n']);
  });

  test('batches same-tick Flight chunks and emits before the RSC stream closes', async () => {
    let controller!: ReadableStreamDefaultController<Uint8Array>;
    const rsc = new ReadableStream<Uint8Array>({
      start(c) {
        controller = c;
      },
    });
    const html = streamFromChunks([enc.encode('<html><body></body></html>')]);
    const reader = html.pipeThrough(injectRscPayload(rsc, { nonce: 'nonce' })).getReader();
    const firstHtml = dec.decode((await reader.read()).value);
    controller.enqueue(enc.encode('first'));
    controller.enqueue(enc.encode(' second'));
    const firstScript = dec.decode((await reader.read()).value);
    expect(runFlightScripts(firstScript, { __FLIGHT_DATA: { tagName: 'A' } })).toEqual([
      'first second',
    ]);
    expect(firstScript).toContain('Array.isArray(self.__FLIGHT_DATA)');

    controller.enqueue(enc.encode(' third'));
    controller.close();
    let rest = '';
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      rest += dec.decode(value, { stream: true });
    }
    rest += dec.decode();
    expect(rest).toContain('<script nonce="nonce">self.__FLIGHT_DATA.push(');
    expect(rest).not.toContain('Array.isArray(self.__FLIGHT_DATA)');
    expect(runFlightScripts(firstHtml + firstScript + rest)).toEqual(['first second', ' third']);
    expect(rest.endsWith('</body></html>')).toBe(true);
  });

  test('flushes incomplete Flight bytes at EOF after an earlier batch', async () => {
    let controller!: ReadableStreamDefaultController<Uint8Array>;
    const rsc = new ReadableStream<Uint8Array>({
      start(c) {
        controller = c;
      },
    });
    const html = streamFromChunks([enc.encode('<html><body></body></html>')]);
    const reader = html.pipeThrough(injectRscPayload(rsc)).getReader();
    await reader.read();
    controller.enqueue(new Uint8Array([0x61, 0xf0, 0x9f]));
    const firstScript = dec.decode((await reader.read()).value);
    expect(runFlightScripts(firstScript)).toEqual(['a']);
    controller.close();
    let rest = '';
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      rest += dec.decode(value, { stream: true });
    }
    rest += dec.decode();
    expect(rest).toContain('<script>self.__FLIGHT_DATA.push(');
    expect(await new Blob(runFlightScripts(firstScript + rest)).bytes()).toEqual(
      new Uint8Array([0x61, 0xf0, 0x9f]),
    );
  });

  test('escapes nonce attributes and handles non-ASCII nonces with binary data', async () => {
    const html = streamFromChunks([enc.encode('<html><body></body></html>')]);
    const payload = new Uint8Array([0xff, 0x00, 0xfe, 0x01]);
    const rsc = streamFromChunks([payload]);
    const out = await readText(
      html.pipeThrough(injectRscPayload(rsc, { nonce: 'a"b<c>&d-日本語' })),
    );

    expect(out).toContain('nonce="a&quot;b&lt;c&gt;&amp;d-日本語"');
    const flightData = runFlightScripts(out);
    expect(await new Blob(flightData).bytes()).toEqual(payload);
  });

  test('escapes </script and <!-- inside text payloads', async () => {
    const html = streamFromChunks([enc.encode('<html><body></body></html>')]);
    const text = '<!-- comment </script> </SCRIPT> 0</script/';
    const rsc = streamFromChunks([enc.encode(text)]);
    const out = await readText(html.pipeThrough(injectRscPayload(rsc)));

    expect(out.match(/<\/script>/gi)).toHaveLength(1);
    const flightData = runFlightScripts(out);
    expect(flightData).toEqual([text]);
  });

  test('replaces a clobbered non-array self.__FLIGHT_DATA before pushing', async () => {
    const html = streamFromChunks([
      enc.encode('<html><body><a id="__FLIGHT_DATA"></a></body></html>'),
    ]);
    const rsc = streamFromChunks([enc.encode('payload')]);
    const out = await readText(html.pipeThrough(injectRscPayload(rsc)));

    const flightData = runFlightScripts(out, { __FLIGHT_DATA: { tagName: 'A' } });
    expect(flightData).toEqual(['payload']);
  });

  test('reconstructs multibyte UTF-8 split across RSC chunks', async () => {
    const text = '日本語🚀テスト';
    const bytes = enc.encode(text);
    const html = streamFromChunks([enc.encode('<html><body></body></html>')]);
    // Split every byte into its own chunk so multi-byte sequences cross chunk boundaries.
    const rsc = streamFromChunks(Array.from(bytes, (_, i) => bytes.subarray(i, i + 1)));
    const out = await readText(html.pipeThrough(injectRscPayload(rsc)));

    const flightData = runFlightScripts(out);
    expect(flightData.every((part) => typeof part === 'string')).toBe(true);
    expect(flightData.join('')).toBe(text);
  });

  test('preserves trailing incomplete UTF-8 at EOF and invalid byte after incomplete sequence', async () => {
    const html = streamFromChunks([enc.encode('<html><body></body></html>')]);
    // Chunk 1 ends with incomplete 3-byte UTF-8, chunk 2 does not continue it, chunk 3 ends with incomplete lead at EOF.
    const chunks = [
      new Uint8Array([0x61, 0xe3, 0x81]),
      new Uint8Array([0x41, 0x42]),
      new Uint8Array([0xf0, 0x9f]),
    ];
    const expected = new Uint8Array([0x61, 0xe3, 0x81, 0x41, 0x42, 0xf0, 0x9f]);
    const out = await readText(html.pipeThrough(injectRscPayload(streamFromChunks(chunks))));

    const flightData = runFlightScripts(out);
    expect(await new Blob(flightData).bytes()).toEqual(expected);
  });

  test('preserves UTF-8 BOM at stream start and after binary chunks', async () => {
    const html = streamFromChunks([enc.encode('<html><body></body></html>')]);
    const bom = new Uint8Array([0xef, 0xbb, 0xbf]);
    const chunks = [bom, new Uint8Array([0xff, 0xfe]), bom, enc.encode('ok')];
    const expected = new Uint8Array([...bom, 0xff, 0xfe, ...bom, ...enc.encode('ok')]);
    const out = await readText(html.pipeThrough(injectRscPayload(streamFromChunks(chunks))));

    const flightData = runFlightScripts(out);
    expect(await new Blob(flightData).bytes()).toEqual(expected);
  });

  test('handles large binary payloads and non-zero byteOffset subarrays without stack overflow', async () => {
    const html = streamFromChunks([enc.encode('<html><body></body></html>')]);
    const backing = new Uint8Array(210_000);
    for (let i = 0; i < backing.length; i++) {
      backing[i] = i & 0xff;
    }
    const subarray = backing.subarray(137, 205_137);
    const out = await readText(html.pipeThrough(injectRscPayload(streamFromChunks([subarray]))));

    const flightData = runFlightScripts(out);
    expect(await new Blob(flightData).bytes()).toEqual(subarray);
  });

  test('uses Uint8Array.fromBase64 for binary Flight data when available', async () => {
    const html = streamFromChunks([enc.encode('<html><body></body></html>')]);
    const payload = new Uint8Array([0xff, 0xfe, 1, 2, 3]);
    const out = await readText(html.pipeThrough(injectRscPayload(streamFromChunks([payload]))));
    const fromBase64 = vi.fn((base64: string) => Uint8Array.from(Buffer.from(base64, 'base64')));
    const BrowserUint8Array = class extends Uint8Array {
      static fromBase64 = fromBase64;
    };
    const self = { __FLIGHT_DATA: [] };
    const script = out.match(/<script>([\s\S]*?)<\/script>/)![1]!;
    new Function('self', 'Uint8Array', script)(self, BrowserUint8Array);

    expect(fromBase64).toHaveBeenCalledOnce();
    expect(self.__FLIGHT_DATA).toEqual([payload]);
  });

  test('keeps valid UTF-8 slices as text inside large mixed text and binary chunks', async () => {
    const html = streamFromChunks([enc.encode('<html><body></body></html>')]);
    const text = 'a' + '😀'.repeat(20_000);
    const payload = new Uint8Array([...enc.encode(text), 0xff]);
    const out = await readText(html.pipeThrough(injectRscPayload(streamFromChunks([payload]))));

    const flightData = runFlightScripts(out);
    expect(flightData.length).toBeGreaterThan(1);
    expect(flightData.slice(0, -1).every((part) => typeof part === 'string')).toBe(true);
    expect(await new Blob(flightData).bytes()).toEqual(payload);
  });

  test('does not split </body></html> across chunks or ticks', async () => {
    const html = new ReadableStream<Uint8Array>({
      async start(controller) {
        controller.enqueue(enc.encode('<html><body><p>hi</p></bo'));
        await new Promise((resolve) => setTimeout(resolve, 10));
        controller.enqueue(enc.encode('dy></ht'));
        await new Promise((resolve) => setTimeout(resolve, 10));
        controller.enqueue(enc.encode('ml>'));
        controller.close();
      },
    });
    const rsc = streamFromChunks([enc.encode('rsc-data')]);
    const out = await readText(html.pipeThrough(injectRscPayload(rsc)));

    expect(out.startsWith('<html><body><p>hi</p>')).toBe(true);
    expect(out.endsWith('</body></html>')).toBe(true);
    expect(out.indexOf('<script>')).toBeLessThan(out.lastIndexOf('</body></html>'));
    expect(runFlightScripts(out)).toEqual(['rsc-data']);
  });

  test('preserves literal </body></html> inside HTML content and injects before the final trailer', async () => {
    const html = streamFromChunks([
      enc.encode('<html><body><pre>&lt;/body&gt;</body></html></pre></body></html>'),
    ]);
    const rsc = streamFromChunks([enc.encode('data')]);
    const out = await readText(html.pipeThrough(injectRscPayload(rsc)));

    expect(out.startsWith('<html><body><pre>&lt;/body&gt;</body></html></pre>')).toBe(true);
    expect(out.endsWith('</body></html>')).toBe(true);
    expect(runFlightScripts(out)).toEqual(['data']);
  });

  test('does not split multibyte UTF-8 characters in HTML across injected scripts', async () => {
    const emoji = enc.encode('🎉');
    const html = new ReadableStream<Uint8Array>({
      async start(controller) {
        controller.enqueue(
          new Uint8Array([...enc.encode('<html><body>'), ...emoji.subarray(0, 2)]),
        );
        await new Promise((resolve) => setTimeout(resolve, 10));
        controller.enqueue(new Uint8Array([...emoji.subarray(2), ...enc.encode('</body></html>')]));
        controller.close();
      },
    });
    const rsc = streamFromChunks([enc.encode('flight')]);
    const out = await readText(html.pipeThrough(injectRscPayload(rsc)));

    expect(out).toContain('🎉');
    expect(out).not.toContain('\ufffd');
    expect(runFlightScripts(out)).toEqual(['flight']);
  });

  test('completes without deadlocking when HTML stream is empty', async () => {
    const html = streamFromChunks([]);
    const rsc = streamFromChunks([enc.encode('only-rsc')]);
    const out = await readText(html.pipeThrough(injectRscPayload(rsc)));

    expect(runFlightScripts(out)).toEqual(['only-rsc']);
  });

  test('settles concurrent read and cancel while awaiting a slow RSC stream', async () => {
    let htmlCancelled = false;
    let rscCancelled = false;

    const html = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(enc.encode('<html><body>hi</body></html>'));
        controller.close();
      },
      cancel() {
        htmlCancelled = true;
      },
    });
    const rsc = new ReadableStream<Uint8Array>({
      start() {
        // Never closes on its own.
      },
      cancel() {
        rscCancelled = true;
      },
    });

    const out = html.pipeThrough(injectRscPayload(rsc));
    const reader = out.getReader();
    const first = await reader.read();
    expect(dec.decode(first.value)).toBe('<html><body>hi');
    await expect(
      Promise.all([reader.read(), reader.cancel('client disconnected')]),
    ).resolves.toEqual([{ done: true, value: undefined }, undefined]);
    expect(rscCancelled).toBe(true);
    expect(htmlCancelled).toBe(false);
  });

  test('cancels an active HTML stream and RSC stream on mid-stream cancel', async () => {
    let htmlCancelled = false;
    let rscCancelled = false;

    const html = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(enc.encode('<html><body>part1'));
      },
      cancel() {
        htmlCancelled = true;
      },
    });
    const rsc = new ReadableStream<Uint8Array>({
      start() {},
      cancel() {
        rscCancelled = true;
      },
    });

    const out = html.pipeThrough(injectRscPayload(rsc));
    const reader = out.getReader();
    await reader.read();
    await reader.cancel('abort');
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(htmlCancelled).toBe(true);
    expect(rscCancelled).toBe(true);
  });

  test('propagates errors from rscStream and htmlStream', async () => {
    const html1 = streamFromChunks([enc.encode('<html><body></body></html>')]);
    const failingRsc = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.error(new Error('rsc boom'));
      },
    });
    await expect(readText(html1.pipeThrough(injectRscPayload(failingRsc)))).rejects.toThrow(
      'rsc boom',
    );

    let rscCancelled = false;
    const failingHtml = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.error(new Error('html boom'));
      },
    });
    const rsc2 = new ReadableStream<Uint8Array>({
      cancel() {
        rscCancelled = true;
      },
    });
    await expect(readText(failingHtml.pipeThrough(injectRscPayload(rsc2)))).rejects.toThrow(
      'html boom',
    );
    expect(rscCancelled).toBe(true);
  });

  test('keeps same-tick HTML tags intact under slow-consumer backpressure', async () => {
    const html = new ReadableStream<Uint8Array>({
      async start(controller) {
        for (let i = 0; i < 6; i++) {
          controller.enqueue(enc.encode('<div '));
          controller.enqueue(enc.encode(`id="d${i}">`));
          controller.enqueue(enc.encode('content</div>'));
          await new Promise((resolve) => setTimeout(resolve, 2));
        }
        controller.enqueue(enc.encode('</body></html>'));
        controller.close();
      },
    });
    const rsc = streamFromChunks([enc.encode('r1'), enc.encode('r2')], 3);
    const outStream = html.pipeThrough(injectRscPayload(rsc));
    const reader = outStream.getReader();
    let out = '';
    while (true) {
      const { value, done } = await reader.read();
      if (done) {
        break;
      }
      out += dec.decode(value, { stream: true });
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
    out += dec.decode();

    for (let i = 0; i < 6; i++) {
      expect(out).toContain(`<div id="d${i}">content</div>`);
    }
    expect(runFlightScripts(out).join('')).toBe('r1r2');
  });
});
