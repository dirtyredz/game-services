# Production rollout: Family progress (dk-1e539238)

Status: **run on 2026-12-28**, steps 1 to 9 OK. Step 10 is with Star Sling. The owner first held
it (`gs-prod-deploy-world-dark-1228`), then on corrected facts (production already carried the
World code, unreachable) answered "Deploy now, World stays off"
(`gs-prod-deploy-corrected-1228`). The World validator still gates turning World on.

Result: Worker `e0218416-04ac-49a3-be4a-11c644b8b46d` at 100% (previous `9d45afd1`), D1 through 0012, existing counts and digests unchanged. Restore bookmark taken before the migration:
`0000048d-00000000-00005150-2d64a2ad661a16e9d5e1ceefaa50fc9e`.

## What this ships

Production serves `9d45afd1-452b-4982-b531-b6ce9eaef3d7` (from `7cd7ad4`, 2026-12-26) with D1
through 0009, per the S1 records. Step 1 checks both. The runner deploys the committed `main`
checkout, so this release carries **every change since `7cd7ad4`** and applies **0010, 0011 and
0012**, not only the Family progress work. Accounts and World code ships switched off. Several of
those earlier items are still `verify` with their own staging checks outstanding; switched off,
they are not reachable, but their code and schema go out.

Flags: `--sharing family --accounts off --world off`, as on staging.

## Steps

Run from `C:\Users\dirty\projects\game-services` on `main`, clean, with no difference from
`cd3efe0` under `src`, `db` or `scripts`. Token: `GAME_SERVICES_CF_TOKEN` through
`run_with_secrets`. `run` means `node scripts/cloudflare/run.mjs`. `E` is
`%USERPROFILE%\.local-state\game-services-exports`.

Read-only checks:

1. `run versions --live`, `run inventory --live`. Expect `9d45afd1` at 100%, family, World off,
   ledger ending 0009. Save the inventory output. Anything else: stop.
2. `run bookmark --live` (D1 time-travel point). Record it.
3. `run export --output E\production-before-0012.sql --live`.
4. `node scripts/cloudflare/rehearse.mjs E\production-before-0012.sql`. Expect 0010, 0011, 0012
   pending and success, with existing counts and digests preserved. Anything else: stop.

Changes:

5. `run migrate --live`.
6. `run export --output E\production-after-0012.sql --live`, then
   `node scripts/cloudflare/rehearse.mjs E\production-before-0012.sql E\production-after-0012.sql`
   to compare the migrated database with the earlier export. A difference explained by live play
   between exports is noted; any other stops the rollout (the old Worker keeps serving).
7. `run deploy --sharing family --accounts off --world off --live`. The runner verifies the
   served switches, cron and routes.

Smoke (no production writes):

8. `run versions --live` shows the new version at 100%; `run inventory --live` shows 0012 and
   unchanged family counts, allowing for live play.
9. On `https://starsling.dirtyredz.com` with a made-up bearer: `PUT /v2/progress` 401,
   `GET /v2/scores?totals=1&roster=1` 401, unknown path 404, `/recovery-help` 404.
10. A phone on the released Star Sling app opens Family scores and they load (Star Sling side).

## Rollback

Same checkout and token as the steps above. Roll the Worker back first.

1. Worker:

   ```powershell
   node scripts/cloudflare/run.mjs rollback b4448df6-f2b2-449d-9cd3-c8ef3dba1101 --live
   node scripts/cloudflare/run.mjs versions --live
   ```

2. Data, only if D1 itself is wrong and only with Skippy's approval, because it discards all play
   since the bookmark. `$bookmark` is the value step 2 printed right before the migration.
   Restoring it also undoes 0010 to 0012, so the new Worker must not be serving. Run through
   `run_with_secrets` with `CF` = `op://Agents/Game Services Cloudflare/credential`:

   ```powershell
   $db = "https://api.cloudflare.com/client/v4/accounts/56ef4f4b38de350ea7be124222d200cc/d1/database/042df20f-2b0c-4933-87b4-bfa70fa54495"
   Invoke-RestMethod -Method Post -Uri "$db/time_travel/restore?bookmark=$bookmark" -Headers @{ Authorization = "Bearer $env:CF" }
   node scripts/cloudflare/run.mjs inventory --live
   ```

   This is the endpoint Wrangler's `d1 time-travel restore` calls. It has not been rehearsed here.

The runner can only return to the recorded pre-cutover Family Worker, **not** to `9d45afd1`.
Migrations stay after a Worker rollback (additive). `PUT /v2/progress` then fails and phones keep
their unlocks locally. A later deploy is allowed after a rollback. Keep both pin files in `.tmp/`.

## Pre-deploy checks (2026-12-28, read-only)

Production matched: `9d45afd1` at 100%, ledger through 0009. A private export was rehearsed through
0012 with inventory unchanged. A row comparison of all 24 existing tables on their existing columns
found no change; the only new tables are `world_blocks` and `family_progress`. An export needs a
new file name each time: use `production-before-0012-deploy.sql` in steps 3, 4 and 6.
