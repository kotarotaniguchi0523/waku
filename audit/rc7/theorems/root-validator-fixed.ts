// Two replacement promises. The old effect may still resolve after cleanup.
let committed: 0 | 1 | 2 = 0;
let firstPending = false;
let firstStarted = false;
let secondPending = false;
let secondStarted = false;
let visible: 0 | 1 | 2 = 0;
let tags: 0 | 1 | 2 = 0;
export const first = () => {
  if (firstStarted) return;
  firstStarted = true;
  firstPending = true;
  committed = 1;
  visible = 0;
};
export const second = () => {
  if (!firstStarted || secondStarted) return;
  secondStarted = true;
  secondPending = true;
  committed = 2;
  visible = 0;
};
export const resolveFirst = () => {
  if (!firstPending) return;
  firstPending = false;
  if (committed === 1) visible = 1;
  if (committed === 1) tags = 1;
};
export const resolveSecond = () => {
  if (!secondPending) return;
  secondPending = false;
  if (committed === 2) visible = 2;
  if (committed === 2) tags = 2;
};
export const coherence = () => visible === 0 || tags === visible;
