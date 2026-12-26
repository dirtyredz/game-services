import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { Miniflare } from "miniflare";
import { unstable_splitSqlQuery as splitSql } from "wrangler";
import worker from "../../src/worker/index.ts";
import { settings } from "../../scripts/cloudflare/targets.mjs";

test("empty local D1 migrates through the complete chain and serves v1 and v2", async (t) => {
  const mf = new Miniflare({
    script: "export default {}",
    modules: true,
    compatibilityDate: settings.compatibilityDate,
    d1Databases: ["DB"],
    d1Persist: false,
  });
  t.after(() => mf.dispose());
  const DB = await mf.getD1Database("DB");
  assert.equal(
    await DB.prepare(
      "SELECT name FROM sqlite_master WHERE name='devices'",
    ).first(),
    null,
  );
  const files = readdirSync("db/migrations").sort();
  assert.deepEqual(files.slice(0, 7), [
    "0001_scores.sql",
    "0002_devices.sql",
    "0003_shots.sql",
    "0004_level_scores.sql",
    "0005_player_pictures.sql",
    "0005_widen_player_pictures.sql",
    "0006_private_boards.sql",
  ]);
  for (const file of files) {
    const sql = readFileSync("db/migrations/" + file, "utf8");
    await DB.batch(splitSql(sql).map((statement) => DB.prepare(statement)));
  }
  const headers = { "CF-Connecting-IP": "192.0.2.1" };
  const res = await worker.fetch(
    new Request("https://example.invalid/v1/devices", {
      method: "POST",
      headers,
    }),
    { DB },
  );
  assert.equal(res.status, 201);
  const { token } = await res.json();
  const scores = await worker.fetch(
    new Request("https://example.invalid/v2/scores", {
      headers: { ...headers, Authorization: "Bearer " + token },
    }),
    { DB },
  );
  assert.equal(scores.status, 403);
  assert.equal(
    await DB.prepare("SELECT COUNT(*) AS n FROM board_members").first("n"),
    0,
  );
});
