# game-services

Shared game services for Star Sling, Math Hyperdrive and later games.
See `docs/`. Work items: Docket (`dk`, see AGENTS.md).

## Layout

- `src/worker/index.ts` is the Worker entry. Root `package.json` and `tsconfig.json` cover it
  and the Node tests in `tests/worker/`.
- `src/android/` is a standalone Gradle build. Its `game-services/` module holds the headless
  Kotlin library in `src/main/kotlin/` and JVM tests in `src/test/kotlin/`.
  Under `com.dirtyredz.gameservices`, `sharing/` owns installation, membership, the
  storage adapter and session. `players/` owns names and pictures. `scores/` owns
  SQLite upgrades, standings, visibility and sync. See `docs/ADOPTION.md`.
- `anu.commands.json` defines the Android fast gate.
- `db/migrations/` arrives with the Worker move in S1.
- `scripts/owner/`: owner-run PowerShell steps; `owner-run.ps1` is copied verbatim (1.0.0) from
  `~/.claude/templates/scripts`.
- `docs/mockups/`: reference screen sheets for game teams; not built here.
- `docs/`: living docs, plans and Docket items.
