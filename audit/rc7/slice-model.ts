// Two requests, one replacement; only current response may merge.
let current: 0 | 1 | 2 = 0;
let oldPending = false;
let newPending = false;
let replaced = false;
let staleMerged = false;
export const start = () => {
  if (current !== 0 || replaced || oldPending) return;
  current = 1;
  oldPending = true;
};
export const replace = () => {
  if (current !== 1) return;
  current = 2;
  replaced = true;
  newPending = true;
};
export const settleOld = () => {
  if (!oldPending) return;
  oldPending = false;
  if (current === 1) {
    staleMerged = replaced;
    current = 0;
  }
};
export const settleNew = () => {
  if (!newPending) return;
  newPending = false;
  if (current === 2) current = 0;
};
export const noStaleMerge = () => !staleMerged;
export const replacementStillTracked = () => !newPending || current === 2;
