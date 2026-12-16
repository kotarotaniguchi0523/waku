// Compare the two effect policies under IDENTICAL React and notification events.
// A: layout cleanup + layout source selection.
// B: layout cleanup + passive source selection; reattach same record in layout.
// 0 = none, 1 = initial record, 2 = replacement.
// All tags stand for immutable, coherent values with immutable provenance.
let epoch: 0 | 1 = 0;
let bEpoch: 0 | 1 = 0;
let b: 0 | 1 | 2 | 3 = 0; // absent, pending, ready, rejected
let committed: 1 | 2 = 1;
let work: 0 | 1 | 2 = 0;
let hidden = false;
let replay = false;
let phase: 0 | 1 | 2 | 3 | 4 = 0;
let sourceA: 1 | 2 = 1;
let sourceB: 1 | 2 = 1;
let attachedA = true;
let attachedB = true;
let cacheA: 0 | 1 | 2 = 1;
let cacheB: 0 | 1 | 2 = 1;
const ready = (id: 0 | 1 | 2) => id === 1 || (id === 2 && b === 2);
const valid = (id: 0 | 1 | 2) =>
  id === 1 ? epoch === 0 : id === 2 && bEpoch === epoch;
const readA = () => !hidden && attachedA && valid(cacheA) ? cacheA : 0;
const readB = () => !hidden && attachedB && valid(cacheB) ? cacheB : 0;
export const create = () => {
  if (b !== 0) return;
  b = 1;
  bEpoch = epoch;
};
export const begin = (id: 1 | 2) => {
  if (hidden || phase !== 0 || work !== 0 || committed === id ||
      (id === 2 && b === 0)) return;
  work = id;
};
export const abort = () => {
  if (phase === 0) work = 0;
};
const detach = () => {
  attachedA = false;
  attachedB = false;
};
export const commit = (urgent: boolean) => {
  if (hidden || phase !== 0 || work === 0 || (!urgent && !ready(work))) return;
  detach();
  committed = work;
  work = 0;
  replay = false;
  phase = 1;
};
export const childLayout = () => {
  if (phase === 1) phase = 2;
};
export const parentLayout = () => {
  if (phase !== 2) return;
  if (sourceA !== committed) {
    sourceA = committed;
    cacheA = 0;
  }
  attachedA = true;
  if (sourceB === committed) attachedB = true;
  phase = 3;
};
export const childPassive = () => {
  if (phase === 3) phase = 4;
};
export const parentPassive = () => {
  if (phase !== 4) return;
  if (sourceB !== committed) {
    sourceB = committed;
    cacheB = 0;
  }
  attachedB = true;
  phase = 0;
};
export const skipPassive = () => {
  if (phase === 3 && replay) phase = 0;
};
export const settle = (success: boolean) => {
  if (b === 1) b = success ? 2 : 3;
};
// Shared notification opportunities: both eligible reactions run.
// This is a coupling for comparative availability, not an arbitrary
// independent browser scheduler or a measured latency guarantee.
export const notify = (id: 1 | 2) => {
  if (!ready(id)) return;
  if (sourceA === id) cacheA = id;
  if (sourceB === id) cacheB = id;
};
export const hide = () => {
  if (hidden || phase !== 0 || work !== 0) return;
  hidden = true;
  detach();
};
export const reveal = () => {
  if (!hidden) return;
  hidden = false;
  replay = true;
  phase = 1;
};
export const strictReplay = () => {
  if (hidden || phase !== 0 || work !== 0) return;
  detach();
  replay = true;
  phase = 1;
};
export const hmr = () => {
  epoch = 1;
};
export const bothSafe = () =>
  (readA() === 0 || (readA() === committed && ready(committed))) &&
  (readB() === 0 || (readB() === committed && ready(committed)));
export const layoutWeaklyDominates = () =>
  readB() === 0 || readA() === readB();
export const renderCannotPublish = () =>
  work === 0 || (readA() !== work && readB() !== work);
export const sameAtQuiescence = () =>
  hidden || phase !== 0 || sourceA !== sourceB ||
  cacheA === 0 || cacheB === 0 || readA() === readB();
