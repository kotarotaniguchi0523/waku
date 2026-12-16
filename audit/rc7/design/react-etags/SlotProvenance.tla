---- MODULE SlotProvenance ----
EXTENDS Naturals, TLAPS
CONSTANT None
VARIABLES base, incoming, result, selected, epoch
Merge == result' = IF selected THEN incoming ELSE base
Advertise(slot, e) ==
  IF slot.generation = e THEN slot.tag ELSE None
THEOREM SelectedPairPreservesProvenance ==
  selected /\ Merge => result' = incoming
  BY DEF Merge
THEOREM OmittedSlotPreservesProvenance ==
  ~selected /\ Merge => result' = base
  BY DEF Merge
THEOREM RetainedOldSlotCannotAdvertise ==
  ~selected /\ base.generation # epoch /\ Merge =>
    Advertise(result', epoch) = None
  BY DEF Merge, Advertise
THEOREM LateResponseCannotReviveOldValidator ==
  selected /\ incoming.generation # epoch /\ Merge =>
    Advertise(result', epoch) = None
  BY DEF Merge, Advertise
THEOREM ValidIncomingSlotRemainsReusable ==
  selected /\ incoming.generation = epoch /\ Merge =>
    Advertise(result', epoch) = incoming.tag
  BY DEF Merge, Advertise
THEOREM InvalidationDoesNotRequireTraversingSlots ==
  \A slot : slot.generation = epoch /\ epoch \in Nat =>
    Advertise(slot, epoch + 1) = None
  BY DEF Advertise
====
