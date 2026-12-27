# game-services lead handoff, 2026-12-27

For the next game-services lead. Report to Skippy, not the owner. The earlier
[S1 handoff](game-services-handoff-lead.md) still describes production and staging.

## Done

- Production operations read `GAME_SERVICES_CF_TOKEN`, the same as staging (dk-3efd7654, code on
  `main`). A read-only `versions --live` passed on it (run by Skippy at `34ee2f2`).
- The FCC broker refuses its five live Star Sling write commands (dk-365f90aa, FCC `6158306a`).
- Android `fastCheck` runs ktlint and treats Kotlin warnings as errors (dk-105257f5).
- Staging item closed (dk-6a01353d). Pushed through `8a9155f` before this handoff.

## Waiting

- **Owner:** narrow the Game Services token to the Workers `star-sling` and `game-services-staging`,
  then delete the old Star Sling token (dk-86386f99, dk-3efd7654). Skippy holds the click steps and
  runs the read checks afterwards. Both items stay open until then. A passing read does not prove
  deploy rights after narrowing.
- **Star Sling lead (Skippy forwards):** does the app call publish, and does it compile the library
  as a separate module?
- **Owner approval** of the Star Sling world-play plan and mockups. Nothing is built before it.

## Next

Build from [the world-play plan](game-services-world-play.md#chosen-scope): dk-98de62d3, dk-2873d237,
dk-1167b4bf, dk-7ef1728c, dk-4c0f334c. Staging validator PASS comes before any production change.

Also open: dk-63853c41 (first full structure review, needs a go-ahead).

## Branches

No unlanded work. `work/dk-3efd7654/s1` and `work/dk-105257f5/s1` are merged into `main`; their
worktrees (`cf-token`, `kotlin-lint`) are left for the daily prune.

## Note

Claude subagents were sometimes refused file reads with "Authorization unavailable" while the lead
could read. The Codex launcher route for review lenses worked.
