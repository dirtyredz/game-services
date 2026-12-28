import { createHash } from "node:crypto";

import {
  chmodSync,
  linkSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
} from "node:fs";
import { resolve, dirname, join, sep, isAbsolute } from "node:path";
import { requireSafe } from "./targets.mjs";

export function exportPath(value) {
  const safe = (ok) =>
    requireSafe(ok, "Use a new absolute private export file outside Git");
  safe(
    typeof value === "string" &&
      isAbsolute(value) &&
      !value.replace(/^[a-z]:[\\/]/i, "").includes(":"),
  );
  if (process.platform === "win32")
    safe(
      /^[a-z]:[\\/]/i.test(value) &&
        !value
          .split(/[\\/]/)
          .some((p) => /[. ]$|^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(p)),
    );
  const out = resolve(value);
  safe(!lstatSync(out, { throwIfNoEntry: false }));
  for (let dir = dirname(out); ; dir = dirname(dir)) {
    safe(!lstatSync(dir, { throwIfNoEntry: false })?.isSymbolicLink());
    if (existsSync(dir)) {
      const actual = realpathSync.native(dir);
      safe(
        !actual.split(sep).some((p) => p.toLowerCase() === ".git") &&
          !existsSync(join(actual, ".git")) &&
          !(
            existsSync(join(actual, "HEAD")) &&
            existsSync(join(actual, "objects"))
          ),
      );
    }
    if (dir === dirname(dir)) return out;
  }
}

export function backup(output, download) {
  const parent = dirname(exportPath(output));
  mkdirSync(parent, { recursive: true, mode: 0o700 });
  exportPath(output);
  const dir = mkdtempSync(join(parent, ".game-services-local-"));
  try {
    const file = join(dir, "backup.sql");
    download(file);
    requireSafe(statSync(file).size > 0, "Empty export");
    chmodSync(file, 0o600);
    linkSync(file, exportPath(output));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

export function bookmark(result) {
  requireSafe(
    typeof result.bookmark === "string" &&
      /^[a-f0-9]+(?:-[a-f0-9]+)*$/.test(result.bookmark),
    "Invalid bookmark",
  );
  return result.bookmark;
}

export const familyProgress = "0012_family_progress.sql";
const family = [
  "scores",
  "shot_scores",
  "board_scores",
  "player_pictures",
  "family_names",
  "devices",
  "boards",
  "board_members",
  "name_reports",
  "removed_names",
];
const accounts = [
  "installations",
  "accounts",
  "enrollments",
  "challenges",
  "sessions",
  "profiles",
  "acknowledgements",
  "profile_entries",
  "support_requests",
  "account_checks",
];
const world = ["world_entries", "world_attempts", "world_reports"];
const blocks = ["world_blocks"];
const ledger = (query) => query("SELECT name FROM d1_migrations ORDER BY id");
// Without these columns account routes answer 503, yet every deploy probe passes.
export function requireProgress(query, accountMode, worldMode) {
  const applied = ledger(query).map((row) => row.name);
  if (accountMode === "star-sling")
    requireSafe(
      applied.includes("0010_star_sling_progress.sql"),
      "Accounts require migration 0010_star_sling_progress.sql; migrate first",
    );
  if (worldMode === "on")
    requireSafe(
      applied.includes("0011_world_receipt_level.sql"),
      "World requires migration 0011_world_receipt_level.sql; migrate first",
    );
  requireSafe(
    applied.includes(familyProgress),
    "Family requires migration 0012_family_progress.sql; migrate first",
  );
}
export function inventory(present, query) {
  const found = snapshot(present, query);
  return [
    "Migrations: " + history(found),
    ...details(found),
    ...Object.entries(found.counts).map(
      ([table, n]) => table + ": " + (n === null ? "absent" : n + " rows"),
    ),
  ].join("\n");
}
export const history = ({ migrations }) => migrations?.join(", ") ?? "absent";
export const details = ({ tables }) =>
  Object.entries(tables).map(
    ([table, t]) =>
      table + ": " + (t ? t.rows + " rows, sha256 " + t.sha256 : "absent"),
  );
export function snapshot(present, query) {
  const migrations = present.includes("d1_migrations")
    ? ledger(query).map((r) => r.name)
    : null;
  const digest = (table) => {
    if (!present.includes(table)) return null;
    const fields =
      table === "devices"
        ? "id,token_hash,revoked"
        : table === "boards"
          ? "id,owner_device"
          : "*";
    const lines = query("SELECT " + fields + " FROM " + table)
      .map((row) => JSON.stringify(row, Object.keys(row).sort()))
      .sort();
    return {
      rows: lines.length,
      sha256: createHash("sha256").update(lines.join("\n")).digest("hex"),
    };
  };
  const tables = Object.fromEntries(
    [...family, "family_progress"].map((table) => [table, digest(table)]),
  );
  const counts = Object.fromEntries(
    [...accounts, ...world, ...blocks].map((table) => [
      table,
      present.includes(table)
        ? query("SELECT count(*) AS n FROM " + table)[0].n
        : null,
    ]),
  );
  return { migrations, tables, counts };
}
const roster = "0007_family_names.sql";
const pins = {
  [roster]: "c11c76d8ff7cb869b2ea4992e65bda11ee5e902977c610dfbdd97eef2e8217c5",
  "0004_level_scores.sql":
    "f3bc9c03d116ef171aaa157f7addc7def58825e0e3273d39bb973c5ad480075f",
  "0006_private_boards.sql":
    "4509ec693fd89f4d3dfac7c71745e35f8f293f4163b7cb2a610227bb1708ff9f",
};
// Refuses a pinned migration whose bytes changed. False for unpinned ones.
function pinned(name, content) {
  if (!Object.hasOwn(pins, name)) return false;
  requireSafe(
    createHash("sha256").update(content).digest("hex") === pins[name],
    "Edited migration pin",
  );
  return true;
}
export function pending(files, history, isStaging) {
  const names = Object.keys(files).sort();
  requireSafe(
    Array.isArray(history) &&
      new Set(history.map((r) => r?.name)).size === history.length &&
      history.every(
        (r, i) => names.includes(r?.name) && (isStaging || r.name === names[i]),
      ),
    "Unexpected migration history",
  );
  const applied = new Set(history.map((r) => r.name));
  requireSafe(
    isStaging || applied.has(roster),
    "Production requires the released Family roster",
  );
  const todo = names.filter((name) => !applied.has(name));
  for (const name of todo) {
    if (pinned(name, files[name])) continue;
    const sql = String(files[name]).replace(
      /'(?:[^']|'')*'|--[^\n]*|\/\*[\s\S]*?\*\//g,
      " ",
    );
    requireSafe(
      !/\b(DROP|RENAME|DELETE|REPLACE|TRIGGER)\b|\bCREATE\s+TABLE\s+(IF\s+NOT\s+EXISTS\s+)?\S*_new\b/i.test(
        sql,
      ) &&
        sql
          .split(";")
          .every(
            (s) =>
              !s.trim() ||
              /^(CREATE\s+TABLE|CREATE\s+(UNIQUE\s+)?INDEX|ALTER\s+TABLE\s+\S+\s+ADD\s+COLUMN|INSERT|UPDATE)\b/i.test(
                s.trim(),
              ),
          ),
      "Non-additive pending migration",
    );
  }
  return todo;
}

export const tableNames = (query) =>
  query("SELECT name FROM sqlite_master WHERE type='table'").map((r) => r.name);

export function migrations(source) {
  const dir = join(source, "db/migrations");
  return Object.fromEntries(
    readdirSync(dir).map((name) => [name, readFileSync(join(dir, name))]),
  );
}
export function remaining(files, isStaging, query) {
  const tables = tableNames(query);
  requireSafe(
    tables.includes("d1_migrations") ||
      (isStaging && tables.every((t) => t.startsWith("_"))),
    "Missing migration history",
  );
  const history = tables.includes("d1_migrations") ? ledger(query) : [];
  const todo = pending(files, history, isStaging);
  const applied = (name) => history.some((r) => r.name === name);
  if (applied("0006_private_boards.sql"))
    requireSafe(
      family.every((t) => t === "family_names" || tables.includes(t)),
      "Incomplete Family schema",
    );
  const normalize = (sql) => sql.replace(/[\s;"]/g, "").toLowerCase();
  for (const [file, table, label] of [
    [roster, "family_names", "Roster"],
    [familyProgress, "family_progress", "Family progress"],
  ]) {
    requireSafe(
      applied(file) === tables.includes(table),
      label + " history mismatch",
    );
    if (applied(file))
      requireSafe(
        normalize(
          query(`SELECT sql FROM sqlite_master WHERE name='${table}'`)[0].sql,
        ) === normalize(String(files[file])),
        "Unexpected " + label.toLowerCase() + " schema",
      );
  }
  for (const [file, group] of [
    ["0008_accounts.sql", accounts],
    ["0009_world.sql", world],
    ["0010_star_sling_progress.sql", blocks],
  ])
    requireSafe(
      group.every((t) => tables.includes(t) === applied(file)),
      "Account or World history mismatch",
    );
  return todo;
}
export function migrate(source, isStaging, query, apply) {
  const files = migrations(source);
  if (remaining(files, isStaging, query).length) {
    apply();
    requireSafe(
      !remaining(files, isStaging, query).length,
      "Incomplete migration",
    );
  }
}
