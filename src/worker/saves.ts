import { hash } from "./access.ts";
import { memberSql, termsVersion } from "./boards.ts";
import { check, type Body } from "./eligibility.ts";
import { acceptable, activeNames } from "./names.ts";
import { progress } from "./progress.ts";
import { active, type Session } from "./sessions.ts";

type Profile = {
  id: string;
  name: string | null;
  picture: number | null;
  revision: number;
  rules: number;
  best: number;
  progress: number;
  saved: number;
};
const columns = "id,name,picture,revision,rules,best,progress,saved";

export async function restore(ctx: Session) {
  const { db, account, game } = ctx;
  const rows = await db.batch([
    ...active(ctx),
    db
      .prepare(
        `SELECT ${columns} FROM profiles WHERE account=? AND game=? ORDER BY id`,
      )
      .bind(account, game),
  ]);
  return { profiles: rows.at(-1)!.results };
}

async function owned(ctx: Session, id: string) {
  const { db, account, game } = ctx;
  const rows = await db.batch<Profile>([
    ...active(ctx),
    db
      .prepare(
        `SELECT ${columns} FROM profiles WHERE id=? AND account=? AND game=?`,
      )
      .bind(id, account, game),
  ]);
  return rows.at(-1)!.results[0];
}

type Receipt = {
  profile: string;
  revision: number;
  saved: number;
  digest: string;
};
async function receipt(ctx: Session, operation: string, digest: string) {
  const { db, account, game } = ctx;
  const rows = await db.batch<Receipt>([
    ...active(ctx),
    db
      .prepare(
        "SELECT profile,revision,saved,digest FROM acknowledgements WHERE account=? AND game=? AND operation=?",
      )
      .bind(account, game, operation),
  ]);
  const row = rows.at(-1)!.results[0];
  if (row)
    return row.digest === digest
      ? {
          operation,
          profile: row.profile,
          revision: row.revision,
          saved: row.saved,
        }
      : 409;
}

export async function save(
  ctx: Session,
  body: Body,
  mode: "attach" | "preview" | "save",
) {
  const { db, game, account, now } = ctx;
  const { operation, profile, picture, name, revision } = body;
  const input = progress(game, body);
  if (
    !input ||
    Object.keys(body).some(
      (k) =>
        ![
          "operation",
          "profile",
          "picture",
          "name",
          "revision",
          "rules",
          "best",
          "progress",
        ].includes(k),
    )
  )
    return 422;
  if (
    picture !== undefined &&
    picture !== null &&
    (typeof picture !== "number" ||
      !Number.isInteger(picture) ||
      picture < 0 ||
      picture > 17)
  )
    return 422;
  if (
    name !== undefined &&
    name !== null &&
    (ctx.age === "under13" ||
      typeof name !== "string" ||
      !/^\p{L}+(?:['’-]\p{L}+)*$/u.test(name) ||
      [...name].length > 24 ||
      name.normalize("NFC") !== name)
  )
    return 422;
  if (mode === "attach" && (profile !== undefined || revision !== undefined))
    return 400;
  if (
    mode === "save" &&
    (typeof profile !== "string" || !Number.isSafeInteger(revision))
  )
    return 400;
  if (profile !== undefined && typeof profile !== "string") return 400;
  const digest = await hash(
    JSON.stringify([
      mode,
      profile,
      revision,
      input,
      picture === undefined ? false : picture,
      name === undefined ? false : name,
    ]),
  );
  if (mode !== "preview") {
    if (
      typeof operation !== "string" ||
      !/^[a-zA-Z0-9_-]{1,64}$/.test(operation)
    )
      return 400;
    const previous = await receipt(ctx, operation, digest);
    if (previous) return previous;
  }
  const existing =
    profile === undefined ? undefined : await owned(ctx, profile);
  if (profile !== undefined && !existing) return 404;
  const best = Math.max(existing?.best ?? 0, input.best);
  const level = Math.max(existing?.progress ?? 0, input.progress);
  if (mode === "preview")
    return {
      current: existing ?? null,
      best,
      progress: level,
      pictureConflict:
        !!existing && picture !== undefined && existing.picture !== picture,
    };
  if (typeof operation !== "string") return 400;
  if (existing && revision !== existing.revision) return 409;
  const id = existing?.id ?? crypto.randomUUID();
  const next = (existing?.revision ?? 0) + 1;
  const values = [
    name === undefined ? (existing?.name ?? null) : name,
    picture === undefined ? (existing?.picture ?? null) : picture,
    next,
    input.rules,
    best,
    level,
    now,
  ];
  const write = existing
    ? db
        .prepare(
          `UPDATE profiles SET name=?,picture=?,revision=?,rules=?,best=?,progress=?,saved=? WHERE id=? AND revision=? AND account=? AND game=?`,
        )
        .bind(...values, id, existing.revision, account, game)
    : db
        .prepare(
          `INSERT INTO profiles(name,picture,revision,rules,best,progress,saved,id,account,game)
 SELECT ?,?,?,?,?,?,?,?,?,? WHERE (SELECT count(*) FROM profiles WHERE account=? AND game=?)<64`,
        )
        .bind(...values, id, account, game, account, game);
  try {
    await db.batch([
      ...active(ctx),
      write,
      ...check(ctx, "SELECT 1 WHERE changes()=1"),
      db
        .prepare(
          "INSERT INTO acknowledgements(game,account,profile,operation,digest,revision,saved) VALUES(?,?,?,?,?,?,?)",
        )
        .bind(game, account, id, operation, digest, next, now),
    ]);
  } catch (error) {
    const previous = await receipt(ctx, operation, digest);
    if (previous) return previous;
    throw error;
  }
  return { profile: id, operation, revision: next, saved: now };
}

export async function publishEntry(
  ctx: Session,
  id: unknown,
  board: number | null,
) {
  if (
    ctx.game !== "star-sling" ||
    ctx.age === "under13" ||
    board === null ||
    typeof id !== "string"
  )
    return 403;
  const row = await owned(ctx, id);
  if (!row) return 404;
  const { picture, name } = row;
  if (!name || picture === null || !acceptable(name, board === 0)) return 422;
  const key = name.toLowerCase();
  const { db, device, game } = ctx;
  const names = activeNames(board);
  await db.batch([
    ...active(ctx),
    ...check(
      ctx,
      memberSql +
        ` AND m.terms_version=? AND NOT EXISTS(SELECT 1 FROM (${names}) WHERE canonical=?)
 AND NOT EXISTS(SELECT 1 FROM removed_names WHERE board=? AND canonical=?)
 AND (SELECT count(*) FROM (${names}))<32 AND EXISTS(SELECT 1 FROM profiles WHERE id=? AND revision=?)`,
      device,
      board,
      termsVersion,
      key,
      board,
      key,
      id,
      row.revision,
    ),
    db
      .prepare("INSERT INTO profile_entries VALUES(?,?,?,?)")
      .bind(game, id, board, key),
    db
      .prepare("INSERT INTO player_pictures VALUES(?,?,?,?)")
      .bind(
        board,
        key,
        picture < 12 ? picture : 0,
        picture >= 12 ? picture : null,
      ),
  ]);
  return { published: true };
}
