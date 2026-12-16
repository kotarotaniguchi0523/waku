// Abstracts two queries for a single path, and the real cache reservation.
let a: 0 | 1 | 2 = 0;
let b: 0 | 1 | 2 = 0;
let reserved = false;
export const startA = () => { if (a !== 0) return; a = 1; reserved = true; };
export const startB = () => { if (b !== 0) return; b = 1; reserved = true; };
export const rejectA = () => { if (a !== 1) return; a = 2; if (b !== 1) reserved = false; };
export const rejectB = () => { if (b !== 1) return; b = 2; if (a !== 1) reserved = false; };
export const pendingHasReservation = () => (a !== 1 && b !== 1) || reserved;
