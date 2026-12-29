# game-services lead handoff, 2026-12-28 night

Report to Skippy (`report_to_skippy` / `ask_skippy`), not the owner. This updates the
[earlier handoff](game-services-handoff-2026-12-28.md).

## Done

- Family progress sync (`dk-1e539238`, `verify`): production Worker
  `e0218416-04ac-49a3-be4a-11c644b8b46d`, accounts and World off, D1 through 0012. Record and
  rollback: [production plan](game-services-family-progress-production.md). Staging
  `a1b954c2-12f2-4f85-8932-d1a6d16d119b`.
- `dk-92f9ccf7` (`verify`): World withdrawal keeps other players' reports and blocks. Merged and
  pushed at `5e70a1b`, **not deployed** to staging or production; the next deploy ships it.
- `dk-4eeb249b` (`done`): the enrollment race test pins its alias draws.

## Waiting

- Star Sling: the released app loads Family scores, and two phones converge, before sharing is
  announced; then close `dk-1e539238`.
- World on: the World screens (star-sling `dk-991b0719`), Google sign-in clients and the World
  two-phone validator. `dk-8403ce11` and the other World `verify` items wait on these.
- Cloudflare token narrowing and old-token removal (`dk-86386f99`, `dk-3efd7654`): owner step.

## Backlog

`dk-9ffe50a4` needs a migration and a design choice. `dk-63853c41` (full review) stays parked.
`dk-c01f38f1` only if the roster grows.

## Branches

`work/dk-1e539238/s1` and `work/dk-92f9ccf7/s1` are landed. Others are as listed earlier. Nothing
is in flight.

## Traps

- A sign-off on a worktree does not carry to `main`. Launch it with `cli.js review-launch`, not
  `dispatch.js`, which writes no receipt. After a local merge, let the turn end before launching the
  sign-off on `main`, or the merged files queue behind its claim.
