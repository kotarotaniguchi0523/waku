---- MODULE NavigationAuthority ----
EXTENDS Naturals, TLAPS
VARIABLES active, issued, queued, effects
vars == <<active, issued, queued, effects>>
Init == active = 0 /\ issued = 0 /\ queued = 0 /\ effects = 0
Start == /\ issued' = issued + 1 /\ active' = issued'
         /\ UNCHANGED <<queued, effects>>
Cancel == active' = 0 /\ UNCHANGED <<issued, queued, effects>>
Complete(id) ==
  /\ id \in 1..issued
  /\ IF id = active
     THEN /\ queued' = id /\ effects' = effects + 1
     ELSE UNCHANGED <<queued, effects>>
  /\ UNCHANGED <<active, issued>>
Next == Start \/ Cancel \/ (\E id \in Nat : Complete(id))
Spec == Init /\ [][Next]_vars
Safe == issued \in Nat /\ active \in {0, issued} /\ queued \in 0..issued /\ effects \in Nat
THEOREM AuthorityBounds == Spec => []Safe
<1>1. Init => Safe
  BY DEF Init, Safe
<1>2. Safe /\ [Next]_vars => Safe'
  BY DEF Safe, Next, Start, Cancel, Complete, vars
<1>3. QED
  BY <1>1, <1>2, PTL DEF Spec
THEOREM SupersededCompletionCannotQueue ==
  \A id \in Nat : id # active /\ Complete(id) => UNCHANGED <<queued, effects>>
  BY DEF Complete
THEOREM CancelledNavigationCannotQueue ==
  \A id \in Nat : active = 0 /\ Complete(id) => UNCHANGED <<queued, effects>>
  BY DEF Complete
THEOREM QueuedAuthorityNeverDecreases ==
  Safe /\ [Next]_vars => queued' >= queued
  BY DEF Safe, Next, Start, Cancel, Complete, vars
====
