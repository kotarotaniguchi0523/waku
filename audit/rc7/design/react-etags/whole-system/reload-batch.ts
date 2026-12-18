// HMR is one event, independent of number of mounted roots. Each listener
// synchronously starts a refetch, and the request may resolve after dispatch.
let epoch = 1;
let phase: 0 | 1 | 2 | 3 = 0;
let roots: 0 | 1 | 2 = 0;
let first = 0;
let second = 0;
let perListener = false;
export const event = (count: 0 | 1 | 2) => {
  if (phase !== 0) return;
  roots = count;
  phase = 1;
  if (!perListener) epoch++;
};
export const firstListener = () => {
  if (phase !== 1 || roots === 0) return;
  if (perListener) epoch++;
  first = epoch;
  phase = 2;
};
export const secondListener = () => {
  if (phase !== 2 || roots !== 2) return;
  if (perListener) epoch++;
  second = epoch;
  phase = 3;
};
export const finish = () => {
  if ((phase === 1 && roots === 0) || (phase === 2 && roots === 1)) phase = 3;
};
export const allFreshRequestsReusable = () =>
  phase !== 3 || (first === 0 || first === epoch) &&
    (second === 0 || second === epoch);
export const invalidatesEvenWithoutRoot = () =>
  phase !== 3 || roots !== 0 || epoch !== 1;
export const eventHasOneEpoch = () => phase !== 3 || epoch === 2;
