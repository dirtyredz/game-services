import { active, type Session } from "../accounts/sessions.ts";
import type { Entry } from "./enrollment.ts";

const visible = "game=? AND alias IS NOT NULL AND best IS NOT NULL";
export const leaders = `SELECT alias,picture,best,EXISTS(
 SELECT 1 FROM world_blocks WHERE game=world_entries.game AND viewer=? AND target=world_entries.profile
 ) AS blocked FROM world_entries WHERE ${visible} ORDER BY best DESC,alias LIMIT 100`;
export const own = `SELECT alias,picture,best,1+(SELECT count(*) FROM world_entries WHERE ${visible} AND best>me.best) AS rank
 FROM world_entries me WHERE ${visible} AND profile=?`;

export async function standings(ctx: Session, entry: Entry) {
  const { db, game } = ctx;
  const results = await db.batch<{
    alias: string;
    picture: number;
    best: number;
    rank?: number;
    blocked?: number;
  }>([
    ...active(ctx),
    ...entry.guard,
    db.prepare(leaders).bind(entry.profile, game),
    db.prepare(own).bind(game, game, entry.profile),
  ]);
  const rows = results.at(-2)!.results;
  const top = [];
  let rank = 0;
  for (const [i, row] of rows.entries()) {
    if (i === 0 || row.best !== rows[i - 1].best) rank = i + 1;
    if (!row.blocked) top.push({ alias: row.alias, picture: row.picture, best: row.best, rank });
  }
  return { top, own: results.at(-1)!.results[0] ?? null };
}
