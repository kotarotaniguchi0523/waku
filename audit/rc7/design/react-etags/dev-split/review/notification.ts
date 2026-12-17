// 1 live forEach, 2 snapshot, 3 snapshot with continued membership
let policy = 1;
let phase = 0;
let removedA = false;
let removedB = false;
let addedC = false;
let calledB = false;
let calledC = false;
export const callbackA = (which: 1|2|3|4) => {
 if (phase !== 0) return;
 removedA = which === 1;
 removedB = which === 2 || which === 3;
 addedC = which === 3 || which === 4;
 phase = 1;
};
export const advance = () => {
 if (phase !== 1) return;
 calledB = policy === 1 ? !removedA && !removedB : policy === 2 || !removedB;
 calledC = policy === 1 && removedB && addedC;
 phase = 2;
};
export const exactDelivery = () => phase !== 2 || (calledB !== removedB && !calledC);
