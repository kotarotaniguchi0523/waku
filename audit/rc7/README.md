# RC7 correctness audit

Base: upstream 446235526dd89c632ee3856e5e68f907fcdafb9b.
AI-assisted investigation, Vercel Sandbox, Node 24.24.0.

From the repository root, run pnpm install --frozen-lockfile and pnpm run compile.
Then cd audit/rc7, npm ci, npm test and npm run model.
npm run counterexample intentionally checks the original faulty abstract model.
The models are finite abstractions, not proofs of the complete Waku implementation.

## Confirmed findings

- AUDIT-001: Two always prefetches for one path with different queries; reject one while the other is pending. A subsequent once-prefetch incorrectly starts another fetch.
- AUDIT-002: A parameter named __proto__ is not preserved as an own property by the path matcher; a wildcard array changes the result object's prototype.

Regression tests live in the existing Waku Vitest suites. Tear tests use the actual implementation. Replay seed: 2510.
Fork GitHub Issues are disabled (HTTP 410); use this log as an interim tracker.
