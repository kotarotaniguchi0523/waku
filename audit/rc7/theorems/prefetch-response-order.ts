// Same path/query, with the first entry expired before a replacement starts.
// The real cache merges results into its path store in completion order.
let firstPending = false;
let firstStarted = false;
let expired = false;
let secondPending = false;
let secondStarted = false;
let secondCommitted = false;
let stored: 0 | 1 | 2 = 0;
export const startFirst = () => {
  if (firstStarted) return;
  firstStarted = true;
  firstPending = true;
};
export const expireFirst = () => {
  if (!firstPending) return;
  expired = true;
};
export const startSecond = () => {
  if (!expired || secondStarted) return;
  secondStarted = true;
  secondPending = true;
};
export const resolveFirst = () => {
  if (!firstPending) return;
  firstPending = false;
  stored = 1;
};
export const resolveSecond = () => {
  if (!secondPending) return;
  secondPending = false;
  secondCommitted = true;
  stored = 2;
};
// Candidate contract, not a documented guarantee of Waku.
export const latestStartedWins = () => !secondCommitted || stored === 2;
