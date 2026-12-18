---- MODULE RootConnection ----
EXTENDS Naturals, TLAPS
VARIABLES connection, issued
vars == <<connection, issued>>
Init == connection = 0 /\ issued = 0
Connect == issued' = issued + 1 /\ connection' = issued'
Cleanup(id) ==
  /\ id \in 1..issued
  /\ connection' = IF id = connection THEN 0 ELSE connection
  /\ UNCHANGED issued
Next == Connect \/ (\E id \in Nat : Cleanup(id))
Spec == Init /\ [][Next]_vars
Safe == issued \in Nat /\ connection \in {0, issued}
THEOREM ConnectionAuthority == Spec => []Safe
<1>1. Init => Safe
  BY DEF Init, Safe
<1>2. Safe /\ [Next]_vars => Safe'
  BY DEF Safe, Next, Connect, Cleanup, vars
<1>3. QED
  BY <1>1, <1>2, PTL DEF Spec
THEOREM OldCleanupDoesNotDisconnectReplacement ==
  \A id \in Nat : id # connection /\ Cleanup(id) => UNCHANGED vars
  BY DEF Cleanup, vars
THEOREM CurrentCleanupDisconnects ==
  \A id \in Nat : id = connection /\ Cleanup(id) => connection' = 0
  BY DEF Cleanup
====
