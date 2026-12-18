---- MODULE Lease ----
EXTENDS TLAPS
CONSTANT None
VARIABLES selected, published
Read == published
Detach == published' = None /\ UNCHANGED selected
Attach == published' = selected /\ UNCHANGED selected
Select(new) == selected' = new /\ published' = new
THEOREM DetachRetainsPrivateCache ==
  Detach => UNCHANGED selected
  BY DEF Detach
THEOREM DetachedReadIsEmpty ==
  Detach => Read' = None
  BY DEF Detach, Read
THEOREM ReattachUsesRetainedSource ==
  Attach => Read' = selected
  BY DEF Attach, Read
THEOREM ReplacePublishesOnlyNewSource ==
  \A new : Select(new) => Read' = new
  BY DEF Select, Read
====
