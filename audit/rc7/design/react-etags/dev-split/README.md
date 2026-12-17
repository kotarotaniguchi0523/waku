# Development-only ETag invalidation and Root publication
Apply reader/reader.patch, isolated/isolated.patch then changes.patch from their common parent directory (paths relative to audit/rc7/design/react-etags). No production sources changed on the branch.

Vite production build of src/minimal/client.ts with React and Flight external. Minified / gzip level 9 / Brotli default bytes:
- Isolated 6860 / 3080 / 2775
- DEV guards 6616 / 2968 / 2666
- DEV guards and getter removal 6592 / 2956 / 2660

Copy build.mjs and smoke.mjs to packages/waku in a throwaway checkout. Run node build.mjs final then NODE_ENV=production node smoke.mjs. Smoke uses happy-dom with mock Flight and fetch. It writes temporary prod-check.mjs and prod-flight.mjs in cwd. Six assertions passed. Vitest 1625/1625, tests tsc build, lint and format on changed files, weak-thenable probes passed. No browser, heap or full app measurement.

DEV guards remove epoch state, stale checks and dispatch wrapper from the tested production build. An unused formal argument remains in unminified output. Vite DEV is broader than an attached hot connection. The source has more branches. Root now exposes the current source as an optional internal store field. A callback writes only its own source. Action entry takes the current reader, never the mutable source. The getter version provides stronger encapsulation. Treat the direct mutable field as an experiment pending review of React state ownership and memory retention.
