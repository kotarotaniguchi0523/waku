// A and B are two slots. 0 = no validator; 1/2 = epoch 0/1 validator.
// A new record can retain one old slot and patch the other.
// Only response provenance (captured at dispatch) authorizes a tag.
let restamp = false;
let epoch: 1 | 2 = 1;
let tagA: 0 | 1 | 2 = 1;
let tagB: 0 | 1 | 2 = 1;
let actualA: 0 | 1 | 2 = 1;
let actualB: 0 | 1 | 2 = 1;
let requestEpoch: 0 | 1 | 2 = 0;
let pending = false;
export const start = () => {
  if (pending) return;
  requestEpoch = epoch;
  pending = true;
};
export const invalidate = () => {
  epoch = 2;
};
export const response = (slot: 1 | 2, tagged: boolean) => {
  if (!pending) return;
  pending = false;
  // A response may update either slot; the other slot is retained.
  if (slot === 1) {
    actualA = tagged ? requestEpoch : 0;
    tagA = actualA;
  } else {
    actualB = tagged ? requestEpoch : 0;
    tagB = actualB;
  }
  if (restamp) {
    if (tagA !== 0) tagA = epoch;
    if (tagB !== 0) tagB = epoch;
  }
};
export const onlyValidatedTagsAdvertised = () =>
  (tagA !== epoch || actualA === epoch) &&
  (tagB !== epoch || actualB === epoch);
export const validTagsRemainReusable = () =>
  (actualA !== epoch || tagA === epoch) &&
  (actualB !== epoch || tagB === epoch);
