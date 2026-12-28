import { check, type Body } from "../accounts/eligibility.ts";
import { active, type Session } from "../accounts/sessions.ts";
import { generateAlias } from "./aliases.ts";
import { issue, submit, unlocked } from "./attempts.ts";
import { standings } from "./ranking.ts";

export type Entry = { profile: string; maxStart: number; guard: D1PreparedStatement[] };

export async function world(ctx: Session, path: string, body: Body) {
  const { db, game, account } = ctx;
  const { profile, picture, revision } = body;
  if (typeof profile !== "string") return 400;
  const row = await db
    .prepare(
      `SELECT w.alias,w.best,w.picture,w.suspended,max(p.progress,p.reached_level) AS savedLevel FROM profiles p
 LEFT JOIN world_entries w ON w.profile=p.id AND w.game=p.game
 WHERE p.game=? AND p.id=? AND p.account=?`,
    )
    .bind(game, profile, account)
    .first<{
      alias: string | null;
      best: number | null;
      savedLevel: number;
      picture: number | null;
      suspended: number | null;
    }>();
  if (!row) return 404;
  if (row.suspended) return 403;
  const maxStart = unlocked(row.best, row.savedLevel);
  if (path === "/v3/world/status") {
    return {
      enrolled: !!row.alias,
      alias: row.alias,
      picture: row.picture,
      best: row.best,
      maxStart,
    };
  }
  if (path === "/v3/world/enroll") {
    if (
      typeof revision !== "number" ||
      !Number.isSafeInteger(revision) ||
      body.optIn !== true ||
      Object.keys(body).length !== 4 ||
      typeof picture !== "number" ||
      !Number.isInteger(picture) ||
      picture < 0 ||
      picture > 17
    )
      return 422;

    for (let attempt = 0; attempt < 5; attempt++) {
      const results = await db.batch<{ alias: string | null }>([
        ...active(ctx),
        ...check(
          ctx,
          "SELECT 1 FROM profiles WHERE game=? AND id=? AND account=? AND revision=? AND picture=?",
          game,
          profile,
          account,
          revision,
          picture,
        ),
        db
          .prepare(
            `INSERT INTO world_entries(game,profile,alias,picture) VALUES(?,?,?,?)
 ON CONFLICT(game,alias) DO NOTHING
 ON CONFLICT(game,profile) DO UPDATE SET alias=excluded.alias,picture=excluded.picture
 WHERE alias IS NULL AND suspended=0 AND reset_alias IS NOT excluded.alias`,
          )
          .bind(game, profile, generateAlias(), picture),
        db
          .prepare("SELECT alias FROM world_entries WHERE game=? AND profile=?")
          .bind(game, profile),
      ]);
      const alias = results.at(-1)!.results[0]?.alias;
      if (alias) return { alias, picture };
    }
    return 409;
  }
  if (path === "/v3/world/withdraw") {
    await db.batch([
      ...active(ctx),
      db
        .prepare("DELETE FROM world_blocks WHERE game=? AND (target=? OR viewer=?)")
        .bind(game, profile, profile),
      db
        .prepare("DELETE FROM world_reports WHERE game=? AND (target=? OR reporter=?)")
        .bind(game, profile, profile),
      db.prepare("DELETE FROM world_attempts WHERE game=? AND profile=?").bind(game, profile),
      db
        .prepare("DELETE FROM world_entries WHERE game=? AND profile=? AND suspended=0")
        .bind(game, profile),
    ]);
    return { withdrawn: true };
  }
  if (!row.alias) return 403;
  const entry = {
    profile,
    maxStart,
    guard: check(
      ctx,
      "SELECT 1 FROM world_entries WHERE game=? AND profile=? AND alias=?",
      game,
      profile,
      row.alias,
    ),
  };
  switch (path) {
    case "/v3/world/attempt":
      return issue(ctx, entry, body);
    case "/v3/world/submit":
      return submit(ctx, entry, body);
    case "/v3/world/standings":
      return standings(ctx, entry);
    case "/v3/world/blocked": {
      const results = await db.batch<{ alias: string }>([
        ...active(ctx),
        ...entry.guard,
        db
          .prepare(
            `SELECT w.alias FROM world_blocks b
 JOIN world_entries w ON w.game=b.game AND w.profile=b.target
 WHERE b.game=? AND b.viewer=? AND w.alias IS NOT NULL AND w.best IS NOT NULL
 ORDER BY w.alias`,
          )
          .bind(game, profile),
      ]);
      return { blocked: results.at(-1)!.results };
    }
    case "/v3/world/block":
    case "/v3/world/unblock":
    case "/v3/world/report": {
      const report = path === "/v3/world/report";
      const { target, reason } = body;
      if (
        typeof target !== "string" ||
        target === row.alias ||
        (report
          ? typeof reason !== "string" ||
            !["alias", "score"].includes(reason) ||
            Object.keys(body).length !== 3
          : Object.keys(body).length !== 2)
      )
        return 422;
      const guard = [
        ...active(ctx),
        ...entry.guard,
        ...check(
          ctx,
          "SELECT 1 FROM world_entries WHERE game=? AND alias=? AND best IS NOT NULL",
          game,
          target,
        ),
      ];
      if (report) {
        await db.batch([
          ...guard,
          db
            .prepare(
              `INSERT INTO world_reports(game,target,reporter,reason,created)
 SELECT game,profile,?,?,? FROM world_entries WHERE game=? AND alias=?
 ON CONFLICT DO NOTHING`,
            )
            .bind(profile, reason, ctx.now, game, target),
        ]);
        return { reported: true };
      }
      const blocked = path === "/v3/world/block";
      await db.batch([
        ...guard,
        blocked
          ? db
              .prepare(
                `INSERT INTO world_blocks(game,viewer,target)
 SELECT game,?,profile FROM world_entries WHERE game=? AND alias=?
 ON CONFLICT DO NOTHING`,
              )
              .bind(profile, game, target)
          : db
              .prepare(
                `DELETE FROM world_blocks WHERE game=? AND viewer=?
 AND target=(SELECT profile FROM world_entries WHERE game=? AND alias=?)`,
              )
              .bind(game, profile, game, target),
      ]);
      return { blocked };
    }
    default:
      return 404;
  }
}
