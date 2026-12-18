// Compare pairs (full origin) with one epoch + per-slot obsolete bits.
// Tag 0 = no validator (covers an untagged replacement), 1 = normal, 2 = immutable.
// B may be adopted at an earlier dispatch epoch or retained from a mixed A.
// Four tag/epoch fields per record are the reference; sparse bits are candidate.
let now = 1;
let aTag1 = 2;
let aTag2 = 1;
let aOrigin1 = 1;
let aOrigin2 = 1;
let aEpoch = 1;
let aStale1 = false;
let aStale2 = false;
let bTag1 = 0;
let bTag2 = 0;
let bOrigin1 = 0;
let bOrigin2 = 0;
let bEpoch = 1;
let bStale1 = false;
let bStale2 = false;
let restamp = false;

export const invalidate = () => {
  if (now === 3) return;
  now++;
};

export const adopt = (origin: 1 | 2 | 3, t1: 0 | 1 | 2, t2: 0 | 1 | 2) => {
  if (origin > now) return;
  bTag1 = t1;
  bTag2 = t2;
  bOrigin1 = t1 === 0 ? 0 : origin;
  bOrigin2 = t2 === 0 ? 0 : origin;
  bEpoch = origin;
  bStale1 = false;
  bStale2 = false;
};

export const retain = () => {
  bTag1 = aTag1;
  bTag2 = aTag2;
  bOrigin1 = aOrigin1;
  bOrigin2 = aOrigin2;
  bEpoch = aEpoch;
  bStale1 = aStale1;
  bStale2 = aStale2;
};

// A new immutable record overlays B on A for the selected keys. Unselected
// keys keep both their old historical tag and their old validation authority.
export const combine = (take1: boolean, take2: boolean) => {
  if (take1) {
    aTag1 = bTag1;
    aOrigin1 = bOrigin1;
    aStale1 = aTag1 !== 0 && !restamp && (bEpoch !== now || bStale1);
  } else {
    aStale1 = aTag1 !== 0 && !restamp && (aEpoch !== now || aStale1);
  }
  if (take2) {
    aTag2 = bTag2;
    aOrigin2 = bOrigin2;
    aStale2 = aTag2 !== 0 && !restamp && (bEpoch !== now || bStale2);
  } else {
    aStale2 = aTag2 !== 0 && !restamp && (aEpoch !== now || aStale2);
  }
  aEpoch = now;
};

export const exactA1 = () =>
  (aTag1 !== 0 && aOrigin1 === now) === (aTag1 !== 0 && aEpoch === now && !aStale1);
export const exactA2 = () =>
  (aTag2 !== 0 && aOrigin2 === now) === (aTag2 !== 0 && aEpoch === now && !aStale2);
export const exactB1 = () =>
  (bTag1 !== 0 && bOrigin1 === now) === (bTag1 !== 0 && bEpoch === now && !bStale1);
export const exactB2 = () =>
  (bTag2 !== 0 && bOrigin2 === now) === (bTag2 !== 0 && bEpoch === now && !bStale2);
export const noFutureOrigin = () =>
  aOrigin1 <= now && aOrigin2 <= now && bOrigin1 <= now && bOrigin2 <= now &&
  aEpoch <= now && bEpoch <= now;
