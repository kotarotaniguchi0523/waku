---- MODULE Snapshot ----
EXTENDS Naturals, TLAPS
(* A record's per-slot provenance is fixed and no later than collection. *)
CONSTANT None
VARIABLES g, collected, origin, attached, tag
Direct == IF attached /\ origin = g THEN tag ELSE None
Cached == IF attached /\ collected = g /\ origin = collected THEN tag ELSE None
THEOREM ExpiredSnapshotEqualsRecollection ==
  ASSUME g \in Nat, collected \in Nat, origin \in Nat,
         origin <= collected, collected <= g
  PROVE Cached = Direct
  BY DEF Cached, Direct
THEOREM ExpiredSnapshotNotEligible ==
  ASSUME origin \in Nat, collected \in Nat, g \in Nat,
         origin <= collected, collected < g
  PROVE Direct = None
  BY DEF Direct
THEOREM NoPublicationWhileDetached ==
  ~attached => (Cached = None /\ Direct = None)
  BY DEF Cached, Direct
====
