import { memberSql, termsVersion } from "./boards.ts";
import { namedBody, type Member } from "./names.ts";
import { scoreSource } from "./scoreStore.ts";
import { levelFor, maxScore } from "./starSlingRules.ts";

const catalogue = new Set([
  "background.beacon-bay",
  "background.windrose-hill",
  "background.tide-gates",
  "background.comet-ridge",
  "background.sunset-clouds",
  "background.glacier-lake",
  "background.peach-canyon",
  "background.crystal-orbit",
  "background.aurora-pines",
  "background.midnight-city",
  "launcher.star-sling",
  "launcher.sunstrike",
  "launcher.ice-shard",
  "launcher.moonbeam",
  "balloon.smiles",
  "balloon.starburst",
  "balloon.ripples",
  "balloon.facets",
]);

export type ProgressRow = {
  reached_level: number | null;
  owned_ids: string | null;
};

export function progressFields(row: ProgressRow) {
  return {
    reachedLevel: row.reached_level ?? 1,
    ownedIds:
      row.owned_ids === null ? [] : (JSON.parse(row.owned_ids) as string[]),
  };
}

export async function putProgress(
  db: D1Database,
  { id, board }: Member,
  request: Request,
) {
  if (request.method !== "PUT") return 405;
  const input = await namedBody(request);
  if (typeof input === "number") return input;
  const { name, key, data } = input;
  if (
    Object.keys(data).length !== 3 ||
    !Object.hasOwn(data, "reachedLevel") ||
    !Object.hasOwn(data, "ownedIds")
  )
    return 400;
  const { reachedLevel, ownedIds } = data;
  if (
    typeof reachedLevel !== "number" ||
    !Number.isInteger(reachedLevel) ||
    reachedLevel < 1 ||
    reachedLevel > levelFor(maxScore) ||
    !Array.isArray(ownedIds) ||
    ownedIds.length > catalogue.size ||
    !ownedIds.every((item) => catalogue.has(item))
  )
    return 422;

  const decision = `SELECT CASE
    WHEN NOT EXISTS (${memberSql} AND m.terms_version=?) THEN 403
    WHEN EXISTS (SELECT 1 FROM removed_names WHERE board=? AND canonical=?) THEN 410
    WHEN EXISTS (SELECT 1 FROM ${scoreSource(board)} WHERE canonical=?)
      OR EXISTS (SELECT 1 FROM family_names WHERE board=? AND canonical=?) THEN 200
    ELSE 409 END AS status`;
  const args = [id, board, termsVersion, board, key, key, board, key];
  const [saved, access] = await db.batch<ProgressRow & { status: number }>([
    db
      .prepare(
        `INSERT INTO family_progress(board,canonical,reached_level,owned_ids)
    SELECT ?,?,?,? WHERE (${decision})=200
    ON CONFLICT(board,canonical) DO UPDATE SET
      reached_level=max(reached_level,excluded.reached_level),
      owned_ids=(SELECT json_group_array(value) FROM (
        SELECT value FROM json_each(family_progress.owned_ids)
        UNION SELECT value FROM json_each(excluded.owned_ids) ORDER BY value
      ))
    RETURNING reached_level,owned_ids`,
      )
      .bind(
        board,
        key,
        reachedLevel,
        JSON.stringify([...new Set(ownedIds)].sort()),
        ...args,
      ),
    db.prepare(decision).bind(...args),
  ]);
  const row = saved.results[0];
  return row ? { name, ...progressFields(row) } : access.results[0].status;
}
