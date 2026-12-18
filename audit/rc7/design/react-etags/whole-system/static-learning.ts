// Existing HMR refetch attaches .then(cache.learnStaticFromElements).
// clearCaches clears the Set but an old callback may still re-add a path.
let epoch = 1;
let pending = false;
let started = 0;
let learned = 0;
let guard = false;
export const begin = () => {
  if (pending) return;
  pending = true;
  started = epoch;
};
export const hmr = () => {
  if (epoch === 3) return;
  epoch++;
  learned = 0;
};
export const settleStatic = () => {
  if (!pending) return;
  pending = false;
  if (!guard || started === epoch) learned = started;
};
export const onlyCurrentStaticKnowledge = () => learned === 0 || learned === epoch;
