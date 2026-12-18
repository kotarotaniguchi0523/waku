---- MODULE BuildIsolation ----
EXTENDS Naturals, TLAPS
CONSTANT Build
VARIABLES accepted, rejected
vars == <<accepted, rejected>>
Init == accepted = {} /\ rejected = 0
Receive(id) ==
  /\ IF id = Build
     THEN /\ accepted' = accepted \cup {id} /\ UNCHANGED rejected
     ELSE /\ rejected' = rejected + 1 /\ UNCHANGED accepted
Next == \E id : Receive(id)
Spec == Init /\ [][Next]_vars
Safe == accepted \subseteq {Build} /\ rejected \in Nat
THEOREM SingleBuild == Spec => []Safe
<1>1. Init => Safe
  BY DEF Init, Safe
<1>2. Safe /\ [Next]_vars => Safe'
  BY DEF Safe, Next, Receive, vars
<1>3. QED
  BY <1>1, <1>2, PTL DEF Spec
THEOREM MismatchDoesNotAdopt ==
  \A id : id # Build /\ Receive(id) => UNCHANGED accepted
  BY DEF Receive
THEOREM MatchingResponseDoesNotReject ==
  Receive(Build) => UNCHANGED rejected
  BY DEF Receive
====
