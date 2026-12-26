# game-services

Shared game services for Star Sling, Math Hyperdrive and later games. No product code yet.
See `docs/`. Work items: Docket (`dk`, see AGENTS.md).

## Layout

Provisional: the product directories are the expected shape until a plan in `docs/plans/` is chosen.
Only `docs/` and `scripts/owner/` exist today.

- `src/worker/` (provisional): TypeScript Cloudflare Worker API.
- `db/migrations/` (provisional): ordered D1 SQL.
- `src/android/` (provisional): Kotlin Android client library and its Gradle build.
- `tests/worker/` (provisional): API tests.
- `scripts/owner/`: owner-run PowerShell steps; `owner-run.ps1` is copied verbatim (1.0.0) from
  `~/.claude/templates/scripts`.
- `docs/`: living docs, plans and Docket items.
- [docs/mockups/](docs/mockups/README.md) contains static owner review sheets and phone and desktop captures.
