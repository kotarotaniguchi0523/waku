// Committed promise identity selects an immutable Elements record. The
// callback collects at most once per selection. HMR does not mutate records,
// and a snapshot from an earlier epoch cannot contain future validators.
let epoch = 1;
let selected = 0;
let published = false;
let ready = false;
let tagA = 0;
let tagB = 0;
let snapshotEpoch = 0;
let snapshotA = false;
let snapshotB = false;
let ignoreSnapshotEpoch = false;
export const attach = (id: 1 | 2) => {
  if (published) return;
  if (selected !== id) {
    selected = id;
    ready = false;
    tagA = 0;
    tagB = 0;
    snapshotEpoch = 0;
    snapshotA = false;
    snapshotB = false;
  }
  published = true;
};
export const detach = () => { published = false; };
export const invalidate = () => {
  if (epoch === 3) return;
  epoch++;
};
export const resolve = (a: 0 | 1 | 2 | 3, b: 0 | 1 | 2 | 3) => {
  if (selected === 0 || ready || a > epoch || b > epoch) return;
  tagA = a;
  tagB = b;
  ready = true;
  snapshotEpoch = epoch;
  snapshotA = a === epoch;
  snapshotB = b === epoch;
};
const readA = () => published && ready &&
  (ignoreSnapshotEpoch || snapshotEpoch === epoch) && snapshotA;
const readB = () => published && ready &&
  (ignoreSnapshotEpoch || snapshotEpoch === epoch) && snapshotB;
export const exactReuseA = () => readA() === (published && ready && tagA === epoch);
export const exactReuseB = () => readB() === (published && ready && tagB === epoch);
