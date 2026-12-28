import { check, type Body } from "../accounts/eligibility.ts";
import { active, type Session } from "../accounts/sessions.ts";
import { carried, levelFor, maxScore, validCarried } from "../starSlingRules.ts";
import type { Entry } from "./enrollment.ts";

export function unlocked(best: number | null, savedLevel: number | null) {
  return Math.min(levelFor(maxScore), Math.max(savedLevel ?? 1, levelFor(best ?? 0)));
}

export async function issue(ctx: Session, entry: Entry, body: Body) {
  const { game, db, device } = ctx;
  const { startLevel } = body;
  if (
    Object.keys(body).length !== 2 ||
    typeof startLevel !== "number" ||
    !Number.isInteger(startLevel) ||
    startLevel < 1 ||
    startLevel > entry.maxStart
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
      `SELECT 1 FROM profiles p JOIN world_entries w ON w.game=p.game AND w.profile=p.id
 WHERE p.game=? AND p.id=? AND p.account=?
 AND (max(p.progress,p.reached_level)>=? OR w.best>=?)`,
      game,
      entry.profile,
      ctx.account,
      startLevel,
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
  const result = await db.batch<{ best: number; savedLevel: number | null }>([
    ...active(ctx),
    ...entry.guard,
    ...check(
      ctx,
      `SELECT 1 FROM world_attempts WHERE game=? AND id=? AND profile=? AND session=? AND device=?
 AND rules=? AND start_level=? AND expires>? AND issued_ms<=?
 AND (score IS NULL OR (score=? AND duration_ms=?))
 AND EXISTS (SELECT 1 FROM profiles p WHERE p.game=world_attempts.game AND p.id=world_attempts.profile AND p.account=?)`,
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
      ctx.account,
    ),
    db
      .prepare(`UPDATE world_entries SET best=max(coalesce(best,0),?) WHERE game=? AND profile=?`)
      .bind(score, game, profile),
    db
      .prepare(
        `UPDATE world_attempts SET score=?,duration_ms=?,
 accepted_best=(SELECT best FROM world_entries WHERE game=? AND profile=?),
 accepted_saved_level=(SELECT max(progress,reached_level) FROM profiles WHERE game=? AND id=? AND account=?)
 WHERE game=? AND id=? AND score IS NULL`,
      )
      .bind(score, durationMs, game, profile, game, profile, ctx.account, game, attempt),
    db
      .prepare(
        "SELECT accepted_best AS best,accepted_saved_level AS savedLevel FROM world_attempts WHERE game=? AND id=?",
      )
      .bind(game, attempt),
  ]);
  const { best, savedLevel } = result.at(-1)!.results[0];
  return { attempt, best, maxStart: unlocked(best, savedLevel) };
}
