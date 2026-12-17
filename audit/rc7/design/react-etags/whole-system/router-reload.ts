// Existing slice-cache rule: replace=true joins a pending replace=true.
// A reload must not join a previous HMR's pending request if the stronger
// requirement is a new slice fetch every generation. Model only this rule,
// not React/transport or actual UI outcome.
let epoch = 1;
let pendingEpoch = 0;
let replace = false;
let lastReloadRequest = 0;
let generationAware = false;
export const initialFetch = () => {
  if (pendingEpoch !== 0) return;
  pendingEpoch = epoch;
  replace = false;
};
export const hmr = () => {
  if (epoch === 3) return;
  epoch++;
  if (pendingEpoch === 0 || !replace || generationAware) {
    pendingEpoch = epoch;
    replace = true;
  }
  lastReloadRequest = pendingEpoch;
};
export const settle = () => {
  if (pendingEpoch === 0) return;
  pendingEpoch = 0;
  replace = false;
};
export const reloadStartsCurrentRequest = () =>
  lastReloadRequest === 0 || lastReloadRequest === epoch;
