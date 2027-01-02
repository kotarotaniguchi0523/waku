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
    const methods = [
      [Uint8Array.prototype, 'toBase64'],
      [Uint8Array, 'fromBase64'],
    ] as const;
    const descriptors = methods.map(([obj, key]) => Object.getOwnPropertyDescriptor(obj, key));
    try {
      for (const [obj, key] of methods) {
        Object.defineProperty(obj, key, { value: undefined, configurable: true });
      }
      for (const bytes of samples) {
        const base64 = bytesToBase64Web(bytes);
        expect(base64).toBe(bytesToBase64Node(bytes));
        expect(base64ToBytesWeb(base64)).toEqual(bytes);
      }
    } finally {
      methods.forEach(([obj, key], i) => {
        const descriptor = descriptors[i];
        if (descriptor) {
          Object.defineProperty(obj, key, descriptor);
        } else {
          Reflect.deleteProperty(obj, key);
        }
      });
    }
  });
});
