// Server code edit and browser HMR notification are distinct asynchronous
// events. An immutable sentinel has the same value across edits.
// Compare client-only epoch, server disabling omission, and a server epoch
// on the wire. This addresses omission, not stale full response/display.
let server = 1;
let client = 1;
let held = 1;
let read = false;
let advertised = false;
let actual = 0;
let evaluated = 0;
let clientOnlyOmitted = false;
let serverEpochOmitted = false;
let noOmission = false;
let requireClientOnly = false;
export const edit = () => {
  if (server === 3) return;
  server++;
  read = false;
};
export const notify = () => {
  if (client === server) return;
  client++;
  read = false;
};
export const fetchFull = () => {
  held = server;
  read = false;
};
export const request = () => {
  read = true;
  actual = held;
  evaluated = server;
  advertised = held === client;
  clientOnlyOmitted = advertised;
  // The server accepts only an equality with its own current epoch.
  serverEpochOmitted = advertised && held === server;
  noOmission = false;
};
export const serverPoliciesSafe = () => !read ||
  ((!serverEpochOmitted || actual === evaluated) &&
   (!noOmission || actual === evaluated));
export const versionedReuseWhenSynchronized = () => !read ||
  !advertised || actual !== evaluated || serverEpochOmitted;
export const clientOnlySufficient = () => !requireClientOnly || !read ||
  !clientOnlyOmitted || actual === evaluated;
