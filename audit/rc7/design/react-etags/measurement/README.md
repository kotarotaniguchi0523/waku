# React ETag publication: implementation measurements (2026-12-17)

Status: implementation prototypes for design review; no runtime change is approved or landed. Baseline: `0ab6d26562c9c026d36d78609b45f2b4b089cc01` (Waku 1.0.0-rc.7). All performance and React/Chromium test measurements below ran in a Vercel Sandbox (Amazon Linux 2023, 2 vCPU Intel Xeon 2.90 GHz, 4 GB RAM, Node 24.24.0, pnpm 11.3.0, Chromium 159.0.8154.6). The additional bounded TLA-ts model ran in the local executor, not Vercel.

## Compared contracts and implementations

- Base: original passive publication with active guard.
- Layout: `layout.patch`, layout-effect cleanup revokes old validators; independent Root registration remains intact.
- Full/pair (improved A): `full.patch`, layout lease, epoch-gated immutable snapshot, slot-origin pairs, late transport guard, initial SSR provenance and event-level HMR invalidation. Runtime diff: five source files, +92/-50 lines. An existing synthetic RootStore-only test is replaced with a mounted multi-Root regression.
- Shared epoch: `full.patch` followed by `shared-epoch.patch`, one record epoch plus optional stale-slot set. Historical tags remain in the existing tags map. A merge at the current epoch marks copied obsolete tags as stale, clears the mark for a fresh or untagged replacement, and never restamps old validators. Entire obsolete records are rejected by a single epoch comparison. For normal fresh records, use the original Object.fromEntries collector. This compresses validation eligibility, not full historical generation identity; it relies on monotonic epochs.

The first two regression failures in the base concern commitment/lease ordering. Layout fixes both. The other five base failures are the stronger *observed HMR* contract; the layout candidate intentionally does not solve them. Neither full candidate can guarantee server-side omission safety during the gap between the server edit and the client HMR notification, nor protect against arbitrary raw-response replay by an enhancer. None should be represented as a universal React correctness proof. See ../whole-system/README.md.

## Correctness and checks

| Result | Base | Layout | Full/pair |
| --- | ---: | ---: | ---: |
| Existing Vitest tests | 1612/1612 | 1612/1612 | 1611/1611 |
| Additional regressions | 4/11 | 6/11 | 11/11 |
| Compile code + types | pass | pass | pass |
| Relevant Chromium E2E (dev and production) | 41/41 | not run | 41/41 |

The eleven regressions mount React roots using happy-dom and mocked Flight transport; they assert outgoing ETags, not just state fields. They cover descendant layout commit, suspended transition, StrictMode pending replacement, independent Root registration, hidden/revealed Root, mixed origin merge and immutable marker, delayed POST encodeReply, mounted multiple Root invalidation, embedded initial SSR, delayed enhancer, multiple HMR listeners. Production browser E2E covers existing cache-tag, hot-reload.dev and instant-nav tests; it is not equivalent to exercising every added regression in Chromium. Weak-promise runtime fixture passed. Full/pair changed-file ESLint, Prettier and git diff --check passed after test-only lint fixes (11/11 rerun). Node 22/26 not measured.

## Production bundle (cache-tag fixture)

| Variant | JS raw bytes | gzip bytes | Brotli bytes |
| --- | ---: | ---: | ---: |
| Base | 280219 | 88297 | 75859 |
| Layout | 280236 | 88299 | 75777 |
| Full/pair | 280499 | 88418 | 75950 |

Two JS files; per-file compression, then sum. Full/pair gzip delta +121 B (+0.137%). Raw products and filenames in bundle-results.json.

## CPU microbenchmarks

Actual compiled Waku element metadata modules. Four operations (adopt, combine, collect, collect+serialize header), 1/10/100/1000 fresh-tagged slots; 7 fresh Node processes per scenario and variant, interleaved/rotated, two warmups, GC before timed loop, `max(300, ceil(200000/n))` iterations, per-operation median, min, max and MAD. Raw data in metadata-results.json. Synthetic all-tagged data; no React/network. Header benchmark deliberately includes collect to expose cost; full snapshot publication does not re-collect on every request.

| Slots | Base header μs | Layout μs | Full/pair μs | Full/pair relative |
| --- | ---: | ---: | ---: | ---: |
| 1 | 0.403 | 0.406 | 0.253 | -37.2% |
| 10 | 1.651 | 1.662 | 0.973 | -41.1% |
| 100 | 13.928 | 13.905 | 9.362 | -32.8% |
| 1000 | 204.789 | 196.468 | 286.940 | +40.1% |

Full/pair collect alone at 1000: 193.717 μs vs 131.742 μs (+47.0%). Dynamic object property insertion is a plausible contributor, not an isolated causal measurement. Full/pair adopt at 10 slots also +20.5%; combine at 1000 +1.5%. Do not equate noise or synthetic CPU deltas with app-wide behavior.

## Retained heap stress

Fresh Node processes, 7 repetitions interleaved, 200,000 slots per retained collection, same payload reused, actual adoptElements, 3 GC calls before and after retaining newly adopted immutable records. HeapUsed delta / retained slots includes the record itself, its metadata, and values; not total app RSS or domain-specific memory. Full/pair tuples add ~64 B/slot in this stress.

| Slots per record | Base B/slot | Layout B/slot | Full/pair B/slot |
| --- | ---: | ---: | ---: |
| 10 | 67.42 | 67.43 | 131.43 |
| 100 | 45.39 | 45.39 | 109.39 |
| 1000 | 36.83 | 36.83 | 100.83 |

## Browser navigation

Three distinct production build artifacts in isolated fixture roots, three separate Node servers, verifying exact client bundle filename requested by each browser context. Chromium click capture to target DOM mutation via MutationObserver (not total Playwright click duration or paint). Seven rotated rounds per variant, fresh browser context per round, 10 warmup + 20 measured round trips. No full document reload after the initial load and no page errors. 30 RSC requests per round (warmup included), all 30 had nonempty ETag header, for each candidate. Home is a static route; cached page is dynamic. Initial failed harness attempt clicked before hydration and is excluded. No tests run concurrently with timing.

| Variant | Cached median (range) ms | Home median (range) ms |
| --- | ---: | ---: |
| Base | 15.9 (15.6–16.0) | 15.0 (14.7–15.1) |
| Layout | 15.8 (15.7–16.0) | 15.0 (14.7–15.2) |
| Full/pair | 15.8 (15.7–15.9) | 14.9 (14.7–15.2) |

Round median MAD 0.1 ms across all variants/directions. Differences below this effective noise floor; no clear regression in this fixture. No claim about large client trees or heterogeneous physical devices. Raw observations in nav-results.json.

## Additional formal check (shared epoch)

`shared-epoch-model.ts` compares full origin eligibility with shared epoch + stale bit in a two-slot/two-record bounded system with three monotonic epochs, late adoption, filtered overlay, retained mixed records and untagged replacement. TLC: 90,304 generated, 3,022 distinct states, queue exhausted. Intentional re-stamping mutant violates exactA1 after 37 generated states. Historical tags are identical by representation choice; this model only checks validator eligibility and no future origin, not the entire Waku runtime.

## Reproduction

Use a fresh disposable checkout of the baseline and install the lockfile with Node 24 and pnpm. The shell script restores modified runtime/test files and uses absolute paths in a Vercel Sandbox (`/vercel/waku` and `/tmp/measure-upload`); never run it on an uncommitted developer working tree.

1. Copy patch files, benchmark scripts and the `.tsx.txt` test to /tmp/measure-upload, renaming the test copy to `minimal-etag-publication.test.tsx`.
2. From the disposable checkout, run `bash /tmp/measure-upload/run-variants.sh`.
3. Install Chromium with `pnpm exec playwright install chromium` and the required OS shared libraries; copy nav-benchmark-fixed.mjs and heap-bench.mjs to the repo root and invoke Node on each (separately, no concurrent test jobs).
4. For E2E, restore original sources or apply full.patch, compile Waku and run `pnpm exec playwright test --workers=1 --project=chromium-dev --project=chromium-prd --reporter=line e2e/cache-tag.spec.ts e2e/instant-nav.spec.ts e2e/hot-reload.dev.spec.ts`.
5. For shared epoch, apply full.patch then shared-epoch.patch, copy the additional test, recompile, run all Waku tests, build the fixture, copy compiled dist to packages/waku/.measure-variants/shared. Replace the variants array in metadata-bench.mjs and heap-bench.mjs with ['base','full','shared'] and use distinct result filenames. Retain only fresh baseline/variant artifacts.
6. From audit/rc7 install locked npm dependencies and run `npx tla design/react-etags/measurement/shared-epoch-model.ts` in a temporary directory (copy the model first). To see the failure, set restamp = true in a disposable copy.

No production code changed in this audit commit. Test only lint fixes in saved reproduction fixture do not change behavior. The full patch remains a prototype, not a proposed public API.

## Shared-epoch refinement: second measurement round

The pair variant improves small collections but allocates a tuple per tagged slot and regresses 1,000-slot collection. The shared-epoch variant removes the per-slot common-path allocation at the cost of a record metadata object, a conditional obsolete set, and somewhat more code. It preserves eligibility rather than exact historical epoch identity, which is not used by Waku's current callers.

Shared-epoch: compile code/types, 100 unit files, **1622/1622 tests** (1611 existing + 11 additional), weak-promise, relevant Chromium E2E **41/41**, changed-file ESLint and Prettier all passed. Production JS: 280739 raw, 88500 gzip (+203 B / +0.230% vs base), 76036 Brotli (+177 B). The added candidate uses no new React hooks, no public API change.

Compare the second independent interleaved timing round, not the first round's baseline. Machines and processes can vary over time; raw results shared-metadata-results.json.

| Slots | Base header μs | Pair μs | Shared epoch μs | Shared relative vs base |
| --- | ---: | ---: | ---: | ---: |
| 1 | 0.418 | 0.256 | 0.412 | -1.4% |
| 10 | 1.685 | 0.983 | 1.730 | +2.7% |
| 100 | 14.517 | 9.650 | 14.626 | +0.8% |
| 1000 | 269.505 | 332.147 | 252.667 | -6.2% |

The shared collector alone at 1000: 141.354 μs vs base 139.624 μs (+1.2%) vs pair 210.716 μs. Shared combine at 10 slots +12.8% (3.185 vs 2.822 μs); at 1000 +1.7% (872.796 vs 858.126 μs). 10-slot adopt +3.1%; 100-slot +4.1%. Median of seven processes, but the 1000-slot header range is wide (shared 224.319–372.873 μs); do not claim a 6.2% reliable speedup. The large first-round regression was substantially mitigated.

| Slots per record | Base B/slot | Pair B/slot | Shared B/slot |
| --- | ---: | ---: | ---: |
| 10 | 67.42 | 131.43 | 71.44 |
| 100 | 45.39 | 109.39 | 45.89 |
| 1000 | 36.83 | 100.83 | 36.87 |

Shared-epoch normal-case memory overhead ~40–50 B per record, not ~64 B for each slot. The stale Set only exists on mixed/overlaid obsolete records; this stress uses *fresh* homogeneous records and does not measure worst-case obsolete Set heap. Raw data shared-heap-results.json.

`SharedEpoch.tla` adds five unbounded local algebraic obligations, all five proved by strict TLAPM: read equivalence, copy preserves encoding, adopt preserves encoding, invalidation revokes and untagged never valid. They rely on monotonic epochs, no future origin, immutable record metadata after construction, and do not establish arbitrary asynchronous React or transport system correctness. Bounded TLC and strict proof both ran in the local executor; all implementation tests and performance measurements ran in Vercel.

Independent, identically configured production browser timing round (base, pair, shared; 140 measured round trips + 70 warmup each). All expected hashed assets verified, no unexpected document navigation or page errors; 30 RSC requests with nonempty headers per round.

| Variant | Cached median (range) ms | Home median (range) ms |
| --- | ---: | ---: |
| Base | 15.8 (15.5–16.0) | 15.1 (14.6–15.3) |
| Full/pair | 15.7 (15.6–15.9) | 15.0 (14.6–15.1) |
| Shared epoch | 15.9 (15.5–15.9) | 15.0 (14.7–15.2) |

Same measurement method, separate round. Raw in shared-nav-results.json. No clear navigation latency difference.

### Mixed/obsolete epoch stress (HMR path only)

Comparison of pair and shared on actual compiled modules. Half of the retained slots are obsolete, half replaced with fresh tags. A separate collect-only scenario reads an entirely obsolete record. Each scenario: 7 interleaved fresh processes, warmed up twice, GC, same iteration schedule. The original implementation does not model provenance so is not an equivalent comparison here. Raw data mixed-results.json.

| Slots | Operation | Pair μs | Shared μs | Shared relative |
| --- | --- | ---: | ---: | ---: |
| 10 | combine | 2.501 | 4.253 | +70.0% |
| 10 | mixed header | 0.681 | 1.744 | +156.1% |
| 10 | obsolete collect | 0.156 | 0.042 | -72.9% |
| 100 | combine | 26.907 | 28.162 | +4.7% |
| 100 | mixed header | 5.160 | 12.084 | +134.2% |
| 100 | obsolete collect | 1.793 | 0.059 | -96.7% |
| 1000 | combine | 722.649 | 726.860 | +0.6% |
| 1000 | mixed header | 105.098 | 150.505 | +43.2% |
| 1000 | obsolete collect | 10.255 | 0.124 | -98.8% |

The shared candidate has a real mixed-record slow path; it is not universally faster. Mixed-header cost 150.505 μs vs 105.098 μs at 1000 (about +45 μs), while entirely obsolete records can reject without scanning. This matters in HMR (or manual invalidation) rather than ordinary production navigation. No mixed-record heap stress was performed. In addition, the deterministic compiled-code differential property test `shared-equivalence.mjs` (xorshift32 seed 0x49a49b) passed 1,000 generated sequences, 30,000 transitions, 120,000 retained-record comparisons (all values, advertised tags and historical immutable status) with late responses, partial merging/filtering, invalidation and absent/empty/invalid/current validators. Run it and mixed-bench.mjs from the root after constructing both compiled variants.

## Recommendation

For the narrowly scoped original React commit bug, the layout-only change (+2/-2 lines) is sufficient for the reproduced commit/pending cases with minimal code churn. It intentionally does not solve five distinct HMR continuity failures. Keep Root registration separate; no useEffectEvent, render-time mutation, new state, or custom React queue required.

For the stronger observed-HMR contract, shared epoch is the preferred *prototype* over pair: nearly baseline retained memory and ordinary collection, same correctness checks and indistinguishable browser navigation in the measured fixture. It has more production diff (+115/-57 lines across five files), +203 B gzip and a slower mixed-HMR path; do not silently merge it into the minimal fix. The server notification gap, arbitrary enhancer replay trust boundary, Node22/26, browser coverage of newly added cases and mixed heap remain unresolved or unmeasured. No upstream PR or production runtime change is made.
