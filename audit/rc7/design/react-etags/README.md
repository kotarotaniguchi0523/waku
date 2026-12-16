# React-constrained ETag architecture model

Base: Waku RC7 fork audit branch 9597013. TLA-ts 0.0.21; Node v24.24.0 in Vercel Sandbox. Design only: no product code or runtime/API change. Derive admissible designs rather than prove a previously chosen implementation by construction.

## Environment constraints

R1 Render and state updaters are pure, speculative work may be restarted or discarded. No external publication from render, including writing a ref or store. React owns Elements state. useMemo is not semantic identity.
R2 Transition may retain old committed content while work is pending; urgent updates may commit a pending promise and suspend descendants. Model uses the Root's committed Elements record as request-time retained base, not the last painted pixels.
R3 Layout cleanup on changed dependencies is in the mutation phase, before layout setup. Descendant layout setup can run before Root layout setup. Passive setup runs later; descendant passive may precede parent passive; Promise callbacks need not have run by either child effect. The implementation-order assumption was checked in React v19.3.1 ReactFiberCommitEffects.js; not an independent public guarantee about every renderer. Model permits extra microtask interleavings, conservative for safety.
R4 StrictMode can replay setup/cleanup; outer Suspense can detach and reattach layout effects with unchanged identity while passive effects remain intact; Activity can replay passive too. Replay is not a new validated record. Hidden Root may be absent from Waku's mounted registry.
R5 Hooks only in React render; useEffectEvent is local to effect code, not a global reader for callServerRsc; use/await pending data is not an admissible synchronous read for the global action path. useInsertionEffect is for CSS-in-JS. No added suspension or synchronous external-store update.
R6 Server Function stays callable without waiting for current Elements. Waku warns against mount-time calls in descendant layout effects; update-time layout calls are included here. Nonempty validators claim data of the selected Root's committed record; empty tags are allowed until valid. Bare calls retain default-Root selection, not caller-context identity.
R7 HMR invalidation must not revive invalidated data after hide/reveal, including a Root absent from the mounted registry. Strengthened design requirement, not a claim that Waku currently promises global invalidation of hidden roots. Provenance belongs to validated data, not request completion/setup time.
R8 Ready stable valid data should be reusable; always empty is not satisfactory. No repeated full tag collection per action; cache once per selected source; same-source replay preserves cache.

References: https://react.dev/reference/rules/components-and-hooks-must-be-pure ; https://react.dev/reference/react/useRef ; https://react.dev/reference/react/useMemo ; https://react.dev/reference/react/use ; https://react.dev/reference/react/useEffectEvent ; https://react.dev/reference/react/useEffect ; https://react.dev/reference/react/useLayoutEffect ; https://react.dev/reference/react/Suspense ; https://react.dev/reference/react/StrictMode ; https://react.dev/reference/react/Activity ; https://react.dev/reference/react/useSyncExternalStore ; https://react.dev/reference/react/useInsertionEffect ; https://github.com/facebook/react/blob/v19.3.1/packages/react-reconciler/src/ReactFiberCommitEffects.js ; Waku #2127, #2275, #2298, docs/guides/minimal-api.mdx, minimal/client-runtime.tsx, client-utils/root-store.ts.

## Bounded policy exploration

model.ts is one environment; run.sh generates variants. Two record identities (including A -> B -> A reuse), one HMR epoch change, one visible/hidden Root, speculative begin/abort, urgent/transition commit, child/parent layout/passive phases, replay including skipping passive effects on same-record reveal, B resolution/rejection, separate notification and HMR. Nonempty claim must identify a fulfilled committed record with valid provenance. Render must not publish speculative work. Stable ready notified records in current epoch must be reusable. Callback isolation modeled by record identity; old callbacks only update their private source. No arbitrary fiber trees or actual paint.

| Policy | Generated / distinct | Result |
|---|---:|---|
| passive setup only | 22 / 17 | safeClaim fails on new commit before child layout |
| layout setup only | 22 / 17 | same counterexample |
| layout detach + mounted-only invalidation | 173 / 91 | safeClaim fails: hide -> HMR -> reveal -> setup |
| layout detach + scoped source + provenance | 1850 / 675 | all states, no violation |
| render publication | 6 / 6 | renderDoesNotPublish fails |
| always empty | initial state | usefulWhenReady fails |
| layout detach/reattach + passive source setup + provenance | 1860 / 681 | all states, no violation |

Successful designs share the protocol: cleanup withdraws authority before descendants may run; setup attaches only a committed source; settlement fills private cache; read checks attachment, fulfillment and provenance. Layout-only can attach sooner. Split variant reattaches unchanged source in layout (including reveal with no passive replay), selects a new source in passive. Preserves passive collection but uses two effects and longer conservative miss window. Neither needs useEffectEvent.

IMPORTANT: record epoch is an abstract validation-provenance assumption, not a field already in Waku. Finite model associates B's validated contents with its creation epoch. A new promise may combine older slots; old request may complete after HMR. Sound real design needs per-slot provenance or conservative invalidation of unknown/mixed provenance. Stamping at layout setup is insufficient. Hidden-root requirement may be relaxed if HMR is explicitly limited to mounted roots. No finalized implementation.

## Abstract proofs

CommitAuthority.tla: 11 named theorems / 17 obligations (arbitrary Records and natural epochs, total EpochOf and immutable provenance). Inductive invariant covers attached authority, ready set, cache ownership; claims current ready data in current epoch, speculative render/abort cannot publish, mutation detaches before read, hidden/detached no claim, obsolete notifications cannot change selected cache, same-source setup preserves cache, epochs monotonic, invalidated records cannot advertise, ready attached record reusable.
Observability.tla: 3 / 3. Identical external observation immediately before/after a new commit cannot support Old reuse before it and empty-or-New afterward. Need earlier detachment, explicit caller-owned base, or no validator. Conditional indistinguishability result, not impossibility for all React implementations.
MergeContract.tla: 4 / 4. Truthful equality validator and omitted slot preserve latest queued value; if changed since request it differs from request-time server snapshot. Cannot guarantee full snapshot and newer queued-value preservation simultaneously without protocol change. Waku intentionally preserves queued values; not a newly classified product bug.
24 named theorems / 30 strict obligations passed. Initial proof attempt failed Init and invalidated-record obligations; explicit assumptions and previous safety lemma resolved them. Initial Observability parse error corrected. No omitted proofs.

## Validator provenance at the slot boundary

slot-provenance.ts tests two slots, one HMR epoch change, a request captured before or after invalidation, response patch updates one slot and retains the other. Per-slot origin preservation: 122 generated / 35 distinct / all explored. Whole-record restamp: 12 generated / 9 distinct, counterexample start -> invalidate -> response(1,FALSE): updating A without a validator must not cause retained old B's validator to be marked as current. Late tagged responses are also old-generation claims. SlotProvenance.tla (6 theorems / 6 obligations): selected and omitted pairs preserve generation; retained old slot and late response cannot advertise old validators; fresh slot remains reusable; epoch increment invalidates prior-generation slot without traversing it. Single arbitrary slot, pointwise extension to a map with pure selection.

The practical direction is to associate validity provenance with the existing per-slot ETag metadata, carry it through the same selection as the value/tag, and filter claims at read. Capture generation at request dispatch rather than completion, conservatively omit tags with unknown provenance. HMR can increment an epoch instead of iterating mounted Root caches, provided all validator reads use the epoch. This avoids hidden-root invalidation loss but changes internal metadata and requires verifying SSR bootstrap, Instant Navigation pinned slots, custom merge and HMR ordering. This pass proves abstract design, not that the existing protocol implements these prerequisites.

## Progress and limitations

action-progress.ts: pending custom replacement can depend on this very action's result. Under weak fairness of start/send/respond/resolve and eventual transport response, nonwaiting path settles (15 generated / 5 distinct). Awaiting Elements first yields temporal counterexample (3 generated / 2 distinct; start then stutter). Permissible dependency model, not observed production deadlock.
Finite ready property is conditional on notification; unbounded proofs are safety, not general liveness/refinement. No browser tests, product implementation, actual HMR transport, or performance benchmark in this pass. Default Root contract retained; arbitrary multi-Root interleavings and mixed provenance remain refinement obligations.

Run after npm ci in audit/rc7:
    bash design/react-etags/run.sh
