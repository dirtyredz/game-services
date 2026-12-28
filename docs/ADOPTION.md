# Android family, account and World APIs

Use the `game-services` Android library (min SDK 26). Games own all screens, navigation,
grown-up checks, gameplay and artwork. The API lives under `com.dirtyredz.gameservices`.
The source port uses Star Sling commit `465c5544a1daf2f73f6a8392eac173a0b38e800d`,
including its child-name branch. It requires a compatible Worker with roster support.
The family contract has no game ID. Keep each game's endpoint and storage isolated.

## Open once per installation

```kotlin
import com.dirtyredz.gameservices.sharing.*
import com.dirtyredz.gameservices.players.*

// In a coroutine on the application's main dispatcher
val familyStorage = AndroidFamilyStorage(application)
val session = SharingSession.open(familyStorage, workerBase, appScope)
val view = session.state.value
val typedPlayer = view.typed(input)
```

Use an application scope on the same single dispatcher for refresh and all calls.
Supply an HTTPS Worker origin or an empty string for Device only. Opening loads local
data without registering. Collect `state` (a `StateFlow<FamilyState>`) across windows.
Serialize suspending actions and disable controls while `busy`. Reset play and selection
when `origin` changes or a selected name becomes unavailable. Call `refresh()` on resume,
reconnect and after a completed write. Requests coalesce. Observe `status` for local,
cached, refreshing, shared and rejection states. Call suspending `close()` at shutdown.

## Build the game screens

- Read `installation`. Offer `setAge(DeviceAge.Under13 | Teen | Adult)` when age is unset.
  Gate `clearAge()` behind the grown-up check before correcting an answer. `toggle()`
  controls sharing. `selectFamily(false)` returns to Device without leaving the board.
  For a provisional upgrade, call `verifyUpgrade()` and allow retry after refusal.
- Show terms before `create()` or `enter()`. Use `checkCode(code)` first for a join.
  Proceed only if `codeChecked` is true. Existing membership can be recovered directly.
  Use `accept()` to renew terms. `invite()` rotates `invitation` (expiry in Unix seconds).
  Call `clearInvite()` when dismissing codes. Confirm `leave()` with the user.
- Use `typed(input)` for both button and keyboard submission. It returns null in picked-only
  mode. Offer `catalogue` pictures via `PlayerName.parse(picture.sharedName)` and
  `familyPlayers` for confirmed names. Use `canPlay(player)` on the latest state for
  every start and replay. Render `standings`, `recents`, `pictures` keyed by player key,
  and `unscored` separately. A first score of zero counts.
- Capture `origin` at selection or turn start. Await `choose(origin, player, picture)` and
  `record(origin, player, score, durationMs, startLevel)`. False means the scope or player
  is no longer eligible. A true result confirms local persistence. The v2 upload uses
  Star Sling timing version 6 and a score ceiling of 9999.
- If `installation.canAddPlayer`, parse a first name or nickname with `PlayerName.parse`
  and check `validForSetup()` before `addPlayer(origin, player)`. Setup requires 2–12
  Latin letters and passes the contact and abuse filters even on board zero.
  Use `hide(player)`, `canUnhide` and `unhideAll()` for local visibility. For
  `reportable(player)`, offer `report(player, reason)` and, with current terms, confirmed
  `remove(player)`. All members have the same moderation powers.
- Handle `SharingClosed`, `UpdateRequired` and `scores.ScoreRejected.status` before general
  I/O failures. Setup codes 409, 410, 422 and 429 mean full, removed, invalid and rate
  limited. Re-read state after access loss. Reopen the session after a storage failure
  during a switch.

## Storage boundary

`AndroidFamilyStorage` preserves the device preferences, token, schema-8 SQLite files,
upgrade paths and remembered order. Use `installation.preferenceSuffix` for game-owned
levels and backgrounds. An alternative `FamilyStorage` must persist installation and
token separately (`InstallationStorage`), open the supplied database as `BoardData`, and erase only the named
family cache and scoped preferences on departure. Its blocking methods run on I/O
threads. Serialize atomic score updates, preserve pending metadata, and implement
`BoardFlags.discard` as a durable removal of scores, remembered names and pictures
with a permanent removal flag. Missing names remain recoverable. Never log tokens or codes.

## Accounts and recovery

**S1 serves Family only.** The deployed Worker answers 404 to account and World routes, which
are enabled only in tests. Treat the account and World integration below as test-only until a
later release opens them.

Use one client per game in the application process. Give each environment its own
application storage and HTTPS origin. Opening does no registration. The Android
account code implements [v3](API.md) directly. No additional Star Sling code was
copied for accounts. The family source pin above still applies.

```kotlin
import com.dirtyredz.gameservices.GameServicesConfig
import com.dirtyredz.gameservices.accounts.*

val accounts = AccountClient.open(application, GameServicesConfig("star-sling"), workerBase, familyStorage) {
    Consent(session.state.value.installation.age, saveConsent.value)
}
// After deliberate consent or an age or permission change
accounts.submitConsent()
// On a later recovery action
val recovered = accounts.recover(Proof.Key(enteredKey))
val signedIn = recovered.session
val players = recovered.profiles
```

Star Sling must pass the `FamilyStorage` given to `SharingSession`, so Family, account
and World calls use one installation identity and register once. Use `"math-hyperdrive"`
for Math Hyperdrive, which needs no storage argument. The consent callback runs on I/O
threads. Supply live device age (null for unknown), save permission and optionally
World permission (default false). Update it before submitting any change, even a
withdrawal. Retry failed submissions. Each submission signs out and invalidates
challenges. On ordinary startup use `current()` for the locally stored session or
null. `AccountUnavailable` means consent is missing, changed or insufficient.
Keep guest play available. Clear account views when permission or identity changes.

- Display `createKey().value` once with its Unix `expires`. Only after the user
  confirms saving it call `confirmSavedKey(value)`. Never persist keys or proofs.
- For each Google attempt get `googleNonce()`. Give its exact value to the host's
  Credential Manager, then construct `Proof.Google(idToken, nonce.value)`. The game
  controls Google availability. Call `registerGoogle(proof)` only for explicit creation.
- `recover(proof)` accepts either method and returns all acknowledged players.
  Use it again for fresh authentication. If the profile read fails after sign-in,
  retry `current()?.restore()`. Handle `AccountRejected.status` and `decision`.
  Offer switching for `switch_credential`. For `enrollment_required` explain
  participation and call `enroll(newProof)` only with approval, then `restore()`.
  Never fall back to registration. Replace old session handles after authentication.

## Save and device screens

Use the returned `AccountSession`. Scope game data by game, `account` and a stable
opaque local player ID. Never use a nickname as the ID. Keep local history and excess
progress in game storage. Star Sling caps uploads at 9999. Math requires best 0–6
and a nonnegative safe integer `progress`. With `PlayerSave`, omitted name and picture
preserve existing values. Use `clearName` or `clearPicture` to erase. Under 13 omits names.

Pass Star Sling's `reachedLevel`, `ownedIds`, `background`, `launcher` and `balloons` by name.
Leave typed labels on the device. Queue changes even when best is unchanged.
Read the saved fields from `Profile` or `preview.current` and preserve unknown IDs.
See [API limits and merge rules](API.md). Import `com.dirtyredz.gameservices.sharing.credential`
to share the installation registration lock with Family.

```kotlin
val change = PlayerSave(best = earnedBest, picture = selectedPicture)
val preview = signedIn.preview(change) // Pass a profile ID for an edit
// After selection and conflict confirmation
val queued = signedIn.attach(localId, change)
val receipt = signedIn.sync(queued)
```

- `attach` queues a new independent player. For edits use `save(localId, change, current)`
  with the latest `Profile` from `restore()` or preview. Check `pictureConflict`.
  Show `status()` per player, separating `pending` from the last `receipt.saved` in
  Unix seconds. Keep one operation outstanding per player. Retry `sync(pending)`
  after reconnect with backoff. On 409 reload and preview before a confirmed
  `discard(pending)` and requeue. Reconcile lost attachments before discarding.
  A queued typed name is blocked after correction to under 13. Reconfirm without it.
  `publish(profileId)` explicitly adds a Star Sling family picture entry for 13+.
- Refresh rotates automatically near expiry or explicitly via `refresh()`. On
  `RecoveryRequired`, invalid sessions or lost refresh responses, recover again.
  Inspect `devices().current` and `devices().devices` for IDs, game and activity.
  `signOut()` keeps membership. `SharingSession.leave()` independently leaves a board.
- Authenticate within five minutes for `revoke(deviceId)`, `signOutEverywhere()`,
  `replacementKey()` then `confirmReplacementSaved(value)`, or deletion. Confirm
  consequences before `deleteProfile(id)`, `removeGame()` or `deleteAccount()`.
  These erase one player, this game's enrollment or the whole account respectively.
  Purge corresponding game-owned data on confirmation. Reconcile ambiguous failures
  through recovery. Revocation and game or account removal disable affected installations.
  Refresh the family session after membership changes. Offer the Worker's
  `/recovery-help` and `/delete-account` pages for manual review.

## World screens

Use `signedIn.world` with an acknowledged profile ID. This client implements
[World v3](API.md#world) directly. No additional Star Sling source was copied.
Star Sling requires Teen or Adult age, saves and explicit `Consent.world` permission.
Submit consent and sign in again after a change. Math Hyperdrive has no ranked rules yet.
Keep rankings ephemeral. Clear all windows on age, permission, profile or session
changes, `AccountUnavailable`, `RecoveryRequired`, rejection or service switch-off
(503). The library keeps no standings cache. Offer local play throughout.

1. Read `status(profile)` for enrollment, alias, picture, best and maximum start.
   Save the resolved picture first. Call `enroll(profile, revision, picture, optIn = true)`
   with the acknowledged revision and picture. The service assigns the alias.
   On 409 reload status and the saved profile, preserving pending edits.
2. Keep ordinary level selection, remembered choices, replay and Results unchanged.
   For each eligible turn, silently give `issue` a short deadline before play.
   It checks fresh status against acknowledged private and public progress.
   If offline, refused or late, play the selected level locally without a message.
   Ignore late attempts. Always save locally. Only complete a matching pre-issued
   turn, even below the personal best. Include 30 points per skipped level and
   active milliseconds. The successful path is shown below.

   ```kotlin
   import com.dirtyredz.gameservices.world.*

   val world = signedIn.world
   val attempt = world.issue(profile, selectedLevel)
   // After play, persist before trying the network
   val turn = world.complete(attempt, score, durationMs)
   val receipt = world.submit(turn)
   ```

3. On restart or reconnect read `pending()`. Retry `submit(turn)` with backoff
   on temporary failure. An identical retry returns the original receipt.
   Catch `WorldRejected` before its parent `AccountRejected`. A submit 409 or
   422 removes just that turn before throwing `WorldRejected`. Reload status.
   A `WorldRejected` 403 means the account still works but World refused access.
   Account and refresh rejections propagate separately. Expired attempts drop
   on the next World action (30 minutes from issue). Successful refresh preserves attempts.
   A new login ends them. Use fresh status for starts because receipts retain their original limits.
4. Render `standings(profile).top` in order with server ranks and show the nullable
   `own` row even outside the page. Use `report(profile, row, ReportReason.Alias)`
   or `ReportReason.Score` for another player. Use `block(profile, row)` and refresh standings to hide them.
   Fetch `blocked(profile)` after signing back in to show the private list of aliases.
   Call `unblock(profile, alias)` and refresh standings to undo a block. Confirm `withdraw(profile)` before
   clearing that entry and its attempts. Rejoining keeps saved levels without restoring a public score. Withdraw before
   disabling device permission if the player also wants their entry removed.
