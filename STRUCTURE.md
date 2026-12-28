# game-services

Shared game services for Star Sling, Math Hyperdrive and later games.
See `docs/`. Work items: Docket (`dk`, see AGENTS.md).

## Layout

```text
src/
  worker/            Family entry (v2), roster.ts for nickname setup
    accounts/        account API (v3)
    world/           World standings
  android/game-services/
tests/
  worker/            Family tests
    accounts/        account and World tests
  cloudflare/
db/migrations/
scripts/cloudflare/
  deployment/        pinned targets, Wrangler launch, D1 data checks
  enrollment/        isolated 1Password SDK
scripts/owner/
docs/
```

- `src/worker/index.ts` is the Worker entry and gates Star Sling accounts and scheduled cleanup. Root `package.json` and `tsconfig.json` cover it
  and the Node tests in `tests/worker/`.
- In `src/worker/`, `accounts/` owns v3: `accounts.ts` routes it, `eligibility.ts` and `sessions.ts`
  enforce installation and account scope, `credentials.ts` and `google.ts` handle proofs, `saves.ts`
  and `progress.ts` own profiles, `erasure.ts` owns deletion and `support.ts` serves public request
  forms. Its tests are in `tests/worker/accounts/`. `world/` owns opt-in, aliases, ranked attempts and
  standings. The files beside them serve v2 Family (`access.ts` registers and verifies
  devices; `rateLimits.ts` owns rate-window counters and their expiry, also used by `accounts/`;
  `familyProgress.ts` validates and merges levels and Store ownership, `standings.ts` reads scores, roster and optional progress, and
  `scoreStore.ts` alone chooses the score table; `activeNames.ts` lists the active player keys, also for the operator CLI); `pictures.ts` also publishes account profiles to a
  roster. `starSlingRules.ts` is the one definition of score and level rules. See `docs/API.md`.
- `src/android/` is a standalone Gradle build. Its `game-services/` module holds the headless
  Kotlin library in `src/main/kotlin/` and JVM tests in `src/test/kotlin/`.
  Under `com.dirtyredz.gameservices`, `sharing/` owns installation, membership, the
  storage adapter and session. `players/` owns names and pictures. `scores/` owns
  SQLite upgrades, standings, visibility and sync. `accounts/` owns the v3 client,
  Keystore storage, player saves and device actions. `world/` owns automatic aliases, blocking,
  enrollment, ranked turns, standings and reporting. See `docs/ADOPTION.md`.
- `anu.commands.json` runs the Android fast gate, defined in `src/android/build.gradle.kts`; lint rules are in `.editorconfig`.
- `db/migrations/` holds the ordered D1 SQL chain. `wrangler.toml` binds a local database, with an `env.staging` block for staging.
- `scripts/cloudflare/` holds the guarded runner. `run.mjs` selects transport and credentials and `deploy.mjs` owns activation and rollback. In `deployment/`, `targets.mjs` pins resources and snapshots commits, `wrangler.mjs` launches Wrangler, and `data.mjs` owns export, migration and the ledger and inventory checks shared with offline `rehearse.mjs`. Owner enrollment uses `login.mjs`,
  read-only checks in `token.mjs` and the isolated 1Password SDK in `enrollment/`. `world.mjs` owns
  report review and the atomic moderation batch. `tests/cloudflare/`
  covers offline commands, synthetic remote responses and the empty D1 migration test.
- `scripts/owner/`: owner-run PowerShell steps; `owner-run.ps1` is copied verbatim (1.0.0) from
  `~/.claude/templates/scripts`.
- `docs/mockups/`: reference screen sheets for game teams; not built here.
- `docs/`: living docs, plans and Docket items.
