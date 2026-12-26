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
- Keep `0007` reserved. Account tests add `0008` and `0009` after the legacy fixture. Cloudflare cutover histories must describe a contiguous prefix ending before `0006`.
- Apply through `0009` even when World is off. Deletion and expiry include World records. The offline runner pins `WORLD` to `off` independently of family sharing.
- Google is unavailable without the matching `GOOGLE_STAR_SLING` or `GOOGLE_MATH_HYPERDRIVE` audience. Tests replace the Google JWKS HTTP response in Node only. Never add a test issuer, key or endpoint switch to Worker configuration.
- `npm run migrate:local` persists local D1 under `.wrangler/`. The fast test uses a fresh disposable database. The live runner target is a placeholder. The CLI refuses `--live` for both targets and staging `create` only previews verification of an existing database.
- `wrangler.toml` `[env.staging]` is deployed with plain Wrangler and `--env staging`. Environment blocks do not inherit `vars` or D1 bindings, so both are repeated there. `checkConfig` pins the whole file, so change `targets.mjs` with it. A plain `wrangler deploy` without `--env` targets the local placeholders.
