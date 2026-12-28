---
id: dk-4eeb249b
type: task
created: 2026-12-28
status: todo
since: 2026-12-28
area:
priority: P3
rank: z
parent:
fixes: []
blocked_by: []
relates: [dk-8403ce11]
---
# Pin the alias draws in the World enrollment race test


The final sign-off noted one P2: the stale-enrollment race test in tests/worker/accounts/world.test.ts can get HTTP 200 if a random candidate draw includes the held alias (about 5 in 262,000). Pin the candidate sequence in that test.
