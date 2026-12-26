# Gotchas

- `npm run test:fast` uses Node's native TypeScript stripping. Run `npm run typecheck` separately.
- ANU syncs committed files only. Commit Android and command changes before queuing `fastCheck`.
- Under-13 Family uses `board-0.db` even on a legacy installation. Always take the database
  and preference suffix from the installation.
- The Android client requires the child-name Worker revision with `roster=1` support.
  A missing roster field fails refresh. A missing player pauses writes until reconfirmed.
  Explicit removal or a 410 response permanently discards that player's queued work.
