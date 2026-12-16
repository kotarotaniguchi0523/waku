// Two independently mounted Roots, default is last registration.
// A source lease is not a Root registration.
// combine=true tries to reuse the registration effect for Elements changes.
let combine = false;
let registered1 = true;
let registered2 = true;
let last: 1 | 2 = 2;
let changing: 0 | 1 | 2 = 0;
let attached1 = true;
let attached2 = true;
let record1: 1 | 2 = 1;
let record2: 1 | 2 = 1;
let source1: 1 | 2 = 1;
let source2: 1 | 2 = 1;
const root = () => last === 2
  ? registered2 ? 2 : registered1 ? 1 : 0
  : registered1 ? 1 : registered2 ? 2 : 0;
const claim = () => root() === 1 ? attached1 ? source1 : 0 :
  root() === 2 ? attached2 ? source2 : 0 : 0;
export const mutation = (id: 1 | 2) => {
  if (changing !== 0) return;
  changing = id;
  if (id === 1) {
    attached1 = false;
    record1 = 2;
    if (combine) registered1 = false;
  } else {
    attached2 = false;
    record2 = 2;
    if (combine) registered2 = false;
  }
};
export const layout = () => {
  if (changing === 1) {
    source1 = record1;
    attached1 = true;
    if (combine) {
      registered1 = true;
      last = 1;
    }
  } else if (changing === 2) {
    source2 = record2;
    attached2 = true;
    if (combine) {
      registered2 = true;
      last = 2;
    }
  }
  changing = 0;
};
export const noRetargetOnElementsChange = () => root() === 2;
export const safeSelectedRoot = () => claim() === 0 ||
  (root() === 1 && claim() === record1) ||
  (root() === 2 && claim() === record2);
