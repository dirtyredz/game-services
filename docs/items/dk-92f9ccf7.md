---
id: dk-92f9ccf7
type: bug
created: 2026-12-28
status: verify
since: 2026-12-28
area:
priority: P2
rank: zzt
parent:
fixes: []
blocked_by: []
relates: [dk-4c0f334c]
---
# Keep reports and blocks when a player withdraws from World


Withdraw deletes reports filed against the player and other players' blocks on them (src/worker/world/enrollment.ts), so a reported or blocked player can shed both by withdrawing and enrolling again.

## Notes

### 2026-12-29T03:05:36.452Z · open · agent

Implemented and fast gate passed on branch work/dk-92f9ccf7/s1 (b6b9bbd). Pending: merge. World is off in production; nothing deployed.
