# game-services lead handoff, 2026-12-26

You are the project lead for game-services. Report to Skippy (`report_to_skippy` / `ask_skippy`), not the owner. Times below are US Central.

## Current state (2026-12-26, evening; supersedes the sections below)

- Pushed to `main`: plugin through S5, token enrollment (owner stored the token), and S1 (roster port, Family-only entry, guarded runner). Branches and worktrees are cleaned up.
- Staging `game-services-staging` runs the S1 candidate with sharing on and synthetic data. The lead runs staging deploys with `run_with_secrets`.
- S1 plan: `docs/plans/game-services-s1.md`, sequence (a) picked by Skippy. Validator baseline and compare PASS, sign-off PASS.
- Waiting on Star Sling: child names ships live, then its lead gives the accepted SHA (re-pin only if Worker or SQL differ from `be6a814`) and freezes its writer.
- Then: A read-only commands, Skippy go, B cutover from the main checkout. Nothing live without that go. Board 0 admission was not measured.

## State through S5

- All server and headless Android work through S5 is on `work/dk-abdc877c/sintegrate`, tip `d059815` (worktree `C:\Users\dirty\projects\.worktrees\game-services\integrate`). Not on `main`, not pushed.
- Server: Star Sling Worker and migrations imported from `c3f9ea4`, `/v3` accounts/recovery/deletion, World (off by default), public deletion page. `docs/API.md`.
- Android library: family/age/name (ported from `465c554`, star-sling's child-name branch, not on its main: re-pin to what ships), account client, World client. `docs/ADOPTION.md`. No screens (owner ruling).
- Migration 0007 is reserved for child names; ours start at 0008.
- Math Hyperdrive (S6) not started: its own plan under `dk-1d117372`.

## Checks

- Local fast gate at `c7ee599`: 95/95, typecheck, lint, format, unused clean. `d059815` changes only a Docket rank.
- Android `fastCheck` on Folkvangr: 62 tests, 0 failed, debug AAR built, at `310451a` (`src/android` unchanged since). Route: git bundle, scp to `C:\ci\validator\game-services`, Gradle with the SDK under `C:\Tools\family-hq-ci`, delete the folder after. Never local Gradle.
- ANU setup works since anu-mcp 0.7.26, but a sync takes about 4 min: run one at a time and do not cancel. `anu.commands.json` must be in the main checkout for `fastCheck` to be listed (done, `d451cfb`).

## Review

- Skippy approved the lenses, then sign-off once Android compiled.
- Lenses (four, on `f2b5b3b`): one P1 (family and account clients could register two installations), fixed in `310451a` with `SharedInstallationTest`; P2s fixed except one cosmetic test-directory note. Reports: `.tmp/report-*.md`.
- Sign-off: started about 5:55 PM, report at `.tmp/signoff2-report.md`, prompt `.tmp/signoff2-prompt.md`. See "Sign-off result" below.
- After PASS: `node ~/.claude/hooks/structure/gate-cli.js clear <root>` (standalone), merge integrate into `main` (main has the handoff commit and `d451cfb`), push `main`. Remote: `github.com/dirtyredz/game-services`, **public**; `origin/main` is at `2df91a5`. Skippy approved pushes earlier ("Push main"; "no push without" the compile).

## Staging

- D1 `game-services-staging`, `database_id bb9717e2-ac5e-4953-ba15-1fa996a92941` (Skippy created it). Migrations 0001-0006, 0008, 0009 applied; migrations unchanged since.
- Worker deploy pending the new token: the Star Sling token cannot create `game-services-staging`. Then `npx wrangler deploy --env staging` from the integrated tree (`dk-6a01353d`). `BOARD_SHARING=off`, `WORLD=off`, no Google audiences there.
- `scripts/cloudflare/run.mjs` still refuses remote operations. Never touch Star Sling live or staging resources.

## Token enrollment

- Fixed in `87f5e35`: token read from the clipboard, account ID defaulted, `--prompt` fallback, errors say why. Gate 94/94 on that branch, dry run OK.
- Owner step sent to Skippy to repost (paste the command without Enter, copy or Roll the token, press Enter): `node C:\Users\dirty\projects\.worktrees\game-services\token-enroll\scripts\cloudflare\login.mjs --live`
- Owner's third try (6:00 PM): the clipboard held the account ID (32 characters ending `00cc`), so nothing was stored. Skippy was told to have the owner Roll the token and copy the new value. A guard that names "that is the account ID" would be a small follow-up (not started).
- **Keep the `token-enroll` worktree until the owner has run it.** Vault item: Agents / "Game Services Cloudflare". `onepassword-vault` tools are now loaded in the lead's conversation.
- `dk-86386f99`: narrow the token's Workers Scripts Edit to the two game-services Workers after the first deploy.

## Waiting on

- **S1: signal received (Skippy, 2026-12-26 evening).** Star Sling release 1 is live: F3 verified (migration 0006, family Worker `cde1be8d`), v0.1.13 published. S1 may be **planned** now: re-pin Worker, migrations (incl. 0007 and the roster routes if accepted) and config to what shipped, and measure the family preservation baseline before any cutover. **No live change to Star Sling production without first reporting the exact commands to Skippy**, as was done for F3.
- **Owner, unanswered (defaults in force):** family board membership is per game with explicit join; under-13 devices may hold a recoverable account within the closed family only, never World.
- Before real players: privacy/consent/SDK review, World word-catalogue review, deletion-request ownership check and backup retention.
- A full-repo structure review has never run (session-start hook asks; not requested).

## Branches (all local, all fully contained in `sintegrate`)

| Branch | Tip | Worktree | State |
|---|---|---|---|
| `work/dk-abdc877c/sintegrate` | `d059815` | `integrate` | in flight (lead): sign-off, then merge and push |
| `work/dk-3051f6d2/sskeleton` | `407f8bb` | `skeleton` | landed in sintegrate |
| `work/dk-abdc877c/sworker` | `3214937` | `worker-import` | landed in sintegrate |
| `work/dk-4f990791/sapi` | `fbcd79f` | `accounts-api` | landed in sintegrate |
| `work/dk-a9f89d80/sworld` | `eff2567` | `world-api` | landed in sintegrate |
| `work/dk-abdc877c/sandroid` | `996707d` | `android-family` | landed in sintegrate |
| `work/dk-abdc877c/sclient` | `73cc99e` | `android-accounts` | landed in sintegrate |
| `work/dk-abdc877c/sworldclient` | `3dbdb70` | `android-world` | landed in sintegrate |
| `work/dk-abdc877c/senroll` | `87f5e35` | `token-enroll` (keep, see above) | landed in sintegrate |

Once sintegrate is on `main`, remove the other worktrees and merged branches.

## Sign-off result

Round 1 (6:04 PM): FAIL on the token script only: P0 it can clear a newer clipboard entry after storing; P1 Backspace under TERM=dumb in `--prompt`. All lens dispositions agreed. Both sent to the developer working in `token-enroll`; then merge into `sintegrate`, retake, delta sign-off (round 2), clear, merge, push.

Also for S1: the imported Worker has no child-name roster routes (`POST /v2/board/name`, `roster` opt-in) that the Android library calls; the re-pin must bring 0007 and them.

## Round 2 sign-off (6:10 PM): FAIL, escalated to Skippy

Reviewed `073f8a8` (now the `sintegrate` tip; report `.tmp/signoff3-report.md`). The Backspace fix passed. Nothing is merged or pushed. A third round needs Skippy's call.

- P0 `scripts/cloudflare/token-input.mjs:55`: the Enter prompt echoes anything typed or pasted, so a pasted token lands in terminal scrollback. **Affects the owner's command today: copy, then press Enter only, never paste at the prompt.**
- P0 `scripts/cloudflare/login.mjs:151`: a clipboard value copied between the last read and the clear can still be erased.
- P0 `docs/plans/game-services.md` (Validation): the plan has no acceptance check for the new enrollment behaviour and there is no validator report.

Proposed fix (not started): read the Enter prompt through the existing non-echoing reader; stop clearing the clipboard at all and tell the owner to clear it, which removes the race; add an enrollment check to the plan (post-apply: the owner's successful run) or have the validator compare `d059815` with the fixed SHA. Then one delta sign-off.
