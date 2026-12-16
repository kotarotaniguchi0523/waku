---- MODULE EtagMerge ----
EXTENDS TLAPS
CONSTANT NoTag
VARIABLES a, b, result, present, allowed
Merge == result' = IF present /\ allowed THEN b ELSE a
THEOREM IncomingPairPreserved ==
  present /\ allowed /\ Merge =>
    result'.value = b.value /\ result'.tag = b.tag
  BY DEF Merge
THEOREM ExcludedPairPreserved ==
  (~present \/ ~allowed) /\ Merge =>
    result'.value = a.value /\ result'.tag = a.tag
  BY DEF Merge
THEOREM UntaggedReplacementClearsValidator ==
  present /\ allowed /\ b.tag = NoTag /\ Merge => result'.tag = NoTag
  BY DEF Merge
THEOREM NoInventedTag ==
  Merge => result'.tag \in {a.tag, b.tag}
  BY DEF Merge
Pick(x, y, take) == IF take THEN y ELSE x
THEOREM RepeatedMergeAssociative ==
  \A x, y, z, takeY, takeZ :
    Pick(Pick(x, y, takeY), z, takeZ)
    = Pick(x, Pick(y, z, takeZ), takeY \/ takeZ)
  BY DEF Pick
THEOREM RepeatedMergeIdempotent ==
  \A x, y, take : Pick(Pick(x, y, take), y, take) = Pick(x, y, take)
  BY DEF Pick
====
