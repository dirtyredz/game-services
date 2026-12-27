# game-services

Shared game services plugin (accounts and recovery, 13+ age gate, kids names, family boards, world leaderboard) for Star Sling, Math Hyperdrive and later games: database, Worker API and the in-app Android client.

The Worker runs locally with D1. The headless Android library is a scaffold. See `CLAUDE.md` for offline setup and checks, and `STRUCTURE.md` for the source map.

[S1 chosen scope](docs/plans/game-services-s1.md#chosen-scope) covers guarded previews and vault-only operations. Production authority remains with Star Sling until exclusive handoff.
