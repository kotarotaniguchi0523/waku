---- MODULE SharedEpoch ----
EXTENDS Naturals, TLAPS
VARIABLES current, recordEpoch, origin, stale, tagged

PairValid(g, o, t) == t /\ o = g
SharedValid(g, r, s, t) == t /\ r = g /\ ~s
ValidEncoding(o, r, s) == o <= r /\ (s <=> o # r)
CopiedStale(g, r, s) == r # g \/ s

THEOREM ReadEquivalence ==
  ASSUME origin \in Nat, recordEpoch \in Nat, current \in Nat,
         ValidEncoding(origin, recordEpoch, stale), recordEpoch <= current
  PROVE PairValid(current, origin, tagged) =
        SharedValid(current, recordEpoch, stale, tagged)
  BY DEF PairValid, SharedValid, ValidEncoding

THEOREM CopyPreservesEncoding ==
  ASSUME origin \in Nat, recordEpoch \in Nat, current \in Nat,
         ValidEncoding(origin, recordEpoch, stale), recordEpoch <= current
  PROVE ValidEncoding(origin, current, CopiedStale(current, recordEpoch, stale))
  BY DEF ValidEncoding, CopiedStale

THEOREM AdoptPreservesEncoding ==
  ASSUME origin \in Nat
  PROVE ValidEncoding(origin, origin, FALSE)
  BY DEF ValidEncoding

THEOREM InvalidationRevokes ==
  ASSUME recordEpoch \in Nat, current \in Nat, recordEpoch <= current
  PROVE ~SharedValid(current+1, recordEpoch, stale, tagged)
  BY DEF SharedValid

THEOREM UntaggedNeverValid ==
  ~PairValid(current, origin, FALSE) /\ ~SharedValid(current, recordEpoch, stale, FALSE)
  BY DEF PairValid, SharedValid

====
