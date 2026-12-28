---
id: dk-9ffe50a4
type: bug
created: 2026-12-28
status: todo
since: 2026-12-28
area:
priority: P2
rank: zzw
parent:
fixes: []
blocked_by: []
relates: [dk-8403ce11]
---
# Under-13 World removal misses signed-out, revoked and switched devices and is account-wide


Known limits of the under-13 World removal proposed for dk-8403ce11 (work/dk-8403ce11/s1, not merged).

- Nothing is removed after an explicit sign-out, a device revocation or a sign-in to another account: there is no device-to-account history. Closing this needs a migration.
- Removal is account-wide, including a parent's entry.
