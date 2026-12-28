import { activeNames } from "../../src/worker/activeNames.ts";
import { requireSafe } from "./deployment/targets.mjs";
import { tableNames } from "./deployment/data.mjs";

const fields = [
  "id",
  "name",
  "score",
  "picture_id",
  "board",
  "canonical",
  "device_id",
  "reason",
  "last_seen",
  "revoked",
];
// Detects the remote schema, runs one operation and returns only listed columns.
export function runModeration(args, query) {
  const tables = tableNames(query);
  const boards = tables.includes("board_members");
  requireSafe(
    boards === tables.includes("removed_names") &&
      boards === tables.includes("board_scores"),
    "Incomplete board schema",
  );
  return JSON.stringify(
    query(moderate(args, boards, tables.includes("family_progress"))),
    fields,
  );
}
export function moderate(args, boards = false, progress = false) {
  const [action, ...params] = args;
  const number = (value) =>
    /^(0|[1-9][0-9]*)$/.test(value) && Number.isSafeInteger(Number(value));
  const boardArg =
    action === "remove" ||
    (["names", "members", "reports"].includes(action) && params.length > 0);
  const board = boardArg ? params.shift() : "0";
  requireSafe(number(board), "Invalid board");
  const [id] = params;
  if (boards === false)
    requireSafe(
      board === "0" &&
        !["members", "reports", "admit", "unadmit", "remove"].includes(action),
      "Board schema required",
    );
  const scores = board === "0" ? "shot_scores" : "board_scores";
  const scope = board === "0" ? "1" : "board=" + board;
  // Databases restored from before 0007 are board 0 only, and keep this query
  // whatever the Worker's projection becomes.
  const names =
    boards === false
      ? `SELECT canonical FROM shot_scores
 UNION SELECT canonical FROM player_pictures WHERE board=0
 UNION SELECT canonical FROM family_names WHERE board=0`
      : activeNames(Number(board));
  const list = {
    names: `SELECT hex(n.canonical) AS id,coalesce(s.name,f.name,n.canonical) AS name,s.score,coalesce(p.extra_id,p.picture_id) AS picture_id
 FROM (${names}) n LEFT JOIN ${scores} s ON n.canonical=s.canonical AND ${board === "0" ? "1" : "s.board=" + board}
 LEFT JOIN family_names f ON f.canonical=n.canonical AND f.board=${board}
 LEFT JOIN player_pictures p ON p.canonical=n.canonical AND p.board=${board} ORDER BY name`,
    reports: `SELECT board,hex(canonical) AS id,canonical,device_id,reason FROM name_reports
 ${boardArg ? "WHERE board=" + board : ""} ORDER BY board,canonical`,
    devices:
      "SELECT id,datetime(last_seen,'unixepoch') AS last_seen,revoked FROM devices ORDER BY id",
    members: `SELECT d.id, datetime(d.last_seen,'unixepoch') AS last_seen, d.revoked
    FROM board_members m JOIN devices d ON d.id=m.device_id
    WHERE m.board=${board} ORDER BY d.id`,
  };
  let command;

  if (params.length === 0 && Object.hasOwn(list, action))
    command = list[action];
  if (params.length === 1) {
    if (
      ["remove", "delete"].includes(action) &&
      /^(?:[A-F0-9]{2}){1,128}$/.test(id)
    ) {
      const match = "hex(canonical)='" + id + "'";
      command =
        (boards === true || action === "remove"
          ? `INSERT INTO removed_names(board,canonical) SELECT ${board}, canonical FROM (${names})
 WHERE ${match} ON CONFLICT DO NOTHING;`
          : "") +
        (progress
          ? `DELETE FROM family_progress WHERE board=${board} AND ${match};`
          : "") +
        `
 DELETE FROM family_names WHERE board=${board} AND ${match};
 DELETE FROM player_pictures WHERE board=${board} AND ${match};
 DELETE FROM ${scores} WHERE ${scope} AND ${match} RETURNING name`;
    }
    if (number(id) && id !== "0") {
      if (action === "revoke")
        command =
          "UPDATE devices SET revoked=1 WHERE id=" + id + " RETURNING id";
      if (action === "admit")
        command = `INSERT INTO board_members(device_id, board)
        SELECT id, 0 FROM devices WHERE id=${id} AND revoked=0
        ON CONFLICT(device_id) DO NOTHING RETURNING device_id`;
      if (action === "unadmit")
        command = `DELETE FROM board_members WHERE board=0 AND device_id=${id} RETURNING device_id`;
    }
  }

  requireSafe(command, "Invalid moderation arguments");
  return command;
}
