# Game API

## Family

POST `/v1/devices` with no body and an omitted or Star Sling game header (`X-Game-Id: star-sling`). Use the returned bearer on v2. Other games cannot register.

- POST `/v2/board/name` with JSON `{name}` only. Members need current terms even on board 0. Use 2-12 Latin letters after trimming and NFC normalization. Repeats return `{added:true}` without replacing spelling. Removed names return 410 and a new name beyond 32 distinct score, picture and roster keys returns 409.
- GET `/v2/scores?totals=1&roster=1` returns `{scores,roster}`. Each unplayed roster entry has a name and optional pictureId. Earned zeroes stay in scores. Members who have accepted current terms receive `reachedLevel` and `ownedIds` on both kinds of row, defaulting to 1 and `[]`. Legacy board 0 members without current terms keep the old rows. Without both flags the response has only scores and omits progress. Score acknowledgements are unchanged.

### Family progress

PUT `/v2/progress` with the installation bearer and exactly `{name, reachedLevel, ownedIds}` as `application/json` (at most 1,024 UTF-8 bytes). Membership selects the board. Current terms are required even on board 0. The shared limits are 40 requests per device and 120 per IP each minute.

- Use an existing scored or roster name. Family name trimming and NFC normalization apply. Picture-only entries do not qualify.
- Send an integer level from 1 through 334 and an array of 0-18 case-sensitive Star Sling Store IDs, counting duplicates before deduplication. The [allowlist](../src/worker/familyProgress.ts) includes all three starters. Keep equipment choices local.
- A 200 reply has the same three fields with the normalized name, highest reached level and sorted, distinct union of IDs. Retrying a lower level or smaller collection preserves progress.
- Errors use no-store JSON `{error: status}`. Expect 400 for malformed or extra fields, 401 for an unknown bearer, 403 for access, terms or a board query selector, 405 for the wrong method, 409 for a missing destination, 410 for a removed name, 413 for size, 415 for media type, 422 for invalid names, levels or catalogue data, 429 for throttling and 503 for unavailability.

## Account, recovery and World

Each game supplies its own screens. Keep guest play offline. Register only after a deliberate online action. Family mode (both switches off) returns 404 for `/v3/*`, `/delete-account` and `/recovery-help`. Missing or invalid switches also close these routes. With `ACCOUNTS=star-sling`, both World settings enable accounts and support for Star Sling alone. With `WORLD=off`, authenticated World calls return 503. With `WORLD=on`, age, consent and enrollment rules still apply.

## Wire contract

- Use HTTPS. POST `/v1/devices` with no body and `X-Game-Id: star-sling`. Expect 201 and `{token}`. Older registrations default to Star Sling.
- On every `/v3` request send the same `X-Game-Id` and `Authorization: Bearer <token>`. Session routes also take `X-Access-Token: <access>`. Never put credentials in URLs, analytics, logs or device backups.
- Routes below use POST with `Content-Type: application/json` and an object up to 8192 bytes, including `{}` for empty inputs. GET has no body. Success is 200 JSON with `Cache-Control: no-store`. Times are Unix seconds. IDs are opaque.
- Errors are `{error: status}` except for the two recovery decisions below. Handle 400 malformed input, 401 invalid or expired proof, 403 revoked or ineligible installation, 404 missing profile, 405 wrong method, 409 conflict, 413 oversized input, 415 wrong media type, 422 invalid player data, 429 rate limit and 503 unavailable. Back off on temporary failures. Never convert recovery failure into registration automatically.

## Installation and credentials

| Route                 | Input                                             | Result and next action                                                                                                                                                                                                                               |
| --------------------- | ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/v3/eligibility`     | `{age, policy:1, saves, world}` with two booleans | Returns effective values. Every submission invalidates this installation's session and outstanding challenges. Submit on consent or age change. A change to under 13 also removes the World data of the account this installation last signed in to. |
| `/v3/auth/nonce`      | `{}`                                              | `{nonce, expires}` for one deliberate Google sign-in. Pass the exact nonce to Credential Manager.                                                                                                                                                    |
| `/v3/auth/key`        | `{}`                                              | `{key, expires}` for registration. Display or print once. Require the user to confirm saving it.                                                                                                                                                     |
| `/v3/auth/register`   | `{key, saved:true}` or `{idToken, nonce}`         | Creates a new shared account and enrolls this game. Existing credentials conflict. Returns a session.                                                                                                                                                |
| `/v3/auth/recover`    | `{key}` or `{idToken, nonce}`                     | Returns a session for an enrolled game. Then GET all profiles. Also use for fresh authentication.                                                                                                                                                    |
| `/v3/accounts/enroll` | Same proof as recovery, after explicit approval   | Adds this game to an existing account and returns a session. Other games' players stay private.                                                                                                                                                      |
| `/v3/auth/refresh`    | `{refresh}`                                       | Returns a replacement session pair. Serialize refresh and replace both tokens together. A lost response requires recovery.                                                                                                                           |

Age is `unknown` (also skipped), `under13`, `13-17` or `18+`. Unknown age or withdrawn save consent disables account operations. Under 13 can recover saves but always receives `world:false`. The World bit records permission only. World enrollment is separate for each profile. Legacy family membership remains separate.

Challenges expire after five minutes. Request a new nonce for each Google attempt. A valid but unrecognized credential returns 401 `switch_credential`. Offer account switching. A known account missing this game returns 409 `enrollment_required`. Explain participation and request a new proof before enrollment.

A session contains `{account, id, access, refresh, expires, refreshUntil}`. Access lasts ten minutes and refresh lasts 30 days from issue. Registration, recovery and enrollment replace the current installation's session. Partition local pending changes by game, account and player. Clear the previous session's cached views on switch or sign-out.

## Players and saves

All these routes require a session. Ask which local players to attach. Never upload recents or use a matching name to select an existing profile.

| Route                  | Input                                                         | Result                                                                                                                                                                                                                             |
| ---------------------- | ------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET `/v3/profiles`     | None                                                          | `{profiles:[{id,name,picture,revision,rules,best,progress,saved}]}` for every acknowledged player in this game                                                                                                                     |
| `/v3/profiles/preview` | Player data, optional `profile` ID                            | `{current,best,progress,pictureConflict}` with a null current player for a new attachment                                                                                                                                          |
| `/v3/profiles/attach`  | Player data and `operation`                                   | New independent profile and receipt, up to 64 players per game                                                                                                                                                                     |
| `/v3/saves`            | Player data, `operation`, `profile` ID and current `revision` | Receipt for an existing owned player. On 409 reload, preview conflicts and confirm edits before retrying with a new operation.                                                                                                     |
| `/v3/profiles/publish` | `{profile}`                                                   | `{published:true}` creates a new Star Sling family picture entry with an explicit ownership link. Requires accepted board terms, membership, a name, a picture and age 13+. Existing names cannot be claimed. Scores still use v2. |

Player data requires integer `rules:1` and `best`. Star Sling accepts 0–9999 and derives `progress` as floor(best / 30) + 1. Keep any excess locally. The provisional Math Hyperdrive practice adapter accepts 0–6 and requires nonnegative safe integer `progress`. Both preserve compatible maxima. These are personal saves only.

Star Sling adds five optional fields to preview, attach and save. GET profiles and preview's `current` include all five on each Star Sling profile. Preview also returns the proposed merged fields alongside `best` and `progress`. Omit unchanged fields. Explicit null is invalid on input for these five fields.

| Field                                | JSON input                  | Merge and restore                                                                                                               |
| ------------------------------------ | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `reachedLevel`                       | Integer 1-334               | Maximum acknowledged clear-based level, initially 1. Use the greater of this and score-derived `progress` for personal unlocks. |
| `ownedIds`                           | Array of item ID strings    | Union per profile, initially empty. Duplicates collapse. Keep unknown IDs. An empty array removes nothing.                      |
| `background`, `launcher`, `balloons` | One item ID string per slot | Last accepted write supplying that slot wins. Restore returns null until selected.                                              |

Item IDs are case-sensitive, 1-64 ASCII characters matching `[A-Za-z0-9_.:-]+`. The game interprets the catalog. The entire request must fit 8,192 UTF-8 bytes (413). Send just newly acquired IDs if needed. The merged compact JSON array of IDs is limited to 8,192 bytes per profile. Overflow or invalid fields return 422 without a partial write. After a 409 revision conflict, reload and preview before retrying. Keep typed device labels local and omit `name` for Star Sling protected players.

Optional `picture` is 0–17 or null. Optional `name` is up to 24 NFC letters with internal apostrophes or hyphens, or null. Omit typed names entirely under 13. Omission preserves the field on edit. Null clears it unless the device has World access and the profile is enrolled.

Generate a unique `operation` per change, 1–64 ASCII letters, digits, underscores or hyphens. Mark it pending locally until receiving `{operation,profile,revision,saved}`. Retry the same payload and operation after a lost response to get the original receipt. Reusing an operation for different data returns 409. Save receipts last 30 days; a later retry of an applied save returns 409, so reload and preview. Attach receipts last as long as the profile. Show the last acknowledged time separately from unsent progress and local-only history.

## Devices and deletion

All routes in this table require a session except leaving the board. From revoke onward, require authentication within the last five minutes. Refresh does not reset this window. Show the scope and consequences before confirming deletion.

| Route                              | Input                                   | Effect                                                                                                                    |
| ---------------------------------- | --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| GET `/v3/accounts/devices`         | None                                    | `{current,devices:[{id,game,authenticated,lastSeen,signedIn}]}`, with numeric signedIn 0 or 1                             |
| `/v3/auth/sign-out`                | `{}`                                    | `{signedOut:true}` detaches this session, preserving board membership                                                     |
| DELETE `/v2/board`                 | Star Sling installation bearer, no body | `{board:null}` leaves the board independently of account sign-out                                                         |
| `/v3/accounts/revoke`              | `{id}` from devices                     | `{revoked:true}` disables the installation and removes board access. A replacement needs a new invitation.                |
| `/v3/accounts/sign-out-everywhere` | `{}`                                    | `{signedOut:true}` invalidates all sessions across games                                                                  |
| `/v3/accounts/key`                 | `{}`                                    | `{key,expires}` for a backup or replacement key                                                                           |
| `/v3/accounts/rotate`              | `{key,saved:true}` from that session    | `{rotated:true}` replaces any existing key and invalidates all sessions. Recover again.                                   |
| `/v3/profiles/delete`              | `{profile,confirm:"profile"}`           | Erases one player, receipts and attributed entries. Invalidates this game's sessions.                                     |
| `/v3/accounts/remove-game`         | `{confirm:"game"}`                      | Erases this game's players and enrollment and revokes linked installations in this game. Shared credentials survive.      |
| `/v3/accounts/delete`              | `{confirm:"account"}`                   | Erases shared credentials and all enrollments, players and attributed entries. Revokes linked installations across games. |

Deletion returns `{deleted: scope}` on commit. Clear local caches and pending uploads for that scope. A repeated request with revoked credentials is refused. After a lost response, reconcile by recovery before retrying. Shared boards survive. Unattributed historical entries require support review.

## World

All routes below are POST under `/v3/world/` with the installation and session headers above. Only Star Sling devices with age 13+ and World permission can participate. The Worker requires `WORLD=on` and defaults to off (503). Clear standings on loss of eligibility, sign-out or switch-off. Changing device permission does not withdraw a profile on other devices.

| Route       | Input                                                 | Result                                                                                                                                                                                                                                                                                                                     |
| ----------- | ----------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `status`    | `{profile}`                                           | `{enrolled,alias,picture,best,maxStart}`. Missing fields of an unenrolled entry are null.                                                                                                                                                                                                                                  |
| `enroll`    | `{profile,optIn:true,revision,picture}`               | `{alias,picture}`. Send the acknowledged integer profile revision and matching picture ID 0 through 17.                                                                                                                                                                                                                    |
| `attempt`   | `{profile,startLevel}`                                | `{attempt,startLevel,rules:1,expires}`. Issue before starting play.                                                                                                                                                                                                                                                        |
| `submit`    | `{profile,attempt,startLevel,rules,score,durationMs}` | `{attempt,best,maxStart}` at acceptance. Identical retries return the original receipt until expiry.                                                                                                                                                                                                                       |
| `standings` | `{profile}`                                           | `{top,own}`. Up to 100 rows and the selected player's row even outside the page. Each contains only `{alias,picture,best,rank}`. A player without an accepted score has null own and no row.                                                                                                                               |
| `block`     | `{profile,target}`                                    | `{blocked:true}`. Send another ranked player's alias as `target`. Repeating a block succeeds. An unknown alias returns 409. Blocking yourself returns 422.                                                                                                                                                                 |
| `blocked`   | `{profile}`                                           | `{blocked:[{alias}]}` lists only this viewer’s blocked, currently ranked aliases in alphabetical order, including those outside the top 100.                                                                                                                                                                               |
| `unblock`   | `{profile,target}`                                    | `{blocked:false}` removes this viewer’s block by alias. Repeating succeeds while the alias remains ranked. Unknown aliases return 409 and self-targets return 422.                                                                                                                                                         |
| `report`    | `{profile,target,reason}`                             | Use another ranked alias as target and `alias` or `score` as reason. Returns `{reported:true}`.                                                                                                                                                                                                                            |
| `withdraw`  | `{profile}`                                           | `{withdrawn:true}` hides the entry and score and removes the player's own blocks, the reports they filed and attempts. Reports against the player and other players' blocks on them stay. The alias stays reserved for the profile. Rejoining retains saved levels, gets the same alias and starts without a public score. |

Save the resolved picture before opting in. The Worker derives a unique catalogue alias from the private profile ID, with up to five draws. Retrying enrollment keeps the existing alias. Re-enrollment after withdrawal restores it, so withdrawing cannot swap names. A change to under 13 or erasure releases a withdrawn alias. World preview and caller-selected words are removed. After a lost reply or 409, check status and reload the saved profile before retrying. A stale revision, picture mismatch or exhausted draws returns 409. Keep pending edits locally. Only saves admitted to World update an enrolled picture, atomically and even without a higher score. With World off, age under 13 or permission denied, picture changes and clears affect only the private save. With World access, clearing an enrolled picture returns 409, so save a resolved fallback ID instead.

Blocks follow the target profile privately within the viewer profile and game across sign-ins. Unblocking leaves both scores and ranks intact. Standings omit blocked rows from the global top 100 without backfilling or changing tied ranks or own rank. Erasure and a change to under 13 clear incoming and outgoing blocks and reports. Withdrawal clears only the outgoing ones, so a blocked player stays blocked after rejoining.

An enrolled player can start at any integer level from 1 through the current `maxStart`, capped at 334. Use the greatest of the saved reached level, the level from the acknowledged personal best and the level from the accepted World best. Each score gives floor(score / 30) + 1, with a missing score counting as zero. The Worker checks ownership and eligibility again when issuing the attempt. Family records, previews and pending saves grant no starts. Only a new, pre-issued game can publish a score. Private saves leave public `best` unchanged.

A receipt freezes the public best and saved level at first acceptance. Older receipts without a saved level use only the original public best. Use fresh status for subsequent starts.

Score includes 30 points per skipped level and cannot exceed 9,999. Each full new stack requires 2,500 ms. Integer active duration must fit within server elapsed time.

Keep the ordinary game result locally regardless of publication. Queue completed submissions until acknowledged, terminally rejected or expired (30 minutes from issue). A mismatched, consumed or expired attempt returns 409 and invalid scoring returns 422. Only a 409 or 422 from `submit` removes that rejected attempt. Retry identical submissions after temporary failures or lost replies. Use status before attempting a newly unlocked level. Refresh access within the same session. A new sign-in invalidates outstanding attempts.

World can return 403 for a suspended or unenrolled profile, missing World permission or an ineligible installation. Android checks the current session with `GET /v3/accounts/devices` after a World 403 to distinguish World refusal from account failure.

## Public requests

GET `/delete-account` or `/recovery-help` without credentials. Each page posts its own same-origin URL-encoded form with fixed `game=star-sling` and `method` (`google`, `key` or `lost`). A 202 confirmation supplies a reference to give Star Sling support for manual ownership review. A reference grants no account access. No browser sign-in or automatic erasure occurs. Requests expire after 30 days. Before release establish the support channel, verify backup expiry and rehearse reviewed erasure within the 30-day target.
