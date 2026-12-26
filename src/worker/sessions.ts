import { hash } from "./access.ts";
import { check, stillEligible, type Eligible } from "./eligibility.ts";

// Keep the installation discoverable for lost-device revocation after remote sign-out.
export const invalidate =
  "UPDATE sessions SET access=NULL,refresh=NULL WHERE account=?";

export type Session = Eligible & {
  account: string;
  id: string;
  access: string;
  authenticated: number;
};
export async function session(
  ctx: Eligible,
  request: Request,
): Promise<Session | undefined> {
  const token = request.headers.get("X-Access-Token");
  if (!token) return;
  const access = await hash(token);
  const row = await ctx.db
    .prepare(
      "SELECT account,id,authenticated FROM sessions WHERE device=? AND game=? AND access=? AND expires>?",
    )
    .bind(ctx.device, ctx.game, access, ctx.now)
    .first<{ account: string; id: string; authenticated: number }>();
  if (row) return { ...ctx, ...row, access };
}

export function active(ctx: Session) {
  return [
    ...stillEligible(ctx),
    ...check(
      ctx,
      "SELECT 1 FROM sessions WHERE device=? AND access=?",
      ctx.device,
      ctx.access,
    ),
  ];
}

async function credentials(now: number) {
  const access = crypto.randomUUID() + crypto.randomUUID();
  const refresh = crypto.randomUUID() + crypto.randomUUID();
  const expires = now + 600,
    refreshUntil = now + 30 * 86400;
  return {
    response: { access, refresh, expires, refreshUntil },
    values: [await hash(access), await hash(refresh), expires, refreshUntil],
  };
}

export async function issue(
  ctx: Eligible,
  account: string,
  steps: D1PreparedStatement[],
) {
  const { db, device, game, now } = ctx;
  const { response, values } = await credentials(now);
  const id = crypto.randomUUID();
  await db.batch([
    ...stillEligible(ctx),
    ...steps,
    db.prepare("DELETE FROM sessions WHERE device=?").bind(device),
    db.prepare("DELETE FROM challenges WHERE device=?").bind(device),
    db
      .prepare(
        `INSERT INTO sessions(device,game,account,id,authenticated,access,refresh,expires,refresh_until)
 VALUES(?,?,?,?,?,?,?,?,?)`,
      )
      .bind(device, game, account, id, now, ...values),
  ]);
  return { ...response, id, account };
}

export async function refresh(ctx: Eligible, token: unknown) {
  if (typeof token !== "string") return 400;
  const { db, device, game, now } = ctx;
  const { response, values } = await credentials(now);
  const row = await db
    .prepare(
      `UPDATE sessions SET access=?,refresh=?,expires=?,refresh_until=?
 WHERE device=? AND game=? AND refresh=? AND refresh_until>? AND EXISTS
 (SELECT 1 FROM devices WHERE id=? AND revoked=0) RETURNING id,account`,
    )
    .bind(...values, device, game, await hash(token), now, device)
    .first();
  return row ? { ...response, ...row } : 401;
}

export async function devices(ctx: Session) {
  const { db, account, now } = ctx;
  const result = await db.batch([
    ...active(ctx),
    db
      .prepare(
        `SELECT s.id,s.game,s.authenticated,d.last_seen AS lastSeen,
 (s.refresh IS NOT NULL AND s.refresh_until>?) AS signedIn FROM sessions s
 JOIN devices d ON d.id=s.device WHERE account=? AND d.revoked=0 ORDER BY s.id`,
      )
      .bind(now, account),
  ]);
  return { devices: result.at(-1)!.results, current: ctx.id };
}

export async function revoke(ctx: Session, id: unknown) {
  if (typeof id !== "string") return 400;
  const { db, account } = ctx;
  const target = "SELECT device FROM sessions WHERE account=? AND id=?";
  await db.batch([
    ...active(ctx),
    ...check(ctx, target, account, id),
    db
      .prepare(`UPDATE devices SET revoked=1 WHERE id IN (${target})`)
      .bind(account, id),
    db
      .prepare(
        `UPDATE boards SET invite_digest=NULL,invite_expires=NULL WHERE id IN (SELECT board FROM board_members WHERE device_id IN (${target}))`,
      )
      .bind(account, id),
    db
      .prepare(`DELETE FROM board_members WHERE device_id IN (${target})`)
      .bind(account, id),
    db
      .prepare(`DELETE FROM challenges WHERE device IN (${target})`)
      .bind(account, id),
    db
      .prepare("DELETE FROM sessions WHERE account=? AND id=?")
      .bind(account, id),
  ]);
  return { revoked: true };
}

export async function signOut(ctx: Session, everywhere: boolean) {
  const { db, account, id } = ctx;
  await db.batch([
    ...active(ctx),
    ...(everywhere
      ? [
          db
            .prepare("UPDATE accounts SET generation=? WHERE id=?")
            .bind(crypto.randomUUID(), account),
        ]
      : []),
    everywhere
      ? db.prepare(invalidate).bind(account)
      : db
          .prepare("DELETE FROM sessions WHERE account=? AND id=?")
          .bind(account, id),
  ]);
  return { signedOut: true };
}
