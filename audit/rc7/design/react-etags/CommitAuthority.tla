---- MODULE CommitAuthority ----
EXTENDS Naturals, TLAPS
CONSTANTS Records, None, EpochOf, Initial
ModelAssumptions == /\ None \notin Records
       /\ Initial \in Records
       /\ EpochOf \in [Records -> Nat]
       /\ EpochOf[Initial] = 0
VARIABLES current, work, source, attached, visible, cache, ready, epoch
vars == <<current, work, source, attached, visible, cache, ready, epoch>>
Init ==
  /\ ModelAssumptions
  /\ current = Initial /\ work = None
  /\ source = Initial /\ cache = Initial /\ ready = {Initial}
  /\ attached = TRUE /\ visible = TRUE /\ epoch = 0
Begin(r) ==
  /\ r \in Records /\ work' = r
  /\ UNCHANGED <<current, source, attached, visible, cache, ready, epoch>>
Abort ==
  /\ work' = None
  /\ UNCHANGED <<current, source, attached, visible, cache, ready, epoch>>
Commit ==
  /\ work \in Records /\ current' = work /\ work' = None
  /\ attached' = FALSE
  /\ UNCHANGED <<source, visible, cache, ready, epoch>>
Setup ==
  /\ visible /\ source' = current /\ attached' = TRUE
  /\ cache' = IF source = current THEN cache ELSE None
  /\ UNCHANGED <<current, work, visible, ready, epoch>>
Detach ==
  /\ attached' = FALSE
  /\ UNCHANGED <<current, work, source, visible, cache, ready, epoch>>
Hide ==
  /\ visible' = FALSE /\ attached' = FALSE
  /\ UNCHANGED <<current, work, source, cache, ready, epoch>>
Reveal ==
  /\ ~visible /\ visible' = TRUE /\ attached' = FALSE
  /\ UNCHANGED <<current, work, source, cache, ready, epoch>>
Resolve(r) ==
  /\ r \in Records /\ ready' = ready \cup {r}
  /\ UNCHANGED <<current, work, source, attached, visible, cache, epoch>>
Notify(r) ==
  /\ r \in ready
  /\ cache' = IF r = source THEN r ELSE cache
  /\ UNCHANGED <<current, work, source, attached, visible, ready, epoch>>
HMR ==
  /\ epoch' = epoch + 1
  /\ UNCHANGED <<current, work, source, attached, visible, cache, ready>>
Next ==
  \/ (\E r \in Records : Begin(r) \/ Resolve(r) \/ Notify(r))
  \/ Abort \/ Commit \/ Setup \/ Detach \/ Hide \/ Reveal \/ HMR
Spec == Init /\ [][Next]_vars
Inv ==
  /\ ModelAssumptions
  /\ current \in Records /\ source \in Records
  /\ work \in Records \cup {None}
  /\ attached \in BOOLEAN /\ visible \in BOOLEAN
  /\ attached => (visible /\ source = current)
  /\ ready \subseteq Records
  /\ cache \in {None, source}
  /\ cache # None => cache \in ready
  /\ epoch \in Nat
Claim ==
  IF attached /\ visible /\ cache # None
    THEN IF EpochOf[cache] = epoch THEN cache ELSE None
    ELSE None

THEOREM StateInvariant == Spec => []Inv
<1>1. Init => Inv
  BY DEF Init, Inv, ModelAssumptions
<1>2. Inv /\ [Next]_vars => Inv'
  BY DEF Inv, Next, Begin, Abort, Commit, Setup, Detach, Hide, Reveal, Resolve, Notify, HMR, vars
<1>3. QED
  BY <1>1, <1>2, PTL DEF Spec
THEOREM SafeAdvertisedValidator ==
  Inv => (Claim = None \/ (Claim = current /\ Claim \in ready /\ EpochOf[Claim] = epoch))
  BY DEF Inv, Claim
THEOREM SpeculativeRenderHasNoExternalPublication ==
  \A r \in Records : Begin(r) => UNCHANGED <<source, attached, cache, epoch, Claim>>
  BY DEF Begin, Claim
THEOREM AbortedRenderHasNoExternalPublication ==
  Abort => UNCHANGED <<source, attached, cache, epoch, Claim>>
  BY DEF Abort, Claim
THEOREM MutationDetachesBeforeChildLayout ==
  Commit => Claim' = None
  BY DEF Commit, Claim
THEOREM DetachedOrHiddenClaimsNothing ==
  (~attached \/ ~visible) => Claim = None
  BY DEF Claim
THEOREM OldReactionCannotChangeSourceCache ==
  \A r \in Records : r # source /\ Notify(r) => UNCHANGED <<cache, Claim>>
  BY DEF Notify, Claim
THEOREM SameRecordReplayPreservesCache ==
  current = source /\ Setup => UNCHANGED <<cache, source, epoch>>
  BY DEF Setup
THEOREM EpochNeverDecreases ==
  Inv /\ [Next]_vars => epoch' >= epoch
  BY DEF Inv, Next, Begin, Abort, Commit, Setup, Detach, Hide, Reveal, Resolve, Notify, HMR, vars
THEOREM InvalidatedRecordCannotBeAdvertised ==
  Inv => (\A r \in Records : EpochOf[r] < epoch => Claim # r)
  BY SafeAdvertisedValidator DEF Inv, ModelAssumptions
THEOREM ReadyCurrentSourceIsReusable ==
  Inv /\ attached /\ cache = current /\ EpochOf[current] = epoch => Claim = current
  BY DEF Inv, Claim
====
