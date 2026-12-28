import { hash } from "../access.ts";
import { check, type Body } from "./eligibility.ts";
import { publishProfile } from "../pictures.ts";
import { progress, storeFields } from "./progress.ts";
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
type StoredProfile = Profile & {
  reachedLevel: number;
  ownedIds: string;
  background: string | null;
  launcher: string | null;
  balloons: string | null;
};
const columns =
  "id,name,picture,revision,rules,best,progress,saved,reached_level AS reachedLevel,owned_ids AS ownedIds,background,launcher,balloons";

function decode(row: StoredProfile, game: Session["game"]) {
  const { reachedLevel, ownedIds, background, launcher, balloons, ...profile } = row;
  return {
    ...profile,
    ...(game === "star-sling"
      ? { reachedLevel, ownedIds: JSON.parse(ownedIds) as string[], background, launcher, balloons }
      : {}),
  };
}

export async function restore(ctx: Session) {
  const { db, account, game } = ctx;
  const rows = await db.batch<StoredProfile>([
    ...active(ctx),
    db
      .prepare(`SELECT ${columns} FROM profiles WHERE account=? AND game=? ORDER BY id`)
      .bind(account, game),
  ]);
  return { profiles: rows.at(-1)!.results.map((row) => decode(row, game)) };
}

async function owned(ctx: Session, id: string) {
  const { db, account, game } = ctx;
  const rows = await db.batch<StoredProfile>([
    ...active(ctx),
    db
      .prepare(`SELECT ${columns} FROM profiles WHERE id=? AND account=? AND game=?`)
      .bind(id, account, game),
  ]);
  const row = rows.at(-1)!.results[0];
  return row && decode(row, game);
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
  worldAdmitted = false,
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
          ...(game === "star-sling" ? storeFields : []),
        ].includes(k),
    )
  )
    return 422;
  if (
    picture !== undefined &&
    picture !== null &&
    (typeof picture !== "number" || !Number.isInteger(picture) || picture < 0 || picture > 17)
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
  if (mode === "attach" && (profile !== undefined || revision !== undefined)) return 400;
  if (mode === "save" && (typeof profile !== "string" || !Number.isSafeInteger(revision)))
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
    if (typeof operation !== "string" || !/^[a-zA-Z0-9_-]{1,64}$/.test(operation)) return 400;
    const previous = await receipt(ctx, operation, digest);
    if (previous) return previous;
  }
  const existing = profile === undefined ? undefined : await owned(ctx, profile);
  if (profile !== undefined && !existing) return 404;
  const best = Math.max(existing?.best ?? 0, input.best);
  const level = Math.max(existing?.progress ?? 0, input.progress);
  const store = {
    reachedLevel: Math.max(existing?.reachedLevel ?? 1, input.reachedLevel ?? 1),
    ownedIds: [...new Set([...(existing?.ownedIds ?? []), ...(input.ownedIds ?? [])])],
    background: input.background ?? existing?.background ?? null,
    launcher: input.launcher ?? existing?.launcher ?? null,
    balloons: input.balloons ?? existing?.balloons ?? null,
  };
  const ownedIds = JSON.stringify(store.ownedIds);
  if (mode === "save" && revision !== existing?.revision) return 409;
  if (ownedIds.length > 8192) return 422;
  if (mode === "preview")
    return {
      ...(game === "star-sling" ? store : {}),
      current: existing ?? null,
      best,
      progress: level,
      pictureConflict: !!existing && picture !== undefined && existing.picture !== picture,
    };
  if (typeof operation !== "string") return 400;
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
    store.reachedLevel,
    ownedIds,
    store.background,
    store.launcher,
    store.balloons,
  ];
  const write = existing
    ? db
        .prepare(
          `UPDATE profiles SET name=?,picture=?,revision=?,rules=?,best=?,progress=?,saved=?,reached_level=?,owned_ids=?,background=?,launcher=?,balloons=? WHERE id=? AND revision=? AND account=? AND game=?`,
        )
        .bind(...values, id, existing.revision, account, game)
    : db
        .prepare(
          `INSERT INTO profiles(name,picture,revision,rules,best,progress,saved,reached_level,owned_ids,background,launcher,balloons,id,account,game)
 SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,?,? WHERE (SELECT count(*) FROM profiles WHERE account=? AND game=?)<64`,
        )
        .bind(...values, id, account, game, account, game);
  try {
    await db.batch([
      ...active(ctx),
      write,
      ...check(ctx, "SELECT 1 WHERE changes()=1"),
      ...(worldAdmitted && existing && picture !== undefined
        ? picture === null
          ? check(
              ctx,
              "SELECT 1 WHERE NOT EXISTS (SELECT 1 FROM world_entries WHERE game=? AND profile=? AND alias IS NOT NULL)",
              game,
              id,
            )
          : [
              db
                .prepare(
                  "UPDATE world_entries SET picture=? WHERE game=? AND profile=? AND alias IS NOT NULL AND suspended=0",
                )
                .bind(picture, game, id),
            ]
        : []),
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

export async function publishEntry(ctx: Session, id: unknown, board: number | null) {
  if (
    ctx.game !== "star-sling" ||
    ctx.age === "under13" ||
    board === null ||
    typeof id !== "string"
  )
    return 403;
  const row = await owned(ctx, id);
  if (!row) return 404;
  return publishProfile(
    ctx.db,
    { id: ctx.device, board },
    { ...row, game: ctx.game },
    (sql, ...args) => [...active(ctx), ...check(ctx, sql, ...args)],
  );
}
