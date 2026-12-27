import { active, type Session } from "../accounts/sessions.ts";
import type { Entry } from "./enrollment.ts";

const visible = "game=? AND alias IS NOT NULL AND best IS NOT NULL";
export const leaders = `SELECT alias,picture,best FROM world_entries WHERE ${visible} ORDER BY best DESC,alias LIMIT 100`;
export const own = `SELECT alias,picture,best,1+(SELECT count(*) FROM world_entries WHERE ${visible} AND best>me.best) AS rank
 FROM world_entries me WHERE ${visible} AND profile=?`;

export async function standings(ctx: Session, entry: Entry) {
  const { db, game } = ctx;
  const results = await db.batch<{ alias: string; picture: number; best: number; rank?: number }>([
    ...active(ctx),
    ...entry.guard,
    db.prepare(leaders).bind(game),
    db.prepare(own).bind(game, game, entry.profile),
  ]);
  const top = results.at(-2)!.results;
  let rank = 0;
  for (const [i, row] of top.entries()) {
    if (i === 0 || row.best !== top[i - 1].best) rank = i + 1;
    row.rank = rank;
  }
  return { top, own: results.at(-1)!.results[0] ?? null };
}
