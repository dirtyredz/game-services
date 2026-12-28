# Worker refactors, 2026-12-27 (dk-8fae1840, dk-5306c09a)

Plan:
- Goal: move rate-window counters and expiry out of `access.ts` into `rateLimits.ts`; decide the score table in one module, `scoreStore.ts`.
- Area: `src/worker/`, `STRUCTURE.md`.
- Acceptance: behaviour, SQL, limits, atomic batches and API responses unchanged; existing tests pass.
- Out of scope: schema changes, `scripts/cloudflare/`, deploys.
- Fast gate: the repository fast gate.

Owner asks: none (structural refactor filed from earlier reviews; no owner request).

Validation: none (behaviour-preserving refactor).
