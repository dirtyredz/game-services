# Features

The local Worker supports device registration, family boards, scores, pictures, unplayed roster names, shared reached levels and Store ownership, and moderation. Star Sling accounts and World default to off. Its [account API](API.md) adds age and consent checks, Google or recovery-key authentication, multi-player saves with per-player reached levels, unlocks and equipment, device revocation, scoped deletion and public support requests. Each game builds its own screens. When enabled, signed-in Star Sling players aged 13+ can opt into World with a generated alias, play ranked turns, see the top 100 and their own rank, report players, manage a private block list and withdraw. World starts off.
The headless Android library includes Device play, age correction, family boards,
adult nickname setup, child picks, invitations, moderation and offline score and
picture queues. See [Android adoption](ADOPTION.md). Consumer adoption and live
preservation checks remain pending. The account client accepts host Google proofs
or recovery keys, restores players and supports pending saves, devices and deletion.
The Android World client supports per-player enrollment, automatic aliases and saved pictures,
ranked play with durable retries, standings, blocking and unblocking, reports and withdrawal.
