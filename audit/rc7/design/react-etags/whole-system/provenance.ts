// Compare a per-slot epoch with a rotating validator map + retained historical marker.
// Record A is a retained initial base; B is a mixed record. Two possible HMRs.
// 0 = no validator, 1..3 = original request epoch.
let epoch = 1;
let pending = 0;
let originA = 1;
let originB = 1;
let epochA = 1;
let epochB = 1;
let liveA = true;
let liveB = true;
let immutableA = true;
let immutableB = false;
let historicalA = true;
let historicalB = false;
let restamp = false;
let dropHistory = false;
export const begin = () => {
  if (pending !== 0) return;
  pending = epoch;
};
export const invalidate = () => {
  if (epoch === 3) return;
  epoch++;
  liveA = false;
  liveB = false;
  if (dropHistory) {
    historicalA = false;
    historicalB = false;
  }
};
export const receive = (slot: 1 | 2, tag: 0 | 1 | 2) => {
  if (pending === 0) return;
  // tag 0 = absent, 1 = content validator, 2 = immutable sentinel.
  if (slot === 1) {
    originA = tag === 0 ? 0 : pending;
    epochA = tag === 0 ? 0 : restamp ? epoch : pending;
    liveA = tag !== 0 && pending === epoch;
    immutableA = tag === 2;
    historicalA = tag === 2;
  } else {
    originB = tag === 0 ? 0 : pending;
    epochB = tag === 0 ? 0 : restamp ? epoch : pending;
    liveB = tag !== 0 && pending === epoch;
    immutableB = tag === 2;
    historicalB = tag === 2;
  }
  pending = 0;
};
// Partial merge can bring old initial data back, even after invalidation.
export const copyInitial = (slot: 1 | 2) => {
  if (slot === 1) {
    originA = 1;
    epochA = restamp ? epoch : 1;
    liveA = epoch === 1;
    immutableA = true;
    historicalA = !dropHistory || epoch === 1;
  } else {
    originB = 1;
    epochB = restamp ? epoch : 1;
    liveB = epoch === 1;
    immutableB = false;
    historicalB = false;
  }
};
export const epochSafe = () =>
  (epochA !== epoch || originA === epoch) &&
  (epochB !== epoch || originB === epoch);
export const exactReuse = () =>
  (epochA === epoch) === (originA === epoch) &&
  (epochB === epoch) === (originB === epoch);
export const rotationEquivalent = () =>
  liveA === (epochA === epoch) && liveB === (epochB === epoch);
export const preservesHistoricalMarker = () =>
  immutableA === historicalA && immutableB === historicalB;
