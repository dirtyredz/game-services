# Decisions

- 2026-12-26: Shared services live in their own repo, not inside one game, because Star Sling, Math
  Hyperdrive and later games use them (dk-abdc877c).
- 2026-12-26: Lint and format mirror the sibling repos (oxlint, Prettier, knip).

The chosen scope in `plans/game-services.md` takes precedence over the draft.

## S3 and S4 account scope

Under-13 installations can recover personal saves within the closed family by default. They cannot submit typed profile names or gain World permission. Cross-game enrollment is explicit. Sharing with real households remains subject to owner and privacy review.

Registration and recovery are separate to prevent an unexpected Google selection from creating a new account. A public deletion request opens manual review without web sign-in. Only a fresh authenticated application request executes immediate deletion. Historical ownership cannot be inferred from a nickname.

## 2026-12-26: no shared screens (owner)

"no shared screens its api and app internals only each app build its own screens to connect". The plugin ships the Worker API, database and a headless Android library; each game builds its own screens.

## S5 World

Use the shared plan G7.3 reached-level formula, including level 334 from 9,990. Legacy timing 6 checks carried totals but never grants a competitive start. One Star Sling competition uses rules 1. Math Hyperdrive stays closed pending its own rules. Only explicit profile enrollment publishes a generated alias and approved picture with a verified score. Review the English word combinations before enabling a real audience.

## S1 Worker source and authority

Imported the Worker, tests, migrations and runner from Star Sling main at `c3f9ea4c00aa0eec622a9b331005e0a6b1080bb0` (dk-8b922a53). Star Sling retains deploy and database authority. Re-pin at cutover and measure family preservation before live changes. Reserve `0007` for Star Sling child names (dk-a81c9954). That migration was absent from the pinned main.

## Cloudflare enrollment (dk-e7965b2a)

Adapted the enrollment files from the same import, checked against Star Sling `46d68c9d034c499afd2a18e1c1475b012bf6dbaf` (dk-da56e5fe). Its Gotchas records the missing OAuth create grant ([cf issue 607](https://github.com/cloudflare/cf/issues/607)). Its login plan documents selection of existing Workers. Neither that flow nor local Wrangler 4.125.0 establishes a selector for future script names. Use the account-wide Workers Scripts Edit fallback until both exist, then narrow under dk-86386f99. Account-wide D1 Edit stays in place. The command never clears the clipboard (the owner copies something else), and its Enter prompt echoes nothing, so a token pasted there stays off the screen.
