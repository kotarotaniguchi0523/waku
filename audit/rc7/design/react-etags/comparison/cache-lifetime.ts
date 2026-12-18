// Three cache lifetimes under a common sequence of immutable ready records.
// Current: retain one selected cache across same-record replay.
// Weak: retain per-record caches while the promise identities are live.
// Fresh: discard even on identical setup. All are safe; cost differs.
// The bounded setup count represents actual setups, not JS latency.
let setups = 1;
let selected: 1 | 2 = 1;
let liveA = true;
let liveB = false;
let countCurrent = 1;
let countWeak = 1;
let countFresh = 1;
export const setup = (id: 1 | 2) => {
  if (setups === 4) return;
  setups++;
  countFresh++;
  if (id !== selected) countCurrent++;
  selected = id;
  if (id === 1 && !liveA) {
    liveA = true;
    countWeak++;
  }
  if (id === 2 && !liveB) {
    liveB = true;
    countWeak++;
  }
};
export const costOrder = () => countWeak <= countCurrent &&
  countCurrent <= countFresh;
export const perRecordCollectedOnce = () => countWeak <= 2;
export const boundedRetention = () => countWeak <= setups;
