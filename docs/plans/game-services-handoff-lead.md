# game-services lead handoff, 2026-12-26 (after the S1 cutover)

You are the project lead for game-services. Report to Skippy (`report_to_skippy` / `ask_skippy`), not the owner.

## Where things stand

- **S1 is done.** game-services is the only authorized deploy and migration path for the `star-sling` Worker and D1. Record: [S1 outcome](game-services-s1.md#outcome).
- Serving `9d45afd1-452b-4982-b531-b6ce9eaef3d7` from `7cd7ad40ac9e7436a7ab00a7bbe83679d1a5efe1`, D1 ledger through 0009.
- **Open: the wall board is not checked** (the owner couldn't). Server evidence is unconfirmed: only member 1 was seen after cutover, and `last_seen` is written before authorization checks (`src/worker/access.ts`), so it proves no successful read. Skippy asks the owner later.
- `dk-abdc877c` (the umbrella feature) stays open. No CI workflows.

## Production operations

- `node scripts/cloudflare/run.mjs <args>`, first without `--live` (expect `Dry run`), then with it, via `mcp__onepassword-vault__run_with_secrets` with only `STAR_SLING_CF_TOKEN` = `op://Agents/Star Sling Cloudflare/credential`, from a clean `main` == `origin/main`.
- Deploys need the pin files in the main checkout's `.tmp/` ([Gotchas](../GOTCHAS.md)). Never delete them.
- Rollback and stop conditions: section C of the [S1 plan](game-services-s1.md). D1 is never rewound in an ordinary rollback.
- Still not blocked (accepted): hand-run Wrangler, the FCC broker (can apply 0006 and remove devices), the existing Star Sling Cloudflare token, older Star Sling checkouts and worktrees.
- Private exports (family data, never commit): `C:\private\game-services\s1\{baseline,cutover-before,cutover-after}.sql`.

## Staging

- D1 `game-services-staging`, `bb9717e2-ac5e-4953-ba15-1fa996a92941`, all ten migrations applied (0007 last).
- Worker `game-services-staging` (`https://game-services-staging.dirtyredz60.workers.dev`), version `5d1f4a91-6b53-437c-a7d6-a69526496556` from `a30a349` (same Worker code as production), `BOARD_SHARING=family`, `WORLD=off`, synthetic data only.
- Synthetic Family board 4 is seeded for Star Sling's validator (family mode refuses board creation). `node .tmp/staging-validator/board.mjs code` mints a join code (one device, 15 minutes, max 3 a minute); the helper and its staging-only member token are gitignored, on Valhalla.
- The lead runs staging deploys itself: `run_with_secrets`, `GAME_SERVICES_CF_TOKEN` = `op://Agents/Game Services Cloudflare/credential` for `run.mjs staging ...`.
- `onepassword-vault` is not in a new lead conversation by default: ask Skippy to add it.

## Gaps and follow-ups

- Board 0 admission was not measured on staging.
- `dk-86386f99`: narrow the Game Services token's Workers Scripts Edit to its Workers.
- Waiting on the owner (defaults in force): family board membership is per game with explicit join; under-13 devices may hold a recoverable account within the closed family only, never World.
- Before real players: privacy, consent and SDK review, World word-catalogue review, deletion-request ownership check, backup retention.
- S6, Math Hyperdrive: its own plan under `dk-1d117372`, not started.
- A full-repo structure review has never run (not requested).

## Branches and leftovers

- **Open branches: none.** Only `main`; no worktrees besides the main checkout.
- Validator evidence folders (not worktrees) under `C:\Users\dirty\projects\.worktrees\game-services\`: `evidence-s1-live-7cd7ad4` (post-apply PASS), `evidence-s1-base-3214937` and `evidence-s1-compare-3cf2348` (no longer awaiting cutover; keep or remove at will).
