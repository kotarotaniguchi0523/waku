---- MODULE ActionOrigin ----
EXTENDS TLAPS
VARIABLES origin, settled, pending, connected, accepted
AdoptOrigin ==
  accepted' = (connected /\ ~pending /\ settled = origin)
THEOREM OriginAcceptanceRequiresSameSettledRoute ==
  AdoptOrigin /\ accepted' => settled = origin
  BY DEF AdoptOrigin
THEOREM PendingNavigationRejectsOrigin ==
  AdoptOrigin /\ pending => ~accepted'
  BY DEF AdoptOrigin
THEOREM DisconnectionRejectsOrigin ==
  AdoptOrigin /\ ~connected => ~accepted'
  BY DEF AdoptOrigin
====
