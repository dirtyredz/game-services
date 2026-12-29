# Architecture

Each game owns its screens. One Android `SharingSession` publishes `FamilyState` across
windows. The host supplies `FamilyStorage` and a Worker origin. The default adapter
uses device preferences and separate SQLite caches. Switching closes the old scope
and drains work before opening another database.

The client registers via `/v1/devices` on demand. Family operations use `/v2`. Refresh
verifies membership and terms, reconciles pending scores and pictures, and confirms
the union of earned scores and unplayed roster names. See [Android adoption](ADOPTION.md).
The Worker reads earned scores and unplayed names in one query. The deployed entry admits Star Sling only. Tests compose a separate Worker for Math Hyperdrive. Account routes, support and scheduled account expiry share one gate requiring `ACCOUNTS=star-sling` and a valid World setting. World admission follows session authentication. Switching World off leaves account recovery, deletion and expiry available.
The Worker registers devices at `/v1/devices`. It authenticates `/v2` requests against D1 and derives board membership from the device. The board handlers manage invitations, terms and membership. Scores, pictures and moderation use that board context. The scheduled handler expires invitations and rate limits.

Migration 0012 stores Family progress by board and canonical name, separate from account saves. A single D1 batch rechecks live membership, terms, tombstones and a score or roster entry. The upsert combines the maximum level and distinct Store IDs in SQL and returns the saved row. It consumes no roster slot. The combined standings query joins progress only for members with current terms requesting both totals and roster.

Member and operator removal clear progress with the tombstone. Account erasure clears only keys linked through `profile_entries` before deleting those links. Leaving or revoking access preserves the shared collection.

Migration 0008 adds game-bound installation consent, shared credentials and explicit per-game enrollments. The account's game records its origin. Session, profile and receipt queries use the enrollment. Existing device hashes remain Star Sling credentials. Math Hyperdrive hashes include a game prefix.

Android's AccountClient serializes session changes and requests. Each AccountSession
checks the installation, live consent and session ID. Keystore keys protect atomic
files in noBackupFilesDir. Star Sling passes its
`FamilyStorage` to the account client, so both use one `InstallationStorage` bearer.
One locked registrar reads, registers and persists it.
Pending payloads and receipts are scoped by game, account and local player.
Recovery fetches the complete roster. The game owns application of restored progress.

Each AccountSession exposes a WorldClient. The account lock serializes World calls
and checks current consent before requests and after replies. The encrypted account
file holds issued and completed attempts for this session across access refresh.
Only a matching receipt clears a successful submission. A submit 409 or 422
removes only the rejected turn. Refresh failures bypass this queue update
so it cannot restore an invalidated session. The client checks fresh
World status before issuing a start and never stores a standings page.

For v3, resolve eligibility before the session. Protected batches check the installation revision and active token again inside D1. A failed named CHECK rolls back the batch. Save receipts commit with the profile revision. Erasure follows only explicit profile-to-board links, then removes dependent records before their parents. The scheduled handler also expires proofs, credentials, public request references and save receipts older than 30 days (attach receipts stay). See [the game API](API.md).

Migration 0010 keeps reached level, owned IDs and three equipment choices on the profile. Preview and save use the same merge. The guarded revision covers all fields and the receipt. Private `world_blocks` rows link viewer and target World entries within one game. Erasure clears both directions before removing entries, including with World off. Withdrawal clears only the withdrawer’s own blocks and reports. The viewer’s private list returns only current ranked aliases. Blocking and unblocking resolve a ranked alias to a private profile in the write batch. Standings filter the indexed page after ranking. Enrollment checks saved revision and picture, retries catalogue collisions and reads back the stored alias. Alias draws are a hash sequence of the profile ID, starting after any moderated alias. `world/entries.ts` owns claiming, withdrawal and the under-13 removal. Withdrawal keeps the row with no `alias`, and holds the name in `reset_alias` so no other profile can claim it. The correction releases it. Suspension and reset markers stay. Consent signs the installation out but keeps its session row, which is the only link from a device to an account. A correction removes the World data of all that account’s profiles in the game. World routes and public picture edits share one admission check after authentication. Admitted edits share the private save transaction. Other saves leave World untouched.

Migration 0009 separates World entries from saves. An issued attempt records game, profile, session, device, rules, start and expiry. D1 checks the binding and elapsed time in the batch that commits the maximum and receipt. Scheduled cleanup removes expired attempts. The ranking index orders visible bests descending and aliases ascending. Own rank counts strictly better scores in that game plus one.

Operators preview `node scripts/cloudflare/run.mjs staging world reports`. Append `--live` to execute an authorized command. Omit `staging` for production. Each report shows game, target profile UUID, current alias, best and reason. Use the same environment and copy the reviewed values into `world reset GAME TARGET "Alias Here 000"` or `world remove GAME TARGET "Alias Here 000"`.

`world.mjs` sends one parameterized batch to the pinned D1. The batch requires a report for that game and target with the same current alias, then clears attempts and reports against the entry. A failed check or write rolls back the batch. Review reports again before retrying. Reset hides the best until re-enrollment generates a different alias. Removal clears the best and suspends the profile. No public route grants operator powers.

`wrangler.toml` keeps `BOARD_SHARING`, `ACCOUNTS` and `WORLD` off. Its `[env.staging]` block names the `game-services-staging` Worker and D1 on workers.dev. The guarded runner snapshots committed Worker and SQL blobs. Migration and deployment are separate operations. Production keeps the existing Star Sling D1 and starsling.dirtyredz.com origin. game-services is the only authorized deploy and migration path for them; Star Sling's write paths are frozen. Staging uses its own D1. Live staging and production commands both read `GAME_SERVICES_CF_TOKEN` = `op://Agents/Game Services Cloudflare/credential`; the account ID is unchanged, and only the runner's pinned targets separate the two. See [S1](plans/game-services-s1.md#chosen-scope).

The runner defaults both service switches to off. Account releases use `--sharing family --accounts star-sling --world off` (or `--world on` for World). The runner selects the public web client ID from `STAGING_GOOGLE_STAR_SLING` or `PRODUCTION_GOOGLE_STAR_SLING` and compares the serving version's `GOOGLE_STAR_SLING` with that value. It probes Family, support, v3 and World without credentials. Both account modes require authentication, so the served binding distinguishes World on from off. Older Family versions can lack `ACCOUNTS`. New releases must serve both switches explicitly.

The separate [owner enrollment command](../README.md#one-time-enrollment) accepts a dashboard-issued account token. It verifies the supplied account ID against the pinned staging D1 name and UUID, without querying Workers or listing databases. It creates one concealed credential in Agents and checks uniqueness. No account ID is persisted by enrollment.
