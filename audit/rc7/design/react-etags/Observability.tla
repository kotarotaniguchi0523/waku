---- MODULE Observability ----
EXTENDS TLAPS
CONSTANTS Old, New, Empty, Observation
Distinct == /\ Old # New /\ Old # Empty /\ New # Empty
Safe(v, current) == v \in {Empty, current}
THEOREM PostChildOnlyPublicationCannotGuaranteeBoth ==
  Distinct => ~(\E read \in [{Observation} -> {Old, New, Empty}] :
      read[Observation] = Old /\ Safe(read[Observation], New))
  BY DEF Safe, Distinct
THEOREM InvalidateBeforeReadIsSafe ==
  \A current \in {Old, New} : Safe(Empty, current)
  BY DEF Safe
THEOREM AlwaysEmptyLosesReuse ==
  Distinct => (\A read \in [{Observation} -> {Empty}] : read[Observation] # Old)
  BY DEF Distinct
====
