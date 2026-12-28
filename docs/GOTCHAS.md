# Gotchas

- `npm run test:fast` uses Node's native TypeScript stripping. Run `npm run typecheck` separately.
- ANU syncs committed files only. Commit Android and command changes before queuing `fastCheck`.
- Star Sling migrates its existing device token on first read. Use the same Worker
  origin for Family and accounts and serialize first registration. Each consent
  submission invalidates the session. A lost rotating refresh requires recovery.
- Under-13 Family uses `board-0.db` even on a legacy installation. Always take the database
  and preference suffix from the installation.
- The Android client requires the child-name Worker revision with `roster=1` support.
  A missing roster field fails refresh. A missing player pauses writes until reconfirmed.
  Explicit removal or a 410 response permanently discards that player's queued work.
- Both `0005` migrations are required. Keep their full filenames and bytes. The local D1 test checks the imported SHA-256 hashes and applies all files in filename order.
- Staging can end in 0006, 0008, 0009, 0007. Production is applied through 0009 and the runner requires the ordered prefix through 0007. Never replay 0006. Request both `totals=1&roster=1` for unplayed names.
- Apply through `0010` even when World is off. Saves read the new columns and erasure clears private blocks. The runner defaults both service switches to off. Keep `--accounts star-sling` when disabling only World. The runner refuses an account deploy before upload while D1's ledger lacks `0010`.
- Account deployments and inspection require the target's public Google web client ID in the runner environment (see [Architecture](ARCHITECTURE.md)). Use distinct staging and production IDs. Tests replace the Google JWKS HTTP response in Node only. Never add a test issuer, key or endpoint switch to Worker configuration.
- World on also requires `0011_world_receipt_level.sql` before upload. Rehearse the upgrade against private exports to verify existing records. The command is `node scripts/cloudflare/rehearse.mjs [staging] before.sql [after.sql]`; staging exports need `staging`, because staging applied 0007 after 0008 and 0009 and production order is strict. Star Sling 0.1.22 (`db1ae6a`) keeps World off and works unchanged. Vendor the reviewed S8 library before enabling World because the older decoder rejects limits above the public best-derived level.
- Every Worker deployment requires `0012_family_progress.sql`, including accounts off. After sign-off, rehearse private exports with the command above, migrate before deploying, preserve the serving switches and verify staging first. Production requires separate approval. Worker rollback leaves 0012 intact. Confirm two-phone convergence before announcing sharing.
- Family accepts the 18 current Store IDs only. Coordinate catalogue and array limit changes with the server. Older Workers omit progress and can return 404 or 405 for PUT. Keep pending unlocks on the phone.
- `npm run migrate:local` persists local D1 under `.wrangler/`. The fast test uses a fresh disposable database.
- Keep exports private outside Git. Use the same checkout throughout cutover. The first production `versions` with family sharing and no WORLD binding records the old version in ignored `.tmp/star-sling-old-version`. Verified staging BASE deploy with sharing on records `.tmp/game-services-staging-old-version`. Preserve those files and compare with independent evidence. Stop on drift. Production deploy, maintenance and rollback also record what they activated in `.tmp/star-sling-old-version.latest`; after the first cutover, deploy requires that version to be serving. If an activation reply is lost, roll back to the pinned version. Production's two pin files are in the main checkout (`C:\Users\dirty\projects\game-services\.tmp\`), pinned to `b4448df6-f2b2-449d-9cd3-c8ef3dba1101`. Later production deploys require them, so never delete them.
- Sharing off still permits member writes. Only maintenance serves 503 everywhere. A rollback switches Worker versions and leaves D1 intact. Plain Wrangler uses local placeholders by default. The runner generates pinned remote configs separately.
- Cloudflare's script `/settings` describes the latest upload, not the served version, so the runner reads bindings from the served version. The edge can also serve the previous version briefly after activation, so route probes retry.

- `world_entries.reset_alias` holds two things: the moderator-reset name, and after `|` the name a
  withdrawn player has reserved. Read and write it only through `src/worker/world/entries.ts`
  (the operator reset in `world.mjs` acts on enrolled rows and replaces it).
