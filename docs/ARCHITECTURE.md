# Architecture

Each game owns its screens. One Android `SharingSession` publishes `FamilyState` across
windows. The host supplies `FamilyStorage` and a Worker origin. The default adapter
uses device preferences and separate SQLite caches. Switching closes the old scope
and drains work before opening another database.

The client registers via `/v1/devices` on demand. Family operations use `/v2`. Refresh
verifies membership and terms, reconciles pending scores and pictures, and confirms
the union of earned scores and unplayed roster names. See [Android adoption](ADOPTION.md).
Worker import and live cutover are separate S1 work.
The Worker registers devices at `/v1/devices`. It authenticates `/v2` requests against D1 and derives board membership from the device. The board handlers manage invitations, terms and membership. Scores, pictures and moderation use that board context. The scheduled handler expires invitations and rate limits.

Migration 0008 adds game-bound installation consent, shared credentials and explicit per-game enrollments. The account's game records its origin. Session, profile and receipt queries use the enrollment. Existing device hashes remain Star Sling credentials. Math Hyperdrive hashes include a game prefix.

Android's AccountClient serializes session changes and requests. Each AccountSession
checks the installation, live consent and session ID. Keystore keys protect atomic
files in noBackupFilesDir. Star Sling shares its installation bearer with Family.
Pending payloads and receipts are scoped by game, account and local player.
Recovery fetches the complete roster. The game owns application of restored progress.

For v3, resolve eligibility before the session. Protected batches check the installation revision and active token again inside D1. A failed named CHECK rolls back the batch. Save receipts commit with the profile revision. Erasure follows only explicit profile-to-board links, then removes dependent records before their parents. The scheduled handler also expires proofs, credentials and public request references. See [the game API](API.md).

`wrangler.toml` keeps `BOARD_SHARING` off. The Cloudflare runner builds previews from committed Worker and SQL blobs. Its CLI has no remote transport or enrollment authority.
