import { removeFromWorld } from "../world/removal.ts";

export type Game = "star-sling" | "math-hyperdrive";
export function gameId(value: unknown): Game | undefined {
  if (value === "star-sling" || value === "math-hyperdrive") return value;
}

export type Installation = {
  db: D1Database;
  device: number;
  game: Game;
  now: number;
};
export type Eligible = Installation & {
  age: string;
  revision: string;
  world: boolean;
};
export type Body = Record<string, unknown>;

export function check({ db, game }: Installation, condition: string, ...args: (string | number)[]) {
  return [
    db
      .prepare("INSERT INTO account_checks VALUES (?, EXISTS (" + condition + "))")
      .bind(game, ...args),
    db.prepare("DELETE FROM account_checks WHERE game=?").bind(game),
  ];
}

export async function consent(ctx: Installation, body: Body) {
  const { db, device, game } = ctx;
  const { age, policy, saves, world } = body;
  if (
    typeof age !== "string" ||
    !["unknown", "under13", "13-17", "18+"].includes(age) ||
    policy !== 1 ||
    typeof saves !== "boolean" ||
    typeof world !== "boolean"
  )
    return 400;
  const enabled = age !== "unknown" && saves;
  const competition = enabled && age !== "under13" && world;
  // A correction to under 13 covers the profiles of the account this device last signed in to.
  const corrected = `SELECT p.game,p.id FROM profiles p
 JOIN sessions s ON s.account=p.account AND s.game=p.game
 JOIN installations i ON i.device=s.device
 WHERE s.device=? AND s.game=? AND i.age<>'under13'`;
  await db.batch([
    ...check(ctx, "SELECT 1 FROM devices WHERE id=? AND revoked=0", device),
    ...(age === "under13" ? removeFromWorld(db, corrected, device, game) : []),
    db
      .prepare(
        `INSERT INTO installations VALUES(?,?,?,?,?,?,?)
 ON CONFLICT(device) DO UPDATE SET age=excluded.age,policy=excluded.policy,saves=excluded.saves,
 world=excluded.world,revision=excluded.revision`,
      )
      .bind(device, game, age, policy, +enabled, +competition, crypto.randomUUID()),
    db.prepare("DELETE FROM challenges WHERE device=?").bind(device),
    // Signed out, but still linked to the account for a later age correction and revocation.
    db.prepare("UPDATE sessions SET access=NULL,refresh=NULL WHERE device=?").bind(device),
  ]);
  return { age, policy, saves: enabled, world: competition };
}

export async function eligibility(ctx: Installation): Promise<Eligible | undefined> {
  const row = await ctx.db
    .prepare(
      `SELECT age,world,revision FROM installations i JOIN devices d ON d.id=i.device
 WHERE device=? AND game=? AND d.revoked=0 AND policy=1 AND saves=1 AND age IN ('under13','13-17','18+')`,
    )
    .bind(ctx.device, ctx.game)
    .first<{ age: string; world: number; revision: string }>();
  if (row) return { ...ctx, ...row, world: row.age !== "under13" && row.world === 1 };
}

export function stillEligible(ctx: Eligible) {
  return check(
    ctx,
    `SELECT 1 FROM installations i JOIN devices d ON d.id=i.device
 WHERE device=? AND game=? AND revision=? AND revoked=0`,
    ctx.device,
    ctx.game,
    ctx.revision,
  );
}
