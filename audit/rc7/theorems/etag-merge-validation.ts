import assert from 'node:assert/strict';
import {
  adoptElements,
  collectEtags,
  combineElements,
} from '../../../packages/waku/src/minimal/client-utils/element-etags.ts';
import { ETAGS_ID } from '../../../packages/waku/src/lib/utils-isomorphic/etags.ts';

type Pair =
  | { present: false }
  | { present: true; value: string | undefined; tag: string | 1 | undefined };

const choices: Pair[] = [
  { present: false },
  ...(['value', undefined] as const).flatMap((value) =>
    ([undefined, 'v1', 1] as const).map((tag) => ({
      present: true as const,
      value,
      tag,
    })),
  ),
];
const keys = ['route:/a', 'constructor'] as const;
const states = choices.flatMap((a) => choices.map((b) => [a, b] as const));
const encode = (state: readonly Pair[]) => {
  const entries: [string, unknown][] = [];
  const tags: [string, unknown][] = [];
  keys.forEach((key, i) => {
    const pair = state[i]!;
    if (pair.present) {
      entries.push([key, pair.value]);
      if (pair.tag !== undefined) tags.push([key, pair.tag]);
    }
  });
  return adoptElements({
    ...Object.fromEntries(entries),
    [ETAGS_ID]: Object.fromEntries(tags),
  });
};
const decode = (
  elements: Readonly<Record<string | symbol, unknown>>,
): Pair[] => {
  const tags = collectEtags(elements);
  return keys.map((key) =>
    Object.hasOwn(elements, key)
      ? {
          present: true,
          value: elements[key] as string | undefined,
          tag: Object.hasOwn(tags, key) ? tags[key] : undefined,
        }
      : { present: false },
  );
};
let checked = 0;
for (const a of states) {
  for (const b of states) {
    for (let mask = 0; mask < 4; mask++) {
      const filter = (key: string | symbol) =>
        keys.some((k, i) => k === key && !!(mask & (1 << i)));
      const expected = keys.map((key, i) =>
        b[i]!.present && filter(key) ? b[i]! : a[i]!,
      );
      const left = encode(a);
      const right = encode(b);
      const merged = combineElements(left, right, { filter });
      assert.deepEqual(decode(merged), expected);
      assert.deepEqual(decode(left), a);
      assert.deepEqual(decode(right), b);
      assert.deepEqual(
        decode(combineElements(merged, right, { filter })),
        expected,
      );
      checked++;
    }
  }
}
console.log(
  'PASS: ' +
    checked +
    ' finite merge cases, including repeated merge and input preservation',
);
