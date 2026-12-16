---- MODULE FollowBudget ----
EXTENDS Naturals, TLAPS
CONSTANT Limit
ASSUME Limit \in Nat
VARIABLES follows, done
vars == <<follows, done>>
Init == Limit \in Nat /\ follows = 0 /\ done = FALSE
Follow == /\ ~done /\ follows < Limit
          /\ follows' = follows + 1 /\ UNCHANGED done
Finish == /\ ~done /\ done' = TRUE /\ UNCHANGED follows
Next == Follow \/ Finish
Spec == Init /\ [][Next]_vars
Bounded == Limit \in Nat /\ follows \in Nat /\ follows <= Limit
THEOREM BudgetSafety == Spec => []Bounded
<1>1. Init => Bounded
  BY DEF Init, Bounded
<1>2. Bounded /\ [Next]_vars => Bounded'
  BY DEF Bounded, Next, Follow, Finish, vars
<1>3. QED
  BY <1>1, <1>2, PTL DEF Spec
THEOREM FollowConsumesBudget ==
  Bounded /\ Follow => follows' > follows /\ follows' <= Limit
  BY DEF Bounded, Follow
THEOREM NoFollowAtLimit ==
  follows = Limit /\ Follow => FALSE
  BY DEF Follow
====
