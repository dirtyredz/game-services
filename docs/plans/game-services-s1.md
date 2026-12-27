## Owner asks (verbatim)

| # | Owner's words (verbatim, with source) | Slice | Real-data acceptance check | Status |
|---|---|---|---|---|
| 1 | "Why not have a new lead build out this shared plugin now handling everything from db creation to the api inside the app" — Owner, 2026-12-26, `docs/plans/game-services.md` | S1.2–S1.6 | Verify the actual staging D1 history, migrate and deploy from game-services, then verify the existing installed game against the transferred production service. | kept |
| 2 | "That ask also applies to 13+ and kids names though" — Owner, 2026-12-26, `docs/plans/game-services.md` | S1.2, S1.4 | An adult adds two unplayed names. A joined child installation sees them, plays and reconnects. Inspect actual requests and another member's standings. | kept |
| 3 | "Essentially our own plugin becuase math hyperdrive will have family boards and world leader board aswell" — Owner, 2026-12-26, `docs/plans/game-services.md` | S1.2, S1.6 | Star Sling continues using its existing origin under the shared service's authority. Verify World remains inaccessible. Cross-game acceptance remains S5–S6. | kept |
| 4 | "I intend to reuse the same Account & Recovery setup planned for Star Sling in other apps too, including Math Hyperdrive." — Owner, 2026-12-26, `docs/plans/game-services.md` | S1.2 | Verify production refuses account registration and recovery while existing Family clients work. Account recovery acceptance remains S3–S4 and S6. | kept |
| 5 | "no shared screens its api and app internals only each app build its own screens to connect" — Owner, 2026-12-26, Mailbox answer recorded in `docs/plans/game-services.md` | S1.2, S1.4 | Exercise the transferred API through Star Sling's own installed phone and wall interfaces. No shared screens or APK replacement at cutover. | kept |
| 6 | "Lets do that then and get to work" — Owner via Skippy, 2026-12-26, Star Sling `dk-a81c9954`, accepting parent-entered child names | S1.2, S1.4 | A grown-up enters a nickname once. Another member sees it before play, without a manufactured score. | kept |

## Chosen scope

Lead decision after the plan trimmer, 2026-12-26. **This section overrides everything below.** Nothing is built, and nothing live happens until Skippy picks a sequence.

### Sequencing (Skippy picks)

Child names (migration 0007) is unreleased Star Sling work (`work/dk-a81c9954/s1`), being validated on staging by the Star Sling lead. Two leads never change the live database independently.

| | (a) Child names ships in Star Sling first, then S1 | (b) S1 moves at 0006 now, child names lands later in the plugin |
|---|---|---|
| Live order | Star Sling runner applies 0007, deploys and releases; then S1 | S1; then game-services applies 0007 and deploys for Star Sling's release |
| S1 production migration | 0008, 0009 only, on ledger `F,N` | 0008, 0009 only, on ledger `F`; 0007 later runs out of order on production too |
| Cost | S1's live window waits for Star Sling's validation and release | Child names is ported, re-validated and released a second time through the plugin; kids' names reach the family later; the two leads coordinate the APK and the Worker |
| Risk | Lowest: one change at a time, and the S1 comparison expects identical Family behaviour | S1 starts sooner, but Star Sling's finished release path for child names is thrown away |

**Recommendation: (a).** The child-names work is already in validation on the runner that exists. S1's build and staging rehearsal proceed in parallel against the accepted revision; only the production window waits. S1 then changes who deploys and nothing the family can see.

### What gets built

1. Port the accepted child-name delta (0007, `roster.ts`, names/scores/moderation, tests). Under (b) this moves to after the cutover.
2. Close `/v3/*`, the two support pages and non-Star-Sling registration with one fail-closed check in `index.ts`, opened only by a test-only var the live upload never binds. No second `service.ts` entry.
3. Port Star Sling's runner (`fetch`, `wrangler`, pinned live target, `maintain`); no new design. `versions` also prints the D1 id and `BOARD_SHARING`; `inventory` lists migration names and covers every protected table. Staging applies pending files by set difference; production keeps the strict prefix check. Rollback allows only the recorded `OLD_VERSION`. `rehearse.mjs` applies whatever is pending and compares. Remove `recover`.
4. Staging rehearsal: (i) if the Worker is absent, plain `wrangler deploy --env staging` (done 2026-12-26); (ii) `staging deploy --ref BASE --sharing on`, `staging versions` (`STAGE_OLD`); (iii) validator earns data, `staging inventory`; (iv) `staging migrate --ref CANDIDATE`, `staging inventory`; (v) `staging deploy --ref CANDIDATE --sharing on`, validator plays; (vi) `staging maintenance`, `staging rollback STAGE_OLD`, `staging inventory`; (vii) redeploy CANDIDATE, confirm roster and bests.

**Cut:** `inspect` and `bootstrap` verbs, `migrations.mjs` and the policy table, runtime hashes on already-applied files (pin 0007, assert the earlier bytes in a test), disposable extra D1, conditional token rotation, dual-side moderation, a separate runbook file (this plan holds the commands).
**Deferred:** same-signer upgrade runs (S2, no APK ships at cutover), token narrowing (`dk-86386f99`), Star Sling archiving its old source.
**Runbook notes (from the staging rehearsal):** (1) route checks retry after an upload, because a new version takes seconds to reach every edge; a verification failure does not mean nothing was deployed, so read `versions` before acting. (2) Cloudflare `/settings` describes the latest upload, not the served version, so the runner reads the served version; a rollback after `maintenance` depends on this.
**Baseline timing:** before the live cutover (the parent's later "Parallel build" amendment), not before developer dispatch.

### Exact live commands

Each is `node scripts/cloudflare/run.mjs <arguments>`, run first without `--live` (expect `Dry run`), then with it, through `run_with_secrets` with only `STAR_SLING_CF_TOKEN` = `op://Agents/Star Sling Cloudflare/credential`. The lead reports the expanded list to Skippy again before running it.

**A. Read-only baseline, from `C:\Users\dirty\projects\star-sling` (existing runner; under (a), after child names is live):**

1. `versions --live` (one version at 100%; record `OLD_VERSION`)
2. `inventory --live`
3. `moderate names 0 --live`
4. `moderate members 0 --live`
5. `bookmark --live`
6. `export --output C:\private\game-services\s1\baseline.sql --live`

**Then:** the Star Sling lead freezes, disables its deploy and migration entry points, and confirms nothing is in flight. Only one writer exists from here on.

**B. Cutover, from `C:\Users\dirty\projects\game-services` (planned interface, runnable once built):**

1. `versions --live` (still `OLD_VERSION`, D1 `042df20f-2b0c-4933-87b4-bfa70fa54495`, `BOARD_SHARING=family`; stop on drift)
2. `inventory --live` (ledger `F,N` under (a), `F` under (b); stop otherwise)
3. `bookmark --live`
4. `export --output C:\private\game-services\s1\cutover-before.sql --live`
5. `node scripts/cloudflare/rehearse.mjs C:\private\game-services\s1\cutover-before.sql` (local, no token; stop on any difference)
6. `migrate --live` (exactly 0008 and 0009)
7. `inventory --live` (protected rows equal step 2; new tables empty)
8. `deploy --sharing family --live` (`WORLD=off`, one version at 100%, unauthenticated scores 401)
9. `versions --live`, `inventory --live`; existing family phone and wall still show their names, bests and pictures
10. `export --output C:\private\game-services\s1\cutover-after.sql --live`, then `node scripts/cloudflare/rehearse.mjs C:\private\game-services\s1\cutover-before.sql C:\private\game-services\s1\cutover-after.sql`

**Stop and rollback:** section C below, with `versions` and `inventory` in place of `inspect`: `rollback OLD_VERSION --live` if data is intact; `maintenance --live` and escalate if it is not. D1 is never rewound in an ordinary rollback.

## Goal

Transfer the existing `star-sling` Worker, its production D1 migration authority and its deployment authority to game-services in place. Preserve every existing Family record and client contract, add the accepted child-name extension, leave accounts and World closed, and finish with exactly one authorized deployment path.

Diagnosis: none (planned ownership transfer and additive roster feature).

## Placement

### Verified source baseline

| Source | Finding |
|---|---|
| game-services `work/dk-abdc877c/sintegrate` | Inspected through `b13551cf20bbde04a43f200e843d9fa5d11b2819`. Enrollment scripts were removed in this commit. Base S1 on the resulting integrated main. |
| Star Sling `v0.1.13` | `46d68c9d034c499afd2a18e1c1475b012bf6dbaf`. Main `26a816b` differs only in documentation. Seven migration files through 0006. |
| game-services `32149376c384b2e6788732e8e6865f3430f1f0d7` | Identical Worker and migration Git trees to `v0.1.13`, verified as `782ff8c0…` and `3e0a18e9…`. Use as the staging release baseline. |
| Star Sling `work/dk-a81c9954/s1` | Advanced to `93f2b6c437b1c7612dd768085263528351e0bac2` during inspection. Worker and SQL match `465c554`. The intervening merge brings F3 tooling forward. The latest change corrects a cutover test. |
| Production | The brief confirms F3, family Worker `cde1be8d` and publication. The checked-in F3 handoff predates execution. Neither release Git tree contains 0007. **0007 is absent from the published source and its live application is unverified.** Establish the actual ledger privately before migration. |

The old F3 runbook's discarded 0007 concerns a different proposal. Star Sling's current `CLAUDE.md` still holds 0006, and game-services `GOTCHAS.md` still reserves 0007. Both instructions predate this transfer.

### game-services files

| Path | Responsibility and change |
|---|---|
| `db/migrations/0007_family_names.sql` | Copy the accepted Star Sling blob verbatim, currently `a4d03fce3323bb47d988d3df6242ae0e88f7d218`. No backfill. Preserve all seven preceding files and existing 0008–0009 byte-for-byte. |
| `src/worker/index.ts`, new `src/worker/service.ts` | Make the deployed entry Family-only. Extract the integrated account, support and World dispatch and scheduled account cleanup into `service.ts` for continued development and testing. Share the Family handler between entries. |
| New `src/worker/roster.ts`, `src/worker/{names,scores,moderation}.ts` | Port the child-branch delta. Setup, active-name union, unplayed roster projection and atomic removal belong with their existing responsibilities. Retain `openNameSql`, shared score rules and account-profile compatibility. |
| `scripts/cloudflare/targets.mjs`, `wrangler.toml` | Separate local placeholders from fixed remote identities and generated deployment config. Preserve the offline default. Pin staging and production independently, including hostname and credential selection. |
| `scripts/cloudflare/run.mjs` | Closed argument grammar, dry-run default, operation dispatch and target-specific credential injection. Restore real transport from the F3 runner selectively. |
| New `scripts/cloudflare/migrations.mjs` | Extract migration pins, history validation and pending-file selection from `data.mjs`. Own the single staging-history exception. |
| `scripts/cloudflare/data.mjs`, `scripts/cloudflare/rehearse.mjs` | Private export, bookmark and complete Family inventory. Replace the 0006-only rehearsal with offline pending-chain rehearsal and before/after comparison. |
| `scripts/cloudflare/deploy.mjs` | Bundle, inspect settings and traffic, upload, activate, verify, and restrict rollback to a verified compatible version. Port F3's confirmed maintenance deployment. Keep `npm run deploy` offline. |
| `scripts/cloudflare/moderate.mjs` | Port roster-aware names and removal SQL. Support both sides of the 0007 transition. |
| `scripts/cloudflare/recover.mjs` | Retire the obsolete pre-0006 recovery implementation and its CLI access. Its board-0-only replay cannot safely restore the current database. |
| `tests/worker/{fixture,boards.test,contract.test,index.test}.ts` | Family migration fixture, imported contract cases and production-entry closure checks. |
| `tests/worker/accounts/{accountFixture,saves.test,deletion.test,attempts.test}.ts` | Move direct integrated-Worker imports to `service.ts`. Preserve existing account and World coverage. |
| `tests/cloudflare/{commands,cutover,data,migrations,recover}.test.mjs` | Guard, history, pin, migration, deployment and rollback contracts. Replace obsolete recovery expectations with maintenance and safe rollback coverage. |
| `docs/plans/game-services-s1-runbook.md` | Record the operational sequence below, including private evidence requirements. Keep actual operational outputs outside Git. |

No Android source changes, new deployment framework, enrollment implementation or production resource creation. Two Worker entries temporarily require separate contract coverage, but avoid adding another runtime admission switch and prevent an accidental account launch.

## Sequence

### S1.1 — essential — Establish the release and preservation baseline

1. Recheck both repositories' tips, tag, source trees and Star Sling lead's accepted roster revision. Record immutable source SHAs and SQL hashes. If the roster branch changes, review the actual delta again.
2. Have the independent validator establish the pre-change baseline in Validation before developer dispatch. Coordinate the private production portion through the lead and Skippy.
3. **Before any Star Sling remote operation, including reads or staging operations, the lead reports the exact commands, credential, checkout and expected effects to Skippy.** Obtain the F3-style go before the production window. No Star Sling staging operation is needed.
4. Use the existing Star Sling runner for the initial authorized read-only inventory. Establish the full serving version UUID, current sharing setting, actual ledger and existing roster schema. Do not infer these from the release tag or old device counts.

### S1.2 — essential — Re-pin Family and close unreleased features

1. Compare the existing import with the release tag. Its original Worker and migrations already match. Preserve later shared score-rule and account integration work.
2. Port the accepted child-name delta and matching tests. The score handler's only Family caller becomes the entry's roster-aware GET dispatch.
3. Support `POST /v2/board/name` with current membership and accepted terms, including board 0. Preserve strict 2–12 Latin-letter setup validation, normalization, existing-name idempotency, removals and the 32-key union across scores, pictures and roster.
4. Return separate `scores` and `roster` arrays only for `GET /v2/scores?totals=1&roster=1`. The branch deliberately leaves `?roster=1` alone on the legacy response. A genuine zero belongs in scores. Preserve spelling, picture precedence and single-snapshot reads.
5. Keep the deployed entry limited to Star Sling registration, Family and Family cleanup. Reject other game registrations, `/v3/*`, `/delete-account` and `/recovery-help` before any account-side action. Preserve the integrated entry for account tests.

`BoardApi.kt` and `ScoreApi.kt` already consume the new wire contract. `pictures.ts` and account profile publication inherit the updated active-name checks. No consumer edits are required.

### S1.3 — essential — Restore guarded operations

Pin the existing resources.

| Setting | Production | Isolated staging |
|---|---|---|
| Worker and D1 name | `star-sling` | `game-services-staging` |
| D1 UUID | `042df20f-2b0c-4933-87b4-bfa70fa54495` | `bb9717e2-ac5e-4953-ba15-1fa996a92941` |
| Host | `starsling.dirtyredz.com` | Verify and pin `game-services-staging.dirtyredz60.workers.dev` against the actual account |
| Workers.dev | Disabled | Enabled |
| Credential | Existing Star Sling Cloudflare item, transferred custody | Game Services Cloudflare item |

Retain the account ID from Star Sling's pinned `targets.mjs`, binding `DB`, compatibility date `2026-06-01`, five-minute cron, disabled preview URLs and `WORLD=off`. Preserve the existing custom domain without reconciling routes during upload.

- Restore the checked-in Node runner's fetch and Wrangler transports. Retain committed-blob snapshots, source allowlist, fixed account, sanitized child environment, disabled Wrangler logging and metrics, no redirects, private output-path checks and clean production `HEAD == origin/main`. No arbitrary SQL, target, URL or live `--ref`.
- Add `inspect` for read-only deployment traffic, effective settings, D1 identity, ordered full migration filenames and schema checks. Print only nonpersonal operational facts. Add `maintenance` using the F3 503 Worker and confirmed 100% activation.
- Keep `staging create` as verification of the existing pinned D1. Permit explicit staging-only `bootstrap` for the first Worker deployment when the script is confirmed absent, using fixed generated config and the approved committed release snapshot. Reject missing production scripts, ambiguous API failures, mismatched bindings and replacements.
- Pin every historical migration by full filename and SHA-256, including applied files. Preserve the two distinct 0005s. Remove `--release-0006`. Never permit an existing production ledger ending before 0006.

Migration policy, where `F` means the seven exact files through `0006_private_boards.sql`, `N` is 0007, `A` is 0008 and `W` is 0009.

| Observed history | Action |
|---|---|
| Empty isolated database | Prove the complete canonical `F,N,A,W` chain. |
| Existing game-services staging `F,A,W` | Apply `N` alone. Accept resulting `F,A,W,N` on this UUID only. |
| Production `F` | Apply `N,A,W` in canonical order. |
| Production `F,N` | Verify the exact roster schema, then apply `A,W`. |
| Canonical completed history or approved staging completed history | No-op. |
| Any unexpected gap, duplicate, reordered file, unknown file or ledger/schema disagreement | Stop before mutation. Inspect partial operations before any retry. |

Wrangler 4.125.0 selects unapplied migrations by full filename in `getUnappliedMigrationNames`. The runner's positional prefix check currently prevents the staging operation. Restrict the exception to the two exact staging histories, verify the pending set before invocation and reread the ledger afterward. Never rewrite migration IDs, manually mark 0007 applied or replay 0006.

Apply 0008 and 0009 together as already committed additive schema. They remain dormant behind the Family-only entry. This costs unused tables and avoids a second schema divergence.

### S1.4 — essential — Rehearse on game-services staging

Complete the separate enrollment follow-up or confirm an already working vault item first. Verify actual Worker editing rights. Enrollment's D1 read probe alone does not establish deployment permission.

Use the command convention in Verification. `BASE` is the full game-services `3214937` SHA above. `CANDIDATE` is the reviewed integrated S1 commit.

| Order | Runner arguments, executed after preview | Expected result |
|---|---|---|
| 1 | `staging create --live` | Existing pinned D1 verified. |
| 2 | `staging inspect --live` | Exact `F,A,W` history, correct environment, Worker state established. |
| 3 | `staging bootstrap --ref BASE --sharing on --live` | Only if absent. Deploy the release Family baseline to the isolated target. Otherwise use `staging deploy --ref BASE --sharing on --live` after verifying the existing binding. |
| 4 | `staging versions --live` | Record the full baseline version as `STAGE_OLD`. |
| 5 | `staging inventory --live`, `staging bookmark --live` | Baseline after the validator earns scores and selects pictures. |
| 6 | `staging migrate --ref CANDIDATE --live` | Exactly 0007 appended. |
| 7 | `staging inspect --live`, `staging inventory --live` | `F,A,W,N`, unchanged Family data, initially empty new roster table. |
| 8 | `staging deploy --ref CANDIDATE --sharing on --live` | Candidate at 100%, expected binding, cron and denied-path probes. |
| 9 | `staging inventory --live` | Validator confirms real gameplay, including a higher best and unplayed names. |
| 10 | `staging maintenance --live`, `staging rollback STAGE_OLD --live` | Confirm 503 first, then the recorded Family version at 100%. Existing earned bests and pictures survive. |
| 11 | `staging deploy --ref CANDIDATE --sharing family --live`, `staging inventory --live` | Roster returns unchanged, including records the old version could not display. |
| 12 | `staging deploy --ref CANDIDATE --sharing off --live` | Return staging to its documented default, World still off. |

Use staging `on` only for isolated board creation. For board 0, use the existing guarded `staging moderate devices --live` and `staging moderate admit <id> --live` on newly registered synthetic installations. Keep IDs private.

Retain the original empty-D1 provisioning evidence for this staging UUID through 0006, 0008 and 0009, followed by this 0007 append. Independently prove the canonical chain on fresh local D1. If the original staging evidence is unavailable, require a separately provisioned, explicitly pinned disposable staging D1 for the missing proof before declaring the empty-D1 acceptance complete. Never reset the existing staging database.

### S1.5 — essential — Transfer authority once

1. Merge and push the reviewed S1 commit. Verify the exact candidate is on clean game-services main. Complete staging validation and the independent preservation baseline.
2. Agree the quiet window and report the final expanded command list to Skippy, including rollback and all conditional operations.
3. The Star Sling lead freezes changes, completes the last authorized read-only checks, disables its migration and deployment entry points and automation, and confirms no operation is in flight. Include any remaining FCC Star Sling writer in the freeze.
4. Hand custody of the existing production credential to the game-services lead. Restrict operational authorization to the trusted game-services checkout. Confirm old launch paths cannot invoke production mutations. If custody cannot be isolated, rotate the production credential under coordinated control and invalidate the superseded grant before enabling the new writer.
5. Enable game-services production operations only after that acknowledgement. From this point onward, game-services also owns rollback. Do not reactivate the old runner during an incident.

**Star Sling lead's separate change:** retire its Worker deployment, D1 migration and remote administration paths, update package scripts, automation and operational documentation, retain client contract coverage and the existing API origin, and mark its historical SQL and Worker source as archived or remove the duplicate active copies. Coordinate child-name acceptance and prevent an independent 0007 deployment. Its lead owns implementation.

### S1.6 — essential — Execute the live cutover

Run the production sequence below once. Keep family devices idle during the window. No APK update, DNS change, D1 copy, device re-admission or new account enrollment.

## Tests

| File | Required coverage |
|---|---|
| `tests/worker/fixture.ts`, `boards.test.ts`, `contract.test.ts` | Apply 0007 after 0006. Port setup, terms, NFC, duplicate, capacity, joined-member, picture, genuine-zero, report, removal and operator tests. Preserve legacy body limits, exact fields, timing versions, totals projection, 401/403, invitation atomicity and no-store behavior. |
| `tests/worker/index.test.ts` | Deployment entry rejects every account, support and World route, including valid credentials and accidental `WORLD=on`. Verify no account database mutation or scheduled account work. |
| `tests/worker/accounts/*` | Existing integrated suites still pass. Publishing a profile cannot claim an existing roster-only name or exceed the shared capacity. |
| `tests/cloudflare/migrations.test.mjs` | Fresh Miniflare through all ten filenames, immutable byte pins, both 0005s, both accepted application orders, populated upgrade and no repeated membership seed. |
| `tests/cloudflare/data.test.mjs` | Unknown histories, altered applied bytes, missing tables, both staging exceptions, exact pending set, post-apply verification, private export rejection and inventory differences for every protected field. |
| `tests/cloudflare/commands.test.mjs`, `cutover.test.mjs` | Offline previews make zero remote calls. Wrong credential, dirty main, production ref, arbitrary target, missing binding, wrong UUID, split traffic, stale sharing, missing cron and failed probes all refuse. Migration and deploy remain independent. Bootstrap is staging-only. |
| `tests/cloudflare/recover.test.mjs` | Confirm maintenance by its own activation UUID, reject pre-membership or arbitrary rollback versions, preserve additive schema and intervening writes, refuse obsolete restore/reapply commands. |

Use injected transports and disposable local databases throughout automated tests. Include the existing `contract.test.ts` subprocess caller of moderation previews.

## Verification

### Implementer gate

Run from the integrated game-services checkout with Node 22.22.1 and the populated cache, following `CLAUDE.md`.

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

`npm run deploy` must bundle offline. Inspect the actual production-entry bundle and committed SQL hashes. Time the gate. Follow the existing structure-review gate before publishing. No local Gradle or emulator.

### Remote command convention

Every argument list in this plan expands to `node scripts/cloudflare/run.mjs <arguments>`. Replace uppercase placeholders with recorded full values before reporting the commands. Execute each command **first without its trailing `--live`**, expect `Dry run` with the correct target, operation, SHA and applicable sharing/version, then execute the identical approved command with `--live`.

All executions, reads included, go through ordinary `mcp__onepassword-vault__run_with_secrets` with the specified checkout and exactly one injected credential.

| Operation | Trusted checkout | Injected environment mapping |
|---|---|---|
| Initial Star Sling production reads, before transfer | `C:\Users\dirty\projects\star-sling` | `STAR_SLING_CF_TOKEN` → `op://Agents/Star Sling Cloudflare/credential` |
| game-services staging | `C:\Users\dirty\projects\game-services` | `GAME_SERVICES_CF_TOKEN` → `op://Agents/Game Services Cloudflare/credential` |
| Transferred production, including rollback | `C:\Users\dirty\projects\game-services` | `STAR_SLING_CF_TOKEN` → `op://Agents/Star Sling Cloudflare/credential` |

No token fallback between targets. No shell secret injection, FCC credential, personal OAuth or credentials on ANU. The production account and Worker already exist. The separate Game Services token's broad bootstrap grant must be narrowed to its authorized Workers after creation, coordinated with `dk-86386f99`.

### A. Initial production evidence, before developer dispatch

After the lead reports these exact commands to Skippy, use the existing clean Star Sling checkout and its credential.

| Order | Arguments | Expected evidence |
|---|---|---|
| A1 | `versions --live` | Latest deployment has one version at 100%, matching `cde1be8d`. Record its full UUID as `OLD_VERSION`. |
| A2 | `inventory --live` | Existing score and picture counts and digests. |
| A3 | `moderate names 0 --live` | All names, bests and effective pictures privately recorded. |
| A4 | `moderate members 0 --live` | Current membership privately recorded. |
| A5 | `bookmark --live` | Valid Time Travel bookmark privately recorded. |
| A6 | `export --output C:\private\game-services\s1\baseline.sql --live` | New nonempty private export. |

The validator inspects the export offline in an isolated database, including `d1_migrations` and `sqlite_master`, where available. Confirm whether `0007_family_names.sql` and its exact table definition exist. If export metadata is incomplete, the transferred runner's B1 inspection must resolve it before mutation. Never treat an absent export field as evidence of an unapplied migration.

### B. Production quiet window, after exclusive transfer

Use the game-services checkout and transferred Star Sling credential. The following is the exact primary execution order after previews.

| Order | Arguments | Expected result and gate |
|---|---|---|
| B1 | `inspect --live` | Same full `OLD_VERSION` serving 100%, exact account, hostname, D1, cron and `BOARD_SHARING=family`. Actual ledger is `F` or verified `F,N`. Stop on unexplained drift. |
| B2 | `inventory --live` | Complete current private Family inventory. Reconcile legitimate play since A. |
| B3 | `bookmark --live` | Record a fresh `MARK` and timestamp privately. |
| B4 | `export --output C:\private\game-services\s1\cutover-before.sql --live` | Full private export, new path, nonempty and readable. |
| B5 | `migrate --live` | Only the approved pending suffix. No 0006 or historical replay. |
| B6 | `inspect --live` | Exact canonical ten-file history and expected new schemas. |
| B7 | `inventory --live` | All protected rows equal B2. Newly introduced tables empty. |
| B8 | `deploy --sharing family --live` | Reviewed SHA, `WORLD=off`, correct bindings, unchanged route, cron, workers.dev disabled, one uploaded version at 100%, unauthenticated scores return 401. |
| B9 | `inspect --live` | Verify the exact returned deployment UUID, settings and ledger again. |
| B10 | `inventory --live` | No unexplained losses, changes or new account/World records. |
| B11 | `export --output C:\private\game-services\s1\cutover-after.sql --live` | Independent final offline comparison against B4. |

Between B4 and B5, run the updated rehearsal locally without a token:

```powershell
node scripts/cloudflare/rehearse.mjs C:\private\game-services\s1\cutover-before.sql
```

Expect the exact pending migration list, an unchanged protected inventory and valid schema. Stop if migration history or any comparison differs.

Between B9 and B10, confirm the owner’s existing family installation and wall board can still refresh their original names, history, bests and pictures. Confirm the existing family link privately. The runner's probes must verify that unauthenticated Family access is denied and the unreleased endpoints return 404. Exercise authenticated nonmember denial using the staging validation, avoiding a manufactured production device during this transfer.

After B11, run:

```powershell
node scripts/cloudflare/rehearse.mjs C:\private\game-services\s1\cutover-before.sql C:\private\game-services\s1\cutover-after.sql
```

Compare individual board/canonical keys, display spelling, bests, raw `picture_id` and `extra_id`, roster entries, device links and revocation, board ownership, membership, terms, reports and tombstones. Include `scores`, `shot_scores` and `board_scores`. Distinguish expected last-seen, rate-limit and invitation-expiry changes from protected data. Independently reconcile any real intervening accepted change before passing.

Keep exports, bookmarks, detailed comparison output and deployment evidence in access-restricted storage outside Git. Never upload production exports to staging or include personal rows in reports.

### C. Stop conditions and rollback

- **Before mutation:** wrong account, absent credential, unconfirmed authority freeze, unexpected deployment, settings or ledger, missing export, failed rehearsal or validator mismatch stops the window. Leave the serving Worker untouched.
- **Migration failure:** execute `inspect --live` and `inventory --live`. Record the actual applied prefix. Do not retry blindly. The old Family Worker remains compatible with additive tables.
- **Deployment or compatibility failure with intact data:** execute `versions --live`, `inspect --live`, then `rollback OLD_VERSION --live`, `inspect --live`, `inventory --live`. Require the exact independently recorded post-0006 Family version, its original binding and 100% traffic. Leave additive tables intact. Recheck installed clients. Newly added roster entries remain stored during rollback.
- **Data mismatch or writes cannot be trusted:** execute `maintenance --live`, `inspect --live`, `bookmark --live`, `export --output C:\private\game-services\s1\incident.sql --live`. Require the maintenance upload's own UUID at 100% and 503 before proceeding. Stop if unconfirmed. Preserve all evidence and escalate to Skippy.
- **D1 disaster recovery:** never run F3's old `recover`, a bare restore or a pre-0006 Worker. Compare the incident export with B4 and reconcile every intervening accepted score, picture, membership, terms change, removal and registration. A destructive Time Travel rewind requires a separately rehearsed, exact recovery command set reported to Skippy for the actual incident. Keep maintenance in place until the reconciled database passes the full inventory gate. Ordinary S1 rollback never rewinds D1.
- `BOARD_SHARING=off` closes invitations and admission while existing members can still write. It cannot substitute for maintenance.

A failure retains game-services as the sole operator. Report the final result to Skippy only after independent preservation confirmation.

## Validation

- **Claim:** Existing Star Sling Family clients retain their complete history, membership and permissions through the authority transfer, and the accepted child-name extension adds selectable unplayed names without publishing typed child names or enabling accounts or World.
- **Metric:** Lost records, lowered bests, changed protected pictures or spelling, unexpected membership or terms changes, resurrected removals, unauthorized disclosures, child sentinel transmissions, manufactured score entries and accessible unreleased routes, each counted individually.
- **Method:** (amended 2026-12-26: Skippy moved the emulator to Folkvangr; trimmer cuts from Chosen scope) Independent `validator` following `agents/validator.md`, game-services staging only, one temporary API-36 AVD on Folkvangr over ssh (tools `C:\\Tools\\family-hq-ci`, work dir `C:\\ci\\validator\\game-services`, port 5558 or 5560; delete the AVD and folder afterwards). No local Gradle or emulator. Build Star Sling clients with the staging origin overridden to `https://game-services-staging.dirtyredz60.workers.dev` and verify the built DEX holds no other Worker origin: `v0.1.13` and child names at `be6a814`. **Baseline mode** (the lead has BASE `3214937` deployed, sharing on): with the `v0.1.13` client, on an adult and a child installation, on board 0 where admitted and one new board, earn scores and pick pictures through gameplay, record what each member sees, and record that unplayed-name setup is absent. **Compare mode** (the lead has the candidate deployed): the same installations keep their data; the `v0.1.13` client shows unchanged names, bests and pictures and plays on; with the child-name client add two unplayed names, join, play a genuine zero, disconnect and reconnect, remove one name, and inspect actual redacted outbound requests for a typed child sentinel with a picked-name upload as positive control; probe `/v3/*`, `/delete-account`, `/recovery-help`, World and non-Star-Sling registration, all closed. **Permissions:** an authenticated installation that joined no board (and one that joined only another board) cannot read or write the board. **Rollback:** after the candidate run the lead runs `staging maintenance` and `staging rollback` on request, the validator confirms progress earned on the candidate is intact, then after redeploy confirms the unplayed names are back. Use independent consumers, no constructed score rows. Staging deploys and runner inventories are run by the lead on request. **Live preservation (post-apply):** the A- and B-series commands in Chosen scope, compared offline with `rehearse.mjs` and inspected by the validator. **Deployment authority (post-apply):** after the handover, verify the old Star Sling deploy and migration entry points refuse to run and nothing but game-services holds an authorized path.
- **Runs:** 1 per SHA for the deterministic preservation and compatibility matrix, plus 1 live before/after comparison.
- **Target:** Zero unexplained changes or unauthorized transmissions. Both unplayed names selectable before play. Only genuine scores ranked. Existing clients work unchanged. Rollback preserves intervening earned progress. Production has exactly one authorized writer.
- **Baseline:** pending

## Docs

| Path | Update |
|---|---|
| `STRUCTURE.md` | Family deployment entry, integrated service entry, migration-policy extraction and guarded operations ownership. |
| `README.md`, `CLAUDE.md` | Current authority, offline gate, dry-run convention, vault-only execution and S1 runbook reference. |
| `docs/ARCHITECTURE.md` | Actual serving boundary, one production authority, preserved origin, migration and deployment separation. |
| `docs/DECISIONS.md` | Immutable release and accepted roster pins, 0007 staging exception, dormant account schema and compatible rollback decision. |
| `docs/GOTCHAS.md` | Remove obsolete 0006 hold and 0007 reservation. Document both 0005s, the exact staging ledger, roster opt-in, sensitive exports and maintenance distinction. |
| `docs/FEATURES.md`, existing `docs/API.md` | Distinguish deployed Family behavior from future account and World availability. Document both roster routes. |
| `docs/plans/game-services-s1-runbook.md` | Checked-in sanitized command sequence, credential mapping, preservation and recovery gates. |

## Open questions / assumptions

- **0007 live status remains unverified.** The release tag excludes it. The authorized ledger and schema inspection resolves this operationally without guessing or replaying SQL.
- The Star Sling lead must identify the accepted child-name revision before deployment. Plan against `93f2b6c`, whose Worker and migration bytes match `465c554`. Acceptance of the feature is distinct from validation of that branch.
- Assume the existing production sharing value is `family`, as reported after F3. If inspection differs, stop and report the exact preservation command to Skippy before proceeding.
- Assume the existing Star Sling vault credential can be placed under exclusive game-services operational custody. Its existing scoped Worker grant is preferable to widening the new staging token. Resolve any overlapping authorization before the transfer.
- Token enrollment remains a separate follow-up. The staging Worker may still be absent. Neither condition requires changing the product or widening S1.
- The implementation and all remote verification remain outstanding. This plan used read-only repository and Git inspection. No builds, tests, credential access, remote operations or production changes were performed.