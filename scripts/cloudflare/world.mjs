import { requireSafe } from "./deployment/targets.mjs";

const reported = `FROM world_reports r JOIN world_entries e
 ON e.game=r.game AND e.profile=r.target`;

export function worldBatch(args) {
  const [action, game, profile, alias] = args;
  if (action === "reports" && args.length === 1)
    return [
      {
        sql: `SELECT r.game,r.target,e.alias,e.best,r.reason ${reported}
 ORDER BY r.created,r.game,r.target,r.reason`,
      },
    ];
  requireSafe(
    ["reset", "remove"].includes(action) &&
      args.length === 4 &&
      /^[a-z][a-z0-9-]{0,62}$/.test(game) &&
      /^[a-f\d]{8}(-[a-f\d]{4}){3}-[a-f\d]{12}$/.test(profile) &&
      /^[A-Z][a-z]+ [A-Z][a-z]+ \d{3}$/.test(alias),
    'Expected world reports or world reset|remove GAME PROFILE "Alias Here 000"',
  );
  return [
    {
      sql: `INSERT INTO account_checks VALUES (?, EXISTS (
 SELECT 1 ${reported} WHERE r.game=? AND r.target=? AND e.alias=?))`,
      params: [game, game, profile, alias],
    },
    { sql: "DELETE FROM account_checks WHERE game=?", params: [game] },
    {
      sql: "DELETE FROM world_attempts WHERE game=? AND profile=?",
      params: [game, profile],
    },
    {
      sql: "DELETE FROM world_reports WHERE game=? AND target=?",
      params: [game, profile],
    },
    {
      sql: `UPDATE world_entries SET reset_alias=alias,alias=NULL,
 suspended=(?='remove'),best=CASE WHEN ?='remove' THEN NULL ELSE best END
 WHERE game=? AND profile=?`,
      params: [action, action, game, profile],
    },
  ];
}

export async function runWorld({ target, args, batch }, api) {
  const result = await api(`/d1/database/${target.uuid}/query`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ batch }),
  });
  requireSafe(
    Array.isArray(result) &&
      result.length === batch.length &&
      result.every((r) => r?.success === true && Array.isArray(r.results)),
    "Invalid World batch response. Check reports before retrying.",
  );
  if (args[0] === "reports")
    return JSON.stringify(result[0].results, [
      "game",
      "target",
      "alias",
      "best",
      "reason",
    ]);
  requireSafe(
    result.at(-1).meta?.changes === 1,
    "Check World entry before retrying",
  );
  return `${target.name} world ${args[0]} OK`;
}
