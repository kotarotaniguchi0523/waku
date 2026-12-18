// Server callback is global, not contextual. Target is captured at call entry
// and must not follow later default-root changes. The contract permits no Root.
let defaultRoot: 0 | 1 | 2 = 1;
let caller: 1 | 2 = 1;
let origin: 0 | 1 | 2 = 0;
let pending = false;
let target: 0 | 1 | 2 = 0;
let retarget = false;
export const replaceDefault = (root: 0 | 1 | 2) => { defaultRoot = root; };
export const call = (root: 1 | 2) => {
  if (pending) return;
  caller = root;
  origin = defaultRoot;
  target = origin;
  pending = true;
};
export const receive = () => {
  if (!pending) return;
  if (retarget) target = defaultRoot;
  pending = false;
};
export const targetCapturedAtCall = () => target === origin;
