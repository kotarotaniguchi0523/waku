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

## Counterexample investigation: cache coherence vs freshness

The earlier latest-started-wins counterexample is real store divergence, but not sufficient to classify a product bug. The path store provides a retained ETag base and immutable shell, not a latest-response contract. The query entry is what navigation may reuse within TTL. See caches.ts, instant-navigation.ts, instant-elements.ts, and docs/guides/navigation-prefetching.mdx (prefetch and instant navigation).

The executable `prefetch-order-validation.ts` uses the actual prefetch manager, buildElements, and the same compiled element-etags module instance that the manager uses. Run after compile from audit/rc7:
```sh
node --import tsx theorems/prefetch-order-validation.ts
```
PASS: query reuse=new; path base=old with matching old tag; revalidation=new; dynamic extra render=1; immutable renders=0. Also verifies that a late response cannot restore a query entry invalidated by expire(). The first draft of the reproducer imported the source rather than compiled element-etags module, accidentally creating a separate WeakMap for tags; corrected before recording results. The measured extra render is for this synthetic single-slot example, not a production benchmark.

`PrefetchRevalidation.tla` (4 obligations): with valid content validators, a matching tag implies the same value; revalidation obtains the server snapshot value and tag whether it retains the base or receives a new pair. Assumes a valid nonempty validator and coherent server snapshot, not global freshness after concurrent mutations. `QueryIdentity.tla` (3 obligations): success does not reinsert a query entry, failure cannot remove a replacement entry, invalidation removes reuse. These are abstract action theorems, not refinement proofs. Both strict TLAPS runs passed with fresh caches.

`prefetch-start-order.ts` refutes the assumption that a later-started request necessarily observes a newer server snapshot. Trace: startFirst, startSecond, sampleSecond(v1), mutate(v2), sampleFirst(v2). 36 generated, 20 distinct at violation, exit 12. Thus a request-start generation guard could discard newer data, and a global path guard could discard valid contributions from other queries. No production change proposed on the basis of this counterexample alone. A server revision protocol would be required for authoritative freshness ordering; ETags are equality validators, not sequence numbers.

Focused Vitest: prefetch-cache, minimal-etags, router-commit: 103/103, 3 files. Compile and actual reproducer passed. Full unit/E2E and comprehensive implementation refinement not run.

## Navigation authority, build isolation and element merge

Base 0194f61. TLA-ts 0.0.21, Node 24 Vercel Sandbox. New strict proofs:
`NavigationAuthority.tla` (4 theorems, 9 obligations): active is either absent or the newest issued identity; a superseded/cancelled request cannot queue a result or add effects; queued authority is monotonic. Corresponds to requestRef identity check after cache.load in navigation.ts. It does not prove that an already queued React update cannot commit, nor that callbacks are non-reentrant. Completion is abstract and can be repeated in this unbounded model.
`BuildIsolation.tla` (3, 8): accepted responses belong only to the configured build; mismatch does not adopt; matching response does not increment rejection. Assumes nonempty configured build ID, the checked fetch path, and truthful build metadata, not arbitrary custom enhancers or HMR.
`ReloadGuard.tla` (3, 8): automatic reload occurs at most once for a given tab/build marker, marker disables another automatic reload, explicit reload does not increment automatic count. Assumes functioning persistent sessionStorage and no external deletion of marker; deliberate override and storage failures are exceptions in actual code.
`EtagMerge.tla` (6, 6): chosen value/tag pair preserved, excluded pair unchanged, untagged replacement clears tag, no invented tag, composition law and idempotence with fixed per-slot selection. Abstract single-slot model; absent incoming slot means not selected; NoTag denotes absence, not an on-wire tag. Composition is for fixed selections, not arbitrary stateful filters.

All 16 named theorems / 31 obligations passed strict TLAPS with fresh caches. Cumulative: 38 named theorems / 68 obligations.

Run from this directory:
```sh
for module in NavigationAuthority BuildIsolation ReloadGuard EtagMerge; do
  ../node_modules/.bin/tla tlapm --strict --threads 1 --cache-dir /tmp/waku-next-proof "$module.tla" || exit 1
done
../node_modules/.bin/tla navigation-interleaving.ts
```

Finite navigation model: at most three requests; same authority guard plus at-most-once completion assumption (Promise settlement), cancel and arbitrary response order. 48 generated, 27 distinct, 0 remaining, monotonic queue and bounded effects. It is not React scheduling or an actual implementation refinement proof.

Actual ETag code validation from audit/rc7: `node --import tsx theorems/etag-merge-validation.ts`. Exhaustively tests 49 records on each side (two slots, seven states each: absent or one of two values including own undefined, each with one of three tags including no tag), four filter masks: 9604 cases. Compares actual adoptElements/combineElements/collectEtags against a separate pair selection oracle, checks input preservation and repeated-merge idempotence. All passed. Uses a single source module instance for the WeakMap. Excludes invalid/reserved keys, arbitrary symbol keys, object identity and stateful filters.

Compile passed. Focused Vitest 304/304, six files: minimal-etags, minimal-client, minimal-rsc-enhancers, router-client, router-commit, router-load. No production code change. Full unit/E2E and general proof of refinement not performed.

## Internal lifecycle: weak Flight publication, Root connection and validators

Base f3c7414. TLA-ts 0.0.21, Node 24, Vercel Sandbox. Strict fresh-cache TLAPS: WeakPublication (6 theorems / 11 obligations), RootConnection (3 / 8), RootValidators (3 / 8). All passed. Cumulative 50 named theorems / 95 obligations.

WeakPublication: abstract single weak marker, first resolution wins, at most one publication, no publication while remaining binary bytes are nonzero, closed stream cannot publish, already emitted value never changes, EOF fills a known marker even when unresolved. A Consume step ends before a separate abstract Publish; actual scanner may flush synchronously at a boundary. Does not prove full Flight grammar or arbitrary stream implementation. Finite weak-publication-interleaving.ts: one marker, one 3-byte binary record, two resolution values, EOF and cancellation; 199 generated, 82 distinct, no states left. Actual weak-stream-validation.ts: 1359 cases, all single byte split positions and sampled two-cut combinations, varying resolution time and EOF with no resolution, UTF-8 and embedded marker-like binary payload; compares text with expected record boundaries. It checks a valid UTF-8 binary payload, not arbitrary invalid UTF-8 bytes. Run from audit/rc7 with node --import tsx theorems/weak-stream-validation.ts.

RootConnection: unique connection identities, older cleanup cannot disconnect replacement, current cleanup disconnects; arbitrary generations. Corresponds to server-function-routing.ts identity check. Not a proof of reentrant callbacks or React commit order.

AUDIT-005: Root's passive effect attached a .then to each committed elements promise without a cleanup guard. Custom merge may replace the previous promise without waiting (public useMergeElements contract). Repro: commit pending A, replace with B, resolve B, resolve A. Visible elements stay B but store.etags becomes A. Unlike prefetch path-base divergence, the value and advertised validator now belong to different records. callServerRsc sends store.etags; if server's validator matches A, it may omit a slot whose visible value is B. Actual regression in minimal-etags.test.tsx failed on original code at the validator assertion (old vs new). The server-side buildElements comparison in the final test also verifies that a server with tag A returns A when client holds B. Minimal fix in client-runtime.tsx: effect-local active flag cleared in cleanup; obsolete fulfillment callback cannot publish validators. No new state/ref or API. Pending current records retain previous behavior; guarantee is for settled current records after effect cleanup/setup, not arbitrary passive-effect timing or custom enhancers.

root-validator-race.ts: counterexample, 9 generated, 8 distinct before violation. root-validator-fixed.ts: 10 generated, 8 distinct, no violation. RootValidators.tla proves settled-validator coherence, obsolete settlement cannot modify validators, active resolution updates both for arbitrary generations. The model treats commit/cleanup as atomic and resolution as paired; it is not an unconditional React scheduling refinement theorem. Run from this directory:

\`\`\`sh
for module in WeakPublication RootConnection RootValidators; do
  ../node_modules/.bin/tla tlapm --strict --threads 1 --cache-dir /tmp/waku-internal-proof "$module.tla" || exit 1
done
../node_modules/.bin/tla weak-publication-interleaving.ts
../node_modules/.bin/tla root-validator-fixed.ts
# deliberately fails:
../node_modules/.bin/tla root-validator-race.ts
\`\`\`

Focused Vitest 94/94 (5 suites), test typecheck, ESLint, Prettier, compile and diff check passed. Full Waku test result recorded in Space. E2E and full refinement not run.
