import { check, type Body } from "../accounts/eligibility.ts";
import { active, type Session } from "../accounts/sessions.ts";
import { carried, levelFor, validCarried } from "../starSlingRules.ts";
import type { Entry } from "./enrollment.ts";

export function unlocked(best: number | null) {
  return levelFor(best ?? 0);
}

export async function issue(ctx: Session, entry: Entry, body: Body) {
  const { game, db, device } = ctx;
  const { startLevel } = body;
  if (
    Object.keys(body).length !== 2 ||
    typeof startLevel !== "number" ||
    !Number.isInteger(startLevel) ||
    startLevel < 1 ||
    startLevel > unlocked(entry.best)
  )
    return 422;
  const attempt = crypto.randomUUID();
  const issued = Date.now();
  const expires = Math.floor(issued / 1000) + 1800;
  await db.batch([
    ...active(ctx),
    ...entry.guard,
    ...check(
      ctx,
      "SELECT 1 FROM world_entries WHERE game=? AND profile=? AND coalesce(best,0)>=?",
      game,
      entry.profile,
      carried(startLevel),
    ),
    db
      .prepare(
        `INSERT INTO world_attempts(game,id,profile,session,device,rules,start_level,issued_ms,expires)
 VALUES(?,?,?,?,?,1,?,?,?)`,
      )
      .bind(game, attempt, entry.profile, ctx.id, device, startLevel, issued, expires),
  ]);
  return { attempt, rules: 1, startLevel, expires };
}

export async function submit(ctx: Session, entry: Entry, body: Body) {
  const { game, db, device } = ctx;
  const { attempt, rules, startLevel, score, durationMs } = body;
  if (
    Object.keys(body).length !== 6 ||
    typeof attempt !== "string" ||
    rules !== 1 ||
    typeof startLevel !== "number" ||
    typeof score !== "number" ||
    !Number.isInteger(score) ||
    typeof durationMs !== "number" ||
    !Number.isSafeInteger(durationMs) ||
    durationMs < 0 ||
    !validCarried(score, durationMs, startLevel)
  )
    return 422;
  const { profile } = entry;
  const now = Date.now();
  const result = await db.batch<{ best: number }>([
    ...active(ctx),
    ...entry.guard,
    ...check(
      ctx,
      `SELECT 1 FROM world_attempts WHERE game=? AND id=? AND profile=? AND session=? AND device=?
 AND rules=? AND start_level=? AND expires>? AND issued_ms<=?
 AND (score IS NULL OR (score=? AND duration_ms=?))`,
      game,
      attempt,
      profile,
      ctx.id,
      device,
      rules,
      startLevel,
      Math.floor(now / 1000),
      now - durationMs,
      score,
      durationMs,
    ),
    db
      .prepare(`UPDATE world_entries SET best=max(coalesce(best,0),?) WHERE game=? AND profile=?`)
      .bind(score, game, profile),
    db
      .prepare(
        `UPDATE world_attempts SET score=?,duration_ms=?,accepted_best=(SELECT best FROM world_entries WHERE game=? AND profile=?)
 WHERE game=? AND id=? AND score IS NULL`,
      )
      .bind(score, durationMs, game, profile, game, attempt),
    db
      .prepare("SELECT accepted_best AS best FROM world_attempts WHERE game=? AND id=?")
      .bind(game, attempt),
  ]);
  const { best } = result.at(-1)!.results[0];
  return { attempt, best, maxStart: unlocked(best) };
}
