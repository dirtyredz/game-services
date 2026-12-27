## Owner asks (verbatim)

All four asks are kept. **Owner approval is required** before enabling cross-game identity and family sharing for real households. The latter follows Math Hyperdrive’s existing planning direction but expands the privacy boundary of Star Sling.

| # | Owner's words (verbatim, with source) | Slice | Real-data acceptance check | Status |
|---|---|---|---|---|
| 1 | "I intend to reuse the same Account & Recovery setup planned for Star Sling in other apps too, including Math Hyperdrive." — Owner, 2026-12-26, task brief | G4–G6, G10 | Protect several players with genuinely earned progress in both installed games. Recover on replacement phones through the shared account service, compare every acknowledged save and revoke the original installations. | kept |
| 2 | "That ask also applies to 13+ and kids names though" — Owner, 2026-12-26, task brief | G2–G5, G10 | On both games, an adult adds a family nickname. A child installation selects it before its first turn, earns a score and reconnects. Inspect actual requests and another member’s roster. A locally typed sentinel never leaves the child installation. | kept |
| 3 | "Essentially our own plugin becuase math hyperdrive will have family boards and world leader board aswell" — Owner, 2026-12-26, task brief | G2–G3, G7–G10 | Two households join private boards and complete ranked turns in both games. Compare standings, ties and individual ranks on independently installed clients. Verify household isolation and that neither game inherits the other’s scores or World enrollment. | kept |
| 4 | "Why not have a new lead build out this shared plugin now handling everything from db creation to the api inside the app" — Owner, 2026-12-26, task brief | G1–G10 | Provision an empty isolated D1, apply the complete migration chain, deploy the packaged Worker and install both consumers from their pinned library dependency. Complete registration, joining, play, recovery and deletion through their actual screens. | kept |
| 5 | "no shared screens its api and app internals only each app build its own screens to connect" — Owner, 2026-12-26, Mailbox answer | S2, S6 | The published library contains no screens; each game builds and runs its own screens against it. | kept |

Acceptance uses synthetic households and identities on isolated staging, with records earned through actual gameplay and observed through independently installed consumers. Constructed score rows, producer assertions and fixture screenshots cannot establish acceptance. Existing production history receives a separate, private preservation audit during authorized cutover. Tests never access production or real secrets.

## Chosen scope

**Owner ruling, 2026-12-26 (Mailbox answer, verbatim):** "no shared screens its api and app internals only each app build its own screens to connect"

This overrides the draft and the slice table below wherever they mention shared screens:

- The plugin is the Worker API, the database and a headless Android library (API client, sessions, storage, sync, age/name/family policy). No Compose screens, `ServiceTheme`, `ServiceHost` or `A/ui/` (G3 table and exit, `A/ui/*` placement rows).
- Each game builds its own screens in its own repo. Star Sling keeps its screens and builds account and recovery screens from its approved `accounts-*.html`; Math Hyperdrive designs its own under `dk-1d117372`.
- S0 is closed: `docs/mockups/` is reference for the game teams only, nothing in it is built here.
- The public deletion-request web page stays in S4: the API service serves it, it is not an app screen (lead reading of the ruling).
- Defaults pending the owner (not answered): family membership is per game with explicit join; under-13 devices may hold a recoverable account within the closed family only, never World.
- The library's public API must expose everything a game needs to build its own screens, delivered with the slice that adds the behaviour: age band and correction, nickname rules and validation, picked-name lists, recovery and devices (S3), family create/join/invite/moderate (S2), world opt-in (S5), deletion (S4).

Lead decision after the plan trimmer, 2026-12-26. It overrides every section below; where the draft and this section disagree, build this. Nothing is built yet.

**Binding acceptance besides the four asks:** the Owner asks table and Chosen scope in `star-sling/docs/plans/star-sling-accounts.md` (all players restored on recovery, under-13 never on World, equal board powers, deletion rows 12-15), and that repo's later under-13 name and child name rulings.

**Slices, in order**

| # | Slice (draft section) | Contents | Why |
|---|---|---|---|
| S1 | Move the Worker (G1 + G2) | After Star Sling release 1 cutover: Worker, migrations (same bytes) and `scripts/cloudflare/` move here largely as they are. Empty-D1 to full chain proven on staging, live preservation gate, one transfer of deploy authority. `/v2` stays as the family API. | One authority, lowest risk to live data. |
| S2 | Android library (G3) | Age, names and family behaviour move into the module; Star Sling consumes it, with upgrade-over, database preservation and child-sentinel checks. Ships with S3 to S4, no separate release. | Both games need it. |
| S3 | Accounts, recovery, saves (G4 + G5.1-3, 5) | Google or recovery key, profile attachment, all players restored, device revocation, rotating refresh credentials, sign-out everywhere, key rotation (approved A6/A7). | Star Sling release 2. |
| S4 | Deletion and release 2 (G6) | In-app delete, a public deletion-request page (no web sign-in), published privacy notice, immediate D1 batch delete, stale-upload rejection. | Release 2, Play deletion rules. |
| S5 | World (G7) | Opt-in, word-builder, server-checked ranked attempt, top 100 plus own rank by indexed query, report and operator removal. | Ask 3. |
| S6 | Math Hyperdrive adoption (G10) | Kept; its detail gets its own plan under `dk-1d117372` when it starts, including game scoping of family boards. | Asks 1 to 3 are checked on both games. |

**Parallel build (amended 2026-12-26, Skippy: owner wants the plugin ASAP).** S1 gates only Star Sling's live database and deploy authority. Now:

- Wave 1: (a) Worker import: copy Star Sling's Worker, migrations (same bytes), tests and `scripts/cloudflare/` here from a recorded commit, re-pinned at cutover; (b) headless family, age and name behaviour in the library (S2).
- Wave 2: accounts, recovery and deletion API (S3, S4), World API (S5) on (a); account and World client on (b).
- Tests run locally (miniflare/wrangler local) and on a game-services staging D1, synthetic data only, never Star Sling live. Android compiles on ANU only.
- Validation: the new account, deletion and World behaviour has no pre-change build, so its baseline is "capability absent". The family preservation baseline is still measured before the S1 live cutover.

**Amendments to the draft**

| Item | Call | Why |
|---|---|---|
| Maven publication, tagged archives, digest manifest, release CI, remote runner | cut | A source copy pinned to a game-services SHA under each game's `vendor/game-services/`, updated by one sync script, builds offline and keeps `git archive` working. |
| `bootstrap.mjs`, D1 REST creation, `provision-services.ps1` | cut | A small `create` path in the existing runner covers the empty-D1 proof. |
| `/v3` family API, legacy translation layer, game registry, `family_players` identity mapping | cut | `/v2` already works; `/v3` is only accounts and World. New account, save and World tables carry a game id from the start; account-to-entry links point at existing board/name keys. |
| Splitting the Worker into about 30 files during the move | defer | Split a file when a slice grows it. |
| Three new admission switches, five-stage rollout | cut | Keep `BOARD_SHARING`; add one World switch with S5. |
| Separate Google SDK module | defer | No audience ruling needs it yet. |
| Parent accounts and consent receipts (G5.4) | defer (`dk-b60a849c`) | Adult-device name setup stays. No outside household joins before a privacy, consent and SDK review. |
| Erasure job queue, tombstones, score-frequency counts, player blocking, load budgets and alerts | cut / defer | Not needed at this scale. |
| Play packaging (G8.4) | defer | Star Sling release 4, its own plan. |
| Separate sample consumer (G9) | cut | Math Hyperdrive is the proof. |
| G11 extensions | defer | Draft already marks them optional. |
| Fast-gate duration validation; `API`, `MIGRATION`, `OPERATIONS`, `SECURITY` docs | cut | Time the gate; use the standard doc set plus `ADOPTION.md` and `PRIVACY.md`. |

**Kept unchanged:** exact historical migrations, private export and Time Travel bookmark, before/after inventory comparison, rollback rehearsal, legacy wire-format tests, the three product validations (baselines measured before the first developer dispatch of their slice).

**Open for the owner (defaults apply until answered; neither blocks S1 or S2)**

1. Does a family board span games? Default: the account and recovery are shared, board membership is per game and joining in a second game is explicit.
2. May an under-13 device hold a recoverable account in release 2? Default: yes within the closed family, as Star Sling's approved plan has it; no outside households before the consent review.

## Goal

Build one independently versioned Android library and Cloudflare Worker service that own accounts, recovery, device-age policy, family names, private boards and World competition. Adopt Star Sling’s existing service and player history in place, build its release 2 accounts here, then introduce Math Hyperdrive as the second consumer without rebuilding these features.

Diagnosis: none (new shared product and planned extraction, with no reported defect under investigation).

## Placement

### Source baseline and controlling decisions

Read on 2026-12-26.

| Repository | Revision | Relevant state |
|---|---|---|
| `game-services` | `b5d054d` | Parallel onboarding has supplied the provisional layout and gate. No product implementation. `dk-abdc877c` owns this feature. |
| `star-sling` | `0c7034445f98fb7574d1c98659479d2a5175652f` | Release 1 candidate, 0.1.13 code 14, includes family boards, su13 and provisional-history fixes. Through migration 0006. Extraction ticket `dk-4f25f349`. |
| `star-sling`, `work/dk-a81c9954/s1` | `465c5544a1daf2f73f6a8392eac173a0b38e800d` | Separate parent-entered roster implementation, `0007_family_names.sql`, `roster.ts` and Android consumers. Read alongside main. |
| `astro-math` | `0bbff325e7c92c94b62ad2f4b22cc8acf4608a5d` | Offline Math Hyperdrive. Version file still 0.1.8, code 9, while 0.1.9 is in flight. Adoption ticket `dk-1d117372`. |

Re-pin the actual shipped revisions and migration history at G2 and G10. Neither in-flight release changes under this plan.

The following decisions bind implementation. Apply the chosen-scope amendments and subsequent owner answers ahead of contradictory draft sections in `star-sling-accounts.md`, `star-sling-family-boards.md`, `star-sling-private-boards.md`, `star-sling-under13-names.md` and `star-sling-child-names.md`.

1. Guest play starts immediately, offline, without registration or sign-in. Multiple players per device remain supported.
2. Google **or** a recovery key creates and recovers an account, with equivalent functionality wherever Google is permitted. Recovery restores every player belonging to the account and their acknowledged progress.
3. Age applies to the installation. The approved bands are Under 13, 13–17 and 18+. Adding a child’s name never changes the adult device’s eligibility.
4. Under-13 installations can join Family using picked catalogue names or existing board players. Locally typed names stay local. World is excluded even when signed in.
5. An admitted adult device can add a first name or nickname before gameplay. Preserve the current setup model until parent authority exists, then adopt the follow-up in `dk-b60a849c`.
6. One active board per installation. Membership comes through an existing member’s invitation. All members have equal board powers and may play any shared name. No creator privilege, individual play grants or automatic admission by spelling.
7. A board survives its creator leaving or deleting their account. A replacement device requires another member’s code. Board membership grants no personal-save ownership. Player deletion removes their entries while preserving the board.
8. Preserve the existing family, including Lorelei’s link, wall roster, spelling, pictures and scores. Refused legacy verification retains history and permits retry. A grown-up can correct an Under-13 answer. The deferred old-history view remains `dk-92dcda1b`, with its underlying data preserved.
9. Star Sling’s 18 catalogue IDs and shared names are permanent. Unchosen pictures retain the original modulo-12 fallback. Equal canonical names on a shared board intentionally share a best and picture.
10. World requires sign-in, separate opt-in, reviewed generated aliases, an independently earned competitive best, a bounded leading page and own rank. Ranked progression advances only after server acknowledgement.
11. The owner accepted a 30-day active-system deletion target and the existing Star Sling mockups. New shared flows, changed layouts and Math Hyperdrive’s styling require approval before implementation.
12. Preserve the current phone and Family HQ distribution, signing identities and guest behavior. Credentials, account management and World stay off the wall.

**Documentation drift.** Star Sling’s `CLAUDE.md` still says no accounts. The accounts draft’s individual grants, earlier level formula, exclusive owner powers, old picture catalogue and proposed 0007 identity migration have been superseded. Its older deployment instructions reference FCC. The enrolled Star Sling Cloudflare runner replaces that path. Main’s architecture describes scored-only roster discovery because the child-name branch has not landed. Treat the integrated release and its ledger as authoritative.

### Packaging and deployment

| Decision | Design and tradeoff |
|---|---|
| Android consumption | Publish `com.dirtyredz.games:game-services:<version>` as an Android library with Maven metadata. Tag releases with source SHA, API compatibility and SHA-256 manifest. Distribute a versioned [folder-based Maven repository](https://developer.android.com/build/publish-library/upload-library) archive and pin the verified dependency under each consumer’s `src/android/vendor/game-services/`. This permits isolated, offline ANU builds and Star Sling’s existing `git archive src/android` measurements. Binary snapshots add repository weight, but remove checkout coupling and private registry credentials. No sibling-directory composite build or submodule. |
| Worker consumption | One deployable TypeScript Worker package maintained here. Games consume its HTTPS contract. Keep the existing Star Sling hostname and published routes, add `/v3` for shared features. One deployment gate prevents independent implementations diverging, at the cost of a shared outage and coordinated rollback boundary. |
| Database | One D1 per environment, shared by the games. Adopt Star Sling’s existing production and staging databases in place. New installations of the service can create an empty D1 and migrate it. Additional games require an approved game registration and rules adapter, without another database. |
| Identity | One account and one family identity across games, following `astro-math` S5. Each application installation explicitly enrolls, accepts its own permissions and obtains its own credentials. Family participation in another title requires an explicit approved join or enable flow. No automatic roster disclosure. |
| Game data | Separate progress, pictures, Family results, World aliases, competition rules, receipts and ranks by game. Host games own original artwork, scoring and progress formats. Shared storage and authorization remain inside the plugin. |

### Shared repository files

`W` = `src/worker/`. `A` = `src/android/game-services/src/main/kotlin/com/dirtyredz/gameservices/`. Each grouped filename below denotes a separate responsibility. Keep implementation files below approximately 800 lines.

| Path | Responsibility |
|---|---|
| `package.json`, `package-lock.json`, `tsconfig.json`, `wrangler.toml` | Worker dependencies, typechecking, local migration, offline bundling, D1 binding and deployment configuration. Extend onboarding’s existing tools. |
| `db/migrations/0001_scores.sql` through the integrated `0007_family_names.sql` | Exact historical Star Sling SQL, including both distinct 0005 files. Preserve filenames, order and bytes. |
| `db/migrations/NNNN_game_enrollment.sql`, `NNNN_family_players.sql`, `NNNN_accounts.sql`, `NNNN_personal_saves.sql`, `NNNN_privacy.sql`, `NNNN_world.sql` | Additive schema changes in release order. Allocate actual consecutive numbers after reconciling the shipped ledger. |
| `W/{index,routes,requestBody,responses}.ts` | Worker entry, versioned routing, bounded decoding and response policy. Extract routing from Star Sling’s `index.ts`. |
| `W/access/{devices,limits,authorization,eligibility}.ts` | Separate device authentication, abuse limits, resource authorization and installation eligibility. Extract Star Sling’s `access.ts`. |
| `W/family/{membership,invitations,terms,names,roster,standings,pictures,moderation}.ts` | Extract `boards.ts`, `names.ts`, `scores.ts`, `pictures.ts`, `moderation.ts` and branch `roster.ts`. One implementation of board authority, setup and safety. |
| `W/legacy/starSling.ts`, `W/games/{registry,starSling,mathHyperdrive}.ts` | Legacy route translation and trusted game-specific rules. Extract Star Sling timing validation from `scores.ts`. Add Math rules at G10. |
| `W/accounts/{accounts,google,recoveryKeys,sessions,devices,profiles,saves}.ts` | Credential verification, recovery, revocable sessions, linked installations, personal ownership and save synchronization. |
| `W/privacy/{consent,parentAuthority,deletion,retention}.ts`, `W/web/deleteAccount.ts` | Consent records, approved adult authority, erasure jobs, retention and the public deletion-request page. |
| `W/world/{enrollment,aliases,attempts,ranking,moderation}.ts`, `W/maintenance.ts` | Competitive participation, validated runs, bounded ranking and moderation. Scheduled expiry, erasure and reconciliation. |
| `scripts/cloudflare/{run,targets,bootstrap,data,inventory,deploy,moderate}.mjs` | Port Star Sling’s guarded runner. Extract inventory from `data.mjs`. Separate fresh database provisioning from normal operations. |
| `scripts/owner/{provision-services,configure-google}.ps1` | One-command, dry-run-capable owner-only provisioning steps using the existing `owner-run.ps1`. Keep attended provisioning out of routine agent operations. |
| `src/android/{settings.gradle.kts,build.gradle.kts,gradle.properties,gradle/libs.versions.toml,gradlew,gradlew.bat,gradle/wrapper/}` | Standalone Gradle build aligned with both consumers. |
| `src/android/game-services/{build.gradle.kts,consumer-rules.pro,src/main/AndroidManifest.xml}` | Android library, Maven publication, dependency metadata and minimal manifest. Use min SDK 26, compile SDK 36, JVM 17 and the consumers’ compatible Kotlin/Compose toolchain. |
| `A/{GameServices,GameConfig,GameAdapter}.kt` | Public entry, trusted deployment/game configuration and host callbacks for progress, competition, pictures and navigation. |
| `A/installation/{Installation,InstallationStore,AgePolicy,SharingScope}.kt`, `A/network/{WorkerTransport,ApiErrors}.kt` | Extract `BoardStore.kt` and transport from `ScoreApi.kt`. Own installation state, permission boundaries and request cancellation. |
| `A/family/{FamilyApi,FamilyRepository,Membership,NamePolicy,Roster,Moderation}.kt`, `A/sync/{SyncCoordinator,PendingWrites,ScopeTransition}.kt` | Extract shared logic from `SharingSession.kt`, `ScoreRepository.kt`, `BoardApi.kt`, `SharedNamePolicy.kt` and picture synchronization. Keep host storage through a narrow adapter. |
| `A/accounts/{AccountApi,CredentialStore,GoogleSignIn,RecoveryKey,AccountRepository,SaveRepository}.kt`, `A/privacy/{Consent,Deletion}.kt` | Explicit authentication, protected storage, multi-player save attachment and account lifecycle. Isolate Google dependencies in `src/android/game-services-google/` if a consumer’s reviewed audience requires excluding the SDK entirely. |
| `A/world/{WorldApi,WorldRepository,WordBuilder,RankedAttempt}.kt` | Enrollment, generated aliases, competitive state and acknowledged results. |
| `A/ui/{ServiceTheme,ServiceHost}.kt`, `A/ui/{age,family,names,accounts,recovery,privacy,world}/` | Reusable Compose screens, each screen in its own named file. Theme and navigation contracts live separately from domain policy. |
| `src/android/releases/{package,verify}.mjs`, `anu.commands.json`, `.github/workflows/android-library.yml` | Produce and verify immutable library releases, run remote gates and publish trusted tag artifacts. |
| `docs/mockups/{accounts,family,names,world,privacy}-*.html` and matching `.png` | Owner review sheets for phone, desktop and applicable wall states. |

Add the Cloudflare scripts, operational tests, release tooling and CI homes to `STRUCTURE.md` before their first implementation slice. Keep product code inside the provisional source roots. No onboarding work belongs to this plan.

### Consumer changes, later

| Repository | Files and extraction |
|---|---|
| Star Sling | `src/android/{settings.gradle.kts,gradle/libs.versions.toml,app/build.gradle.kts,vendor/game-services/}` consume the pinned library. `app/src/main/AndroidManifest.xml` retains host-owned configuration and backup exclusions. |
| Star Sling | Under `src/android/app/src/main/kotlin/com/dirtyredz/starsling/`, introduce `services/{StarSlingAdapter,LegacyInstallation,StarSlingStorage,StarSlingTheme}.kt`. Reduce `session/{StarSlingApplication,SharingSession,GameViewModel}.kt` to application initialization, game lifecycle and adapter coordination. |
| Star Sling | Migrate shared behavior from `sharing/{BoardStore,BoardApi,BoardScreen,FamilyPlayers}.kt`, `players/{PickedName,SharedNamePolicy,NameScreen,PicturePicker,PictureRepository}.kt`, `scores/{ScoreApi,ScoreRepository,BoardNames,LeaderboardScreen}.kt`, `settings/{SharingControls,SettingsScreen,SettingsHost}.kt`, `StarSlingApp.kt` and `results/ResultScreen.kt`. Remove superseded implementations once compatibility tests exercise the library. Keep `PlayerPicture.kt`, art, `ScoreSchema.kt`, `ScoreStore.kt`, `ReachedLevels.kt`, backgrounds, game rules and FCC lifecycle host-owned. |
| Star Sling | Retire its duplicate `src/worker/`, migration authority, Cloudflare runner and corresponding server tests after ownership transfers. Update `scripts/android/{measurement.mjs,measurement.test.mjs}`, `anu.commands.json`, release workflow and release provenance to include the pinned dependency. |
| Math Hyperdrive | Later update `src/android/{settings.gradle.kts,gradle/libs.versions.toml,app/build.gradle.kts,vendor/game-services/}`, app manifest and `anu.commands.json`. Add `services/{MathHyperdriveAdapter,MathProgress,MathTheme}.kt` beneath `com/dirtyredz/astromath/`. Adapt `MathApp.kt`, `session/{GameViewModel,RunCommit}.kt`, `storage/GameDatabase.kt`, `hub/ShipHub.kt`, `players/{PlayerPicker,PlayerEditor}.kt` and `results/Results.kt`. No Worker or independent account implementation in this repository. |

### Data and authority

Use opaque identifiers for new persistent identities. Bind every protected query and mutation to a server-validated installation, session and applicable enrollment.

| Data | Keys and authority |
|---|---|
| Installations and game enrollment | Preserve `devices.id`, token hashes and revocations. Associate each installation with one game, device-age eligibility, terms, policy version and approved purposes. Existing devices initially belong only to Star Sling. |
| Families | Preserve `boards` and `board_members`. Add explicit board/game participation and scoped roster exposure. Keep one active family per installation. An account session alone cannot join a board. |
| Family players | Stable family-player ID mapped to the existing board/canonical key and game visibility. Preserve display spelling, roster-only and picture-only records. Separate attributable personal links from shared-name authority. |
| Accounts | Random account ID, unique verified credentials, revocable installation sessions, rotating refresh credentials and recovery-key verifiers. Avoid storing provider emails and profile photos. |
| Personal saves | Account-controlled profile IDs, per-game enrollment, rules version, compatible maximum, progress payload, picture revision and last acknowledged save. Never infer ownership from spelling, private membership or downloaded standings. |
| Privacy | Versioned consent receipts by purpose, installation, game and responsible authority. Record withdrawal, erasure state and retention deadlines. |
| World | Game, competition, rules version, profile, reviewed alias IDs, accepted best and tied rank. Single-use attempt authorizations and idempotency receipts. No private names or household information in World responses. |

Keep the legacy Star Sling tables authoritative for its existing Family data throughout compatibility. New mappings reference those rows. This retains some game-specific storage inside the shared service, deliberately avoiding a risky second writable copy during adoption.

## Sequence

### G1 — Package the service and establish its contract — **essential**

1. Establish the standalone Kotlin library build, host adapter, versioned Worker entry and offline fixture configuration. Publish a first locally consumable Maven archive and verify its metadata from an isolated consumer build on ANU.
2. Define the `/v3` contract and compatibility matrix in `docs/API.md`. Keep `/v1/devices`, all `/v2` board, score, picture, terms and moderation operations reserved for Star Sling.
3. Add guarded empty-D1 provisioning using the [D1 creation API](https://developers.cloudflare.com/api/resources/d1/subresources/database/methods/create/). Require an explicitly approved fresh target, refuse collisions and record the returned identity before subsequent operations. An existing pinned database must never be recreated.
4. Provide independent switches for new enrollment, family admission and World publication. Recovery, deletion and existing authorized access must survive unrelated shutdowns.
5. Establish product privacy boundaries and commission G3 mockups immediately. No consumer release changes.

**Exit:** A clean isolated deployment can migrate from empty, serve its contract and be consumed by the packaged library. Production remains untouched.

### G2 — Extract Star Sling’s Worker and preserve its data — **essential**

Covers the integrated family release, A1–A4 and `dk-4f25f349`.

1. Wait for the Star Sling lead’s release-1 cutover. Reconcile the actual release tag, approved member review, Worker source, deployed configuration and D1 ledger. Integrate the child-name branch only from its accepted revision.
2. Import the exact historical migrations. Preserve `0001_scores`, `0002_devices`, `0003_shots`, `0004_level_scores`, both `0005_player_pictures` and `0005_widen_player_pictures`, `0006_private_boards` and the actual 0007 roster migration. Never replay 0006’s non-revoked-device seed. If 0006 is still held, leave the live transition with the release-1 lead.
3. Extract the Worker modules and exercise the existing Star Sling contract against the packaged implementation. Preserve the 1,024-byte legacy bodies, timing versions, exact field counts, pre-totals projection, separate picture PUT, token hashes, request limits, cron and no-store behavior.
4. Add game enrollment and family-player mappings without replacing `shot_scores`, `board_scores`, `family_names` or `player_pictures`. Map the union of existing keys, retaining `extra_id`, hidden/removal state, reports, terms and membership. Never create scores for unplayed names.
5. Preserve 8-character, digest-only, 15-minute, single-use invitations, rotation, throttling, check-before-acceptance and atomic redemption. Derive board access from membership. Keep the 32-name union, NFC/lowercase matching and existing filter exceptions. Enforce setup’s stricter 2–12 Latin-letter limit on both board types.
6. Add `/v3` family operations using server-checked game participation, eligibility and stable player references. Restrict legacy routes to Star Sling and prevent upgraded installations from bypassing new restrictions through older mutations. Keep old clients compatible within their existing authorization boundary.
7. Rehearse staging migration and rollback before transferring deployment authority. Preserve `BOARD_SHARING=off|family|on` semantics. `off` disables admission while existing members can still sync. It is insufficient as a maintenance switch.

**Live preservation gate:** Use the approved guarded runner in a quiet window. Take a [Time Travel bookmark](https://developers.cloudflare.com/d1/reference/time-travel/) and full private export outside Git. Compare pre/post inventory counts and individual canonical keys, spelling, bests, picture columns, roster, membership, terms, reports and removals. Include the owner’s existing family and wall-board checks. Never copy the export to staging.

On mismatch, stop admission and writes, retain the last compatible restricted Worker and restore only through the rehearsed procedure. Reconcile intervening accepted changes, including higher bests and deletions. Never restore an unrestricted Worker over migrated data. Transfer deployment ownership once, with no competing writers.

**Exit:** Existing Star Sling clients continue against the plugin-owned Worker without an APK update or lost history.

### G3 — Approve shared screens and extract Family Android behavior — **essential**

The mockup work can proceed alongside G1–G2. Owner approval precedes construction of each affected UI group.

| Review group | Required phone and desktop mockups |
|---|---|
| Entry and age | Immediate local play, optional online entry, neutral three-band age choice, skip, adult-controlled correction, sharing switch and consent states. |
| Family | Device/Family/World navigation, create, check code, safety and terms, join, invite, membership loss, leave and pending-save warning. |
| Names | Adult first-name or nickname setup, validation, full board, existing player, picture-name grid, unplayed roster, report, hide, unhide and removal. |
| Account | Settings → Account & recovery, Google or key, key creation and confirmation, player selection, attachment preview, picture conflict, save state and last synchronization. |
| Recovery | Replacement device, reinstall, wrong Google account, key entry, all-player restoration, device list, revoke, sign out everywhere, rotate key and no-credential support. |
| Privacy and deletion | Parental controls, consent withdrawal, delete player, leave board, remove one game’s participation, delete shared account, consequences, confirmation and public deletion page. |
| World | Explicit enrollment, themed word-builder, ranked start, offline/pending/rejected results, leading page, own rank, report, block, withdraw and alias reset. |

Also provide portrait 1080×1920 wall previews and applicable landscape states. Show the safe Family subset without credential or World controls. Reuse Star Sling’s approved `accounts-*.html` visual direction. Supply game-specific colour, typography, shape, icon, picture renderer, terminology and word-bank tokens through `ServiceTheme`. Games cannot override authorization or privacy rules.

After approval:

1. Extract installation, age, membership and synchronization coordination. Retain Star Sling’s existing `device` preferences and SQLite files through its adapter. Preserve legacy flags, selected tab, provisional state, terms, enabled state and token.
2. Preserve `scores.db`, `local.db`, `board-<id>.db`, all schema-8 rows and older upgrade paths, pending metadata, remembered order, level and background preference suffixes. Under-13 Family always uses a board database, including `board-0.db`. Never open the Device databases for that purpose.
3. Extract `canPlay` policy and apply it to typed entry, keyboard submission, picture selection, standings, replay and queued writes. Under-13 uploads may reference only approved catalogue identities or confirmed family players. Recheck on reconnect and age changes.
4. Preserve adult setup through `POST /v2/board/name` and opt-in `GET /v2/scores?totals=1&roster=1` during compatibility. Confirm the union of scored and unscored names. Only earned scores enter rankings and recents, including genuine zeroes.
5. Close the originating sharing scope and drain outstanding work before switching. Retain non-cancellable completed-turn commits, coalesced event-driven refresh, hidden rows, provisional retry and permanent removal barriers. Preserve the distinction between temporary absence and explicit 410 removal.
6. Replace Star Sling callers with the pinned library. Preserve the FCC three-minute idle exit, return behavior, game scoring, background and level storage. Release an in-place upgrade before activating accounts.

**Exit:** Star Sling’s plugin-backed family release matches the real release-1 experience, under-13 restrictions and preserved history.

### G4 — Build shared eligibility, authentication and protected saves — **essential**

Star Sling release 2, A5–A6. Implement here first.

1. Introduce explicit installation/game eligibility and purpose-specific consent. Unknown or skipped age stays local. No provider initialization on guest startup. Re-evaluate eligibility on correction, withdrawal, account switch and application enrollment.
2. Add `/v3/auth`, `/v3/accounts`, `/v3/profiles` and `/v3/saves` operations. Distinguish registration, explicit enrollment and recovery. Bind the request to the allowed application audience and installation.
3. Implement deliberate [Credential Manager Google sign-in](https://developer.android.com/identity/sign-in/credential-manager-siwg-implementation). Use a server-issued single-use nonce, validate signature, issuer, configured audience, expiry and nonce, and bind the verified [provider subject](https://developers.google.com/identity/gsi/web/guides/verify-google-id-token). Wrong-account recovery must offer switching before creating anything.
4. Offer a cryptographically random, human-transcribable recovery key with checksum, printable presentation, protected server verifier and saved-key confirmation. Google users can add a backup key. Never persist plaintext keys or include them in logs.
5. Issue short-lived scoped access credentials and rotating refresh credentials. Protect Android secrets with Keystore-backed storage and exclude them from backup. Require fresh authentication for destructive actions and credential changes.
6. Let users expressly attach selected local profiles. Preview compatible bests and picture conflicts. Preserve higher compatible progress and revision-aware edits. Never bulk-upload recents, assume ownership of existing family names or silently merge duplicate accounts.
7. Add idempotent save acknowledgements, pending state and last successful save time. Retain local-only progress above Star Sling’s sharing ceiling. Keep game-specific progress validation in its adapter.

**Exit:** A phone can protect several locally earned profiles and resume offline play. Keep public enrollment disabled until G5–G6 pass.

### G5 — Recover accounts and complete child privacy controls — **essential**

Star Sling release 2, A5–A7.

1. Recover all applicable saved profiles onto a new installation using either permitted credential. Require explicit participation before exposing another game’s saves. Explain the difference between acknowledged saves, device-only history and unsent progress.
2. Implement linked-device inspection, lost-device revocation, sign-out everywhere and key rotation. Invalidate outstanding sessions and prevent refresh or stale writes. Remove the lost installation’s board access through the corresponding protected action. Rejoining on a replacement still requires a member’s invitation.
3. Provide a no-credential support route without granting access from a name, score, screenshot or invitation.
4. Add reviewed parent authority and consent controls. Transition adult name setup to verified parent accounts when that authority is available, as specified by `dk-b60a849c`. Preserve equal board powers for all members.
5. Apply restrictions to every operation, including restored sessions and cached World data. Never derive age from a player name, grade or account ownership.

**Exit:** Recovery, revocation and parent controls work across independently installed devices with the existing family intact.

### G6 — Ship deletion and the Star Sling account release — **essential**

1. Implement separate sign-out, leave-board, hide-World-entry, delete-player, remove-game-participation and delete-shared-account actions. Explain cross-game consequences before final confirmation.
2. Provide a public, mobile-friendly `/delete-account` request page, usable after uninstall with either credential path. Identify both participating games, explain retention and provide request confirmation or status. Protect browser submissions and sessions.
3. Immediately revoke affected credentials and sessions, suppress public entries and reject stale uploads. Erase attributable profile, picture, progress and board associations without deleting unrelated household data. Use explicit ownership links for legacy shared records. Unresolved historical attribution goes through reviewed support.
4. Process erasure idempotently within the approved 30-day active-system target. Define backup expiry and narrowly justified retention exceptions. Retain replay protection without indefinite raw-name tombstones.
5. Complete independent validation and release Star Sling’s account UI through its existing signed upgrade channel. Keep World disabled.

**Exit:** Star Sling release 2 is independently releasable with protection, recovery, lost-device removal and deletion complete.

### G7 — Build World competition — **essential**

Star Sling release 3, A8 and reduced A9.

1. Add explicit World enrollment for eligible signed-in phone profiles. Use game-specific reviewed word-bank IDs, preview, reroll, alias uniqueness and approved picture IDs. Publish only alias, picture, accepted best and rank.
2. Issue short-lived, single-use ranked attempts bound to session, installation, game, profile, rule version and allowed start. Recheck eligibility at submission. Use [transactional D1 batches](https://developers.cloudflare.com/d1/worker-api/d1-database/) for receipt, accepted maximum and ranking updates.
3. For Star Sling, preserve timing-6 compatibility separately. Competitive starts follow the current reached-level rule, `floor(acceptedCompetitiveBest / 30) + 1`, bounded by valid scoring limits. Validate carried totals, the 9,999 ceiling, elapsed time and 2,500 ms per newly completed stack. Acknowledgement unlocks the next ranked start. Local unlocks never authorize competition.
4. Keep a completed issued attempt durable until acknowledgement or expiry. Retry identical submissions idempotently. A rejected attempt retains the local turn. No dependent-run queue in this release.
5. Serve one indexed leading page of at most 100 entries and the player’s own exact tied rank. Maintain bounded score-frequency counts per game and competition. Update on improvements, withdrawal, removal and erasure. Avoid full-ranking scans.
6. Provide reporting, blocking, withdrawal, operator suspension and alias reset. No typed World names, chat, links or uploaded pictures.

**Exit:** Two independently enrolled households can compare accepted runs. Restricted devices receive no World content or cached rankings.

### G8 — Complete release safety and deployment ownership — **essential**

A11–A12.

1. Review observed request traffic, SDK initialization, permissions, deletion, moderation, retention and declared audiences before opening online functionality beyond the approved cohort.
2. Preserve separate admission, account and World switches. Stage rollout through closed Family, closed accounts, approved external invitations, limited World and broader availability. Roll back individual features without disabling recovery or deletion.
3. Measure D1 reads/writes, contention, Worker CPU, registration capacity and abuse limits. Set an operating budget and alerts before promotion. Revisit the existing 10,000-device registration ceiling based on measured demand.
4. For Star Sling’s later release 4, supply its release-derived Play integration, separate OAuth audience and signing associations. Exclude the direct installer and GitHub updater from Play artifacts. Preserve direct APK distribution and wall upgrades.

**Exit:** The shared service has an independently reviewed operational and privacy release path.

### G9 — Prove reusable consumption — **essential**

1. Publish a tagged, immutable library and Worker compatibility release from `game-services`.
2. Build a clean isolated Android consumer against only the published package, public configuration, theme and game adapter. Verify dependency metadata, checksum rejection and compatibility with the previous supported Worker contract.
3. Remove duplicate Star Sling service implementations and deployment authority after both the old-client matrix and plugin-backed upgrade pass. Keep historical source available through Git.
4. Document the adoption procedure and required game-specific responsibilities. Resolve Star Sling’s extraction ticket only after its consumer and service are demonstrably independent of the original source checkout.

**Exit:** A second repository can adopt the plugin without copying Star Sling internals.

### G10 — Adopt Math Hyperdrive — **essential**

After `dk-4f25f349`, under `astro-math` `dk-1d117372`. Leave 0.1.9 untouched.

1. Re-read the shipped Math Hyperdrive release, approve its phone, desktop and wall mockups and register its game and permitted application identities in the shared service.
2. Install the same pinned library. Preserve local pilot UUIDs, duplicate local nicknames, grade-specific records, `patrol.db` upgrades and the existing completed-run transaction. Attach synchronization to the committed run receipt without making gameplay depend on networking.
3. Add explicit game enrollment and Family joining. Reuse shared account recovery and board identity. Do not expose Star Sling roster entries until the approved cross-game enrollment flow completes. Keep permissions and device sessions independent.
4. Supply its own approved picked-name catalogue, picture renderer, space-themed World word bank and progress adapter. Do not infer age from grade or publish learning history.
5. Introduce its independently reviewed ranked challenge contract. The current six-question practice score cannot become a ranked attempt. The S8 proposal uses twelve issued questions, a 144-point ceiling, common rules, no adaptation or assists and server recomputation. Keep competition separate from learning progression.
6. Verify equivalent family, recovery, deletion and World behavior across both games. Preserve Math Hyperdrive’s release application identity and signing lineage, including its existing API-28 rotation requirements.

**Exit:** Both applications use the same released plugin and shared service, with independently verifiable game and permission boundaries.

### G11 — Evidence-led extensions — **optional**

Revisit A10 Play Integrity after pilot abuse evidence and provider eligibility review. Defer A13 convenience features, additional ranking pages, shared caching, QR linking, multiple simultaneous boards, earned alias unlocks and removal undo. Each requires separate product justification. None blocks the four owner asks.

## Tests

| Location | Required coverage |
|---|---|
| `tests/worker/{fixture,contract,legacy,boards,roster}.test.ts` | Existing Star Sling wire formats, exact timing fields, score projection, roster opt-in, board 0, unjoined access, accepted terms, expired and competing invite redemption, equal powers, last-slot races and genuine zero versus unplayed names. |
| `tests/worker/{migration,inventory,game-isolation}.test.ts` | Empty migration, every supported historical starting state, both 0005 files, repeat application, no reseeding, picture-only keys, extended IDs, removals, revoked devices, wrong-game access and cross-household isolation. |
| `tests/worker/{accounts,recovery,sessions,saves}.test.ts` | Invalid provider proofs, wrong audiences, nonce reuse, credential collisions, recovery key confirmation and rotation, revocation, concurrent saves, lost acknowledgements, multi-player restoration and unauthorized ownership claims. |
| `tests/worker/{eligibility,consent,deletion,web}.test.ts` | Unknown and under-13 restrictions, withdrawal, parent authority, both deletion paths, stale-client resurrection, shared-account versus single-game erasure and unrelated family preservation. |
| `tests/worker/{world,attempts,ranking,math-rules}.test.ts` | Alias validation, replay, invalid starts, carried totals, acknowledged unlock boundaries, Math recomputation, identical retries, stable ties, exact ranks, withdrawal and bounded queries. |
| `tests/cloudflare/{bootstrap,targets,migrations,inventory,deploy}.test.mjs` | Injected transports only. Dry-run defaults, wrong target refusal, fresh D1 creation, missing history, migration pins, partial failure, export protections, secret redaction, rollback and deployment separation. |
| `tests/releases/{package,consumer}.test.mjs` | Maven metadata, immutable version, digest verification, isolated consumption and absence of credentials or production configuration in fixtures. |
| `src/android/game-services/src/test/kotlin/com/dirtyredz/gameservices/` | Mirror production packages. Cover eligibility, catalogue and roster policy, cancellation, age correction, stale scopes, retries, offline saves, account switching, key recovery, attached-player conflicts and World state. |
| `src/android/game-services/src/androidTest/kotlin/com/dirtyredz/gameservices/` | Approved screen navigation, accessibility, keyboard handling, process recreation, secure storage, deletion confirmation and restricted wall surfaces. |
| Star Sling’s existing Android test roots | Retain `BoardTest`, `Under13Test`, `SharedNamePolicyTest`, `BoardNamesTest`, `ScoreRepositoryTest`, `ScoreSchemaTest`, `ScoreStoreTest`, `ReachedLevelsTest`, `BoardNamesPersistenceTest`, `ScoreUploadTest`, `LevelPickerTest` and `PerfectRunTest`. Add same-signer upgrade and sentinel request checks. |
| Math Hyperdrive’s existing Android test roots | Extend `GameDatabaseTest`, `GameViewModelTest` and run-commit coverage for pilot switches, receipt idempotency, offline preservation, consent withdrawal and competitive separation. |

Use deterministic clocks, synthetic credentials and test-only verification keys for adverse authentication cases. Keep the staging provider trust configuration impossible to enable in production builds. Provider doubles establish contract behavior only. They cannot establish actual Google account compatibility or parental-consent validity.

## Verification

### Fast gate

Target **under two minutes** on a warmed checkout. Use the onboarding gate already documented in `game-services/CLAUDE.md`. Install locked dependencies separately on a cold checkout. Add the TypeScript and focused service checks as product code arrives.

| Order | Command |
|---|---|
| 1 | `npm ci --offline --ignore-scripts --no-audit --no-fund` on a populated cache when dependencies change |
| 2 | `npm run typecheck` |
| 3 | `npm run lint` |
| 4 | `npm run format:check` |
| 5 | `npm run check:unused` |
| 6 | `npm run test:fast` |
| 7 | `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/owner/owner-run.test.ps1` |
| 8 | `dk check` |

`typecheck` and `test:fast` are proposed product commands. Measure the gate rather than assuming its duration. Keep full database rehearsals, Gradle and connected suites outside it.

### Long suites

Heavy jobs run **only on ANU or an explicitly supported Folkvangr checkout, one at a time across projects**. No local Gradle, emulators or windowed tests on Valhalla. Obtain Skippy’s approval before any emulator use.

- Use `anu_sync`, await `anu_job`, then submit each `anu_run` against the recorded SHA and await completion before submitting the next. Use `android36-jdk21`, SDK 36, Gradle 8.13 and the prepared offline dependency cache.
- Define library `fastCheck`, `androidDebug`, `androidReleaseLibrary` and `androidConsumerCheck` in `anu.commands.json`. Run library unit tests, lint, debug and release AAR assembly, publication and isolated consumer resolution.
- Run `npm test`, `npm run migrate:local`, `npx --offline wrangler deploy --dry-run` and the guarded `npm run deploy` preview. Verify that the latter remains a dry run.
- Star Sling runs its documented root gate, then ANU `fastCheck`, `androidDebug`, `androidStaging` and eventually `androidPlayCheck`. Extend the existing measurement script’s tag allowlist through the shipped adoption baseline.
- Math Hyperdrive runs its documented root gate and ANU `fastCheck`, `androidDebug`, followed by its new isolated staging build.
- Use `scripts/android/measurement.mjs` and Star Sling’s device-validation runbook for same-package upgrades. Preserve the debug signer with `adb install -r`. A `.staging` package cannot upgrade a `.debug` installation.
- With Skippy’s approval, run disposable headless API-36 Google APIs x86_64 emulators on ANU through the existing dedicated validator procedure. Clean up each AVD. Folkvangr requires explicit project admission and remains a non-emulator fallback.
- Confirm actual phone, desktop review widths and portrait wall layouts, backgrounding, process restart, keyboard dismissal, accessibility, offline recovery, and FCC Back and idle behavior.

### CI, operations and secrets

There is no `game-services` remote yet. ANU’s committed-checkout workflow can support development before one exists. Release CI needs a repository remote, protected main branch and release tags, a trusted self-hosted runner registration, isolated workspace and artifact publication. Copy the trust and provenance controls in Star Sling’s `.github/workflows/android-release.yml` and `scripts/ci-runner/`. Keep runner installation outside the queue’s purge directory. Never approve untrusted fork workflows on the runner.

- Build the library unsigned. Record source SHA, version, run ID, attempt, Maven archive and digest. Use the existing vault `sign_android_release_profile` publication workflow separately for each consuming APK. Preserve application IDs, certificate pins, rotation history and draft verification.
- Port `star-sling/scripts/cloudflare/` guarded target configuration, Git snapshot allowlist, dry-run default, separate migration and deployment, private exports, disabled Wrangler disk logging and post-deploy binding checks. Preserve the existing five-minute cron and staging-only workers.dev exposure.
- Use `onepassword-vault` ordinary `run_with_secrets` from the trusted checkout for approved operations. The existing `STAR_SLING_CF_TOKEN` references `op://Agents/Star Sling Cloudflare/credential`. Confirm its approved custody before service transfer. Preserve the exact two Worker and D1 targets. No FCC credential substitution, broader Worker grants, personal OAuth renewal, secrets on runners or credentials in Android.
- Existing `staging create` only verifies its pinned database. Fresh database creation belongs to the separately guarded bootstrap operation. Provisioning must never replace a missing pinned database or silently expand the existing token’s authorized purpose.
- Execute a given staging SHA through `node scripts/cloudflare/run.mjs staging migrate --ref <sha> --live`, then separately `node scripts/cloudflare/run.mjs staging deploy --ref <sha> --sharing family --live` under the guarded operations procedure. Without `--live`, both preview. These are deployment operations, separate from tests.
- Keep owner-only provisioning to one scripted entry point per operation, with `-DryRun`, redaction and explicit result. Copy `scripts/owner/owner-run.ps1` conventions from Math Hyperdrive and the attended bootstrap approach from FCC. No recurring owner approvals or token renewal in the agent workflow.
- Use a nonpersonal Git identity and automated checks for accidental owner email, secret values, private exports and signed URLs in tracked files, logs and release artifacts.

## Validation

**Timing (amended 2026-12-26).** The first push is unreleased code: nothing is consumed by a game and nothing serves players, so no outcome is claimed by it and no owner-ask row closes on it. Each measurement below is a post-apply check with unchanged metric and target: family preservation at the S1 live cutover (baseline measured before it), account recovery and deletion on the deployed staging Worker before a game release uses it, World and second-game adoption at S5 release and S6.

Independent `validator` following `agents/validator.md`. The orchestrator records baseline evidence against the pre-change SHA before developer dispatch. The implementer supplies reproducible builds and instrumentation only.

### Family preservation and child naming

- Claim: Existing family data survives migration and in-place upgrade, and child installations share only approved picked or established names.
- Metric: Lost or lowered bests, changed existing picture IDs, missing expected roster entries, unintended membership changes and outbound child sentinel occurrences, in records or requests.
- Method: On isolated staging, build the shipped Star Sling baseline and candidate using `node scripts/android/measurement.mjs build HEAD` from their respective revisions. On approved ANU emulators, earn actual scores and select pictures on adult and child installations. Include legacy board 0, a second board, fresh installs and preserved upgrades. Add two unplayed names, join, play, disconnect, retry and restart. Compare independent before/after inventories and inspect actual request bodies through a redacting observer with a successful picked-name upload as positive control. Rehearse rollback with an intervening higher best.
- Runs: 1 per SHA for the deterministic matrix.
- Target: Zero unintended changes or sentinel transmissions. Both added names are selectable before play. Only earned scores enter rankings.
- Baseline: pending

### Account recovery and deletion

- Claim: Protected players recover on replacement devices and revoked or deleted installations cannot restore access or removed data.
- Metric: Missing synchronized profiles, progress mismatches, successful revoked requests, resurrected records and elapsed active-system erasure time in days.
- Method: Use synthetic staging households with several genuinely played profiles, including overlapping spellings. Recover through the key route and the isolated provider-verification route. Revoke the original device, submit its pending work, delete one player, remove one game’s participation and separately request full deletion through app and browser. Inspect the surviving family member’s device and independent D1 inventory. Exercise retention deadlines with a controlled staging clock.
- Runs: 1 per SHA for each deterministic path.
- Target: All acknowledged permitted saves restored, zero unauthorized successes or resurrected entries, immediate revocation and suppression, active erasure within 30 days. Real Google compatibility remains a separate release qualification.
- Baseline: pending

### World and second-game adoption

- Claim: Both games use the released plugin while preserving separate competitive standings and installation restrictions.
- Metric: Incorrect ranks, duplicate accepted attempts, cross-game disclosures, unauthorized World reads or writes and unauthorized competitive unlocks.
- Method: Install both pinned consumers from clean ANU builds. Use two synthetic households, an explicitly enrolled shared account, separate game sessions and a restricted installation. Earn actual tied and unequal ranked results in each title. Repeat a submission after acknowledgement loss, attempt an unearned start, switch age state, withdraw an entry and inspect both games from another installation. Independently calculate rank from accepted results.
- Runs: 1 per SHA for the deterministic matrix.
- Target: Exact ranks and one receipt per accepted attempt. Zero restricted access, cross-game leakage, inherited competitive scores or unearned starts.
- Baseline: pending

### Cloudflare token enrollment (dk-e7965b2a)

- Post-apply: the owner's successful run stores the Agents item `Game Services Cloudflare`. Satisfied 2026-12-26 with the script at `7dfb6fb`.
- Automated tests: the Enter prompt writes no typed or pasted input to output, and nothing touches the clipboard after reading it.

### Fast-gate duration

- Claim: Routine product verification fits the owner’s two-minute fast gate.
- Metric: End-to-end wall-clock seconds.
- Method: Run the documented fast commands on the same warmed machine and dependency cache, recording the starting and final SHA and measuring the complete sequence without dependency installation.
- Runs: 3 per SHA.
- Target: Median below 120 seconds, with all required checks executed successfully.
- Baseline: pending

## Docs

| File | Update |
|---|---|
| `STRUCTURE.md` | Replace provisional product entries with the actual Worker, migration, library, UI, operations, tests and release responsibilities. |
| `CLAUDE.md` | Document the measured fast gate, remote-only heavy checks, trusted release procedure and staging restrictions. |
| `docs/ARCHITECTURE.md` | Explain shared identity, installation authority, game boundaries, legacy compatibility, synchronization and ranked receipts. |
| `docs/DECISIONS.md` | Record one service and D1 per environment, published Kotlin consumption, explicit cross-game enrollment and inherited owner rulings. |
| `docs/FEATURES.md` | Describe guest play, family membership, kids’ names, protected saves, recovery, deletion and World in player language. |
| `docs/GOTCHAS.md` | Record duplicate 0005 numbering, 0006 seed behavior, actual 0007 roster, legacy projections, picture IDs, upgrade package identity and staging isolation. |
| `docs/API.md`, `docs/ADOPTION.md` | Versioned contracts, compatibility window, game adapter obligations, Maven pinning and a third-game adoption procedure. |
| `docs/MIGRATION.md`, `docs/OPERATIONS.md` | Private preservation inventory, deployment ownership transfer, rollback, target pins, credential custody and release switches. |
| `docs/PRIVACY.md`, `docs/SECURITY.md` | Reviewed data inventory, authority matrix, parental rights, retention, vendor controls, incident ownership and deletion procedures. |
| `docs/mockups/README.md` | Index review sheets, inherited approvals and owner decisions for each new screen group. |
| Consumer `STRUCTURE.md`, `CLAUDE.md`, `docs/{ARCHITECTURE,DECISIONS,FEATURES,GOTCHAS}.md` | Update only during adoption. Identify the plugin as service authority and retain game-specific behavior and release obligations. |

## Open questions / assumptions

### Privacy and distribution facts

These requirements guide implementation. They do not establish that either game has completed legal review.

| Established requirement | Design consequence |
|---|---|
| The [FTC’s COPPA guidance](https://www.ftc.gov/business-guidance/resources/complying-coppa-frequently-asked-questions) distinguishes primarily child-directed, mixed-audience and general-audience services. A mixed-audience age screen must be neutral and precede covered collection. | Keep guest play offline. Do not preselect an older answer, reward it or use arithmetic as age verification. Obtain a separate audience determination for each game. |
| [COPPA definitions](https://www.law.cornell.edu/cfr/text/16/312.2) cover qualifying persistent identifiers. [Parental consent requirements](https://www.law.cornell.edu/cfr/text/16/312.5) include separate disclosure consent where applicable. | Review device tokens, IP handling, linked saves and cross-game identifiers. Do not assume the internal-operations exception covers account recovery, shared rosters or World. |
| [Parental review rights](https://www.law.cornell.edu/cfr/text/16/312.6), [security safeguards](https://www.law.cornell.edu/cfr/text/16/312.8) and [retention requirements](https://www.law.cornell.edu/cfr/text/16/312.10) apply to covered child information. | Supply reviewed consent, access, correction, withdrawal and deletion procedures, a written retention schedule, responsible security owner and vendor safeguards. |
| [Google API Services policy](https://developers.google.com/terms/api-services-user-data-policy) requires equivalent non-Google access for mixed audiences and restricts Google account APIs in primarily child-directed applications. | Recovery keys remain first-class. Gate Google independently per game. Keep Google out of a consumer where its audience determination requires exclusion. |
| [Google Play Families](https://support.google.com/googleplay/android-developer/answer/9893335) restricts SDK use and requires safety measures and adult management for applicable social features. [UGC policy](https://support.google.com/googleplay/android-developer/answer/9876937) requires appropriate moderation and reporting. | Review transitive SDK activity, freeform names, safety disclosures, adult controls and reporting/blocking. The existing grown-up arithmetic check prevents accidental taps only. |
| [Play account-deletion requirements](https://support.google.com/googleplay/android-developer/answer/13327111) require applicable apps to provide in-app and accessible external deletion-request paths. | Supply the public deletion resource, per-game disclosures, Data safety declarations and explicit shared-account consequences. The 30-day target is an owner decision. |

An adult entering a child’s nickname and a child using an installation to transmit account-linked activity have different collection circumstances. Assess them separately. A Google credential, invitation or self-declared adult band alone does not establish verifiable parental consent.

### Decisions requiring owner or specialist confirmation

| Question | Assumption for implementation |
|---|---|
| Does a family and account span games? | Yes, following Math Hyperdrive’s S5 direction. Require explicit second-game enrollment, independent permissions and clear deletion consequences. Obtain owner approval before real cross-game linkage. |
| Which audience classifications, countries and consent mechanisms apply? | Treat both titles as including children and Math Hyperdrive as child-directed pending review. Keep unapproved online collection and Google integration disabled for affected cohorts. Continue offline and synthetic staging development. |
| What proves parent authority when accounts arrive? | Preserve approved adult-device setup until the reviewed parent-account mechanism exists. Separate parental authority from board management powers. |
| How are historical shared entries attributed on deletion? | Preserve ambiguous history without assigning ownership automatically. Use explicit associations and reviewed support for unresolved requests. |
| What happens when the last family device disappears? | Keep the board inaccessible pending the approved retention policy. No recovery by knowing a name or former membership. |
| How long do legacy clients retain access? | Preserve compatible restricted routes through adoption. The owner sets retirement dates after inventory and upgrade evidence. |
| Is a removal log with undo required? | Deferred. The deletion target does not authorize reversible player-data deletion. |
| Who owns Cloudflare provisioning and the shared release remote? | Transfer the existing pinned service through approved custody. Establish the remote and trusted release runner once. Use non-expiring scoped service credentials for unattended operations. Any unavailable third-party provisioning permission remains an owner-run bootstrap dependency. |
| What establishes real Google interoperability? | Synthetic verification tests establish the implementation contract. Actual provider and supervised-user qualification require a separately authorized release review, outside the no-real-secrets test environment. |
| Is Math Hyperdrive’s twelve-question ranked format final? | Use its existing S8 proposal for planning. Reconcile with the shipped game rules before G10. Never infer competitive eligibility from historical practice records. |

Docket read commands returned `DOCKET_NOT_A_REPO` in this sandbox, so the referenced item bodies were inspected directly. This is a read-only implementation plan. No code, item changes, builds, tests, migrations or deployments were performed.