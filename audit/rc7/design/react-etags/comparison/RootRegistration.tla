---- MODULE RootRegistration ----
EXTENDS Naturals, Sequences, TLAPS
CONSTANT None
VARIABLES registered, source, committed
vars == <<registered, source, committed>>
Default == IF Len(registered) = 0 THEN None ELSE registered[Len(registered)]
Withdraw(r, next) ==
  /\ source' = [source EXCEPT ![r] = None]
  /\ committed' = [committed EXCEPT ![r] = next]
  /\ UNCHANGED registered
Attach(r) ==
  /\ source' = [source EXCEPT ![r] = committed[r]]
  /\ UNCHANGED <<registered, committed>>
THEOREM SourceWithdrawalDoesNotRetarget ==
  \A r, next : Withdraw(r,next) => UNCHANGED Default
  BY DEF Withdraw, Default
THEOREM SourceAttachmentDoesNotRetarget ==
  \A r : Attach(r) => UNCHANGED Default
  BY DEF Attach, Default
THEOREM WithdrawalIsLocal ==
  \A r, s, next :
    r # s /\ s \in DOMAIN source /\ Withdraw(r,next) => source'[s] = source[s]
  BY DEF Withdraw
THEOREM AttachmentIsLocal ==
  \A r, s : r # s /\ s \in DOMAIN source /\ Attach(r) =>
    source'[s] = source[s]
  BY DEF Attach
====
