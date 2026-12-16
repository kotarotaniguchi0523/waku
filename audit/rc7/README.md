# RC7 correctness audit

Base: upstream 446235526dd89c632ee3856e5e68f907fcdafb9b.
AI-assisted investigation, Vercel Sandbox, Node 24.24.0.

From the repository root, run pnpm install --frozen-lockfile and pnpm run compile.
Then cd audit/rc7, npm ci, npm test and npm run model.
npm run counterexample intentionally checks the original faulty abstract model.
The models are finite abstractions, not proofs of the complete Waku implementation.

## Confirmed findings

- AUDIT-001: Two always prefetches for one path with different queries; reject one while the other is pending. A subsequent once-prefetch incorrectly starts another fetch.
- AUDIT-002: A parameter named **proto** is not preserved as an own property by the path matcher; a wildcard array changes the result object's prototype.

Regression tests live in the existing Waku Vitest suites. Tear tests use the actual implementation. Replay seed: 2510.
Fork GitHub Issues are disabled (HTTP 410); use this log as an interim tracker.

## Pass 2

- AUDIT-003: Custom binding snapshot conflict detection used strict equality. Unchanged NaN incorrectly blocked a response; +0 to -0 incorrectly accepted an older response. Use Object.is.
- AUDIT-004: Server element builder treated inherited Object.prototype members as previously advertised validators, emitting a spurious clear entry. Read only own client validators.

New Tear tests also cover valid ETag header round trips, selected element/validator pairs, and replacement slice success in both settlement orders. The merge conflict models use symbolic +0/-0/NaN; the slice model covers two requests and success ordering only.

## Pass 4: test effectiveness

Model-based test (Tear 0.3.1, Bun 1.4.5): from audit/rc7, after compiling Waku and running npm ci:

```sh
npx tear test prefetch.tear.ts --seeds 2510..2512 --runs 40 --max-steps 24 --concurrency 1 --schedule random --keep-going --quiet-runs 40 --json
```

120/120 trials, 2880 steps. A temporary mutation replacing `!reservation.pending &&` with `true &&` in prefetch-cache.ts was detected and shrunk to four steps (original 19). Reverted the mutation. Replay token for the mutated version: `tpbt1_VFBCVAEBm8e80_0FFUsEAAIFAAAAAAAABwAAAAAAAwkAAAAAAAEHAAAAAPG_rjM`.

Mutator 0.5.9: scoped Vitest config includes only router-merge-patch.test.ts and minimal-etags.test.tsx (merged with the existing vitest.config.ts); install Mutator inside the Vite workspace filesystem allowlist without modifying Waku's dependencies. From packages/waku, run:

```sh
mutator --include src/router/client-core-utils/merge-patch.ts --include src/lib/utils-server/build-elements.ts --runner vitest --config vitest.mutation-audit.config.ts --reporter agent --no-weak-mutation --no-arid --enable-mutator ArrayElement --enable-mutator ObjectProperty --no-typecheck --concurrency 1 --max-workers 1 --kill-matrix --time-budget 60
```

Baseline 54/55 killed (98.18%). The surviving conditional removed the own-key presence check; a regression test now distinguishes missing keys from own undefined values in both directions. Rerun: 55/55 killed, zero gaps or warnings. Scope is two source files and two test suites, not the entire repository. No production changes. Model test is sequential and does not exercise late settlement after clear or TTL/eviction.

## Pass 5: path, prefetch and slice tests

Mutator 0.5.9, same flags as pass 4 except no kill matrix, time budget 120 seconds.
Source includes: `src/router/client-core-utils/prefetch-cache.ts`, `src/router/isomorphic-utils/path-spec.ts`, `src/router/client-core-utils/slice-cache.ts`.
Vitest include list: prefetch-cache.test.ts, match-route-params.test.ts, path.test.ts, router-protocol.test.tsx, create-pages.test.ts, router-client.test.tsx, adapter-cloudflare.test.ts (under tests/).

Initial result: 470 candidates; 299 killed, 28 survived, 14 no coverage, 2 timeouts, 141 pending. Reported score 87.76%; incomplete run.
Added tests for anonymous parameters, repeated separators, own property descriptors, exact TTL boundary, eviction/replacement rejection, expiry policy, lazy slice registration and stale merges.
Targeted reruns with `--only`: 15/15 previously survived and 11/11 previously not reached killed. These are selected mutants, not a new overall score. Remaining candidates need review; no equivalent mutants accepted.

Slice MBT:

```sh
npx tear test slice.tear.ts --seeds 2510..2512 --runs 40 --max-steps 24 --concurrency 1 --schedule random --keep-going --quiet-runs 40 --json
```

120/120 trials, 2880 steps. Checks request deduplication, replacement, stale success, and delivery to each caller against a reference model. Single slice ID, sequential actions with outstanding requests, success settlements only.

## Pass 6: load, route follow and server function routing

Mutator 0.5.9, same flags as pass 5, time budget 95s. Source includes load.ts, route-follow.ts and server-function-routing.ts under src/router/client-core-utils. Vitest includes router-load, router-server-function-routing, router-client, router-action-client, router-fetch-pipeline, router-caches, route-url, router-intent and router-error-route test suites.

Baseline report: 157 killed, 28 survived, 21 no coverage, 140 pending; reported score 76.21%. Incomplete run. Added direct abort tests, non-404 HTTP error behavior, empty versus symbol-only payloads, intent observation and 404 availability, redirect error and follow limit, action transport headers and origin metadata filtering. Targeted 31 formerly missed mutations: 30 killed initially; remaining follow-limit mutant killed after adding the observed-intent budget test. This is not a full rerun score.

Load MBT:

```sh
WAKU_CONFIG_BASE_PATH=/ npx tear test load.tear.ts --seeds 2510..2512 --runs 40 --max-steps 32 --concurrency 1 --schedule random --keep-going --quiet-runs 40 --json
```

120/120 trials, 3840 steps. Sequential actions over outstanding deferred fetches; checks abort, success, reuse, empty response, rejection, ready redirect and request/follow counters. Does not model React commits or concurrent navigation bindings.
