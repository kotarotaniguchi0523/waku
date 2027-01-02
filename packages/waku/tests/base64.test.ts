import { describe, expect, test } from 'vitest';
import {
  base64ToBytes as base64ToBytesNode,
  bytesToBase64 as bytesToBase64Node,
} from '../src/lib/utils-build/base64-node.js';
import {
  base64ToBytes as base64ToBytesWeb,
  bytesToBase64 as bytesToBase64Web,
} from '../src/lib/utils-isomorphic/base64-web.js';

describe('base64-node and base64-web equivalence', () => {
  const backing = Uint8Array.from({ length: 100_000 }, (_, i) => i & 0xff);
  const samples = [
    new Uint8Array(0),
    new TextEncoder().encode('hello world'),
    Uint8Array.from({ length: 256 }, (_, i) => i),
    backing.subarray(137, 99_137),
  ];

  test('both implementations encode identically', () => {
    for (const bytes of samples) {
      expect(bytesToBase64Node(bytes)).toBe(bytesToBase64Web(bytes));
    }
  });

  test('both implementations round-trip', () => {
    for (const bytes of samples) {
      const base64 = bytesToBase64Web(bytes);
      expect(base64ToBytesWeb(base64)).toEqual(bytes);
      expect(base64ToBytesNode(base64)).toEqual(bytes);
    }
  });

  test('fallback path matches base64-node without native Uint8Array base64 methods', () => {
    const proto = Uint8Array.prototype as Uint8Array & { toBase64?: () => string };
    const ctor = Uint8Array as Uint8ArrayConstructor & {
      fromBase64?: (base64: string) => Uint8Array<ArrayBuffer>;
    };
    const origTo = Object.getOwnPropertyDescriptor(proto, 'toBase64');
    const origFrom = Object.getOwnPropertyDescriptor(ctor, 'fromBase64');
    try {
      Object.defineProperty(proto, 'toBase64', { value: undefined, configurable: true });
      Object.defineProperty(ctor, 'fromBase64', { value: undefined, configurable: true });
      for (const bytes of samples) {
        const base64 = bytesToBase64Web(bytes);
        expect(base64).toBe(bytesToBase64Node(bytes));
        expect(base64ToBytesWeb(base64)).toEqual(bytes);
      }
    } finally {
      if (origTo) {
        Object.defineProperty(proto, 'toBase64', origTo);
      } else {
        Reflect.deleteProperty(proto, 'toBase64');
      }
      if (origFrom) {
        Object.defineProperty(ctor, 'fromBase64', origFrom);
      } else {
        Reflect.deleteProperty(ctor, 'fromBase64');
      }
    }
  });
});
