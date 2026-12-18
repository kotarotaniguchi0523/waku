#!/usr/bin/env bash
set -euo pipefail
cd /vercel/waku
mkdir -p packages/waku/.measure-variants /tmp/measure-results
for variant in base layout full; do
  git restore packages/waku/src packages/waku/tests/minimal-client.test.tsx
  rm -f packages/waku/tests/minimal-etag-publication.test.tsx
  if [ "$variant" != base ]; then git apply "/tmp/measure-upload/$variant.patch"; fi
  echo "=== $variant ==="
  pnpm -F waku run compile > "/tmp/measure-results/$variant-compile.log" 2>&1 || { tail -30 "/tmp/measure-results/$variant-compile.log"; exit 1; }
  cp -a packages/waku/dist "packages/waku/.measure-variants/$variant"
  pnpm -F waku test > "/tmp/measure-results/$variant-unit.log" 2>&1 || echo "existing tests failed: $variant"
  cp /tmp/measure-upload/minimal-etag-publication.test.tsx packages/waku/tests/
  pnpm -F waku exec vitest run tests/minimal-etag-publication.test.tsx > "/tmp/measure-results/$variant-regression.log" 2>&1 || true
  grep -E 'Test Files|Tests  |Duration' "/tmp/measure-results/$variant-unit.log" | tail -3
  grep -E 'Test Files|Tests  |Duration' "/tmp/measure-results/$variant-regression.log" | tail -3
  rm packages/waku/tests/minimal-etag-publication.test.tsx
  pnpm -F cache-tag build > "/tmp/measure-results/$variant-build.log" 2>&1
  node /tmp/measure-upload/bundle-size.mjs e2e/fixtures/cache-tag/dist/public > "/tmp/measure-results/$variant-size.json"
  head -6 "/tmp/measure-results/$variant-size.json"
  cp -a e2e/fixtures/cache-tag/dist "/tmp/measure-results/$variant-cache-tag"
done
cp /tmp/measure-upload/metadata-bench.mjs ./metadata-bench.mjs
node metadata-bench.mjs > /tmp/measure-results/metadata.log
echo ALL_COMPLETE
