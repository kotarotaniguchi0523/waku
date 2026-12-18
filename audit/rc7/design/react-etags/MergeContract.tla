---- MODULE MergeContract ----
EXTENDS TLAPS
VARIABLES base, server, current, result, omit
ValidOmission == omit => base = server
Apply == result' = IF omit THEN current ELSE server
THEOREM OmissionPreservesLatestQueuedValue ==
  omit /\ Apply => result' = current
  BY DEF Apply
THEOREM ChangedQueuedValueIsNotRequestSnapshot ==
  ValidOmission /\ omit /\ current # base /\ Apply => result' # server
  BY DEF ValidOmission, Apply
THEOREM FullSnapshotAndPreservationCannotBothHold ==
  ValidOmission /\ omit /\ current # base =>
    ~(\E output : output = server /\ output = current)
  BY DEF ValidOmission
THEOREM ExplicitPatchAdoptsServerValue ==
  ~omit /\ Apply => result' = server
  BY DEF Apply
====
