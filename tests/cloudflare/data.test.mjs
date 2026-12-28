import { test } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { createHash } from "node:crypto";
import fs, {
  readFileSync,
  readdirSync,
  writeFileSync,
  symlinkSync,
  existsSync,
} from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import {
  backup,
  inventory,
  pending,
  migrations,
  bookmark,
  exportPath,
} from "../../scripts/cloudflare/deployment/data.mjs";
import {
  commit,
  workspace,
  staging,
  root,
} from "../../scripts/cloudflare/deployment/targets.mjs";
import { moderate, runModeration } from "../../scripts/cloudflare/moderate.mjs";

const ref = commit();
test("actual migrations, ordered prefix, pinned rebuild and production floor", async () => {
  await workspace({ target: staging, ref, verb: "migrate" }, ({ dir }) => {
    const path = join(dir, "db/migrations");
    const files = Object.fromEntries(
      readdirSync(path).map((name) => [name, readFileSync(join(path, name))]),
    );
    const names = pending(files, [], true);
    assert.deepEqual(names.slice(4, 6), [
      "0005_player_pictures.sql",
      "0005_widen_player_pictures.sql",
    ]);
    assert.throws(
      () => pending({ ...files, "0006_private_boards.sql": "held" }, [], false),
      /released Family/,
    );
    for (const history of [
      null,
      [{}],
      [{ name: names[1] }, { name: names[1] }],
    ])
      assert.throws(() => pending(files, history, true));
    files[names[3]] = "CREATE TABLE edited(x)";
    assert.throws(() => pending(files, [], true), /pin/);
    assert.deepEqual(
      pending(
        files,
        names.slice(0, 4).map((name) => ({ name })),
        true,
      ),
      names.slice(4),
    );
    for (const sql of [
      "DROP TABLE x",
      "CREATE TABLE t(x); DELETE FROM t",
      "PRAGMA x",
      "ALTER TABLE t RENAME TO x",
    ])
      assert.throws(() => pending({ x: sql }, [], true));
  });
});
test("board operations fail closed on old schema and tombstone after F2", async (t) => {
  const db = new DatabaseSync(":memory:");
  try {
    await workspace({ target: staging, ref, verb: "migrate" }, ({ dir }) => {
      const path = join(dir, "db/migrations");
      if (!readdirSync(path).some((n) => n.startsWith("0006")))
        return t.skip("F2 unavailable");
      for (const name of readdirSync(path).sort()) {
        if (name.startsWith("0006")) {
          for (const action of [
            "members",
            "admit 1",
            "remove 0 AB",
            "reports",
            "names 1",
          ])
            assert.throws(() => moderate(action.split(" ")));
          db.exec(
            "INSERT INTO shot_scores VALUES('ava','Ava',1);INSERT INTO player_pictures VALUES(0,'ava',1,NULL); INSERT INTO devices(token_hash,last_seen) VALUES('private',1)",
          );
        }
        db.exec(readFileSync(join(path, name), "utf8"));
      }
      for (const action of [
        "devices",
        "members",
        "names",
        "reports",
        "unadmit 1",
        "admit 1",
        "revoke 1",
        "delete 617661",
      ])
        db.exec(moderate(action.split(" "), true));
      assert.equal(db.prepare("SELECT revoked FROM devices").get().revoked, 1);
      assert.equal(
        db.prepare("SELECT canonical FROM removed_names").get().canonical,
        "ava",
      );
      for (const table of ["shot_scores", "player_pictures"])
        assert.equal(db.prepare("SELECT * FROM " + table).get(), undefined);
    });
  } finally {
    db.close();
  }
});
test("operator removes a player with and without the progress table", () => {
  const db = new DatabaseSync(":memory:");
  try {
    const remove = () =>
      runModeration(["remove", "0", "617661"], (sql) => {
        if (sql.startsWith("SELECT")) return db.prepare(sql).all();
        db.exec(sql);
        return [];
      });
    const files = migrations(root);
    for (const name of Object.keys(files).sort()) {
      if (name.startsWith("0012")) {
        db.exec("INSERT INTO family_names VALUES(0,'ava','Ava')");
        remove();
        assert.equal(db.prepare("SELECT * FROM family_names").get(), undefined);
      }
      db.exec(String(files[name]));
    }
    db.exec(
      "DELETE FROM removed_names; INSERT INTO family_names VALUES(0,'ava','Ava'); INSERT INTO family_progress VALUES(0,'ava',3,'[]')",
    );
    remove();
    assert.equal(db.prepare("SELECT * FROM family_progress").get(), undefined);
  } finally {
    db.close();
  }
});

test("Raw picture digest and strict bookmark", () => {
  const rows = [
    { canonical: "b", picture_id: 2 },
    { board: 0, canonical: "a", picture_id: 0, extra_id: 15 },
  ];
  const digest = createHash("sha256")
    .update(
      '{"board":0,"canonical":"a","extra_id":15,"picture_id":0}\n{"canonical":"b","picture_id":2}',
    )
    .digest("hex");
  for (const order of [rows, [...rows].reverse()]) {
    const text = inventory(["player_pictures"], () => order);
    assert.match(text, /scores: absent/);
    assert.ok(text.includes(digest));
  }
  assert.equal(bookmark({ bookmark: "0123-abcdef" }), "0123-abcdef");
  for (const value of ["---", "https://signed", null, 123])
    assert.throws(() => bookmark({ bookmark: value }));
});
test("export refuses repositories, existing files and streams", () => {
  for (const path of [
    join(root, "fresh.sql"),
    join(root, "README.md"),
    join(root, "..", "x:ads"),
  ])
    assert.throws(() => exportPath(path));
});
test("private export removes partial files and refuses junctions and late collisions", async (t) => {
  await workspace({ target: staging, verb: "export" }, ({ dir }) => {
    const output = join(dir, "fresh.sql");
    const link = join(dir, "junction");
    symlinkSync(root, link, "junction");
    assert.throws(() => exportPath(join(link, "copy.sql")));
    // Simulate a private directory without writing outside this worktree.
    const exists = fs.existsSync;
    const mock = t.mock.method(
      fs,
      "existsSync",
      (path) => path !== join(root, ".git") && exists(path),
    );
    syncBuiltinESMExports();
    try {
      assert.throws(
        () =>
          backup(output, (file) => {
            writeFileSync(file, "partial");
            throw Error("interrupted");
          }),
        /interrupted/,
      );
      assert.deepEqual(readdirSync(dir).sort(), ["junction", "wrangler.toml"]);
      assert.ok(!existsSync(output));
      backup(output, (file) => writeFileSync(file, "complete"));
      assert.equal(readFileSync(output, "utf8"), "complete");
      assert.throws(() =>
        backup(join(dir, "late.sql"), (file) => {
          writeFileSync(file, "private");
          writeFileSync(join(dir, "late.sql"), "original");
        }),
      );
      assert.equal(readFileSync(join(dir, "late.sql"), "utf8"), "original");
    } finally {
      mock.mock.restore();
      syncBuiltinESMExports();
    }
  });
});
