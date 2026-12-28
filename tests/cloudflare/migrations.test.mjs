import { createHash } from "node:crypto";
import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";
import { unstable_splitSqlQuery as splitSql } from "wrangler";
import { install, player } from "../worker/accounts/accountFixture.ts";
import { choice } from "../worker/accounts/worldFixture.ts";
import { run } from "../../scripts/cloudflare/run.mjs";
import worker from "../../src/worker/index.ts";
import {
  settings,
  staging,
} from "../../scripts/cloudflare/deployment/targets.mjs";

test("empty local D1 migrates through the complete chain and serves v1, v2 and moderated World", async (t) => {
  const mf = new Miniflare(
    convertV4MiniflareOptions({
      script: "export default {}",
      modules: true,
      compatibilityDate: settings.compatibilityDate,
      d1Databases: ["DB"],
      cf: false,
    }),
  );
  t.after(() => mf.dispose());
  const DB = await mf.getD1Database("DB");
  assert.equal(
    await DB.prepare(
      "SELECT name FROM sqlite_master WHERE name='devices'",
    ).first(),
    null,
  );
  const files = readdirSync("db/migrations").sort();
  const imported = {
    "0001_scores.sql":
      "78675b374f87bf0235be58e7b2fd4396599010bfa32d2adc173a8d90d05b4dd9",
    "0002_devices.sql":
      "71bbbfd5cd52e25eb423373194caa3b1dd02852310cbdc3c59ecc554f69c13c1",
    "0003_shots.sql":
      "7aff6fe5f6796d96ba5d8a9f16f832c88f3d7651ad6a9f6cb0ebe281ebc334db",
    "0004_level_scores.sql":
      "f3bc9c03d116ef171aaa157f7addc7def58825e0e3273d39bb973c5ad480075f",
    "0005_player_pictures.sql":
      "7067f0f4ac44777be67dc0f39cb3b08eb0e5ae3c26823d3a9f3fc1effe705590",
    "0005_widen_player_pictures.sql":
      "e0d4ea3f8919dda323f50ce591a69864cf20c18fea3e98fe8e8c4e0fdfa0a0f0",
    "0006_private_boards.sql":
      "4509ec693fd89f4d3dfac7c71745e35f8f293f4163b7cb2a610227bb1708ff9f",
    "0007_family_names.sql":
      "c11c76d8ff7cb869b2ea4992e65bda11ee5e902977c610dfbdd97eef2e8217c5",
  };
  assert.deepEqual(
    files.slice(0, Object.keys(imported).length),
    Object.keys(imported),
  );
  const upgrade = "0011_world_receipt_level.sql";
  async function migrate(file) {
    const bytes = readFileSync("db/migrations/" + file);
    if (Object.hasOwn(imported, file))
      assert.equal(
        createHash("sha256").update(bytes).digest("hex"),
        imported[file],
        file,
      );
    const sql = bytes.toString("utf8");
    await DB.batch(splitSql(sql).map((statement) => DB.prepare(statement)));
  }
  for (const file of files.slice(0, files.indexOf(upgrade)))
    await migrate(file);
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

  const a = await install(DB),
    b = await install(DB);
  a.config.WORLD = b.config.WORLD = "on";
  await a.create();
  await b.create();
  const { profile } = await a.call("profiles/attach", player);
  const reporter = (await b.call("profiles/attach", player)).profile;
  const { alias } = await a.call("world/enroll", { profile, ...choice });
  await b.call("world/enroll", { profile: reporter, ...choice });
  const { attempt } = await a.call("world/attempt", { profile, startLevel: 1 });
  const turn = {
    profile,
    attempt,
    startLevel: 1,
    rules: 1,
    score: 3,
    durationMs: 0,
  };
  await DB.batch([
    DB.prepare("UPDATE world_entries SET best=3 WHERE profile=?").bind(profile),
    DB.prepare(
      "UPDATE world_attempts SET score=3,duration_ms=0,accepted_best=3 WHERE id=?",
    ).bind(attempt),
  ]);
  const pending = await a.call("world/attempt", { profile, startLevel: 1 });
  for (const file of files.slice(files.indexOf(upgrade))) await migrate(file);
  assert.equal(
    await DB.prepare("SELECT count(*) n FROM family_progress").first("n"),
    0,
  );
  for (const [level, ids] of [
    [0, "[]"],
    [335, "[]"],
    [2, "{}"],
    [2, "bad"],
    [2, JSON.stringify(Array(19).fill("balloon.smiles"))],
  ])
    await assert.rejects(
      DB.prepare("INSERT INTO family_progress VALUES(0,'pip',?,?)")
        .bind(level, ids)
        .run(),
    );
  await DB.batch([
    DB.prepare("INSERT INTO board_members VALUES(1,0,1)"),
    DB.prepare("INSERT INTO family_names VALUES(0,'pip','Pip')"),
  ]);
  const family = (route, body) =>
    worker.fetch(
      new Request("https://example.invalid/v2/" + route, {
        headers: {
          ...headers,
          Authorization: "Bearer " + token,
          "Content-Type": "application/json",
        },
        method: body ? "PUT" : "GET",
        body: JSON.stringify(body),
      }),
      { DB },
    );
  const save = (reachedLevel, item) =>
    family("progress", { name: "Pip", reachedLevel, ownedIds: [item] });
  const writes = await Promise.all([
    save(5, "launcher.moonbeam"),
    save(2, "balloon.smiles"),
  ]);
  assert.deepEqual(
    writes.map((r) => r.status),
    [200, 200],
  );
  assert.deepEqual(await (await family("scores?totals=1&roster=1")).json(), {
    scores: [],
    roster: [
      {
        name: "Pip",
        reachedLevel: 5,
        ownedIds: ["balloon.smiles", "launcher.moonbeam"],
      },
    ],
  });
  assert.deepEqual(await a.call("world/submit", turn), {
    attempt,
    best: 3,
    maxStart: 1,
  });
  const fresh = { ...turn, attempt: pending.attempt };
  const receipt = await a.call("world/submit", fresh);
  assert.deepEqual(receipt, { attempt: pending.attempt, best: 3, maxStart: 3 });
  await a.call("saves", {
    profile,
    rules: 1,
    revision: 1,
    best: 120,
    operation: "later",
  });
  await a.call("world/attempt", { profile, startLevel: 5 });
  assert.deepEqual(await a.call("world/submit", fresh), receipt);
  await a.call("world/submit", { ...turn, score: 4 }, 409);
  const report = { profile: reporter, target: alias, reason: "score" };
  await b.call("world/report", { ...report, reason: "free text" }, 422);
  await b.call("world/report", report);
  await b.call("world/report", report);
  assert.equal(
    await DB.prepare("SELECT count(*) n FROM world_reports").first("n"),
    1,
  );
  const board = () => b.call("world/standings", { profile: reporter });
  assert.deepEqual((await board()).top, [
    { alias, picture: player.picture, best: 3, rank: 1 },
  ]);
  const world = (...args) =>
    run(["staging", "world", ...args, "--live"], {
      env: { GAME_SERVICES_CF_TOKEN: "fixture" },
      launch: () => JSON.stringify([staging]),
      request: async (_, { body }) => {
        const { batch } = JSON.parse(body);
        const result = await DB.batch(
          batch.map(({ sql, params = [] }) => DB.prepare(sql).bind(...params)),
        );
        return Response.json({ success: true, result });
      },
    });
  const review = {
    game: "star-sling",
    target: profile,
    alias,
    best: 3,
    reason: "score",
  };
  assert.deepEqual(JSON.parse(await world("reports")), [review]);
  const state = () =>
    DB.prepare(
      `SELECT alias,best,suspended,reset_alias,
 (SELECT count(*) FROM world_attempts WHERE game=e.game AND profile=e.profile) attempts,
 (SELECT count(*) FROM world_reports WHERE game=e.game AND target=e.profile) reports
 FROM world_entries e WHERE game=? AND profile=?`,
    )
      .bind(review.game, profile)
      .first();
  await world("reset", review.game, profile, alias);
  assert.deepEqual(await state(), {
    alias: null,
    best: 3,
    suspended: 0,
    reset_alias: alias,
    attempts: 0,
    reports: 0,
  });
  assert.deepEqual((await board()).top, []);
  const replacement = await a.call("world/enroll", {
    profile,
    ...choice,
    revision: 2,
  });
  assert.notEqual(replacement.alias, alias);
  assert.equal((await board()).top[0].best, 3);
  const remove = () => world("remove", review.game, profile, replacement.alias);
  await assert.rejects(remove(), /account_precondition/);
  await b.call("world/report", { ...report, target: replacement.alias });
  await a.call("world/attempt", { profile, startLevel: 1 });
  const before = await state();
  assert.equal(before.attempts, 1);
  assert.equal(before.reports, 1);
  await assert.rejects(
    world("remove", review.game, profile, alias),
    /account_precondition/,
  );
  assert.deepEqual(await state(), before);
  await DB.prepare(
    `CREATE TRIGGER fail_update BEFORE UPDATE ON world_entries
 BEGIN SELECT RAISE(ABORT, 'forced failure'); END`,
  ).run();
  await assert.rejects(remove(), /forced failure/);
  assert.deepEqual(await state(), before);
  await DB.prepare("DROP TRIGGER fail_update").run();
  await remove();
  assert.deepEqual(await state(), {
    alias: null,
    best: null,
    suspended: 1,
    reset_alias: replacement.alias,
    attempts: 0,
    reports: 0,
  });
  await a.call("world/enroll", { profile, ...choice }, 403);
  assert.deepEqual((await board()).top, []);
});
