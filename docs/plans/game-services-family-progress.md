# Family progress sync (dk-1e539238)

## Owner asks (verbatim)

| # | Owner's words (with source) | Acceptance check | Status |
| - | --------------------------- | ---------------- | ------ |
| 1 | "Gear and levels: B: sync them too (bigger)" (owner, 2026-12-28, Mailbox `ss-family-merge-mockups`; relayed by Skippy) | Two installations on one board see the union of items and the higher reached level | kept |

## Chosen scope

The spec is star-sling `docs/plans/star-sling-merge-join.md`
(`C:/Users/dirty/projects/star-sling/docs/plans/star-sling-merge-join.md`, commit `d6f4ad7`),
"Amendment: gear and levels sync": the **Game-services handoff** table and **Wire contract**,
Sequence steps A1, A2 and A4, and the game-services **Tests** and **Docs** bullets. That text is
the contract and is implemented exactly; the Android side is being built against it. Any needed
change goes back to the lead and Skippy before code.

- Kept: everything in that handoff, including migration `0012_family_progress.sql` (next free:
  the chain ends at 0011 on every branch), cleanup on removal, erasure and `moderate.mjs`, and the
  deployment guards in `data.mjs`, `rehearse.mjs` and `run.mjs`.
- Cut: nothing. Not in scope: Android, the Star Sling repo, import endpoint, receipts, capability
  marker, production.
- The 18 allowed IDs are the current `StoreCatalog` stable IDs in star-sling
  `src/android/app/src/main/kotlin/com/dirtyredz/starsling/store/` (read them there; include the
  three starter items only if they are among the 18).

## Acceptance

The contract's statuses, shapes and monotonic union hold under repeated and concurrent requests;
older reads are unchanged; fast gate, `npm run migrate:local`, offline `npm run deploy` and
`dk check` pass. No test touches production or real secrets.

## Validation

- Claim: a second installation on a board reads the reached level and items the first one wrote,
  without lowering, losing or resurrecting progress.
- Metric: counts of missing items, wrong levels, progress surviving removal or erasure, new names
  or scores created by the PUT, and changed legacy response shapes.
- Method: independent `validator` drives a local Worker and local D1 (synthetic data) with two
  installations on one board: scored and roster-only players, board 0 and nonzero, disjoint
  concurrent unions (3 runs), lower retry, removal then read, linked erasure.
- Target: all counts zero.
- Baseline: pre-change SHA has no `PUT /v2/progress` (404) and no progress fields on standings.

## Rollout

Staging only after sign-off: rehearse a private export, migrate 0012, deploy, verify, keep the
current service switches. Production waits for Skippy. Worker rollback leaves 0012 in place.
