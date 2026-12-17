# Whole-system ETag design review

Base: e052f2bf497d54049a71ebb5fba2146fca032859. Design only; no runtime changes. Node 24.24.0 / TLA-ts 0.0.21, local isolated execution workspace (the previous Vercel sandbox expired). Models are bounded abstractions, not a proof of the implementation or of React's scheduler. See ../ and ../comparison for the previous render/commit and lease comparison.

## Existing contract and history

- Waku #2179 moved the ETag mechanism from Router into Minimal as a behavior-preserving refactor. It introduced the passive subscription in Minimal. #2189 established explicit retained prefetch bases. #2275 introduced the independent layout registration for mounted Roots and left the ETag update passive. #2298 moved metadata out of Elements keys into a WeakMap, preserving each slot's source and readonly Elements. #2356 intentionally lets React order enqueued updates, returns patches and never restores a whole request-time snapshot. The reviewed PRs do not document an intention to delay ETag publication until paint.
- React layout cleanup/setup, Suspense hide/reveal, Strict Mode replay, speculative render abortion, and asynchronous Promise reactions are separate events. Layout setup happens before paint, but Promise reactions are not guaranteed to finish then; a child can run layout setup before its parent. Keep existing Root registration independent of Elements identity and keep the documented mount-time useEffect limitation. A global server callback targets the last registered Root, not the calling component's context; multiple Routers are explicitly out of scope in #2275. An in-flight call retains its captured Root, including if default Root changes. An omitted slot preserves queued updates (#2356), not the dispatch snapshot.
- useEffectEvent is for non-reactive Effect-owned events, not a general global callback or a replacement for cleanup. Reading use(elements) at Root would change the Suspense boundary; render-time mutation would publish abandoned renders. No new React state, ref, provider or custom update queue is needed for the lease.

## Separate guarantees

1. Client publication: only the committed, currently attached Root source can advertise its validators; until its Promise reaction is ready, empty is safe. Transition rendering and cancellation do not publish new metadata.
2. Observed HMR invalidation: after an observed event, old response metadata must not be reused as current validators, including hidden Roots, explicit unstable_base, partial merges, initial SSR, prefetch, and delayed sends. This is a strengthened client-side contract, not necessarily today's documented guarantee.
3. Server omission: server must not omit a source when the retained copy was produced by obsolete code. Server edit and browser notification are distinct asynchronous events. A client epoch alone cannot enforce this global guarantee.
4. Router display/cache correctness: historical immutable designation, static route learning, prefetch reuse, slice fetch identity and React updates have their own contracts. A valid ETag design does not automatically establish these.

## Preferred candidate for (1), (2): layout lease + immutable snapshot + per-slot provenance

- The layout effect owns publication and withdrawal. Its cleanup removes authority before descendant layout setup; setup selects the record and registers its Promise reaction, without awaiting. A late reaction can mutate only that private record cache, never publication. Retain just the last source (same-identity replay reuse); published is a nullable reference to it. Keep mounted Root order/lifetime unchanged.
- Keep historical tag/immutable status and origin together in the existing per-slot WeakMap. Use a unique epoch identity/token (the models use monotonically increasing numbers). Copy the pair without restamping; untagged replacement drops metadata. No new transport fields or public API for this candidate. Do not change isImmutableElement's historical contract. A rotating current-validator WeakMap plus a separate historical marker map is equivalent for modeled reads but splits one provenance concept across maps. A single rotated map would break historical status. Prefer the pair as the implementation candidate, subject to code size/allocation measurements.
- Each settled *immutable record* can collect tags **once**, with the collector's current epoch. Read cached tags only if the snapshot epoch equals the current epoch. No re-collection on invalidation: all slot origins in that record are at most the collection epoch, so none can become eligible in a later epoch. For a record resolving after invalidation, collect only its current-origin slots. Actual JS adoption/collection must be synchronous and records must stay immutable as documented.
- At logical request entry capture the explicit base or the captured Root snapshot (and its epoch). At the last Waku-controlled invocation of the supplied transport, after async encodeReply and enhancer delays, suppress captured headers if the epoch changed. Stamp adopted response tags with this dispatch identity, not completion identity. A new wire send can validly belong to the new epoch while using no old validators. An embedded SSR stream has boot provenance even if consumed after HMR. Decoded enhancer-cached records keep their old provenance; an enhancer replaying a raw old Response is indistinguishable from a fresh one in this protocol. The latter is a counterexample to a fully general client-only proof, not a claim that all enhancers do so.
- One HMR event invalidates once before any listeners, even without a mounted Root. Avoid an extra dispatch flag if possible: event-level invalidation in one Minimal-owned dispatcher, raw listener registration, and an explicit invalidating wrapper for the existing manual default-root refetch. Keep internal callers/tests using proper event entry; verify compatibility, raw listener ordering and existing layering exception. No Root registry change on each Elements update.
- Important: no production implementation is approved by these models alone. Need actual React/bundler/browser tests and compare against simpler server-policy alternatives before choosing HMR scope. Previously proposed re-collection per epoch is unnecessary under the immutable-record invariant.

## Server policy challenge

- Client epoch only: retains valid dev reuse after notifications and does not change protocol, but does NOT prevent an immutable sentinel (or unchanged application validator) from being accepted after a server code edit but before browser notification. A response with obsolete full data can also arrive after HMR; dropping its validators is not equivalent to dropping the data.
- Server ignores client validators in development: eliminates omission across the notification gap without a new client generation protocol; keeps historical designation and can keep emitting tags. Costs all dev omission/reuse, changes development parity, and does not repair Root publication or stale full-data merges. Candidate boundary is common lib/utils-server/request.ts getInput (verify dev detection and adapter contracts), not Router-only buildElements. This is a policy choice, not an enacted fix.
- Server-authoritative generation encoded on wire (separate from historical marker, checking actual generation at server): can preserve valid omission and block old generations despite notification gap, but requires server generation lifetime and protocol changes, cross-adapter/static compatibility and atomic rendering semantics. The model only establishes bounded conditional omission; actual build ID/deployment already has a separate mismatch mechanism. Too broad for the original passive-effect race.
- Recommendation: keep the original production correctness fix scoped to committed-source publication. If requiring (2), implement the refined candidate as an explicitly reviewed HMR extension; if requiring (3), a server policy/protocol decision is unavoidable. For an upstream contribution, do not silently disable development omission or introduce protocol changes; ask whether dev reuse parity or server-authoritative freshness is required. No universal winner over these distinct contracts. No broad runtime diff in this design review.

## Adjacent existing risks (model hypotheses, not reproduced product bugs)

- Router prefetch manager already rotates its maps on clear, so late callbacks populate detached maps. No reason to rewrite.
- slice-cache.ts: second HMR during a first replace=true slice request joins the old request because replace && !request[1] is false. Under "every HMR initiates a fresh lazy-slice request", old request reuse is a counterexample. The generation-aware variant passes, but actual observable failure requires a fixture with two edits and controlled deferred fetch; keep separate from ETag PR.
- hmr.ts calls .then(cache.learnStaticFromElements), while caches.ts clearCaches clears staticRoutePaths. An older callback may re-add old static knowledge after a newer invalidation. Model shows violation under strict freshness; verify actual Router ordering and observable reuse before a bug report. A guard on learning by request/cache generation is a separate candidate.
- Root registration intentionally uses the global default; caller scope is not promised. Never retarget action results based on later default Root. Root absence on mount-time layout is already documented. Do not turn this into a new multi-Router contract.

## Results (TLA-ts 0.0.21)

Nine passing bounded models, 632 distinct states total, all queues exhausted. Each state count is for its own model; not a single integrated 632-state system. Fourteen intentional failing variants/requirements. Eight named theorems / eight strict TLAPM obligations proved.

| Model | Generated | Distinct | Meaning |
| --- | ---: | ---: | --- |
| provenance | 1335 | 209 | pair and rotation equivalent, exact valid reuse, historical marker |
| transport | 38 | 32 | header check, response provenance, embedded initial stream |
| reload-batch | 9 | 9 | one event incl. no Roots, two Roots |
| snapshot | 596 | 199 | constant-time epoch-gated snapshot equivalent to recollection |
| router-reload-guard | 14 | 8 | isolated fresh lazy slice request requirement |
| static-learning-guard | 29 | 18 | isolated static knowledge freshness |
| action-target | 163 | 36 | captured Root, no retarget |
| server-policy | 66 | 27 | synchronous server evaluation assumption, omission safety |
| notification-gap | 262 | 94 | independent client/server code epochs |

Counterexamples: restamp on merge; lose history on rotation; omit send check; stamp at completion; raw-response replay; stamp SSR at consumption; listener-local invalidation with zero Roots; listener-local invalidation with two Roots; stale snapshot; second replace request reuse; stale static learning; retarget action; accept unfiltered sentinel; server edit before browser HMR.

EpochContract.tla 5 obligations: revoke, historical designation, copy, eligibility, clear. Snapshot.tla 3 obligations: equality with recollection for fixed origins, expiration, detachment. Bounded tests allow two edits, two slots, constrained pending requests/selected identities. No React integration or CPU/bundle benchmark, no E2E and no Waku runtime modifications in this round.

Reproduce from audit/rc7 after npm ci:
    bash design/react-etags/whole-system/run.sh

## Implementation gates (next round)

1. First add observable regressions for stale tags in child layout (update, not initial mount), pending/rejected commits, abandoned transitions, Strict Mode, hide/reveal, old/new Promise resolution, two Roots, and captured target. Assert actual wire headers or server omission, not only mutable store fields. No changes to Root mount registration.
2. Compare candidate production bundle, allocations, normal commit cost and request header cost vs active guard baseline. If HMR extension is chosen, test mixed-era partial merges, empty/cleared/non-Latin-1/symbol cases, SSR embedded stream delayed, enhancer delay before inner invocation, POST encoding delay, old callback after observed HMR, no Root and multiple Root event, manual/default reload, historical immutable pinning, prefetch and custom merge. Actual custom transport cache freshness is an explicit trust boundary.
3. Test two fast HMRs with slow lazy slice and stale static learning independently; reproduce before classifying them as defects.
4. Run compile, relevant unit tests, lint/format/typecheck, browser HMR/Router/instant navigation/cache-tag E2E and Node 22/24 CI. Waku CONTRIBUTING requires focused behavior, no unrelated refactor and proof that regressions fail without the fix.

References: https://github.com/wakujs/waku/pull/2179 ; https://github.com/wakujs/waku/pull/2189 ; https://github.com/wakujs/waku/pull/2275 ; https://github.com/wakujs/waku/pull/2298 ; https://github.com/wakujs/waku/pull/2356 ; https://react.dev/reference/react/useLayoutEffect ; https://react.dev/reference/react/useEffectEvent ; https://react.dev/reference/react/Suspense
