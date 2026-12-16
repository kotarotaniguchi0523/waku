# Waku abstract model theorems

Audited source: c9fb79b, RC7 audit branch. TLA-ts (npm tla@0.0.21), Node 24 Vercel Sandbox. No Waku production changes. Models are hand-written abstractions, not a verified compiler/refinement from the implementation.

## Strict proof results

Run from audit/rc7 after npm ci:

```sh
cd theorems
for module in FollowBudget SliceGeneration PrefetchIsolation SnapshotMerge ActionOrigin; do
  ../node_modules/.bin/tla tlapm --threads 1 --strict --cache-dir /tmp/waku-proof-cache "$module.tla" || exit 1
done
```

Fresh-cache run: 15 named theorems, 30 obligations, all proved.

| Module | Named theorems | Obligations | Assumptions / abstraction |
| --- | ---: | ---: | --- |
| FollowBudget | 3 | 8 | A single navigation; any natural Limit, follows starts at 0; follow increments once, finish does not change count. |
| SliceGeneration | 3 | 8 | One slice; arbitrary natural request generation, current identity guard before each merge; per-caller merge count, not deduplication of callbacks. |
| PrefetchIsolation | 3 | 8 | One path; clear swaps map identity; settlements attributed to original map; pending is an aggregate count and each live settlement consumes one request. Excludes TTL/eviction and reinsert. |
| SnapshotMerge | 3 | 3 | One eligible slot; equality represents both presence and Object.is identity. Does not model route-owned filters, React scheduling or in-place object mutation. |
| ActionOrigin | 3 | 3 | One origin-bearing response evaluated against current binding, path/query equality; excludes named rerenders and interleavings within callbacks. |

FollowBudget proves invariant and monotonic budget use, not unconditional eventual completion. SliceGeneration proves stale generation cannot modify accepted generation or merge count, and accepted generation cannot decrease. PrefetchIsolation proves nonnegative pending counts and detached map isolation; another pending request survives one rejection. SnapshotMerge proves changed slot preservation, unchanged slot adoption and closure over admissible values. ActionOrigin proves same-route, no pending navigation and connected requirements.

## Finite temporal models

```sh
for model in redirect-liveness slice-progress; do
  ../node_modules/.bin/tla "$model.ts" || exit 1
done
```

Redirect: 42 distinct states, 43 generated, both eventual termination and permanent terminal state under weak fairness. Without fairness (redirect-unfair.ts), 42 states explored and temporal counterexample with infinite stuttering at follow count 20, exit 13. Fairness models eventual transport settlement or timeout, not a real unconditional guarantee. Slice: 10 distinct states, 24 generated, bounded three generations, fair completion leads to no pending work, committed generation never decreases. Old-response safety is additionally addressed by the unbounded theorem. No real-network fairness is assumed without evidence.

## Candidate property refuted: latest-started-wins

`../node_modules/.bin/tla prefetch-response-order.ts` deliberately fails. First request starts, TTL expires, same-key replacement starts, replacement resolves, old request resolves. Final path store is old while the second request has resolved. 14 states generated, 10 distinct at counterexample. This is a candidate property, not a claimed Waku contract.

After compiling Waku (pnpm run compile at repo root), from audit/rc7 run `node --import tsx theorems/prefetch-order-repro.ts`. Confirmed: path store=old, query entry=new (exit 0). This only demonstrates store divergence with a synthetic slot; docs emphasize immutable static shells, so user-visible impact and desired policy remain unresolved. No fix applied.

## Capability and remaining proof plan

TLA-ts supports TS state/action translation, bounded input enumeration, imported pure functions, state invariants, step properties, temporal operators (eventually, always-eventually, eventually-always, leads-to), weak/strong fairness, state constraints, TLC-style config, simulation, deadlock checking, traces, and TLAPS proof obligations. The full tool does not prove arbitrary TS runtime behavior or provide an automatic model-to-code refinement theorem. Proof assumptions and bounds must be reviewed. See https://tla-ts.com/docs/temporal-properties.md, https://tla-ts.com/docs/proving.md, https://tla-ts.com/docs/limits.md and https://tla-ts.com/docs/separate-models.md.

Next: combined prefetch TTL/eviction/clear identities, multiple keys and stores, navigation abort and commit refinement, actual scheduler fairness, slice rejection/reload and multiple IDs, action reconnect with callback failure, ETag and build-ID composition, SSR/static routing. These are not claimed proved.
