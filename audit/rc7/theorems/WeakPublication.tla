---- MODULE WeakPublication ----
EXTENDS Naturals, TLAPS
CONSTANT Values, Missing
ASSUME Missing \notin Values
VARIABLES value, marker, remaining, count, ended, emitted
vars == <<value, marker, remaining, count, ended, emitted>>
Init == /\ value = Missing /\ marker = FALSE /\ remaining = 0
        /\ count = 0 /\ ended = FALSE /\ emitted = Missing
Resolve(v) ==
  /\ v \in Values
  /\ value' = IF value = Missing THEN v ELSE value
  /\ UNCHANGED <<marker, remaining, count, ended, emitted>>
SeeMarker == /\ ~ended /\ remaining = 0 /\ marker' = TRUE
             /\ UNCHANGED <<value, remaining, count, ended, emitted>>
BeginBinary(n) == /\ ~ended /\ remaining = 0 /\ n \in Nat
                  /\ remaining' = n
                  /\ UNCHANGED <<value, marker, count, ended, emitted>>
Consume(n) == /\ ~ended /\ n \in 1..remaining
              /\ remaining' = remaining - n
              /\ UNCHANGED <<value, marker, count, ended, emitted>>
Publish == /\ ~ended /\ marker /\ remaining = 0 /\ count = 0
           /\ value # Missing
           /\ count' = 1 /\ emitted' = value
           /\ UNCHANGED <<value, marker, remaining, ended>>
Finish == /\ ~ended /\ remaining = 0
          /\ ended' = TRUE
          /\ IF marker /\ count = 0
             THEN /\ count' = 1 /\ emitted' = value
             ELSE UNCHANGED <<count, emitted>>
          /\ UNCHANGED <<value, marker, remaining>>
Cancel == /\ ended' = TRUE
          /\ UNCHANGED <<value, marker, remaining, count, emitted>>
Next == (\E v \in Values : Resolve(v)) \/ SeeMarker
        \/ (\E n \in Nat : BeginBinary(n) \/ Consume(n))
        \/ Publish \/ Finish \/ Cancel
Spec == Init /\ [][Next]_vars
Safe == count \in 0..1
THEOREM PublishAtMostOnce == Spec => []Safe
<1>1. Init => Safe
  BY DEF Init, Safe
<1>2. Safe /\ [Next]_vars => Safe'
  BY DEF Safe, Next, Resolve, SeeMarker, BeginBinary, Consume, Publish, Finish, Cancel, vars
<1>3. QED
  BY <1>1, <1>2, PTL DEF Spec
THEOREM FirstResolutionWins ==
  \A v \in Values : value # Missing /\ Resolve(v) => UNCHANGED value
  BY DEF Resolve
THEOREM BinaryPayloadCannotContainPublication ==
  remaining # 0 /\ [Next]_vars => UNCHANGED <<count, emitted>>
  BY DEF Next, Resolve, SeeMarker, BeginBinary, Consume, Publish, Finish, Cancel, vars
THEOREM ClosedStreamCannotPublish ==
  ended /\ [Next]_vars => UNCHANGED <<count, emitted>>
  BY DEF Next, Resolve, SeeMarker, BeginBinary, Consume, Publish, Finish, Cancel, vars
THEOREM EmittedValueNeverChanges ==
  count = 1 /\ [Next]_vars => UNCHANGED <<count, emitted>>
  BY DEF Next, Resolve, SeeMarker, BeginBinary, Consume, Publish, Finish, Cancel, vars
THEOREM EndOfStreamCompletesKnownMarker ==
  marker /\ count = 0 /\ Finish => count' = 1 /\ emitted' = value
  BY DEF Finish
====
