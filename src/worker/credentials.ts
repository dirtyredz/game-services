import { hash } from "./access.ts";
import {
  check,
  stillEligible,
  type Body,
  type Eligible,
} from "./eligibility.ts";
import { active, invalidate, issue, type Session } from "./sessions.ts";
import { subject } from "./google.ts";

const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
async function printable(raw: string) {
  const checksum = (await hash("checksum:" + raw)).slice(0, 4).toUpperCase();
  return (raw + checksum).match(/.{4}/g)!.join("-");
}
async function verifier(key: unknown) {
  if (typeof key !== "string") return;
  const normalized = key.toUpperCase().replace(/[ -]/g, "");
  const raw = normalized.slice(0, 28);
  if (
    normalized.length !== 32 ||
    ![...raw].every((c) => alphabet.includes(c)) ||
    (await printable(raw)).replaceAll("-", "") !== normalized
  )
    return;
  return hash("key:" + raw);
}

export async function challenge(ctx: Eligible, purpose: string) {
  const { db, game, device, now } = ctx;
  const nonce = purpose === "google";
  const value = nonce
    ? crypto.randomUUID()
    : await printable(
        Array.from(
          crypto.getRandomValues(new Uint8Array(28)),
          (b) => alphabet[b & 31],
        ).join(""),
      );
  const digest = nonce ? await hash(value) : await verifier(value);
  const expires = now + 300;
  await db.batch([
    ...stillEligible(ctx),
    db
      .prepare(
        `INSERT INTO challenges VALUES(?,?,?,?,?)
 ON CONFLICT(device,game,purpose) DO UPDATE SET digest=excluded.digest,expires=excluded.expires`,
      )
      .bind(device, game, purpose, digest!, expires),
  ]);
  return nonce ? { nonce: value, expires } : { key: value, expires };
}

async function consume(ctx: Eligible, purpose: string, digest: string) {
  return ctx.db
    .prepare(
      "DELETE FROM challenges WHERE device=? AND game=? AND purpose=? AND digest=? AND expires>? RETURNING device",
    )
    .bind(ctx.device, ctx.game, purpose, digest, ctx.now)
    .first();
}

export async function rotate(ctx: Session, body: Body) {
  const digest = await verifier(body.key);
  if (
    !digest ||
    body.saved !== true ||
    !(await consume(ctx, "rotate:" + ctx.id, digest))
  )
    return 400;
  const { db, account } = ctx;
  await db.batch([
    ...active(ctx),
    db
      .prepare("UPDATE accounts SET verifier=?,generation=? WHERE id=?")
      .bind(digest, crypto.randomUUID(), account),
    db.prepare(invalidate).bind(account),
  ]);
  return { rotated: true };
}

export async function authenticate(
  ctx: Eligible,
  action: string,
  body: Body,
  aud?: string,
) {
  const { db, game } = ctx;
  const google = body.idToken !== undefined;
  let proof: string | undefined;
  if (google) {
    if (
      !aud ||
      body.key !== undefined ||
      typeof body.idToken !== "string" ||
      typeof body.nonce !== "string" ||
      !(await consume(ctx, "google", await hash(body.nonce)))
    )
      return 401;
    proof = await subject(body.idToken, aud, body.nonce, ctx.now);
  } else {
    proof = await verifier(body.key);
    if (
      action === "register" &&
      (!proof ||
        body.saved !== true ||
        !(await consume(ctx, "register", proof)))
    )
      return 400;
  }
  if (!proof) return 401;
  const column = google ? "google" : "verifier";
  const row = await db
    .prepare(
      `SELECT id,generation,EXISTS(SELECT 1 FROM enrollments WHERE account=accounts.id AND game=?) AS enrolled FROM accounts WHERE ${column}=?`,
    )
    .bind(game, proof)
    .first<{ id: string; generation: string; enrolled: number }>();
  const steps: D1PreparedStatement[] = [];
  const account = row?.id ?? crypto.randomUUID();
  if (action === "register") {
    if (row) return 409;
    steps.push(
      db
        .prepare(
          `INSERT INTO accounts(id,game,${column},generation) VALUES(?,?,?,?)`,
        )
        .bind(account, game, proof, crypto.randomUUID()),
    );
  } else {
    if (!row) return { error: "switch_credential" };
    if (!row.enrolled && action !== "enroll")
      return { error: "enrollment_required" };
    if (row.enrolled && action === "enroll") return 409;
    steps.push(
      ...check(
        ctx,
        "SELECT 1 FROM accounts WHERE id=? AND generation=?",
        account,
        row.generation,
      ),
    );
  }
  if (!row?.enrolled)
    steps.push(
      db.prepare("INSERT INTO enrollments VALUES(?,?)").bind(account, game),
    );
  return issue(ctx, account, steps);
}
