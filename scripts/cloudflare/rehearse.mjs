import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { isDeepStrictEqual } from "node:util";
import {
  snapshot,
  familyProgress,
  history,
  details,
  migrations,
  remaining,
  tableNames,
} from "./deployment/data.mjs";
import { requireSafe, root, Refusal } from "./deployment/targets.mjs";

function simulate(exported, apply, isStaging) {
  const db = new DatabaseSync(":memory:");
  try {
    db.exec("PRAGMA foreign_keys=OFF");
    db.exec(exported);
    const query = (sql) => db.prepare(sql).all();
    const files = migrations(root);
    const todo = remaining(files, isStaging, query);
    requireSafe(apply || !todo.length, "Final export has pending migrations");
    const read = () => snapshot(tableNames(query), query);
    const before = read();
    const records = () =>
      Object.keys(before.counts).map((table) =>
        query("SELECT * FROM " + table)
          .map((row) => {
            if (table === "world_attempts") row.accepted_saved_level ??= null;
            return JSON.stringify(row, Object.keys(row).sort());
          })
          .sort(),
      );
    const original = todo.every(
      (name) =>
        name === "0011_world_receipt_level.sql" || name === familyProgress,
    )
      ? records()
      : null;
    for (const name of todo) {
      db.exec(String(files[name]));
      db.prepare("INSERT INTO d1_migrations(name) VALUES (?)").run(name);
    }
    requireSafe(
      !remaining(files, isStaging, query).length &&
        !query("PRAGMA foreign_key_check").length,
      "Invalid migrated database",
    );
    const after = read();
    query("SELECT accepted_saved_level FROM world_attempts LIMIT 0");
    query(
      "SELECT reached_level,owned_ids,background,launcher,balloons FROM profiles LIMIT 0",
    );
    if (todo.includes(familyProgress)) {
      requireSafe(
        after.tables.family_progress.rows === 0,
        "Expected empty Family progress",
      );
      before.tables.family_progress = after.tables.family_progress;
    }
    requireSafe(
      isDeepStrictEqual(before.tables, after.tables),
      "Family inventory changed during migration",
    );
    const migrated = records();
    if (original)
      requireSafe(
        isDeepStrictEqual(original, migrated),
        "Account or World records changed during migration",
      );
    else
      requireSafe(
        Object.values(after.counts).every((n) => n === 0),
        "Unexpected account or World records",
      );
    return { todo, after, migrated };
  } finally {
    db.close();
  }
}
export function rehearse(exported, final, isStaging = false) {
  const { todo, after, migrated } = simulate(exported, true, isStaging);
  if (final !== undefined) {
    const { after: last, migrated: finalRecords } = simulate(
      final,
      false,
      isStaging,
    );
    requireSafe(
      isDeepStrictEqual(migrated, finalRecords),
      "Unexpected account or World differences",
    );
    requireSafe(
      isDeepStrictEqual(last.migrations, after.migrations) &&
        isDeepStrictEqual(last.tables, after.tables),
      "Export inventories differ",
    );
  }
  return [
    "Pending: " + (todo.join(", ") || "none"),
    history(after),
    ...details(after),
    "Inventory unchanged",
  ].join("\n");
}
if (import.meta.main) {
  try {
    const args = process.argv.slice(2);
    const isStaging = args[0] === "staging" && !!args.shift();
    requireSafe(
      [1, 2].includes(args.length),
      "Expected [staging] before.sql [after.sql]",
    );
    const [before, after] = args.map((path) => readFileSync(path, "utf8"));
    console.log(rehearse(before, after, isStaging));
  } catch (error) {
    console.error(
      error instanceof Refusal
        ? error.message
        : "Rehearsal failed. Check private exports.",
    );
    process.exitCode = 1;
  }
}
