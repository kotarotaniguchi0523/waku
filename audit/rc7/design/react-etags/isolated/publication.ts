// Up to three independent layout setups. Replayed setups get fresh identities.
let setups = 0;
let attached = 0;
let first = false;
let second = false;
let third = false;
let shared = 0;
let waiting = false;
let captured = 0;
let sent = 0;
let expected = 0;
let invalidated = false;
let writeShared = false;
let lateRead = false;
let leaveAttached = false;
export const setup = () => {
  if (attached !== 0 || setups === 3) return;
  setups++;
  attached = setups;
  shared = 0;
};
export const cleanup = () => {
  attached = 0;
  if (!leaveAttached) shared = 0;
};
const ready = (id: number) => id === 1 ? first : id === 2 ? second : id === 3 ? third : false;
export const resolve = (id: 1 | 2 | 3) => {
  if (id > setups || ready(id)) return;
  if (id === 1) first = true;
  if (id === 2) second = true;
  if (id === 3) third = true;
  shared = id;
};
const read = () => writeShared || leaveAttached ? shared : ready(attached) ? attached : 0;
export const start = () => {
  if (waiting) return;
  waiting = true;
  captured = read();
  expected = ready(attached) ? attached : 0;
  sent = 0;
  invalidated = false;
};
export const invalidate = () => {
  if (waiting) invalidated = true;
};
export const send = () => {
  if (!waiting) return;
  waiting = false;
  sent = invalidated ? 0 : lateRead ? read() : captured;
};
export const publication = () => read() === (ready(attached) ? attached : 0);
export const dispatch = () => waiting || sent === (invalidated ? 0 : expected);
