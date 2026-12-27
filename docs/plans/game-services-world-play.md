# game-services world play (approved; Release 1 building)

## Amendment, 2026-12-27 (owner approval, Mailbox `star-sling-world-play-v3-1227`)

The owner approved the plan and mockups. This section overrides the Chosen scope and draft below. Source: Star Sling `docs/plans/star-sling-world-play.md`, "Owner approval" and "Release 1 service slices and API contract". Reviews and deploys still need Skippy's OK.

- **Release 1 (World off):** G1 `dk-98de62d3`, then G2 `dk-2873d237` with the public `InstallationStorage.credential`. G3 to G5 and the public start level ship with Release 2.
- **Support pages:** Star Sling only, GET and POST, no game selector or shared-account wording. This reverses the cut of support-form filtering below.
- **G2.4 publish:** dropped. Star Sling never calls `AccountSession.publish`.
- **Migration `0010`:** progress columns and the blocks table. Agree the G3 to G5 and start-level contract before it is final.
- **Owner asks added:** "Only new, server-checked games go public (harder to fake)". Start a public game at any saved level: "Yes". The server check stays invisible on every game: there is one game and no public or local mode.
- **Validation timing (Skippy ruling, 2026-12-27):** code sign-off does not wait for it. The two-phone staging baseline and comparison are due at the staging step and must PASS before any production deploy. Staging deploys need Skippy's OK; accounts stay off until the owner's Google client IDs exist.
- **Reviewed SHA for Star Sling:** `db1ae6a` (Release 1 service and Android library; sign-off PASS 2026-12-27, staging validation pending).

## Chosen scope

Written by the game-services lead, 2026-12-27, after the plan trimmer. It overrides the draft below. No build or deploy until the owner approves the world-play plan and mockups. No owner ask is cut.

| Item | Decision | Why |
|---|---|---|
| G1 switches (`dk-98de62d3`): `ACCOUNTS=off\|star-sling` plus `WORLD`, closed by default, test bindings rejected, served bindings and route probes checked | keep, in existing files | World cannot open without it. |
| G1 support-form game filtering; World admission moved ahead of authentication | cut; filtering returns at Math adoption | The served binding check already tells the modes apart. |
| G1 new account-capable rollback pin | cut; reuse the existing rollback and rehearse World-off | No new machinery. Restate if the Star Sling lead needs more for its S10. |
| G2 progress (`dk-2873d237`): union of owned ids, maximum level, omission keeps data, legacy digests unchanged | keep, as columns on `profiles`, not a new table | Same guarded write, restore and delete as the profile. |
| G2.4 publish visibility and removal (`family_names`, `removed_names`) | keep | Protects deletion; the Star Sling S2 asks for it. Drop only if its lead confirms no publish call. |
| Android `Preview` extension, new queueing for equipment changes, new sync or module files | cut | `AccountSession.save` already queues whenever called; keep one test. |
| One migration `0010` holding progress columns and the blocks table | keep | Design both before it ships; no populated-table rehearsal yet. |
| Populated-account-table rehearsal | defer to the next migration | Tables are empty. Add the new names to the inventory lists. |
| G3 report review (`dk-1167b4bf`) with stale-review precondition | keep; move the existing `world.mjs` moderation, one copy only | Operator path. |
| G4 rejected turns (`dk-7ef1728c`) including the refresh-failure distinction | keep as drafted | Real state write-back hazard. |
| G5 blocking and alias change (`dk-4c0f334c`) | keep the features; alias change reuses the enroll upsert, no replacement protocol | On the approved mockups. |
| Separate two-phone validation run here | cut; run once jointly with Star Sling, same metric and target | This repo has no screens. |
| Full Family adoption items (S2.5) | defer (star-sling `dk-8fac9a1a`) | Already deferred. |

Open check for the Star Sling lead before G2: does the app call publish, and will it compile the library as a separate module (which needs `InstallationStorage.credential` public)?

## Owner asks (verbatim)

**Approval required before any build or deployment.** Skippy must approve the Star Sling world-play plan and review its phone and portrait wall-board mockups. Blocking and self-service alias changes remain in scope. Removing either needs owner OK.

Source: Star Sling `docs/plans/star-sling-world-play.md`, chosen scope and Owner asks table, 2026-12-27.

| # | Owner's words (verbatim, with source) | Slice | Real-data acceptance check | Status |
|---|---|---|---|---|
| 1 | “Full world play (needs accounts)” — `dk-991b0719`, Mailbox, 2026-12-27 | G1–G5 | Two installed phones compete and see each other's earned scores and ranks. | kept |
| 2 | “This acct thing needs to be planned properly assuming a work wide audience. A person can play locally but needs an acct Google play to join the world eye and preserve their scores, an acct recovery section is needed.” — `dk-7fed9e04`, 2026-12-25 | G1–G2 | Play offline, then protect and recover earned progress independently through Google and a recovery key. | kept |
| 3 | “I had lorelei install star sling and typed her name in and it recognized her previos account. Which I am glad it did but it needs to not do that in the future” — `dk-a46cb855`, 2026-12-25 | G2 | A fresh installation using an existing household name acquires no history or account. Existing members retain their history. | kept |
| 4 | “I intend to reuse the same Account & Recovery setup planned for Star Sling in other apps too, including Math Hyperdrive.” — `dk-4f25f349`, 2026-12-26 | G1–G2 | Recover Star Sling players through the pinned library. At Math adoption verify separate earned progress under shared credentials. | kept |
| 5 | “That ask also applies to 13+ and kids names though.” — `dk-4f25f349` | G1, G2, G5 | Inspect actual traffic and another phone's World results across all age bands. No private names appear. | kept |
| 6 | “Essentially our own plugin becuase math hyperdrive will have family boards and world leader board aswell” — `dk-4f25f349` | G1–G5 | Exercise Star Sling Family, recovery and World. Repeat with independent memberships and rankings at Math adoption. | kept |
| 7 | “no shared screens its api and app internals only each app build its own screens to connect” — game-services `docs/plans/game-services.md`, owner ruling, 2026-12-26 | G1–G5 | Exercise the installed game's own screens against the pinned headless library. | kept |
| 8 | “Each device supports multiple players. Account recovery restores all players on that account, with their scores and progress.” — accounts plan, owner ruling 10 | G2 | Recover three independently played profiles, including matching names, onto a clean phone and compare acknowledged values. | kept |
| 9 | “A device identified as under 13 may join private family boards, but is excluded from the worldwide leaderboard, even when signed in.” — accounts plan, owner ruling 8 | G1, G5 | Correct an enrolled phone to Under 13. Family remains available and every World operation is denied. | kept |
| 10 | “Typed names stay on the device” — accounts plan, Mailbox, 2026-12-26 | G1–G2 | Type a distinctive child name, reconnect and inspect outbound requests and another member's roster. | kept |
| 11 | “Yes, follow the player” — Store unlocks, `dk-66784681`, Mailbox, 2026-12-26 | G2 | Unlock and equip different items for two players. Recover both on another phone without mixing collections. | kept |

## Goal

Complete the shared backend and Android contract for Star Sling's account release with World off, followed by independently authorized World activation. Preserve existing Family data and keep the plugin reusable by Math Hyperdrive.

Diagnosis: none (four planned feature items and completion of the shared service contract).

## Mode

**PLAN ONLY.** No implementation, builds, tests, deployment or Docket writes performed. The implementation belongs in game-services. Star Sling consumes a reviewed, pinned source revision and owns its screens.

The newer Star Sling chosen scope governs this handoff. It supersedes the older shared plan's deferral of blocking and its assumption that accounts would need no separate activation switch.

## Placement

`W/` = `src/worker/`, `C/` = `scripts/cloudflare/`, `K/` = `src/android/game-services/src/main/kotlin/com/dirtyredz/gameservices/`.

| Files | Responsibility |
|---|---|
| `W/index.ts`, new `W/accounts/availability.ts`, `W/accounts/{accounts,support}.ts` | Extract admission policy, permitted games, support exposure and cleanup gating. Retain existing authentication and consent implementations. |
| `wrangler.toml`, `C/{run,targets,deploy}.mjs`, new `C/serviceModes.mjs` | Validate deployment options once and carry them through config, upload, served-version inspection, probes and rollback. |
| `db/migrations/0010_star_sling_progress.sql`, new `W/accounts/starSlingProgress.ts`, `W/accounts/{saves,erasure}.ts` | Store and reconcile Star Sling progress separately from the generic profile and existing best-derived progression. |
| `W/pictures.ts`, `W/accounts/erasure.ts` | Complete explicitly linked Family publication and removal using existing roster and removed-name protections. |
| `C/{data,rehearse}.mjs` | Extend migration history, inventory and preservation checks to populated account databases. |
| `K/accounts/{PlayerSave,AccountSession}.kt`, new `K/accounts/StarSlingProgress.kt`, `K/sharing/InstallationStorage.kt` | Extend save and restore models and expose the existing serialized installation registrar to the host adapter. |
| `C/{run,world}.mjs` | Connect authorized report review and actions to the guarded runner. Keep Family moderation separate. |
| `K/world/WorldClient.kt`, `K/accounts/AccountClient.kt` | Dispose terminal submissions within the existing serialized operation and encrypted storage lifecycle. |
| New `db/migrations/0011_world_preferences.sql`, new `W/world/preferences.ts`, `W/world/{enrollment,ranking}.ts`, `W/accounts/erasure.ts`, `K/world/WorldClient.kt` | Implement the retained S9 private blocks and generated-alias replacement. |

Confirm migration numbering against the committed ledger before implementation. Preserve every historical migration byte. No new sync classes, shared screens, game registry or competitive scoring implementation.

## Sequence

### G1 — Closed service switches · essential · `dk-98de62d3`

Replace `TEST_ACCOUNTS` with `ACCOUNTS=off|star-sling`. Retain independent `WORLD=off|on`. Missing or invalid settings fail closed.

| Mode | Accounts | World | Behaviour |
|---|---|---|---|
| Family | off | off | Existing Star Sling v1/v2. Account and support routes return 404. |
| Accounts | star-sling | off | v3, help pages and account cleanup available. World returns 503. |
| World | star-sling | on | Existing authentication, age, consent and profile enrollment checks apply. |

Preserve `BOARD_SHARING=family` for releases. Keep committed local and staging defaults closed. Reject World without accounts, test bindings, unexpected games and incorrect environment-specific `GOOGLE_STAR_SLING` audiences in the runner. Filter both support form choices and submissions. Keep Math coverage through isolated test composition.

Verify the actual serving version and mode-specific routes, including World admission before authentication for distinguishable probes. Preserve existing deployment pins and add a verified account-capable rollback target.

**Acceptance:** All three modes behave as specified. Switching World off preserves Family, account recovery, deletion and cleanup.

**Fast gate:** Worker and Cloudflare suites.

### G2 — Personal progress and Family attribution · essential · `dk-2873d237`

1. Add one versioned Star Sling progress table keyed by immutable profile ID. Carry highest reached level, owned item IDs and equipped background, launcher and balloons. Preserve existing `progress` semantics and the 8,192-byte request limit.
2. Extend preview, attach, save and restore. Union owned IDs including unfamiliar ones, retain maximum reached level and accept the last supplied equipment selection. Omission preserves stored data. Keep legacy receipt digests compatible. Commit extension writes with the guarded profile revision and acknowledgement.
3. Extend Android `PlayerSave`, `Profile` and `Preview` through the existing pending-save machinery. Queue equipment and reached-level changes even when best is unchanged. Keep catalog interpretation in Star Sling.
4. **S2.4 needed.** `publishProfile` currently creates a picture and ownership link without `family_names`. Insert the unplayed roster entry atomically. During profile, game or account erasure, mark explicitly linked keys in `removed_names` before deleting attributable roster rows, pictures, reports and scores. Delete extension rows before profiles. Never infer ownership by spelling.
5. Expose the existing registration lock for Star Sling's current Family caller and `AccountClient`. Both use the same installation storage. Star Sling adapts its `SharingSession.checkCode` registration and replacement paths.
6. **S2.5 deferred** to Star Sling `dk-8fac9a1a`. `BoardNames.recents()` truncates to three only through shared `FamilyState`. The retained host picker does not consume it. Defer recents, form visibility, Family preference cleanup and Family upload test access together.

Extend migration inventories and rehearsal to prove preservation of existing account and World rows. The current rehearsal assumes those tables are empty.

**Acceptance:** Legacy saves round-trip, multi-player recovery preserves all acknowledged progress, concurrent edits retain ownership, explicit publication is visible before play, and stale writes receive 410 after attributable removal. Concurrent first registration creates one bearer.

**Fast gate:** Worker, migration and Android gates.

### G3 — Authorized report review · essential · `dk-1167b4bf`

Add guarded `world reports`, `world reset` and `world remove` operations to `run.mjs`. List reports joined to their current entry by game and target profile. Return only necessary review fields, excluding reporter identity and private names.

Reuse `world.mjs` moderation semantics through a pinned, parameterized D1 operation with atomic preconditions and cleanup. Require the reviewed game, target and alias still to match. Reset hides the preserved best until another alias is chosen. Remove clears the best and suspends the profile. Both invalidate attempts and reports.

**Acceptance:** An authorized operator reviews an actual report and applies either action. Stale review fails without partial changes. No public operator route exists.

**Fast gate:** Cloudflare command and migration suites, including atomic failure coverage.

### G4 — Terminal ranked rejection · essential · `dk-7ef1728c`

In `WorldClient.submit`, persist removal of only the submitted attempt on an actual submission response of 409 or 422, then propagate the rejection. Distinguish refresh failures inside `AccountClient.Operation.call` so disposal cannot restore invalidated session state.

Preserve matching-receipt checks, identical retries after lost replies, temporary failures, expiry, withdrawal and session invalidation. Retain legitimate local results independently.

**Acceptance:** A rejected turn stays absent after restart, sibling attempts survive, and temporary failures remain retryable. Rejection never grants a ranked unlock.

**Fast gate:** Android `fastCheck`.

### G5 — Retained World controls · essential · Star Sling S9

Deliver separately before World activation. Add game- and viewer-profile-scoped blocks, resolving targets privately through server identities. Apply filtering after global rank calculation. Support generated-alias replacement through the existing catalogue and collision checks, preserving best and suspension rules. Clear dependent preferences on withdrawal and erasure. Extend migration checks and the headless client.

**Acceptance:** A block affects only its viewer, remaining ranks stay unchanged, alias collisions fail safely, and successful replacement retains competitive progress. Public rows expose only alias, approved picture, best and rank.

**Fast gate:** Worker, migration and Android gates.

### G6 — Staging and release handoff · essential

After approval, deliver a reviewed SHA with accounts enabled and World off on `game-services-staging`. Obtain independent validator PASS before any production change. Repeat staging acceptance for G3–G5 before separately authorized World activation.

Rehearse World shutdown and compatible Worker rollback without rewinding D1. Preserve the S1 pins. The S1 Family-only rollback cannot be the normal recovery path once accounts open.

**Acceptance:** Both release boundaries have recorded staging evidence, authorized operations and a rehearsed rollback.

## Tests

| Location | Required coverage |
|---|---|
| `tests/worker/index.test.ts`, `tests/worker/accounts/{accountFixture,accounts,world,deletion}.test.ts` where applicable, new `availability.test.ts` | Closed defaults, invalid combinations, support GET/POST, cleanup, admission and game isolation. Update `accountFixture.ts` to apply new migrations. |
| `tests/worker/accounts/{saves,deletion}.test.ts`, new `progress.test.ts` | Legacy receipts, omitted fields, unknown IDs, conflicts, independent reached levels, all erasure scopes, board 0 and private-board publication, stale writes and unrelated history. |
| `tests/worker/accounts/{ranking,attempts,world}.test.ts`, new `preferences.test.ts` | Alias changes, blocking, tied ranks, outside-top-100 own rank, withdrawal and privacy. |
| `tests/cloudflare/{commands,cutover,data,migrations}.test.mjs` | Parsing, binding drift, probes, pins, populated upgrades, unusual staging order, report review, failed preconditions and rollback. |
| Mirrored JVM `accounts/AccountClientTest.kt`, `sharing/SharedInstallationTest.kt`, `world/WorldClientTest.kt` | Save persistence and recovery, concurrent registration, preferences and retry disposal. Reverse the current assertion that a rejected 422 remains pending. Cover 409, restart, sibling attempts, refresh failure and temporary responses. |

Automated tests use disposable local databases, synthetic identities and injected transports. Never access production, vault credentials or real secrets.

## Verification

After approval, from the repository root with Node 22.22.1 and a populated offline cache:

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

`npm run deploy` is the offline bundle check. Android runs on ANU only. Sync committed HEAD through `anu_sync`, wait for success, then `anu_run` with that SHA and `fastCheck`. Queue one heavy job at a time.

Only the assigned operator runs remote commands through `node scripts/cloudflare/run.mjs`, previewing first without `--live`. Use the single vault credential `GAME_SERVICES_CF_TOKEN`. Verify pinned targets, ledger, private export, bookmark, preservation inventory and served version. Production requires clean `main` matching `origin/main`, staging validator PASS and explicit release authorization.

## Validation

Independent `validator` under `agents/validator.md`. Record the pre-change service and app SHAs and serving version before developer dispatch.

- **Claim:** Protected recovery preserves earned player progress, World excludes ineligible players and private names, rejected turns stop retrying, and moderation and independent shutdown work.
- **Metric:** Incorrect restored fields, unauthorized accesses, leaked names, resurrected entries, repeated terminal submissions and lost legitimate results, in counts.
- **Method:** On `game-services-staging`, use two independently installed phones, approved staging credential exchanges and actual gameplay. Recover three distinct profiles through each credential route. Publish and erase an attributable entry on an occupied board. Exercise age correction and inspect redacted traffic. Compete, block, rename, report, moderate and withdraw. For a real 409, finish offline on phone A, withdraw and re-enroll the same profile on B, reconnect A and restart it. Finally disable World and verify recovery and Family still work. Use independent consumer observations without inserted scores or producer evidence.
- **Runs:** One per SHA per deterministic scenario.
- **Target:** Zero incorrect, unauthorized, leaked, resurrected, repeated or lost results. All intended operations succeed.
- **Baseline:** pending

## Docs

- `docs/API.md` — service modes, save extension, roster publication, terminal responses and World preferences.
- `docs/ARCHITECTURE.md` and `docs/DECISIONS.md` — admission boundaries, profile attribution, progress reconciliation and release sequencing.
- `docs/FEATURES.md` and new `docs/PRIVACY.md` — actual availability, protected data, child restrictions, reporting and reviewed deletion.
- `CLAUDE.md` — guarded activation, staging PASS and rollback requirements.

## Open questions / assumptions

- Skippy assigns the operator, support owner and moderation reviewer. Google audiences, privacy review, backup expiry and alias catalogue approval precede activation.
- G5 remains required by the newer chosen scope. Its separate Docket item must be recorded through `dk` before implementation. No ID is assumed.
- Closed-family under-13 recovery retains the existing provisional policy. Under-13 World access is always denied. Math remains closed pending its own adoption and competitive rules.
- Reusing `removed_names` prevents stale resurrection at the cost of automatic reuse of the removed board name.
- The handoff records both databases through 0009. Verify live ledger and version evidence independently. Docket returned `DOCKET_NOT_A_REPO` in this sandbox, so the four IDs and scopes were verified against their item bodies directly.