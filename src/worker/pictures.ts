import { memberSql, termsVersion } from "./boards.ts";
import {
  acceptable,
  namedBody,
  openNameSql,
  publish,
  type Member,
} from "./names.ts";

// IDs above the original twelve live in extra_id.
function columns(pictureId: number) {
  return pictureId < 12 ? [pictureId, null] : [0, pictureId];
}

/**
 * Adds a new roster entry for a verified account profile; it never claims a name.
 * guard returns the statements that abort the batch unless the condition holds.
 */
export async function publishProfile(
  db: D1Database,
  { id, board }: Member,
  profile: {
    game: string;
    id: string;
    name: string | null;
    picture: number | null;
    revision: number;
  },
  guard: (sql: string, ...args: (string | number)[]) => D1PreparedStatement[],
) {
  const { name, picture } = profile;
  if (!name || picture === null || !acceptable(name, board === 0)) return 422;
  const key = name.toLowerCase();
  await db.batch([
    ...guard(
      `${memberSql} AND m.terms_version=? AND ${openNameSql(board)}
 AND EXISTS(SELECT 1 FROM profiles WHERE id=? AND revision=?)`,
      id,
      board,
      termsVersion,
      key,
      board,
      key,
      profile.id,
      profile.revision,
    ),
    db
      .prepare("INSERT INTO profile_entries VALUES(?,?,?,?)")
      .bind(profile.game, profile.id, board, key),
    db
      .prepare("INSERT INTO player_pictures VALUES(?,?,?,?)")
      .bind(board, key, ...columns(picture)),
  ]);
  return { published: true };
}

export async function putPicture(
  db: D1Database,
  member: Member,
  request: Request,
) {
  const input = await namedBody(request);
  if (typeof input === "number") return input;
  const { name, key, data } = input;
  const pictureId: unknown = data.pictureId;
  if (
    Object.keys(data).length !== 2 ||
    typeof pictureId !== "number" ||
    !Number.isInteger(pictureId) ||
    pictureId < 0 ||
    pictureId > 17
  )
    return 400;

  const saved = await publish<{ pictureId: number }>(
    db,
    member,
    name,
    key,
    "INSERT INTO player_pictures(board,canonical,picture_id,extra_id) SELECT ?,?,?,?",
    [member.board, key, ...columns(pictureId)],
    "ON CONFLICT(board,canonical) DO UPDATE SET picture_id=CASE WHEN excluded.extra_id IS NULL THEN excluded.picture_id ELSE player_pictures.picture_id END, extra_id=excluded.extra_id RETURNING picture_id AS pictureId",
  );
  return typeof saved === "number" ? saved : { name, pictureId };
}
