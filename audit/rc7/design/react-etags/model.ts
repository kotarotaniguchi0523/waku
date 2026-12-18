// Policy: 0 passive publication; 1 layout publication; 2 layout detach +
// per-mounted invalidation; 3 detach + global provenance; 4 render publication;
// 5 always empty; 6 layout detach/reattach + passive source publication.
// Generate variants by replacing only the policy initializer.
let policy: 0 | 1 | 2 | 3 | 4 | 5 | 6 = 3;
let committed: 1 | 2 = 1;
let work: 0 | 1 | 2 = 0;
let visible = true;
let sameCommit = false;
// 0 idle/yield; 1 child layout; 2 parent layout; 3 child passive;
// 4 parent passive. Mutation cleanup precedes 1 on changed dependencies.
let phase: 0 | 1 | 2 | 3 | 4 = 0;
let epoch: 0 | 1 = 0;
// A and B are immutable record identities with known validation provenance.
// 0 absent, 1 pending, 2 fulfilled, 3 rejected.
let a: 1 | 2 | 3 = 2;
let b: 0 | 1 | 2 | 3 = 0;
let bEpoch: 0 | 1 = 0;
let selected: 0 | 1 | 2 = 1;
let attached = true;
let cached: 0 | 1 | 2 = 1;
let invalidated = false;
let notified = true;
const fulfilled = (id: 0 | 1 | 2) =>
  (id === 1 && a === 2) || (id === 2 && b === 2);
const currentEpoch = (id: 0 | 1 | 2) =>
  id === 1 ? epoch === 0 : id === 2 && bEpoch === epoch;
const claim = () =>
  policy === 5 || !visible || !attached || invalidated ||
  ((policy === 3 || policy === 6) && !currentEpoch(selected)) ? 0 : cached;
const select = () => {
  if (selected !== committed || policy === 0 || policy === 1) {
    selected = committed;
    cached = 0;
    notified = false;
    invalidated = false;
  }
  attached = true;
};
export const createB = () => {
  if (b !== 0) return;
  b = 1;
  bEpoch = epoch;
};
export const begin = (id: 1 | 2) => {
  if (phase !== 0 || !visible || work !== 0 || id === committed ||
      (id === 2 && b === 0)) return;
  work = id;
  if (policy === 4) {
    selected = id;
    cached = fulfilled(id) ? id : 0;
    attached = true;
    notified = fulfilled(id);
  }
};
export const abort = () => {
  if (phase !== 0 || work === 0) return;
  work = 0;
};
export const commit = (urgent: boolean) => {
  if (phase !== 0 || work === 0 || !visible) return;
  // A transition waits; an urgent commit may expose a fallback instead.
  if (!urgent && !fulfilled(work)) return;
  if (policy === 2 || policy === 3 || policy === 6) attached = false;
  sameCommit = false;
  committed = work;
  work = 0;
  phase = 1;
};
export const childLayout = () => {
  if (phase !== 1) return;
  phase = 2;
};
export const parentLayout = () => {
  if (phase !== 2) return;
  if (policy === 6) {
    if (selected === committed) attached = true;
  } else if (policy !== 0) select();
  phase = 3;
};
export const skipPassiveOnReveal = () => {
  if (phase !== 3 || !sameCommit) return;
  phase = 0;
};
export const childPassive = () => {
  if (phase !== 3) return;
  phase = 4;
};
export const parentPassive = () => {
  if (phase !== 4) return;
  if (policy === 0 || policy === 6) select();
  phase = 0;
};
export const settleB = (success: boolean) => {
  if (b !== 1) return;
  b = success ? 2 : 3;
};
// Promise reactions are separate events, including a late callback for a
// detached source. Only the selected record's local cache can affect reads.
export const notify = (id: 1 | 2) => {
  if (!fulfilled(id) || selected !== id || notified) return;
  cached = id;
  notified = true;
};
export const hide = () => {
  if (!visible || phase !== 0 || work !== 0) return;
  visible = false;
  if (policy === 2 || policy === 3 || policy === 6) attached = false;
};
export const reveal = () => {
  if (visible || phase !== 0) return;
  visible = true;
  sameCommit = true;
  // Layout cleanup/setup replays even with identical dependency identity.
  // Passive effects may be retained (Suspense); Activity can replay both.
  phase = 1;
};
export const replay = () => {
  if (!visible || phase !== 0 || work !== 0) return;
  sameCommit = true;
  if (policy === 2 || policy === 3 || policy === 6) attached = false;
  phase = 1;
};
export const hmr = () => {
  if (epoch === 1) return;
  epoch = 1;
  // Existing registry visits only visible/mounted stores.
  if (visible) {
    invalidated = true;
    cached = 0;
  }
};
// A synchronous call is allowed when old UI remains during a yielded render,
// at child effects on updates, and in the settled state. It never waits.
export const safeClaim = () => claim() === 0 ||
  (claim() === committed && fulfilled(committed) && currentEpoch(committed));
export const renderDoesNotPublish = () => work === 0 || selected !== work;
// Progress is a separate conditional objective, not a requirement to send tags
// while pending or invalidated, or before layout registration.
export const usefulWhenReady = () =>
  !visible || phase !== 0 || work !== 0 || !fulfilled(committed) ||
  !currentEpoch(committed) || !notified || claim() === committed;
