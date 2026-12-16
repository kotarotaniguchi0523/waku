---- MODULE SliceGeneration ----
EXTENDS Naturals, TLAPS
VARIABLES current, accepted, merges
vars == <<current, accepted, merges>>
Init == current = 0 /\ accepted = 0 /\ merges = 0
Replace == current' = current + 1 /\ UNCHANGED <<accepted, merges>>
Receive(r) ==
  /\ r \in 1..current
  /\ current' = current
  /\ IF r = current
     THEN /\ accepted' = r /\ merges' = merges + 1
     ELSE UNCHANGED <<accepted, merges>>
Next == Replace \/ \E r \in Nat : Receive(r)
Spec == Init /\ [][Next]_vars
Safe == current \in Nat /\ accepted \in 0..current /\ merges \in Nat
THEOREM GenerationSafety == Spec => []Safe
<1>1. Init => Safe
  BY DEF Init, Safe
<1>2. Safe /\ [Next]_vars => Safe'
  BY DEF Safe, Next, Replace, Receive, vars
<1>3. QED
  BY <1>1, <1>2, PTL DEF Spec
THEOREM OlderResponseCannotCommit ==
  \A r \in Nat : (r < current /\ Receive(r)) => UNCHANGED <<accepted, merges>>
  BY DEF Receive
THEOREM CommittedGenerationMonotonic ==
  Safe /\ [Next]_vars => accepted' >= accepted
  BY DEF Safe, Next, Replace, Receive, vars
====
