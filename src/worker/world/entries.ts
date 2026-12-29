// How a World entry row takes, keeps and loses its alias. A withdrawn row has no alias column value,
// so it is never public; it holds the name in reset_alias after any moderated one: "moderated|held".
const marker = "substr(reset_alias,1,instr(reset_alias,'|')-1)";
const released = `CASE WHEN instr(reset_alias,'|')>0 THEN nullif(${marker},'') ELSE reset_alias END`;

export function readMarker(value: string | null) {
  const [first, held] = value?.split("|") ?? [];
  return { moderated: first || null, held };
}

// Takes a free alias, or the player's own held one. A name another row holds is not free.
export function claimAlias(
  db: D1Database,
  game: string,
  profile: string,
  alias: string,
  picture: number,
) {
  return db
    .prepare(
      `INSERT INTO world_entries(game,profile,alias,picture) SELECT ?,?,?,? WHERE NOT EXISTS
 (SELECT 1 FROM world_entries WHERE game=? AND profile<>? AND reset_alias LIKE '%|'||?)
 ON CONFLICT(game,alias) DO NOTHING
 ON CONFLICT(game,profile) DO UPDATE SET alias=excluded.alias,picture=excluded.picture,
 reset_alias=${released}
 WHERE alias IS NULL AND suspended=0 AND reset_alias IS NOT excluded.alias
 AND (coalesce(instr(reset_alias,'|'),0)=0 OR reset_alias LIKE '%|'||excluded.alias)`,
    )
    .bind(game, profile, alias, picture, game, profile, alias);
}

// Rows the players own: their blocks, the reports they filed and their attempts. `players` selects
// (game, profile) pairs.
function clear(db: D1Database, players: string, args: (string | number)[]) {
  const where = (sql: string, column = "profile") =>
    db.prepare(`${sql} (game,${column}) IN (${players})`).bind(...args);
  const steps = [
    where("DELETE FROM world_blocks WHERE", "viewer"),
    where("DELETE FROM world_reports WHERE", "reporter"),
    where("DELETE FROM world_attempts WHERE"),
  ];
  return { where, steps };
}

// Voluntary withdrawal: nothing stays public, and the alias stays reserved for this profile.
// Other players' reports and blocks against it stay, so rejoining cannot shed them.
// Suspended rows are left alone.
export function withdrawFromWorld(db: D1Database, game: string, profile: string) {
  const { where, steps } = clear(db, "SELECT ?,?", [game, profile]);
  return [
    ...steps,
    where(`UPDATE world_entries SET best=NULL,alias=NULL,
 reset_alias=CASE WHEN alias IS NULL THEN reset_alias ELSE coalesce(reset_alias,'')||'|'||alias END
 WHERE suspended=0 AND`),
  ];
}

// The under-13 correction: clears reports and blocks against the players and releases the alias.
// Moderation markers stay.
export function removeFromWorld(db: D1Database, players: string, ...args: (string | number)[]) {
  const { where, steps } = clear(db, players, args);
  return [
    ...steps,
    where("DELETE FROM world_blocks WHERE", "target"),
    where("DELETE FROM world_reports WHERE", "target"),
    where(
      "DELETE FROM world_entries WHERE suspended=0 AND (reset_alias IS NULL OR reset_alias LIKE '|%') AND",
    ),
    where(
      `UPDATE world_entries SET alias=NULL,best=NULL,reset_alias=${released} WHERE suspended=0 AND`,
    ),
  ];
}
