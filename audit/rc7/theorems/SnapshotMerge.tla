---- MODULE SnapshotMerge ----
EXTENDS TLAPS
CONSTANT Values
VARIABLES base, current, incoming, merged
Merge == merged' = IF current = base THEN incoming ELSE current
THEOREM ConcurrentUpdatePreserved ==
  current # base /\ Merge => merged' = current
  BY DEF Merge
THEOREM UnchangedSlotAdoptsIncoming ==
  current = base /\ Merge => merged' = incoming
  BY DEF Merge
THEOREM MergeClosed ==
  current \in Values /\ incoming \in Values /\ Merge => merged' \in Values
  BY DEF Merge
====
