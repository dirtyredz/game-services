import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { isDeepStrictEqual } from "node:util";
import {
  snapshot,
  history,
  details,
  migrations,
  remaining,
  tableNames,
} from "./data.mjs";
import { requireSafe, root, Refusal } from "./targets.mjs";

function simulate(exported, apply) {
  const db = new DatabaseSync(":memory:");
  try {
    db.exec("PRAGMA foreign_keys=OFF");
    db.exec(exported);
    const query = (sql) => db.prepare(sql).all();
    const files = migrations(root);
    const todo = remaining(files, false, query);
    requireSafe(apply || !todo.length, "Final export has pending migrations");
    const read = () => snapshot(tableNames(query), query);
    const before = read();
    for (const name of todo) {
      db.exec(String(files[name]));
      db.prepare("INSERT INTO d1_migrations(name) VALUES (?)").run(name);
    }
    requireSafe(
      !remaining(files, false, query).length &&
        !query("PRAGMA foreign_key_check").length,
      "Invalid migrated database",
    );
    const after = read();
    query(
      "SELECT reached_level,owned_ids,background,launcher,balloons FROM profiles LIMIT 0",
    );
    requireSafe(
      isDeepStrictEqual(before.tables, after.tables),
      "Family inventory changed during migration",
    );
    requireSafe(
      Object.values(after.counts).every((n) => n === 0),
      "Unexpected account or World records",
    );
    return { todo, after };
  } finally {
    db.close();
  }
}
export function rehearse(exported, final) {
  const { todo, after } = simulate(exported, true);
  if (final !== undefined) {
    const last = simulate(final, false).after;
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
    requireSafe(
      [3, 4].includes(process.argv.length),
      "Expected before.sql [after.sql]",
    );
    console.log(
      rehearse(
        ...process.argv.slice(2).map((path) => readFileSync(path, "utf8")),
      ),
    );
  } catch (error) {
    console.error(
      error instanceof Refusal
        ? error.message
        : "Rehearsal failed. Check private exports.",
    );
    process.exitCode = 1;
  }
}
