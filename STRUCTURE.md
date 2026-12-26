# game-services

Shared game services for Star Sling, Math Hyperdrive and later games.
See `docs/`. Work items: Docket (`dk`, see AGENTS.md).

## Layout

- `src/worker/index.ts` is the Worker entry. Root `package.json` and `tsconfig.json` cover it
  and the Node tests in `tests/worker/`.
- In `src/worker/`, `accounts.ts` routes v3. `eligibility.ts` and `sessions.ts` enforce
  installation and account scope. `credentials.ts` and `google.ts` handle proofs.
  `saves.ts` and `progress.ts` own profiles and game rules. `erasure.ts` owns deletion
  and `support.ts` serves public request forms. `world/` owns opt-in, aliases, ranked attempts and standings. See `docs/API.md`.
- `src/android/` is a standalone Gradle build. Its `game-services/` module holds the headless
  Kotlin library in `src/main/kotlin/` and JVM tests in `src/test/kotlin/`.
  Under `com.dirtyredz.gameservices`, `sharing/` owns installation, membership, the
  storage adapter and session. `players/` owns names and pictures. `scores/` owns
  SQLite upgrades, standings, visibility and sync. `accounts/` owns the v3 client,
  Keystore storage, player saves and device actions. See `docs/ADOPTION.md`.
- `anu.commands.json` defines the Android fast gate.
- `db/migrations/` holds the ordered D1 SQL chain. `wrangler.toml` binds a local database, with an `env.staging` block for staging.
- `scripts/cloudflare/` holds the guarded runner. Owner enrollment uses `login.mjs`, read-only
  checks in `token.mjs` and the isolated 1Password SDK in `enrollment/`. `tests/cloudflare/`
  covers offline commands, synthetic remote responses and the empty D1 migration test.
- `scripts/owner/`: owner-run PowerShell steps; `owner-run.ps1` is copied verbatim (1.0.0) from
  `~/.claude/templates/scripts`.
- `docs/mockups/`: reference screen sheets for game teams; not built here.
- `docs/`: living docs, plans and Docket items.
