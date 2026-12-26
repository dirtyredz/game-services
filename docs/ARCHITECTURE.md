# Architecture

Each game owns its screens. The Android library exposes only
`com.dirtyredz.gameservices.GameServicesConfig`, which holds the game's ID. It performs no I/O.

The Worker registers devices at `/v1/devices`. It authenticates `/v2` requests against D1 and derives board membership from the device. The board handlers manage invitations, terms and membership. Scores, pictures and moderation use that board context. The scheduled handler expires invitations and rate limits.

`wrangler.toml` keeps `BOARD_SHARING` off. The Cloudflare runner builds previews from committed Worker and SQL blobs. Its CLI has no remote transport or enrollment authority.
