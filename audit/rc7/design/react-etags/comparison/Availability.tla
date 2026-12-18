---- MODULE Availability ----
EXTENDS Naturals, TLAPS
CONSTANTS LayoutTime, PassiveTime, Notifications, Now
Ordered == /\ LayoutTime \in Nat /\ PassiveTime \in Nat
           /\ Now \in Nat /\ LayoutTime <= PassiveTime
           /\ Notifications \subseteq Nat
ReadyAt(start) == \E t \in Notifications : start <= t /\ t <= Now
THEOREM EarlierSubscriptionWeaklyDominates ==
  Ordered /\ ReadyAt(PassiveTime) => ReadyAt(LayoutTime)
  BY DEF Ordered, ReadyAt
THEOREM LaterSubscriptionCannotBeReadyBeforeSetup ==
  Ordered /\ Now < PassiveTime => ~ReadyAt(PassiveTime)
  BY DEF Ordered, ReadyAt
THEOREM SharedNotificationMakesBothReady ==
  Ordered /\ (\E t \in Notifications : PassiveTime <= t /\ t <= Now) =>
    ReadyAt(LayoutTime) /\ ReadyAt(PassiveTime)
  BY EarlierSubscriptionWeaklyDominates DEF ReadyAt
THEOREM StrictAdvantagePossible ==
  /\ LayoutTime = 1 /\ PassiveTime = 3 /\ Now = 2
  /\ Notifications = {2}
  => ReadyAt(LayoutTime) /\ ~ReadyAt(PassiveTime)
  BY DEF ReadyAt
====
