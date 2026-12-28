---
id: dk-92f9ccf7
type: bug
created: 2026-12-28
status: todo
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
