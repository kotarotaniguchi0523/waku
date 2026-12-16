// Finite snapshot conflict model. 0 = +0, 1 = -0, 2 = NaN.
// The symbolic representation retains distinctions that TLA integers cannot.
let base: 0 | 1 | 2 = 0;
let current: 0 | 1 | 2 = 0;
let phase: 0 | 1 | 2 = 0;
let accepted = false;
export const begin = (value: 0 | 1 | 2) => {
  if (phase !== 0) return;
  base = value;
  current = value;
  phase = 1;
};
export const concurrentUpdate = (value: 0 | 1 | 2) => {
  if (phase !== 1) return;
  current = value;
};
export const response = () => {
  if (phase !== 1) return;
  accepted = base !== 2 && current !== 2;
  phase = 2;
};
export const snapshotConflict = () =>
  phase !== 2 || accepted === (base === current);
