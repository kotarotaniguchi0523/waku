// An allowed custom replacement Promise may depend on this Server Function.
// The transport is assumed to eventually respond once invoked.
let awaitElements = false;
let started = false;
let sent = false;
let responded = false;
let settled = false;
/** @fair */
export const start = () => {
  started = true;
};
/** @fair */
export const send = () => {
  if (started && (!awaitElements || settled)) sent = true;
};
/** @fair */
export const respond = () => {
  if (sent) responded = true;
};
/** @fair */
export const resolveElements = () => {
  if (responded) settled = true;
};
/** @eventually */
export const actionCompletes = () => settled;
