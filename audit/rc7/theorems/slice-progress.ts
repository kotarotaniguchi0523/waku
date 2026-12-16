// A finite burst of at most three replacements. Each response can be stale.
let generation = 0;
let pending = false;
let committed = 0;
let staleCommit = false;
export const start = () => {
  if (generation === 3) return;
  generation += 1;
  pending = true;
};
/** @fair */
export const finish = () => {
  if (!pending) return;
  committed = generation;
  pending = false;
};
export const receiveOld = (id: 1 | 2 | 3) => {
  if (id >= generation) return;
  // The old response is ignored.
  staleCommit = false;
};
export const validGeneration = () => committed <= generation;
export const noStaleCommit = () => !staleCommit;
/** @always */
export const monotonicCommit = (before: { committed: number }) => committed >= before.committed;
const drained = () => !pending;
/** @leadsTo drained */
export const inFlight = () => pending;
