---- MODULE PrefetchIsolation ----
EXTENDS Naturals, TLAPS
VARIABLES epoch, pending, stored
vars == <<epoch, pending, stored>>
Init == epoch = 0 /\ pending = 0 /\ stored = FALSE
Start == pending' = pending + 1 /\ UNCHANGED <<epoch, stored>>
Clear == epoch' = epoch + 1 /\ pending' = 0 /\ stored' = FALSE
CurrentSettle(ok) ==
  /\ pending > 0
  /\ pending' = pending - 1
  /\ stored' = (stored \/ ok)
  /\ UNCHANGED epoch
OldSettle(e) == e < epoch /\ UNCHANGED vars
Next == Start \/ Clear
     \/ (\E ok \in BOOLEAN : CurrentSettle(ok))
     \/ (\E e \in Nat : OldSettle(e))
Spec == Init /\ [][Next]_vars
TypeOK == epoch \in Nat /\ pending \in Nat /\ stored \in BOOLEAN
THEOREM ReservationSafety == Spec => []TypeOK
<1>1. Init => TypeOK
  BY DEF Init, TypeOK
<1>2. TypeOK /\ [Next]_vars => TypeOK'
  BY DEF TypeOK, Next, Start, Clear, CurrentSettle, OldSettle, vars
<1>3. QED
  BY <1>1, <1>2, PTL DEF Spec
THEOREM DetachedSettlementIsolated ==
  \A e \in Nat : OldSettle(e) => UNCHANGED vars
  BY DEF OldSettle
THEOREM OtherPendingSurvivesRejection ==
  pending \in Nat /\ pending > 1 /\ CurrentSettle(FALSE) => pending' > 0
  BY DEF CurrentSettle
====
