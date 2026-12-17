// A is always mounted. B can hide and return. Two distinct B setups.
// Epoch 0 = absent. Reader identity 1=A, 2=B1, 3=B2.
let dev = true;
let epoch = 1;
let generation = 0;
let visible = false;
let first = 0;
let second = 0;
let done1 = false;
let done2 = false;
let pending = false;
let chosen = 0;
let origin = 0;
let expected = 0;
let actual = 0;
let required = 0;
let late = false;
let bypass = false;
export const setup = () => {
 if (visible || generation === 2) return;
 visible = true;
 generation++;
 if (generation === 1) first = epoch;
 else second = epoch;
};
export const hide = () => { visible = false; };
export const resolve = (id:1|2) => {
 if (id > generation) return;
 if (id === 1) done1 = true;
 else done2 = true;
};
export const reload = () => {
 if (!dev || epoch === 3) return;
 epoch++;
 if (pending) expected = 0;
};
const reader = () => !visible ? 1 : generation === 1 ? (done1 ? 2 : 0) : (done2 ? 3 : 0);
const stamp = (id:number) => id === 1 ? 1 : id === 2 ? first : id === 3 ? second : 0;
export const start = () => {
 if (pending) return;
 pending = true;
 chosen = reader();
 origin = stamp(chosen);
 expected = !visible ? (epoch === 1 ? 1 : 0) : generation === 1 ? (done1 && first === epoch ? 2 : 0) : (done2 && second === epoch ? 3 : 0);
};
export const send = () => {
 if (!pending) return;
 const id = late ? reader() : chosen;
 const tag = late ? stamp(id) : origin;
 actual = !dev || bypass || tag === epoch ? id : 0;
 required = expected;
 pending = false;
};
export const exact = () => actual === required;
