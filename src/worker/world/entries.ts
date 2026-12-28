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

// Clears what hangs off the players' entries. `players` selects (game, profile) pairs.
function clear(db: D1Database, players: string, args: (string | number)[]) {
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
  return { own, steps: [...links, own("DELETE FROM world_attempts WHERE")] };
}

// Voluntary withdrawal: nothing stays public, and the alias stays reserved for this profile.
// Suspended rows are left alone.
export function withdrawFromWorld(db: D1Database, game: string, profile: string) {
  const { own, steps } = clear(db, "SELECT ?,?", [game, profile]);
  return [
    ...steps,
    own(`UPDATE world_entries SET best=NULL,alias=NULL,
 reset_alias=CASE WHEN alias IS NULL THEN reset_alias ELSE coalesce(reset_alias,'')||'|'||alias END
 WHERE suspended=0 AND`),
  ];
}

// The under-13 correction: releases the alias too. Moderation markers stay.
export function removeFromWorld(db: D1Database, players: string, ...args: (string | number)[]) {
  const { own, steps } = clear(db, players, args);
  return [
    ...steps,
    own(
      "DELETE FROM world_entries WHERE suspended=0 AND (reset_alias IS NULL OR reset_alias LIKE '|%') AND",
    ),
    own(
      `UPDATE world_entries SET alias=NULL,best=NULL,reset_alias=${released} WHERE suspended=0 AND`,
    ),
  ];
}
