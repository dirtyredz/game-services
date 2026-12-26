// Operator-only. The caller supplies an authorized D1 binding after reviewing reports.
export async function moderateWorld(db, game, profile, alias, action) {
  if (!["remove", "reset"].includes(action))
    throw new Error("Unknown World action");
  await db.batch([
    db
      .prepare(
        `INSERT INTO account_checks VALUES (?, EXISTS (
 SELECT 1 FROM world_entries WHERE game=? AND profile=? AND alias=?))`,
      )
      .bind(game, game, profile, alias),
    db.prepare("DELETE FROM account_checks WHERE game=?").bind(game),
    db
      .prepare("DELETE FROM world_attempts WHERE game=? AND profile=?")
      .bind(game, profile),
    db
      .prepare("DELETE FROM world_reports WHERE game=? AND target=?")
      .bind(game, profile),
    db
      .prepare(
        `UPDATE world_entries SET reset_alias=alias,alias=NULL,suspended=?,best=CASE WHEN ? THEN NULL ELSE best END
 WHERE game=? AND profile=?`,
      )
      .bind(+(action === "remove"), +(action === "remove"), game, profile),
  ]);
}
