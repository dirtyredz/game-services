# game-services lead handoff, 2026-12-26 (evening)

You are the project lead for game-services. Report to Skippy (`report_to_skippy` / `ask_skippy`), not the owner.

## Where things stand

- **HOLD. Nothing runs against production, not even step A, until Skippy confirms Star Sling's migration 0007 is VERIFIED live and says go.**
- The Star Sling lead rotates after 0007. Skippy gets the freeze confirmation and write-disable commit from its successor and sends them before B. Do not contact the Star Sling lead; Skippy coordinates the freeze.
- At B9, report to Skippy for the family phone and wall check; Skippy puts it to the owner. Do not wait in a turn for it.
- `main` holds the plugin through S5, token enrollment (the owner stored the token) and S1 (roster port, Family-only entry, guarded runner), pushed. Validator baseline and compare PASS, sign-off PASS, 104 tests. No CI workflows.
- Plan: `docs/plans/game-services-s1.md` (Chosen scope). Skippy picked sequence (a): child names ships in Star Sling first, then S1 moves the Worker.
- Accepted Star Sling SHA `0f0a84d3c3cd4415adfd69daf55beaba3ebb19da` (main and tag v0.1.14). Its Worker, SQL and Worker tests are identical to the ported `93f2b6c`: **no re-pin**.

## S1 (a) package, as sent to Skippy (Skippy: "looks right")

All lines are `node scripts/cloudflare/run.mjs <args>`, each first without `--live` (expect `Dry run`), then with it, via `run_with_secrets` with only `STAR_SLING_CF_TOKEN` = `op://Agents/Star Sling Cloudflare/credential`. Grammar checked by offline dry runs.

### A. Read-only, after Skippy confirms 0007 and says go

cwd `C:\Users\dirty\projects\star-sling` (clean, at `0f0a84d`); output goes under `C:\private\game-services\s1\` (private, never Git).

1. `versions --live` (one version at 100%: `OLD_VERSION`, the post-child-names one, not `cde1be8d`)
2. `inventory --live`
3. `moderate names 0 --live`
4. `moderate members 0 --live`
5. `bookmark --live`
6. `export --output C:\private\game-services\s1\baseline.sql --live`

### Writer freeze, after A (Skippy coordinates)

- Star Sling lead confirms: nothing in flight; no `--live` use of its runner (migrate, deploy, maintenance, rollback, recover, reapply, moderate), no hand-run Wrangler or other use of its token, no schedule or FCC writer; and a commit disables its write entry points (reads may stay).
- Checked by: reading that commit; B1 shows `OLD_VERSION` with no newer deployment; B2 matches A2 apart from real play. The vault item stays readable, so this is detection, not a technical lock.
- **Maximum 60 minutes** (expected about 20). Not past B6 by minute 30: abort, nothing has changed, lift the freeze. After B6, deploy authority stays with game-services; unverified at 60 minutes means rollback (data intact) or maintenance (data in doubt) and escalate.
- Family devices stay idle during the window.

### B. Cutover, only on Skippy's go

cwd `C:\Users\dirty\projects\game-services`, `main` == `origin/main`.

1. `versions --live` (must be `OLD_VERSION`, D1 `042df20f-2b0c-4933-87b4-bfa70fa54495`, `BOARD_SHARING=family`; this run records the rollback pin in this checkout's `.tmp/`, so it goes first, from this checkout)
2. `inventory --live` (ledger through 0006 plus 0007 only)
3. `bookmark --live`
4. `export --output C:\private\game-services\s1\cutover-before.sql --live`
5. Local, no token: `node scripts/cloudflare/rehearse.mjs C:\private\game-services\s1\cutover-before.sql`
6. `migrate --live` (exactly 0008 and 0009)
7. `inventory --live` (protected rows equal B2; new tables empty)
8. `deploy --sharing family --live` (`WORLD` off; probes: scores 401, `/v3` and support pages 404)
9. `versions --live`, `inventory --live`; family phone and wall still show names, bests and pictures (report to Skippy)
10. `export --output C:\private\game-services\s1\cutover-after.sql --live`, then `node scripts/cloudflare/rehearse.mjs C:\private\game-services\s1\cutover-before.sql C:\private\game-services\s1\cutover-after.sql`

### Rollback and stop conditions

- Data intact: `versions --live`, `rollback OLD_VERSION --live`, `inventory --live`.
- Data doubtful: `maintenance --live`, `bookmark --live`, `export --output C:\private\game-services\s1\incident.sql --live`, then escalate.
- D1 is never rewound in an ordinary rollback. Any stop condition stops the window. Full list: section C of the plan.
- A verification failure after an upload does not mean nothing was deployed: read `versions` first.

## Gaps

- Board 0 admission was not measured on staging.
- B9's phone and wall check needs a person or a validator on the installed app.
- Post-apply: before/after inventory and export comparison (validator inspects), and verifying game-services is the only authorized deploy and migration path.

## Staging

- D1 `game-services-staging`, `bb9717e2-ac5e-4953-ba15-1fa996a92941`, all ten migrations applied (0007 last).
- Worker `game-services-staging` (`https://game-services-staging.dirtyredz60.workers.dev`), S1 code (`3cf2348`), version `935d01bd-fb2f-4b51-a495-bece6e2fbe47`, `BOARD_SHARING=on`, `WORLD=off`, synthetic data only.
- The lead runs staging deploys itself: `run_with_secrets`, `GAME_SERVICES_CF_TOKEN` = `op://Agents/Game Services Cloudflare/credential` for `run.mjs staging ...`.
- `onepassword-vault` is not in a new lead conversation by default: ask Skippy to add it.

## Follow-ups

- `dk-86386f99`: narrow the Game Services token's Workers Scripts Edit to its Workers.
- Waiting on the owner (defaults in force): family board membership is per game with explicit join; under-13 devices may hold a recoverable account within the closed family only, never World.
- Before real players: privacy, consent and SDK review, World word-catalogue review, deletion-request ownership check, backup retention.
- S6, Math Hyperdrive: its own plan under `dk-1d117372`, not started.
- `dk-abdc877c` (the umbrella feature) stays open.
- A full-repo structure review has never run (not requested).

## Branches and leftovers

- **Open branches: none.** Only `main`, locally and on `origin`; no worktrees besides the main checkout.
- `C:\Users\dirty\projects\.worktrees\game-services\evidence-s1-base-3214937` and `evidence-s1-compare-3cf2348` are validator evidence folders (not worktrees). The plan cites them; keep them until the cutover is verified.
- No background jobs running.
