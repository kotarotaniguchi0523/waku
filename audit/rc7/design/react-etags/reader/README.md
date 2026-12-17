# Lazy ETag reader prototype
Apply reader.patch to clean 8a5a4c9, independently of measurement/shared-epoch.patch (A2). Only the audit directory is published. Root publishes a reader after commit and resolution. Actions capture the reader on invocation. The reader checks the epoch at transport dispatch before using its memo. Cleanup prevents stale promise publication. No Router changes.

Local Node 24.24.0: 100 files, 1623 Vitest tests passed including a delayed action across another commit. Waku tests tsc -b, changed-file ESLint and Prettier, weak-thenable runtime passed. No browser E2E or Vercel measurements for this candidate.

To reproduce compare.mjs, compile A2 and reader with swc src -d dist --strip-leading-paths from packages/waku in separate checkouts. Place A2 dist at local-a2 (type module), reader dist at waku-authority/packages/waku/dist next to the script. Run node compare.mjs. Logs show slots, headers per publication, A2 and reader microseconds, median of nine alternating batches after two warmups. Synthetic metadata and serialization only. At 1000 slots and one header the two runs suggest a ~5% penalty, pending replication. No speed claim for navigation.
