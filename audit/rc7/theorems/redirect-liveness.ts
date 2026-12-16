// One navigation has started. A response either follows or terminates it.
// Fairness assumes the pending request eventually gets a response or times out.
let follows = 0;
let done = false;
/** @fair */
export const advance = (redirect: boolean) => {
  if (done) return;
  if (redirect && follows < 20) follows += 1;
  else done = true;
};
export const bounded = () => follows >= 0 && follows <= 20;
/** @always */
export const monotonic = (before: { follows: number; done: boolean }) =>
  follows >= before.follows && (!before.done || done);
/** @eventually */
export const terminates = () => done;
/** @eventuallyAlways */
export const staysDone = () => done;
