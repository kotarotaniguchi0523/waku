#!/usr/bin/env bash
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
tla="$here/../../../node_modules/.bin/tla"
scratch="$(mktemp -d)"
trap 'rm -rf "$scratch"' EXIT
cp "$here"/{coupled.ts,roots.ts,cache-lifetime.ts,Availability.tla,RootRegistration.tla,Lease.tla} "$scratch/"
cd "$scratch"
cp coupled.ts equal-claims.ts
echo 'export const equalClaims = () => readA() === readB();' >> equal-claims.ts
sed 's/let combine = false;/let combine = true;/' roots.ts > roots-combined.ts
cp cache-lifetime.ts cache-equal.ts
echo 'export const sameCollectionCount = () => countWeak === countCurrent;' >> cache-equal.ts
check() {
  local file="$1" expected="$2" code=0
  "$tla" "$file.ts" > "$file.log" 2>&1 || code=$?
  printf '%s: exit %s\n' "$file" "$code"
  grep -E 'Invariant |states generated|No error' "$file.log" | tail -4 || true
  if [ "$expected" = pass ]; then
    test "$code" -eq 0
  else
    test "$code" -ne 0
    grep -q "$expected" "$file.log"
  fi
}
check coupled pass
check equal-claims 'Invariant equalClaims is violated'
check roots pass
check roots-combined 'Invariant noRetargetOnElementsChange is violated'
check cache-lifetime pass
check cache-equal 'Invariant sameCollectionCount is violated'
for module in Availability RootRegistration Lease; do
  "$tla" tlapm --strict --threads 1 --cache-dir "$scratch/proofs" "$module.tla"
done
