---- MODULE ReloadGuard ----
EXTENDS Naturals, TLAPS
VARIABLES recorded, automatic, manual
vars == <<recorded, automatic, manual>>
Init == recorded = FALSE /\ automatic = 0 /\ manual = 0
Auto == /\ ~recorded /\ recorded' = TRUE
        /\ automatic' = automatic + 1 /\ UNCHANGED manual
Manual == /\ recorded' = TRUE /\ manual' = manual + 1 /\ UNCHANGED automatic
Next == Auto \/ Manual
Spec == Init /\ [][Next]_vars
Safe == automatic \in 0..1 /\ (~recorded => automatic = 0)
THEOREM AutomaticReloadAtMostOnce == Spec => []Safe
<1>1. Init => Safe
  BY DEF Init, Safe
<1>2. Safe /\ [Next]_vars => Safe'
  BY DEF Safe, Next, Auto, Manual, vars
<1>3. QED
  BY <1>1, <1>2, PTL DEF Spec
THEOREM RecordedDisablesAutomatic ==
  recorded /\ Auto => FALSE
  BY DEF Auto
THEOREM ExplicitReloadPreservesAutomaticCount ==
  Manual => UNCHANGED automatic
  BY DEF Manual
====
