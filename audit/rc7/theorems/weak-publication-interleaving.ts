// A single weak value and one binary record with three payload bytes.
// Each action is an event-loop atomic step. EOF is valid only at a boundary.
let value: 0 | 1 | 2 = 0;
let marker = false;
let remaining = 0;
let binaryStarted = false;
let ended = false;
let published = false;
let emitted: 0 | 1 | 2 = 0;
let count = 0;
const flush = () => {
  if (ended || !marker || remaining !== 0 || published || value === 0) return;
  published = true;
  emitted = value;
  count++;
};
export const resolve = (v: 1 | 2) => {
  if (value !== 0) return;
  value = v;
  flush();
};
export const seeMarker = () => {
  if (ended || marker || remaining !== 0) return;
  marker = true;
  flush();
};
export const beginBinary = () => {
  if (ended || binaryStarted || remaining !== 0) return;
  binaryStarted = true;
  remaining = 3;
};
export const consume = (n: 1 | 2 | 3) => {
  if (ended || n > remaining) return;
  remaining -= n;
  flush();
};
export const finish = () => {
  if (ended || remaining !== 0) return;
  if (marker && !published) {
    emitted = value;
    published = true;
    count++;
  }
  ended = true;
};
export const cancel = () => {
  ended = true;
};
export const unique = () => count <= 1;
export const known = () => !published || marker;
/** @always */
export const stable = (before: {
  value: number;
  published: boolean;
  emitted: number;
  count: number;
  ended: boolean;
  remaining: number;
}) =>
  (before.value === 0 || before.value === value) &&
  (!before.published ||
    (published && before.emitted === emitted && before.count === count)) &&
  (!before.ended || (ended && before.count === count)) &&
  (before.remaining === 0 || remaining === 0 || before.count === count);
