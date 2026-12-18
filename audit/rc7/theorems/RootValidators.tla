---- MODULE RootValidators ----
EXTENDS Naturals, TLAPS
VARIABLES current, issued, visible, validators
vars == <<current, issued, visible, validators>>
Init == current = 0 /\ issued = 0 /\ visible = 0 /\ validators = 0
Commit == /\ issued' = issued + 1 /\ current' = issued'
          /\ visible' = 0 /\ UNCHANGED validators
Resolve(id) ==
  /\ id \in 1..issued
  /\ IF id = current
     THEN /\ visible' = id /\ validators' = id
     ELSE UNCHANGED <<visible, validators>>
  /\ UNCHANGED <<current, issued>>
Next == Commit \/ (\E id \in Nat : Resolve(id))
Spec == Init /\ [][Next]_vars
Coherent == visible = 0 \/ visible = validators
THEOREM SettledValidatorCoherence == Spec => []Coherent
<1>1. Init => Coherent
  BY DEF Init, Coherent
<1>2. Coherent /\ [Next]_vars => Coherent'
  BY DEF Coherent, Next, Commit, Resolve, vars
<1>3. QED
  BY <1>1, <1>2, PTL DEF Spec
THEOREM StaleResolutionDoesNotChangeValidators ==
  \A id \in Nat : id # current /\ Resolve(id) => UNCHANGED validators
  BY DEF Resolve
THEOREM CurrentResolutionUpdatesBoth ==
  \A id \in Nat : id = current /\ Resolve(id) => visible' = validators'
  BY DEF Resolve
====
