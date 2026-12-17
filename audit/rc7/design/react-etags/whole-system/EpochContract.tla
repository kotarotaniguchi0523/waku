---- MODULE EpochContract ----
EXTENDS Naturals, TLAPS
CONSTANT None
VARIABLES epoch, slotEpoch, immutable
Eligible(g, s) == s # None /\ s = g
Read == Eligible(epoch, slotEpoch)
Invalidate == epoch' = epoch + 1 /\ UNCHANGED <<slotEpoch, immutable>>
Copy(sourceEpoch, sourceImmutable) ==
  slotEpoch' = sourceEpoch /\ immutable' = sourceImmutable /\ UNCHANGED epoch
Clear == slotEpoch' = None /\ immutable' = FALSE /\ UNCHANGED epoch
THEOREM InvalidationRevokesOld ==
  ASSUME epoch \in Nat, Read, Invalidate
  PROVE ~Read'
  BY DEF Read, Eligible, Invalidate
THEOREM HistoricalDesignationStable ==
  Invalidate => UNCHANGED immutable
  BY DEF Invalidate
THEOREM CopyPreservesProvenance ==
  \A g, m : Copy(g, m) => (slotEpoch' = g /\ immutable' = m)
  BY DEF Copy
THEOREM CopyEligibilityExact ==
  \A g, m : Copy(g, m) => (Read' <=> Eligible(epoch, g))
  BY DEF Copy, Read, Eligible
THEOREM ClearRevokes ==
  Clear => ~Read'
  BY DEF Clear, Read, Eligible
====
