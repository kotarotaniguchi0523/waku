// Immutable sentinel keeps the same on-wire value after a code edit.
// Compare client epoch filtering with server-side disabling of omission in
// development. Both avoid stale omission in this restricted model; only
// the former permits valid reuse after a refetch.
let epoch = 1;
let retainedEpoch = 1;
let claimed = 0;
let checked = false;
let omittedA = false;
let omittedC = false;
let unfiltered = false;
export const invalidate = () => {
  if (epoch === 3) return;
  epoch++;
  checked = false;
};
export const refetch = () => {
  retainedEpoch = epoch;
  checked = false;
};
export const call = () => {
  claimed = retainedEpoch;
  checked = true;
  // Model dispatch and server evaluation as one step; actual server freshness
  // requires same-generation transport and server state.
  omittedA = unfiltered || retainedEpoch === epoch;
  omittedC = false;
};
export const bothSafe = () => !checked ||
  ((!omittedA || claimed === epoch) && (!omittedC || claimed === epoch));
export const clientWeaklyDominates = () => !checked || !omittedC || omittedA;
export const clientReusesFresh = () => !checked || claimed !== epoch || omittedA;
