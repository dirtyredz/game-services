# Android family API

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
val session = SharingSession.open(AndroidFamilyStorage(application), workerBase, appScope)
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
token separately, open the supplied database as `BoardData`, and erase only the named
family cache and scoped preferences on departure. Its blocking methods run on I/O
threads. Serialize atomic score updates, preserve pending metadata, and implement
`BoardFlags.discard` as a durable removal of scores, remembered names and pictures
with a permanent removal flag. Missing names remain recoverable. Never log tokens or codes.
