# game-services lead handoff, 2026-12-27 evening

You are the project lead for game-services. Report to Skippy (`report_to_skippy` / `ask_skippy`), not the owner. Reviews, pushes and deploys need Skippy's OK.

## S8, public start level (`dk-d5f4e66c`): planned, not built

Plan: [game-services-public-start-level.md](game-services-public-start-level.md) (Astra draft, trimmed, Chosen scope written). Summary sent to Skippy. Do not build before Skippy has seen it. No UI here; Star Sling needs the reviewed full SHA before World goes on.

## Built, pushed, waiting on staging (all in `verify`)

- G1 `dk-98de62d3` and G2 `dk-2873d237`: reviewed at `db1ae6a`.
- G3 `dk-1167b4bf` and G4 `dk-7ef1728c`: reviewed at `86e2bac`.
- G5 `dk-4c0f334c`: reviewed at `24b460e`; its body holds the Star Sling 0.1.22 compatibility note.
- Two-phone staging baseline and comparison must PASS before any production deploy (plan Amendment).
- Release 2 staging checks from review: stale-review rejection through the REST runner; a rejected turn stays gone after restart; the public picture follows World admission.

Staging D1 has migration 0010. The staging Worker has **not** been redeployed. Production is untouched with accounts off (`/recovery-help` was 404 on 2026-12-27).

## Waiting on the owner

1. **Google sign-in clients** (answered: an agent does the clicks in the owner's signed-in Chrome with desk-control). Test users: the owner and one other test user (addresses kept out of this public repo). Needs 5 idle minutes before desk-control works, about 20 in total. Skippy sends the go.
   - Branding (app name Star Sling, support email = signed-in account), audience External in Testing, the two test users.
   - Web clients "Star Sling staging web" and "Star Sling production web" (different).
   - Android `com.dirtyredz.starsling.staging`, SHA-1 `68:57:7E:52:8F:A2:B2:FE:B8:55:11:5D:6E:9A:86:E0:5F:68:32:56`.
   - Android `com.dirtyredz.starsling`, SHA-1 `0E:C6:A7:D7:35:05:5B:CD:84:57:13:45:46:AF:2A:3D:2A:D8:37:70`.
   - Never copy client secrets. Send the two web IDs to Skippy for the Star Sling lead.
2. **Then the staging deploy with accounts on** (approved by Skippy): `STAGING_GOOGLE_STAR_SLING` = the staging web ID, via `run.mjs`, preview first. World off.
3. **Cloudflare token narrow** (same away window; `dk-86386f99`): on "Game Services Cloudflare", replace account-wide Workers Scripts Edit with Workers Editor on `star-sling` and `game-services-staging`; keep D1 Edit and no expiry; save, do not roll. Then read checks on live and staging plus a same-code staging redeploy. Only after PASS does the owner or agent delete the old "Star Sling" token (account token id `76f0725cc4c1426bc48a3d2c267a5ecc`, active at 8:55 AM CT), confirm it is refused, and close `dk-86386f99` and `dk-3efd7654`. Skippy warns the Star Sling lead first.
4. **"Give me another random name" button**: Skippy is asking. Not built until answered.

## Other open items

- `dk-1f24164c`, `dk-87ac75f8` (P3 cleanups, after S8). `dk-c01f38f1` only if the roster grows. `dk-63853c41` (full review) stays parked unless the owner asks.
- `dk-abdc877c` umbrella stays open.

## Branches

All `work/*` branches are **landed** in main (none has unmerged commits): `dk-105257f5` (`c03e04f`), `dk-3efd7654` (`fb55b59`, worktree `cf-token`), `dk-98de62d3` (`89e1d6a`), `dk-2873d237` (`db1ae6a`), `dk-1167b4bf` (`19b7497`), `dk-4c0f334c` (`24b460e`), `dk-5306c09a` (`c397aaf`), `dk-8fae1840` (`477984e`). Nothing in flight. Worktrees are left for the daily sweep; `dk-2873d237` stays only because of an untracked `.structure-review-signoff` file.
