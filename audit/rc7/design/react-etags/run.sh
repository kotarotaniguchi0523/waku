#!/usr/bin/env bash
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
tla="$here/../../node_modules/.bin/tla"
scratch="$(mktemp -d)"
trap 'rm -rf "$scratch"' EXIT
cp "$here"/{model.ts,action-progress.ts,CommitAuthority.tla,Observability.tla,MergeContract.tla,SlotProvenance.tla,slot-provenance.ts} "$scratch/"
cd "$scratch"
for entry in passive:0 layout:1 detach-mounted:2 render-write:4 empty:5 split-effects:6; do
  name="$(echo "$entry" | cut -d: -f1)"
  policy="$(echo "$entry" | cut -d: -f2)"
  sed "/^let policy:/s/= 3;$/= $policy;/" model.ts > "$name.ts"
done
sed 's/let awaitElements = false;/let awaitElements = true;/' action-progress.ts > action-await.ts
check() {
  local file="$1" expected="$2" code=0
  "$tla" "$file.ts" > "$file.log" 2>&1 || code=$?
  printf '%s: exit %s\n' "$file" "$code"
  grep -E 'Invariant |states generated|No error|Error: Temporal' "$file.log" | tail -5 || true
  if [ "$expected" = pass ]; then
    test "$code" -eq 0
  else
    test "$code" -ne 0
    grep -q "$expected" "$file.log"
  fi
}
check model pass
check split-effects pass
check passive 'Invariant safeClaim is violated'
check layout 'Invariant safeClaim is violated'
check detach-mounted 'Invariant safeClaim is violated'
check render-write 'Invariant renderDoesNotPublish is violated'
check empty 'Invariant usefulWhenReady is violated'
check action-progress pass
check action-await 'Temporal property actionCompletes was violated'
sed 's/let restamp = false;/let restamp = true;/' slot-provenance.ts > slot-restamp.ts
check slot-provenance pass
check slot-restamp 'Invariant onlyValidatedTagsAdvertised is violated'
for module in CommitAuthority Observability MergeContract SlotProvenance; do
  "$tla" tlapm --strict --threads 1 --cache-dir "$scratch/proofs" "$module.tla"
done
