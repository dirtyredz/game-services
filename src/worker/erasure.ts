import { check, type Body } from "./eligibility.ts";
import { active, invalidate, type Session } from "./sessions.ts";

export async function erase(
  ctx: Session,
  scope: "profile" | "game" | "account",
  body: Body,
) {
  const { db, account, game } = ctx;
  if (body.confirm !== scope) return 400;
  const steps = active(ctx);
  const args = [account];
  let filter = "account=?";
  if (scope !== "account") {
    filter += " AND game=?";
    args.push(game);
  }
  if (scope === "profile") {
    if (typeof body.profile !== "string") return 400;
    filter += " AND id=?";
    args.push(body.profile);
    steps.push(
      ...check(ctx, "SELECT 1 FROM profiles WHERE " + filter, ...args),
    );
  }
  const profiles = "SELECT id FROM profiles WHERE " + filter;
  const entries = `SELECT board,canonical FROM profile_entries WHERE profile IN (${profiles})`;
  for (const table of ["player_pictures", "board_scores", "name_reports"]) {
    steps.push(
      db
        .prepare(`DELETE FROM ${table} WHERE (board,canonical) IN (${entries})`)
        .bind(...args),
    );
  }
  steps.push(
    db
      .prepare(`DELETE FROM shot_scores WHERE (0,canonical) IN (${entries})`)
      .bind(...args),
  );
  const players = "SELECT game,id FROM profiles WHERE " + filter;
  steps.push(
    db
      .prepare(
        `DELETE FROM world_reports WHERE (game,target) IN (${players}) OR (game,reporter) IN (${players})`,
      )
      .bind(...args, ...args),
  );
  for (const table of [
    "world_attempts",
    "world_entries",
    "profile_entries",
    "acknowledgements",
  ]) {
    steps.push(
      db
        .prepare(`DELETE FROM ${table} WHERE (game,profile) IN (${players})`)
        .bind(...args),
    );
  }
  steps.push(db.prepare("DELETE FROM profiles WHERE " + filter).bind(...args));
  const sessions = scope === "account" ? "account=?" : "account=? AND game=?";
  const values = scope === "account" ? [account] : [account, game];
  const devices = "SELECT device FROM sessions WHERE " + sessions;
  if (scope !== "profile") {
    steps.push(
      db
        .prepare(
          `UPDATE boards SET invite_digest=NULL,invite_expires=NULL WHERE id IN (SELECT board FROM board_members WHERE device_id IN (${devices}))`,
        )
        .bind(...values),
      db
        .prepare(
          `UPDATE boards SET owner_device=NULL WHERE owner_device IN (${devices})`,
        )
        .bind(...values),
      db
        .prepare(`DELETE FROM name_reports WHERE device_id IN (${devices})`)
        .bind(...values),
      db
        .prepare(`DELETE FROM board_members WHERE device_id IN (${devices})`)
        .bind(...values),
      db
        .prepare(`DELETE FROM challenges WHERE device IN (${devices})`)
        .bind(...values),
      db
        .prepare(`DELETE FROM installations WHERE device IN (${devices})`)
        .bind(...values),
      db
        .prepare(`UPDATE devices SET revoked=1 WHERE id IN (${devices})`)
        .bind(...values),
    );
  }
  steps.push(
    db
      .prepare(
        scope === "profile"
          ? invalidate + " AND game=?"
          : "DELETE FROM sessions WHERE " + sessions,
      )
      .bind(...values),
  );
  if (scope !== "profile")
    steps.push(
      db.prepare("DELETE FROM enrollments WHERE " + sessions).bind(...values),
    );
  steps.push(
    scope === "account"
      ? db.prepare("DELETE FROM accounts WHERE id=?").bind(account)
      : db
          .prepare("UPDATE accounts SET generation=? WHERE id=?")
          .bind(crypto.randomUUID(), account),
  );
  await db.batch(steps);
  return { deleted: scope };
}
