# game-services public start level (S8, dk-d5f4e66c): planned, not built

## Chosen scope

Written by the game-services lead, 2026-12-27, after the plan trimmer. It overrides the draft below. Build only after Skippy has seen the summary. Code review and deploys need Skippy's OK. No owner ask is cut.

| Item | Decision | Why |
|---|---|---|
| Migration `0011` (one nullable receipt column), World-on deploy prerequisite, preservation rehearsal for the additive upgrade | keep | A retried submission must return the original receipt, and no stored value holds the saved level at acceptance. Alternative if rejected: keep receipts public-best-derived and widen only status and issuance. |
| Combined start limit for status and transactional issuance | keep | The owner's ask. |
| Moving `unlocked()` into `starSlingRules.ts` | cut; extend it in place | No responsibility move is needed. |
| Re-deriving score thresholds in D1 | cut; compare stored `progress` and `reached_level` with the requested level, keeping the public-best check and ownership guard | Those columns already hold the levels. |
| Android decoder: equality becomes a lower bound, upper bound 334 kept | keep | Without it the app rejects the wider limits. |
| Star Sling file-level prescriptions | defer to the Star Sling plan; keep the behaviour and the reviewed SHA | Owned by that repository. |
| `docs/FEATURES.md` and `docs/ARCHITECTURE.md` additions | defer unless the change makes them wrong | Existing text stays accurate. |
| Tests, verification and the two-phone staging validation | keep | |

## Owner asks (verbatim)

Source for all rows: Mailbox `star-sling-world-play-v3-1227`, 2026-12-27, as recorded in the S8 brief and Star Sling’s approved plan.

| # | Owner's words (verbatim, with source) | Slice | Real-data acceptance check | Status |
|---|---|---|---|---|
| 1 | "Only new, server-checked games go public (harder to fake)" (existing bests stay local) | S8.2 | Earn a personal best before opting in. Another phone sees no score until a newly issued game completes, then sees that game's accepted score. | kept |
| 2 | Start a public game at any saved level: "Yes" | S8.2–3 | Earn and acknowledge at least 120 points privately. Start at level 5 immediately after opting in and confirm the carried total from another phone. | kept |
| 17 | Owner ask 17: the server check stays invisible; no screen, message or control differs between a shared and an unshared player beyond the sharing switch and the public listing. | S8.3–4 | Compare ordinary play, level selection, replay, Results and disconnected play before and after sharing on installed phones. | kept |

## Goal

Authorize Star Sling public starts through the greatest of the acknowledged personal best-derived level, acknowledged reached level and accepted public best-derived level, capped at 334. Preserve pre-issued attempts, verified scoring and identical submission receipts.

Diagnosis: none (approved feature change to the start authorization contract, `dk-d5f4e66c`).

**Accepted trust tradeoff:** Client-reported personal progress can authorize carried points from a higher start, weakening protection against fabricated progression.

## Placement

`W/` = `src/worker/`, `T/` = `tests/worker/accounts/`, `C/` = `scripts/cloudflare/`, `K/` = `src/android/game-services/src/main/kotlin/com/dirtyredz/gameservices/`. JVM tests mirror `K/` under `src/test/kotlin/`.

| File | Responsibility |
|---|---|
| `W/starSlingRules.ts` | Move the public start-limit calculation out of `attempts.ts`. Keep level conversion, ceiling and carried-point arithmetic authoritative here. |
| `W/world/enrollment.ts` | Extend the existing owned-profile lookup and pass the computed limit through `Entry`. Return it in status without exposing private scores. |
| `W/world/attempts.ts` | Enforce the limit at issuance and inside D1. Snapshot the accepted limit inputs and reconstruct receipts. |
| New `db/migrations/0011_world_receipt_level.sql` | Add one nullable `accepted_saved_level` integer, constrained to 1–334, to `world_attempts`. |
| `C/{data,run,rehearse}.mjs` | Check the World deployment prerequisite and rehearse preservation of existing records. |
| `K/world/WorldClient.kt` | Validate expanded limits in the existing shared status and receipt decoder. |
| `T/{accountFixture,worldFixture,attempts.test,ranking.test}.ts` | Apply the migration, make private progression explicit in fixtures and exercise authorization, retries and withdrawal. |
| `tests/cloudflare/{commands,cutover,migrations}.test.mjs` | Cover deployment gating, upgrade preservation and the actual D1 receipt path. |
| Mirrored `world/WorldClientTest.kt` | Exercise expanded and malformed server limits alongside existing queue guarantees. |

**Schema decision:** Shipped 0010 suffices for authorization. It cannot reproduce the original receipt after a subsequent private save. `world_attempts.accepted_best` retains only the public maximum, and save acknowledgements contain no historical progression values. One additive column preserves the existing `docs/API.md` identical-retry guarantee. Leave 0009 and 0010 unchanged.

## Sequence

### S8.1 — Preserve receipt inputs · essential

1. Add the nullable receipt column. Existing accepted rows remain null and reproduce their original public-best-only receipts. Unfinished attempts can receive the new snapshot on acceptance.
2. Extend `requireProgress` and its `run.mjs` caller to require 0011 for World-on deployment. Retain 0010 as the accounts-only requirement. Check the column during migration rehearsal.
3. Permit rehearsal of populated account and World tables for this additive upgrade, comparing existing records before and after while accounting for the new null column. Preserve Family inventory and foreign-key checks. Keep sensitive exports private.

### S8.2 — Authorize saved levels · essential

1. Replace `unlocked(best)` with a shared rule in `starSlingRules.ts` implementing `min(levelFor(maxScore), max(savedLevel, levelFor(publicBest ?? 0)))`. The saved level is the greater of `profiles.progress` and `profiles.reached_level`. Star Sling’s existing `accounts/progress.ts` derives `progress` from `levelFor(best)` and rejects inconsistent supplied values.
2. Extend `world()`’s existing account/game/profile lookup. Compute the limit once for status and `Entry.maxStart`. Keep public `best` nullable and independent. Enrollment remains mandatory for issuance.
3. In `issue`, retain integer, range and exact-body validation. Replace the public-only D1 precondition with an owned-profile join scoped by game, account and profile. Require either personal best or public best to meet `carried(startLevel)`, or reached level to meet the requested level. Preserve active-session, consent and alias checks in the insertion batch. Keep 422 for invalid requests and 409 for failed transactional preconditions.
4. In `submit`, capture the owned profile’s saved level alongside `accepted_best` in the existing first-acceptance update, inside the same batch. Read both stored values to calculate receipt `maxStart`. Identical retries never overwrite either snapshot. Fresh status reflects later progress.
5. Retain rules 1, 30 points per skipped level, 2,500 ms per newly completed stack, server elapsed-time checks, 9,999 maximum and 30-minute expiry. Personal saves never write a public best. Leave Family, standings, moderation and account save logic unchanged.

### S8.3 — Accept expanded Android limits · essential

Change `Fields.maxStart(best)` to require an integer between the public best-derived minimum and 334 inclusive, with a minimum of 1 for null best. The server alone knows the private inputs.

Keep `readStatus`, fresh `issue` preflight, enrollment checks, issued-level matching, receipt identity and score checks. Validate the entire receipt before clearing its queued completion. Preserve existing terminal rejection, refresh and retry behavior.

No new response fields, public Kotlin signatures, storage formats or queues.

### S8.4 — Star Sling handoff · essential

Star Sling owns these changes in its separate release:

- Vendor the reviewed full game-services SHA containing G5 and S8 using `node scripts/android/sync-game-services.mjs <full SHA>`, then run `node scripts/android/sync-game-services.mjs --check`.
- Preserve `GameViewModel.begin`, `chooseLevel` and `playAgain` convergence through the planned `session/TurnSession.kt`. Keep `PlayerSession`’s ordinary maximum and remembered choice independent of `maxStart`.
- In the planned `world/PublicScoreSubmission.kt`, silently request a fresh attempt before each eligible phone turn. Bound the online opportunity, ignore late issuance and immediately allow the chosen ordinary turn when offline, refused or unsynchronized.
- Bind completion to the actual run, player, session and originating storage scope. Save locally independently. Submit eligible completions even below the personal best. Never reconstruct historical or unissued turns.
- Preserve identical gameplay and Results, including failure and offline cases. No additional messages, screens, controls or mockups.

## Tests

| Location | Required coverage |
|---|---|
| `T/accountFixture.ts`, `T/worldFixture.ts` | Load 0011. Allow explicit starting progress. The existing shared `player.best` is 61, which now authorizes level 3. Use a zero-best fixture for existing public-only progression tests. |
| `T/attempts.test.ts` | Independently exercise each maximum source, ties, null public best, 29/30, 119/120, 9,990/9,999, reached level 334, fractional starts and 335. Verify status, issuance and receipts agree. |
| `T/attempts.test.ts` | Verify preview and rejected saves grant nothing. Reject foreign profiles and extra authorization fields. Change ownership or remove eligibility between lookup and batch, confirming rollback without an inserted attempt. |
| `T/attempts.test.ts` | Submit a lower public result than the private best. Improve private and public progression afterward, retry the original submission and deep-compare the entire receipt. Cover legacy null snapshots, elapsed time and expiry. |
| `T/ranking.test.ts` | Withdrawal clears public best and attempts. Re-enrollment retains acknowledged private starts but restores no historical public row. |
| `tests/cloudflare/{commands,cutover,migrations}.test.mjs` | World-on refuses 0010 before upload. Accounts-only remains compatible. Exercise populated 0010 upgrade, existing receipt replay and new receipt snapshots through Miniflare D1. |
| `world/WorldClientTest.kt` | Independently configure status and receipt limits. Accept higher valid limits with null or low public best. Reject below-minimum, zero, fractional and above-334 values. Malformed receipts retain pending completion. Retain restart, refresh, withdrawal and 409/422 coverage. |

## Verification

Implementer runs the documented root gate with Node 22.22.1 and a populated offline cache:

```powershell
npm ci --offline
npm run typecheck
npm run test:fast
npm run lint
npm run format:check
npm run check:unused
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/owner/owner-run.test.ps1
npm run migrate:local
npm run deploy
dk check
```

`npm run deploy` is the offline bundle check. On ANU only, `anu_sync` committed HEAD, wait for success, then `anu_run` with that revision and `fastCheck`. Queue one heavy job at a time.

Follow the Docket guide before implementation writes. Claim and release the item in the implementation worktree. Remote migration and deployment require separate authorization through the guarded runner.

## Validation

Independent `validator` under `agents/validator.md`, jointly with Star Sling’s **One game and public scores** comparison.

- **Claim:** An experienced player can publish a newly checked game from an acknowledged higher level without changing ordinary play or publishing historical scores.
- **Metric:** Inaccessible earned levels, additional visible differences, incorrect carried totals or ranks, historical publications, duplicate credits, terminal retries and lost personal results, in counts.
- **Method:** Record both app and service SHAs and serving version. On two independently installed phones against authorized `game-services-staging`, earn and acknowledge a private best above 120. Record ordinary selection and replay. Enable sharing and verify no public score appears. Start level 5, finish below the private best and confirm the actual new total including 120 carried points on the other phone. Replay and change levels. Exercise a newly cleared level before and after acknowledgement, offline start, disconnection after issuance, lost reply, restart and reconnect. Withdraw and re-enable from the second installation while a completion is offline to exercise terminal rejection. Compare standings, tied ranks and ordinary screens throughout. Use actual gameplay and independently observed results.
- **Runs:** 1 per SHA per deterministic scenario.
- **Target:** Zero discrepancies in every metric. Unissued turns remain private, acknowledged higher starts qualify, and eligible completions receive exactly one credit.
- **Baseline:** pending

The December 27 amendment places baseline and comparison at authorized staging. Code sign-off may proceed independently. Validator PASS precedes production deployment.

## Docs

- `docs/API.md` — Replace public-only authorization, document saved-level eligibility, immutable receipt snapshots and withdrawal semantics.
- `docs/ADOPTION.md` — Correct the instruction to restrict the picker. Describe silent issuance, ordinary fallback and identical retries.
- `docs/DECISIONS.md` — Record the approved trust tradeoff and continued requirement for pre-issued public attempts.
- `docs/ARCHITECTURE.md` — Explain transactional authorization and the receipt snapshot.
- `docs/FEATURES.md` — Describe optional publication of ordinary games from saved levels.
- `docs/GOTCHAS.md` — Record the World-on migration prerequisite and Android compatibility boundary.

`STRUCTURE.md` remains accurate. No new source directory or responsibility boundary is introduced.

## Open questions / assumptions

- **No outstanding S8 owner decision.** The December 27 approval supersedes the older pending-approval language, publication-of-all-bests alternative and proposed Results messages.
- **Compatibility:** Shipped Star Sling 0.1.22 pins `db1ae6a`, sends `world=false` and makes no World calls. It remains compatible unchanged. Its vendored World decoder would reject expanded limits, so enabling World requires the reviewed S8 library.
- **Receipt semantics:** Preserve the documented exact original receipt, including `maxStart`. This is the sole reason for 0011. Current authorization always comes from fresh status.
- **Planning boundary:** Read-only specification for `docs/plans/game-services-public-start-level.md`. `dk show` returned `DOCKET_NOT_A_REPO`, so the item body was inspected directly. No files, Docket records, builds, tests or deployments were changed or executed.