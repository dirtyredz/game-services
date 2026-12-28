// Takes a player's World data out of public view. `players` selects (game, profile) pairs.
// Moderation markers (suspension, reset alias) stay, without a public name or score.
export function removeFromWorld(db: D1Database, players: string, ...args: (string | number)[]) {
  const links = [
    ["world_blocks", "viewer"],
    ["world_reports", "reporter"],
  ].map(([table, actor]) =>
    db
      .prepare(
        `DELETE FROM ${table} WHERE (game,target) IN (${players}) OR (game,${actor}) IN (${players})`,
      )
      .bind(...args, ...args),
  );
  const own = (sql: string) => db.prepare(`${sql} (game,profile) IN (${players})`).bind(...args);
  return [
    ...links,
    own("DELETE FROM world_attempts WHERE"),
    own("DELETE FROM world_entries WHERE suspended=0 AND reset_alias IS NULL AND"),
    own("UPDATE world_entries SET alias=NULL,best=NULL WHERE suspended=0 AND"),
  ];
}
