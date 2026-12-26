# Gotchas

- `npm run test:fast` uses Node's native TypeScript stripping. Run `npm run typecheck` separately.
- ANU syncs committed files only. Commit Android and command changes before queuing `fastCheck`.
- Both `0005` migrations are required. Keep their full filenames and bytes. The local D1 test checks the imported SHA-256 hashes and applies all files in filename order.
- `npm run migrate:local` persists local D1 under `.wrangler/`. The fast test uses a fresh disposable database. Runner targets are placeholders. The CLI refuses `--live` for both targets and staging `create` only previews verification of an existing database.
