import { memberSql, termsVersion } from "./boards.ts";
import { progressFields, type ProgressRow } from "./familyProgress.ts";
import type { Member } from "./names.ts";
import { scoreSource } from "./scoreStore.ts";

export function legacy(row: { name: string; score: number }) {
  return { name: row.name, score: Math.min(row.score, 30) };
}

export async function standings(
  db: D1Database,
  { id, board }: Member,
  totals: boolean,
  includeRoster: boolean,
  accepted: boolean,
) {
  const source = scoreSource(board);
  const unscored = includeRoster
    ? ` UNION ALL
 SELECT canonical,name,NULL AS score FROM family_names WHERE board=?
 AND canonical NOT IN (SELECT canonical FROM ${source})`
    : "";
  const progress = includeRoster && accepted;
  const { results } = await db
    .prepare(
      `SELECT s.name,s.score,COALESCE(p.extra_id, p.picture_id) AS pictureId
 ${progress ? ",f.reached_level,f.owned_ids" : ""}
 FROM (SELECT canonical,name,score FROM ${source}${unscored}) s LEFT JOIN player_pictures p
 ON p.board=? AND p.canonical=s.canonical
 ${progress ? "LEFT JOIN family_progress f ON f.board=? AND f.canonical=s.canonical" : ""}
 WHERE EXISTS (${memberSql}${accepted ? " AND m.terms_version=" + termsVersion : ""})
 ORDER BY s.score DESC,s.canonical ASC`,
    )
    .bind(
      ...(includeRoster ? [board] : []),
      board,
      ...(progress ? [board] : []),
      id,
      board,
    )
    .all<
      ProgressRow & {
        name: string;
        score: number | null;
        pictureId: number | null;
      }
    >();
  const scores = [];
  const roster = [];
  for (const result of results) {
    const { name, score, pictureId } = result;
    const fields = {
      ...(pictureId === null ? {} : { pictureId }),
      ...(progress ? progressFields(result) : {}),
    };
    if (score === null) roster.push({ name, ...fields });
    else
      scores.push({
        ...(totals ? { name, score } : legacy({ name, score })),
        ...fields,
      });
  }
  return includeRoster ? { scores, roster } : { scores };
}
