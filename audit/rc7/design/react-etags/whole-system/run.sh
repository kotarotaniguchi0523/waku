#!/usr/bin/env bash
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
tla="${TLA_BIN:-$here/../../../node_modules/.bin/tla}"
scratch="$(mktemp -d)"
trap 'rm -rf "$scratch"' EXIT
cp "$here"/*.{ts,tla} "$scratch/"
cd "$scratch"
variant() { sed "$2" "$1.ts" > "$3.ts"; }
variant provenance 's/let restamp = false;/let restamp = true;/' provenance-restamp
variant provenance 's/let dropHistory = false;/let dropHistory = true;/' provenance-drop-history
variant transport 's/let noHeaderCheck = false;/let noHeaderCheck = true;/' transport-no-header-check
variant transport 's/let captureAtReceipt = false;/let captureAtReceipt = true;/' transport-restamp
variant transport 's/let rawReplay = false;/let rawReplay = true;/' transport-raw-replay
variant transport 's/let stampInitialAtConsumption = false;/let stampInitialAtConsumption = true;/' transport-initial-restamp
variant snapshot 's/let ignoreSnapshotEpoch = false;/let ignoreSnapshotEpoch = true;/' snapshot-stale
variant reload-batch 's/let perListener = false;/let perListener = true;/' reload-per-listener
sed -e 's/let perListener = false;/let perListener = true;/' \
  -e 's/export const invalidatesEvenWithoutRoot/const invalidatesEvenWithoutRoot/' \
  -e 's/export const eventHasOneEpoch/const eventHasOneEpoch/' \
  reload-batch.ts > reload-per-listener-two-roots.ts
variant router-reload 's/let generationAware = false;/let generationAware = true;/' router-reload-guard
variant static-learning 's/let guard = false;/let guard = true;/' static-learning-guard
variant action-target 's/let retarget = false;/let retarget = true;/' action-retarget
check() {
  local file="$1" expected="$2" code=0
  "$tla" "$file.ts" > "$file.log" 2>&1 || code=$?
  printf '%s: exit %s\n' "$file" "$code"
  grep -E 'Invariant |states generated|No error' "$file.log" | tail -4 || true
  if [ "$expected" = pass ]; then
    test "$code" -eq 0 || { cat "$file.log"; exit 1; }
  else
    test "$code" -ne 0 && grep -Eq "$expected" "$file.log" || { cat "$file.log"; exit 1; }
  fi
}
check provenance pass
check provenance-restamp 'Invariant (epochSafe|exactReuse|rotationEquivalent) is violated'
check provenance-drop-history 'Invariant preservesHistoricalMarker is violated'
check transport pass
check transport-no-header-check 'Invariant headerWasValidAtSend is violated'
check transport-restamp 'Invariant advertisedOriginValid is violated'
check transport-raw-replay 'Invariant advertisedOriginValid is violated'
check transport-initial-restamp 'Invariant advertisedOriginValid is violated'
check reload-batch pass
check reload-per-listener 'Invariant (invalidatesEvenWithoutRoot|eventHasOneEpoch|allFreshRequestsReusable) is violated'
check reload-per-listener-two-roots 'Invariant allFreshRequestsReusable is violated'
check snapshot pass
check snapshot-stale 'Invariant (exactReuseA|exactReuseB) is violated'
check router-reload 'Invariant reloadStartsCurrentRequest is violated'
check router-reload-guard pass
check static-learning 'Invariant onlyCurrentStaticKnowledge is violated'
check static-learning-guard pass
variant server-policy 's/let unfiltered = false;/let unfiltered = true;/' server-unfiltered
variant notification-gap 's/let requireClientOnly = false;/let requireClientOnly = true;/' notification-client-only
check server-policy pass
check server-unfiltered 'Invariant bothSafe is violated'
check notification-gap pass
check notification-client-only 'Invariant clientOnlySufficient is violated'
check action-target pass
check action-retarget 'Invariant targetCapturedAtCall is violated'
"$tla" tlapm --strict --threads 1 --cache-dir "$scratch/proofs" EpochContract.tla
"$tla" tlapm --strict --threads 1 --cache-dir "$scratch/proofs" Snapshot.tla
