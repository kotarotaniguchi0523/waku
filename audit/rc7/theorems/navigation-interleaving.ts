// Only the current request can queue a new result. Already queued updates
// are a separate React concern; this model does not model commit scheduling.
let issued = 0;
let active = 0;
let queued = 0;
let effects = 0;
export const start = () => {
  if (issued === 3) return;
  issued++;
  active = issued;
};
export const cancel = () => {
  active = 0;
};
export const complete = (id: 1 | 2 | 3) => {
  if (id !== active || id <= queued) return;
  queued = id;
  effects++;
};
export const authority = () =>
  (active === 0 || active === issued) && queued <= issued;
export const effectCountBound = () => effects <= queued;
/** @always */
export const monotonic = (before: { queued: number }) =>
  queued >= before.queued;
