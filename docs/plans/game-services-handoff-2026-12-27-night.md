# game-services lead handoff, 2026-12-27 night

Report to Skippy (`report_to_skippy` / `ask_skippy`), not the owner. Reviews, pushes and deploys need Skippy's OK. Read the [evening handoff](game-services-handoff-2026-12-27-evening.md) for the owner-blocked details; this file supersedes its S8, cleanup and branch sections.

## Done tonight (all pushed)

- S8 public start level, `dk-d5f4e66c`: reviewed at `6e9931e306504e29823a24f16a5c06fc149e8b46`; ANU `fastCheck` passed on the same Android code.
- P3 cleanups `dk-1f24164c` and `dk-87ac75f8`: reviewed at `a872862`, done.
- History rewrite (Skippy approved): `6baab49` became `35db36f` to redact one line of the evening handoff. GitHub may still serve the old commit by full SHA until it garbage-collects; purging it sooner needs an owner GitHub Support request.
- Unfixed P2 from the cleanup sign-off: the fallback comments in `scripts/cloudflare/moderate.mjs` and `tests/worker/activeNames.test.ts` name the wrong schema boundary (the CLI checks for board tables, which migration 0006 creates). Fix with the next change there.

## Held: staging

Ask Skippy before either. Staging D1 has migration 0010; the staging Worker has not been redeployed; production is untouched with accounts off.

1. Staging migration 0011 and Worker deploy. Rehearse first with `rehearse.mjs staging before.sql [after.sql]` (`docs/GOTCHAS.md`). 0011 is required only for a World-on deploy.
2. The staging deploy with accounts on waits for the Google sign-in clients (owner's away window; see the evening handoff).
3. S8 validator: two phones on staging, jointly with Star Sling, baseline pending (plan `## Validation`). It must PASS before any production deploy, as must the two-phone baseline and comparison in the main plan.

## In verify

`dk-98de62d3`, `dk-2873d237`, `dk-1167b4bf`, `dk-7ef1728c`, `dk-4c0f334c`, `dk-d5f4e66c`. Each has an open note saying what is pending.

## Star Sling

Before any release that turns World on, vendor game-services at `6e9931e306504e29823a24f16a5c06fc149e8b46` or later. The shipped 0.1.22 is unaffected.

## Still open

`dk-abdc877c` (umbrella), `dk-86386f99` and `dk-3efd7654` (Cloudflare token narrow, owner-blocked), the "another random name" button (owner answer pending), `dk-c01f38f1` (only if the roster grows), `dk-63853c41` (full review, parked unless the owner asks).

## Branches

Every `work/*` branch has no commits outside `main`, so all are landed: `dk-105257f5`, `dk-1167b4bf`, `dk-1f24164c`, `dk-2873d237`, `dk-3efd7654` (worktree `cf-token`), `dk-4c0f334c`, `dk-5306c09a`, `dk-8fae1840`, `dk-98de62d3`, `dk-d5f4e66c`. Nothing is in flight. The daily sweep takes the worktrees; `dk-2873d237` stays only because of an untracked `.structure-review-signoff` file.
