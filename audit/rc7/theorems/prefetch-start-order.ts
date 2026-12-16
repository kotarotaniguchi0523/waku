// Starting a request does not determine when it observes server state.
// Two requests, one mutation, arbitrary execution/response order.
let version: 1 | 2 = 1;
let firstStarted = false;
let secondStarted = false;
let first: 0 | 1 | 2 = 0;
let second: 0 | 1 | 2 = 0;
export const startFirst = () => {
  if (!firstStarted) firstStarted = true;
};
export const startSecond = () => {
  if (firstStarted && !secondStarted) secondStarted = true;
};
export const mutate = () => {
  version = 2;
};
export const sampleFirst = () => {
  if (firstStarted && first === 0) first = version;
};
export const sampleSecond = () => {
  if (secondStarted && second === 0) second = version;
};
// Candidate ordering assumption required by a latest-started-wins policy.
export const laterStartHasNewerSnapshot = () =>
  first === 0 || second === 0 || second >= first;
