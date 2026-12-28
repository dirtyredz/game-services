# game-services lead handoff, 2026-12-28

Report to Skippy (`report_to_skippy` / `ask_skippy`), not the owner. This updates the [2026-12-27 night handoff](game-services-handoff-2026-12-27-night.md); its owner-blocked items still stand.

## Done

- Staging: migration 0011 rehearsed and applied; Worker deployed from `25e8783`, version `42c39e4d-43f4-4919-bc09-5cd319f49ce6`, sharing family, accounts off, World off. Production untouched.
- `dk-8403ce11` (`verify`): a player keeps the same World name after withdrawing; an age correction to under 13 removes public World data. Reviewed at `28ca6ba`, independent validator PASS, pushed in `ea2e6d7`. **Not on staging**: the deployed Worker predates it. Redeploy before any World-on test.

## Waiting

- Meaning of "parents change names": Skippy put it to the owner (`starsling-parent-rename-meaning-1228`). Build nothing until answered. No rename exists for any automatic name today.
- Accounts-on staging: Google sign-in clients (owner). Cloudflare token narrowing (owner).

## Follow-ups

`dk-92f9ccf7` (withdraw sheds reports and blocks), `dk-9ffe50a4` (limits of under-13 removal), `dk-4eeb249b` (flaky case in the race test).

## Branches

`work/dk-8403ce11/s1` is landed. Its worktree holds only an untracked `.structure-review-signoff`. Other branches are as listed on 2026-12-27.

## Harness note

A sign-off PASS recorded on a worktree does not carry over to `main` after the merge; Skippy is filing it.
