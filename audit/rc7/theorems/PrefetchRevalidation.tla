---- MODULE PrefetchRevalidation ----
EXTENDS TLAPS
VARIABLES base, server, result
Revalidate ==
  result' = IF base.tag = server.tag THEN base ELSE server
ValidValidators == base.tag = server.tag => base.value = server.value
THEOREM RevalidationMatchesServer ==
  ValidValidators /\ Revalidate => result'.value = server.value
  BY DEF ValidValidators, Revalidate
THEOREM ValidatorMatchesServer ==
  Revalidate => result'.tag = server.tag
  BY DEF Revalidate
THEOREM ChangedValidatorUsesServer ==
  base.tag # server.tag /\ Revalidate => result' = server
  BY DEF Revalidate
THEOREM EqualValidatorRetainsBase ==
  base.tag = server.tag /\ Revalidate => result' = base
  BY DEF Revalidate
====
