---- MODULE QueryIdentity ----
EXTENDS TLAPS
CONSTANT None
VARIABLES entry, request
Resolve == UNCHANGED entry
Reject == entry' = IF entry = request THEN None ELSE entry
Expire == entry' = None
THEOREM LateSuccessCannotRestoreQueryEntry ==
  entry = None /\ Resolve => entry' = None
  BY DEF Resolve
THEOREM LateFailureCannotRemoveReplacement ==
  entry # request /\ Reject => entry' = entry
  BY DEF Reject
THEOREM InvalidationRemovesReuse ==
  Expire => entry' = None
  BY DEF Expire
====
