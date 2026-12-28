export async function allowed(
  db: D1Database,
  bucket: string,
  minute: number,
  limit: number,
  window = 1,
) {
  return !!(await db
    .prepare(
      `
    INSERT INTO limits_by_window VALUES (?, ?, 1)
    ON CONFLICT(bucket) DO UPDATE SET hits = hits + 1
    WHERE hits < ? RETURNING hits
  `,
    )
    .bind(minute + ":" + bucket, minute + window, limit)
    .first());
}

export async function expireLimits(db: D1Database) {
  await db
    .prepare("DELETE FROM limits_by_window WHERE expires <= ?")
    .bind(Math.floor(Date.now() / 1000 / 60))
    .run();
}
