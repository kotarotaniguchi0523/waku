// Logical fetch may be delayed by an enhancer or encodeReply. Physical send
// is the last Waku-controlled invocation of the supplied transport.
// Old raw response replay is deliberately modeled as a separate extension case.
let epoch = 1;
let phase: 0 | 1 | 2 | 3 = 0;
let snapshotEpoch = 0;
let sentEpoch = 0;
let dispatchedEpoch = 0;
let payloadEpoch = 0;
let adoptedEpoch = 0;
let captureAtReceipt = false;
let noHeaderCheck = false;
let rawReplay = false;
let stampInitialAtConsumption = false;
export const begin = () => {
  if (phase !== 0) return;
  phase = 1;
  snapshotEpoch = epoch;
};
export const invalidate = () => {
  if (epoch === 3) return;
  epoch++;
};
export const send = () => {
  if (phase !== 1) return;
  phase = 2;
  dispatchedEpoch = epoch;
  sentEpoch = noHeaderCheck || snapshotEpoch === epoch ? snapshotEpoch : 0;
};
export const receive = () => {
  if (phase !== 2) return;
  phase = 3;
  payloadEpoch = rawReplay ? 1 : dispatchedEpoch;
  adoptedEpoch = captureAtReceipt ? epoch : dispatchedEpoch;
};
// Embedded SSR data belongs to the boot epoch, even if first consumed later.
export const consumeInitial = () => {
  if (phase !== 0) return;
  phase = 3;
  payloadEpoch = 1;
  adoptedEpoch = stampInitialAtConsumption ? epoch : 1;
};
export const headerWasValidAtSend = () =>
  sentEpoch === 0 || sentEpoch === dispatchedEpoch;
export const advertisedOriginValid = () =>
  phase !== 3 || adoptedEpoch !== epoch || payloadEpoch === epoch;
export const freshDispatchReusable = () =>
  phase !== 3 || payloadEpoch !== epoch || adoptedEpoch === epoch;
