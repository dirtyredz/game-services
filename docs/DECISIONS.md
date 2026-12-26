# Decisions

- 2026-12-26: Shared services live in their own repo, not inside one game, because Star Sling, Math
  Hyperdrive and later games use them (dk-abdc877c).
- 2026-12-26: Lint and format mirror the sibling repos (oxlint, Prettier, knip). Kotlin lint waits
  until Kotlin exists.

Product design decisions are open until the plan is chosen.

## 2026-12-26: no shared screens (owner)

"no shared screens its api and app internals only each app build its own screens to connect". The plugin ships the Worker API, database and a headless Android library; each game builds its own screens.
