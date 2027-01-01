import { concatUint8Array } from '../utils-isomorphic/stream.js';

const encoder = new TextEncoder();
const utf8Decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
const TRAILER_BYTES = encoder.encode('</body></html>');
const EMPTY = new Uint8Array(0);
const FLIGHT_DATA_PUSH =
  '(Array.isArray(self.__FLIGHT_DATA)?self.__FLIGHT_DATA:self.__FLIGHT_DATA=[]).push(';
const SCRIPT_PREFIX = `<script>${FLIGHT_DATA_PUSH}`;
const SCRIPT_SUFFIX = ')</script>';
const BASE64_DECODE_PREFIX =
  '(b=>{if(Uint8Array.fromBase64)return Uint8Array.fromBase64(b);let s=atob(b),u=new Uint8Array(s.length),i=s.length;while(i--)u[i]=s.charCodeAt(i);return u})("';
const BASE64_DECODE_SUFFIX = '")';
const MIXED_SPLIT_BYTES = 0x8000;
const ATTR_ESCAPE_BY_CHAR: Record<string, string> = {
  '&': '&amp;',
  '"': '&quot;',
  '<': '&lt;',
  '>': '&gt;',
};

type Uint8ArrayWithToBase64 = Uint8Array & { toBase64?: () => string };

const HAS_TO_BASE64 =
  typeof (Uint8Array.prototype as Uint8ArrayWithToBase64).toBase64 === 'function';
const HAS_BUFFER = typeof Buffer === 'function';

const escapeAttr = (str: string) =>
  /[&"<>]/.test(str) ? str.replace(/[&"<>]/g, (ch) => ATTR_ESCAPE_BY_CHAR[ch]!) : str;

// Escape HTML comments and closing script tags without breaking regex literals like 0</script/.
const escapeScript = (script: string) => {
  if (!script.includes('<')) {
    return script;
  }
  return script.replace(/<!--/g, '<\\!--').replace(/<\/(script)/gi, '</\\$1');
};

const mergeChunks = (prefix: Uint8Array, chunks: readonly Uint8Array[]) => {
  let total = prefix.byteLength;
  let count = total > 0 ? 1 : 0;
  let single = prefix;

  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i]!;
    if (chunk.byteLength > 0) {
      total += chunk.byteLength;
      count++;
      single = chunk;
    }
  }
  if (total === 0) {
    return EMPTY;
  }
  if (count === 1) {
    return single;
  }

  const out = new Uint8Array(total);
  let offset = 0;
  if (prefix.byteLength > 0) {
    out.set(prefix, 0);
    offset = prefix.byteLength;
  }
  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i]!;
    if (chunk.byteLength > 0) {
      out.set(chunk, offset);
      offset += chunk.byteLength;
    }
  }
  return out;
};

const findTrailerPrefixLength = (bytes: Uint8Array) => {
  const len = bytes.byteLength;
  const maxLen = len < TRAILER_BYTES.byteLength ? len : TRAILER_BYTES.byteLength;
  outer: for (let n = maxLen; n > 0; n--) {
    const start = len - n;
    if (bytes[start] !== 60) {
      continue;
    }
    for (let i = 1; i < n; i++) {
      if (bytes[start + i] !== TRAILER_BYTES[i]) {
        continue outer;
      }
    }
    return n;
  }
  return 0;
};

const getTrailingIncompleteUtf8Length = (bytes: Uint8Array) => {
  const len = bytes.byteLength;
  let cont = 0;
  while (cont < 3 && cont < len && (bytes[len - 1 - cont]! & 0xc0) === 0x80) {
    cont++;
  }
  const leadIdx = len - 1 - cont;
  if (leadIdx < 0) {
    return 0;
  }
  const lead = bytes[leadIdx]!;
  const expected =
    lead >= 0xf0 && lead <= 0xf4
      ? 4
      : lead >= 0xe0 && lead <= 0xef
        ? 3
        : lead >= 0xc2 && lead <= 0xdf
          ? 2
          : 0;
  const actual = cont + 1;
  if (actual >= expected) {
    return 0;
  }
  if (actual >= 2) {
    const b1 = bytes[leadIdx + 1]!;
    if (
      (lead === 0xe0 && b1 < 0xa0) ||
      (lead === 0xed && b1 > 0x9f) ||
      (lead === 0xf0 && b1 < 0x90) ||
      (lead === 0xf4 && b1 > 0x8f)
    ) {
      return 0;
    }
  }
  return actual;
};

const bytesToBase64 = (bytes: Uint8Array) => {
  if (HAS_TO_BASE64) {
    return (bytes as Uint8ArrayWithToBase64).toBase64!();
  }
  if (HAS_BUFFER) {
    return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString('base64');
  }
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i += 0x8000) {
    const slice = bytes.subarray(i, i + 0x8000);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
};

const writeTextChunk = (
  text: string,
  controller: ReadableStreamDefaultController<Uint8Array>,
  scriptPrefix: string,
) => {
  const payload = escapeScript(JSON.stringify(text));
  controller.enqueue(encoder.encode(scriptPrefix + payload + SCRIPT_SUFFIX));
};

const writeBase64Chunk = (
  bytes: Uint8Array,
  controller: ReadableStreamDefaultController<Uint8Array>,
  scriptPrefix: string,
) => {
  const script =
    scriptPrefix +
    BASE64_DECODE_PREFIX +
    bytesToBase64(bytes) +
    BASE64_DECODE_SUFFIX +
    SCRIPT_SUFFIX;
  controller.enqueue(encoder.encode(script));
};

const decodeUtf8 = (bytes: Uint8Array) => {
  try {
    return utf8Decoder.decode(bytes);
  } catch {
    return null;
  }
};

// Keep valid UTF-8 text slices in large mixed text+binary chunks as strings to avoid base64 bloat.
const writeMixedChunk = (
  bytes: Uint8Array,
  controller: ReadableStreamDefaultController<Uint8Array>,
  scriptPrefix: string,
) => {
  let offset = 0;
  while (offset < bytes.byteLength) {
    let end = Math.min(offset + MIXED_SPLIT_BYTES, bytes.byteLength);
    if (end < bytes.byteLength) {
      const incomplete = getTrailingIncompleteUtf8Length(bytes.subarray(offset, end));
      if (incomplete < end - offset) {
        end -= incomplete;
      }
    }
    const slice = bytes.subarray(offset, end);
    const text = decodeUtf8(slice);
    if (text !== null) {
      writeTextChunk(text, controller, scriptPrefix);
    } else {
      writeBase64Chunk(slice, controller, scriptPrefix);
    }
    offset = end;
  }
};

const writeRscStream = async (
  reader: ReadableStreamDefaultReader<Uint8Array>,
  controller: ReadableStreamDefaultController<Uint8Array>,
  scriptPrefix: string,
  isStopped: () => boolean,
) => {
  let pending: Uint8Array = EMPTY;

  while (!isStopped()) {
    const { done, value: chunk } = await reader.read();
    if (done || isStopped()) {
      break;
    }
    if (chunk.byteLength === 0) {
      continue;
    }
    const bytes = pending.byteLength > 0 ? concatUint8Array([pending, chunk]) : chunk;
    const incomplete = getTrailingIncompleteUtf8Length(bytes);
    const head = incomplete ? bytes.subarray(0, bytes.byteLength - incomplete) : bytes;

    const text = head.byteLength > 0 ? decodeUtf8(head) : '';
    if (text !== null) {
      if (text.length > 0) {
        writeTextChunk(text, controller, scriptPrefix);
      }
      pending = incomplete ? bytes.slice(bytes.byteLength - incomplete) : EMPTY;
    } else {
      if (bytes.byteLength > MIXED_SPLIT_BYTES) {
        writeMixedChunk(bytes, controller, scriptPrefix);
      } else {
        writeBase64Chunk(bytes, controller, scriptPrefix);
      }
      pending = EMPTY;
    }
  }

  if (!isStopped() && pending.byteLength > 0) {
    writeBase64Chunk(pending, controller, scriptPrefix);
  }
};

export function injectRscPayload(
  rscStream: ReadableStream<Uint8Array>,
  options?: { nonce?: string | undefined },
): ReadableWritablePair<Uint8Array, Uint8Array> {
  let resolveFlightDataPromise!: () => void;
  const flightDataPromise = new Promise<void>((resolve) => {
    resolveFlightDataPromise = resolve;
  });
  let startedRsc = false;
  let stopped = false;
  let rscReader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  let outController!: ReadableStreamDefaultController<Uint8Array>;
  let inController: WritableStreamDefaultController | null = null;
  let resolvePull: (() => void) | null = null;

  const nonce = options?.nonce ? escapeAttr(options.nonce) : '';
  const scriptPrefix = nonce ? `<script nonce="${nonce}">${FLIGHT_DATA_PUSH}` : SCRIPT_PREFIX;

  const buffered: Uint8Array[] = [];
  let pendingTail: Uint8Array = EMPTY;
  let timeout: ReturnType<typeof setTimeout> | null = null;

  const clearTimer = () => {
    if (timeout) {
      clearTimeout(timeout);
      timeout = null;
    }
  };

  const releasePull = () => {
    if (resolvePull) {
      const resolve = resolvePull;
      resolvePull = null;
      resolve();
    }
  };

  const cancelRsc = (reason: unknown) => {
    if (rscReader) {
      void rscReader.cancel(reason).catch(() => {});
    } else if (!startedRsc) {
      void rscStream.cancel(reason).catch(() => {});
    }
  };

  const stop = (reason: unknown, errorOutput: boolean) => {
    if (stopped) {
      return;
    }
    stopped = true;
    clearTimer();
    buffered.length = 0;
    pendingTail = EMPTY;
    releasePull();
    cancelRsc(reason);
    if (errorOutput) {
      try {
        outController.error(reason);
      } catch {
        // ignore if already errored or closed
      }
    }
    try {
      inController?.error(reason);
    } catch {
      // ignore if already errored or closed
    }
    resolveFlightDataPromise();
  };

  const flushBufferedChunks = () => {
    if (buffered.length === 0) {
      return;
    }

    const combined = mergeChunks(pendingTail, buffered);
    buffered.length = 0;
    if (combined.byteLength === 0) {
      return;
    }

    // Hold a trailing </body></html> prefix or incomplete UTF-8 sequence across script injections.
    const holdLen = findTrailerPrefixLength(combined) || getTrailingIncompleteUtf8Length(combined);
    pendingTail = holdLen ? combined.slice(combined.byteLength - holdLen) : EMPTY;
    const emitLen = combined.byteLength - holdLen;
    if (emitLen > 0) {
      outController.enqueue(holdLen ? combined.subarray(0, emitLen) : combined);
    }
  };

  const startRsc = () => {
    if (startedRsc || stopped) {
      return;
    }
    startedRsc = true;
    try {
      rscReader = rscStream.getReader();
    } catch (err) {
      stop(err, true);
      return;
    }

    void writeRscStream(rscReader, outController, scriptPrefix, () => stopped)
      .catch((err) => stop(err, true))
      .finally(() => {
        try {
          rscReader?.releaseLock();
        } catch {
          // ignore if reader was already released
        }
        rscReader = null;
        resolveFlightDataPromise();
      });
  };

  const scheduleFlush = () => {
    if (timeout) {
      return;
    }
    timeout = setTimeout(() => {
      timeout = null;
      if (stopped) {
        return;
      }
      try {
        flushBufferedChunks();
      } catch (err) {
        stop(err, true);
        return;
      }
      startRsc();
    }, 0);
  };

  // Explicit pair so readable.cancel() fires immediately even while close() awaits rscStream.
  const readable = new ReadableStream<Uint8Array>({
    start(controller) {
      outController = controller;
    },
    pull: releasePull,
    cancel(reason) {
      stop(reason, false);
    },
  });

  const writable = new WritableStream<Uint8Array>({
    start(controller) {
      inController = controller;
    },
    write(chunk) {
      if (stopped) {
        return;
      }
      // Apply backpressure between tick batches so multi-chunk HTML tags stay intact.
      if (
        buffered.length === 0 &&
        outController.desiredSize !== null &&
        outController.desiredSize <= 0
      ) {
        return new Promise<void>((resolve) => {
          resolvePull = resolve;
        }).then(() => {
          if (stopped) {
            return;
          }
          buffered.push(chunk);
          scheduleFlush();
        });
      }
      buffered.push(chunk);
      scheduleFlush();
    },
    async close() {
      if (stopped) {
        return;
      }
      if (!startedRsc) {
        clearTimer();
        flushBufferedChunks();
        startRsc();
      }
      await flightDataPromise;
      if (stopped) {
        return;
      }
      clearTimer();
      flushBufferedChunks();
      if (pendingTail.byteLength > 0) {
        outController.enqueue(pendingTail);
        pendingTail = EMPTY;
      }
      outController.close();
    },
    abort(reason) {
      stop(reason, true);
    },
  });

  return { readable, writable };
}
