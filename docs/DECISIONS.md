# Decisions

- 2026-12-26: Shared services live in their own repo, not inside one game, because Star Sling, Math
  Hyperdrive and later games use them (dk-abdc877c).
- 2026-12-26: Lint and format mirror the sibling repos (oxlint, Prettier, knip).
- 2026-12-27: Android `fastCheck` runs ktlint and treats Kotlin warnings as errors (dk-105257f5). See `CLAUDE.md`.

The chosen scope in `plans/game-services.md` takes precedence over the draft.

## S3 and S4 account scope

Under-13 installations can recover personal saves within the closed family by default. They cannot submit typed profile names or gain World permission. Cross-game enrollment is explicit. Sharing with real households remains subject to owner and privacy review.

Registration and recovery are separate to prevent an unexpected Google selection from creating a new account. A public deletion request opens manual review without web sign-in. Only a fresh authenticated application request executes immediate deletion. Historical ownership cannot be inferred from a nickname.

## 2026-12-26: no shared screens (owner)

"no shared screens its api and app internals only each app build its own screens to connect". The plugin ships the Worker API, database and a headless Android library; each game builds its own screens.

## S5 World

Use the shared plan G7.3 reached-level formula, including level 334 from 9,990. Legacy timing 6 checks carried totals but never grants a competitive start. One Star Sling competition uses rules 1. Math Hyperdrive stays closed pending its own rules. Only explicit profile enrollment publishes a generated alias and approved picture with a verified score. Review the English word combinations before enabling a real audience.

## S8 public starts (dk-d5f4e66c)

An acknowledged personal best or reached level may authorize carried points in a new public game. This trusts client-reported progress and makes fabricated progression easier. Publishing still requires enrollment, a pre-issued attempt and server checks on the score and timing. Historical personal scores stay private. Migration 0011 records the saved level at acceptance so later saves cannot change a retried receipt.

## S1 Worker source and authority

The staging baseline is game-services `32149376c384b2e6788732e8e6865f3430f1f0d7` (Star Sling v0.1.13). S1 ports the Family delta from Star Sling `93f2b6c437b1c7612dd768085263528351e0bac2`, including unchanged 0007 blob `a4d03fce3323bb47d988d3df6242ae0e88f7d218`. Recheck both pins at handoff.

Sequence (a) lets Star Sling release names first. Production requires a contiguous ledger through 0007. Staging already has 0008 and 0009, so it fills missing filenames in sorted order. The additive account and World tables stay dormant. This lets rollback reactivate the recorded Family version without rewinding progress. See [S1 chosen scope](plans/game-services-s1.md#chosen-scope).

## Cloudflare enrollment (dk-e7965b2a)

Adapted the enrollment files from the same import, checked against Star Sling `46d68c9d034c499afd2a18e1c1475b012bf6dbaf` (dk-da56e5fe). Its Gotchas records the missing OAuth create grant ([cf issue 607](https://github.com/cloudflare/cf/issues/607)). Its login plan documents selection of existing Workers. Neither that flow nor local Wrangler 4.125.0 establishes a selector for future script names. Use the account-wide Workers Scripts Edit fallback until both exist, then narrow under dk-86386f99. Account-wide D1 Edit stays in place. The command never clears the clipboard (the owner copies something else), and its Enter prompt echoes nothing, so a token pasted there stays off the screen.

## World alias stability and under-13 removal (dk-8403ce11)

The alias is derived from the profile ID. Derivation alone cannot guarantee the same name after withdrawal, because another profile can draw it meanwhile, so a withdrawn row keeps its name reserved and hidden. It shares the `reset_alias` column (`moderated|held`) to avoid a migration and the deploy gate change one would need. The under-13 correction and erasure release the name. Age belongs to the installation, not a profile, so a correction to under 13 removes World data for every profile of the account that installation last signed in to. It does nothing when the installation was already under 13, or has no session row (explicit sign-out or revocation).

## No parent rename and no name reroll (owner, 2026-12-28)

Build nothing for "parents change names" (Mailbox `starsling-parent-rename-meaning-1228`): no parent rename and no "another random name" button. Public World names stay automatic and under-13s have none. Kids' names are visible only on family boards. There, a name changes only by removing and adding it again, which loses the score history.

## Family progress sync (dk-1e539238)

Family members share reached levels and Store ownership by board and player name, while equipment selection stays on each phone. See [Family progress sync](plans/game-services-family-progress.md).

## Withdrawal keeps reports and blocks against the player (dk-92f9ccf7)

Withdrawal removes what the player owns: their blocks, the reports they filed, attempts and the public score. Reports against them and other players' blocks on them stay, so withdrawing and rejoining cannot shed either. The under-13 correction and erasure still delete both directions. A report on a withdrawn entry lists with no alias or score and cannot be acted on until the player rejoins under the same alias.
