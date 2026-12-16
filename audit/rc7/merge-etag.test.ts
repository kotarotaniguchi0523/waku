import assert from 'node:assert/strict';
import { gen, property } from '@anomaly/tear/pbt';
import { propTest } from '@anomaly/tear/pbt/node';
import { buildMergePatch } from '../../packages/waku/src/router/client-core-utils/merge-patch.ts';
import { buildElements } from '../../packages/waku/src/lib/utils-server/build-elements.ts';
import {
  parseClientEtags,
  serializeClientEtags,
} from '../../packages/waku/src/lib/utils-isomorphic/etags.ts';
import {
  adoptElements,
  combineElements,
  collectEtags,
} from '../../packages/waku/src/minimal/client-utils/element-etags.ts';

const opts = { maxRuns: 1000, seed: 2510 };
const route = { path: '/p', query: '', hash: '' };
const patch = (base: unknown, current: unknown) =>
  buildMergePatch(
    { route, elements: { shared: 'response' } },
    { shared: current },
    { shared: base },
    { settled: route },
  );
propTest(
  'unchanged primitive slot accepts response',
  opts,
  property(
    gen.constantFrom(NaN, 0, -0, 1, undefined, null, 'a', false),
    (value) => {
      assert.equal(patch(value, value).shared, 'response');
    },
  ),
);
propTest(
  'changed primitive slot retains concurrent update',
  opts,
  property(
    gen.constantFrom(0, -0, 1, NaN, undefined, null),
    gen.constantFrom(0, -0, 1, NaN, undefined, null),
    (base, current, cx) => {
      cx.assume(!Object.is(base, current));
      assert.equal(Object.hasOwn(patch(base, current), 'shared'), false);
    },
  ),
);
propTest(
  'no client validator means no validator-clear entry',
  opts,
  property(
    gen.constantFrom(
      'constructor',
      'toString',
      'hasOwnProperty',
      'valueOf',
      'page',
    ),
    async (slot) => {
      const result = await buildElements(parseClientEtags(null), {
        [slot]: { render: () => slot },
      });
      assert.deepEqual(result.elements, { [slot]: slot });
      assert.deepEqual(result.etags, {});
    },
  ),
);
propTest(
  'valid ETag header round trip',
  opts,
  property(
    gen.constantFrom('constructor', 'toString', 'a', 'page'),
    gen.constantFrom('v1', 'é', 'a b', '"v2"', 1),
    (slot, tag) => {
      const etags = { [slot]: tag } as Record<string, string | 1>;
      assert.deepEqual(parseClientEtags(serializeClientEtags(etags)), etags);
    },
  ),
);
propTest(
  'element merge keeps validators for selected values',
  opts,
  property(
    gen.bool(),
    gen.constantFrom('v1', 'v2', 1),
    gen.constantFrom('v3', 'v4', 1),
    (take, tagA, tagB) => {
      const a = adoptElements({ shared: 'a', _etags: { shared: tagA } });
      const b = adoptElements({ shared: 'b', _etags: { shared: tagB } });
      const merged = combineElements(a, b, { filter: () => take });
      assert.equal(merged.shared, take ? 'b' : 'a');
      assert.deepEqual(collectEtags(merged), { shared: take ? tagB : tagA });
    },
  ),
);
