import test from "node:test";
import assert from "node:assert/strict";
import { leaders, own } from "../../../src/worker/world/ranking.ts";
import { ranked, choice } from "./worldFixture.ts";

test("indexed top 100, stable ties across the cutoff and exact own competition rank", async (t) => {
  const { call, profile, sql, run, alias, key } = await ranked(t);
  await call("world/submit", await run(0, 0));
  assert.deepEqual((await call("world/standings", { profile })).own, {
    alias,
    best: 0,
    picture: choice.picture,
    rank: 1,
  });
  for (let i = 0; i < 105; i++) {
    const game = i === 104 ? "math-hyperdrive" : "star-sling";
    if (i === 104) sql.exec("INSERT INTO enrollments SELECT id,'math-hyperdrive' FROM accounts");
    sql
      .prepare(
        "INSERT INTO profiles(id,account,game,revision,rules,best,progress,saved) SELECT ?,account,?,1,1,0,1,0 FROM profiles WHERE id=?",
      )
      .run("p" + i, game, profile);
    sql
      .prepare("INSERT INTO world_entries(game,profile,alias,picture,best) VALUES(?,?,?,?,?)")
      .run(
        game,
        "p" + i,
        "A" + String(i).padStart(3, "0"),
        1,
        i < 99 ? 50 : i < 102 ? 30 : i === 102 ? 1 : i === 103 ? 0 : 9999,
      );
  }
  const result = await call("world/standings", { profile });
  assert.equal(result.top.length, 100);
  assert.equal(result.own?.rank, 104);
  assert.deepEqual(result.top[98], {
    alias: "A098",
    picture: 1,
    best: 50,
    rank: 1,
  });
  assert.deepEqual(result.top[99], {
    alias: "A099",
    picture: 1,
    best: 30,
    rank: 100,
  });
  await call("world/submit", await run(30));
  const tied = await call("world/standings", { profile });
  assert.equal(tied.own?.rank, 100);
  assert.deepEqual(tied.top, result.top);
  await call("world/block", { profile, target: alias }, 422);
  await call("world/block", { profile, target: "A104" }, 409);
  await call("world/block", { profile, target: "p0" }, 409);
  const block = { profile, target: "A000" };
  assert.deepEqual(await call("world/block", block), { blocked: true });
  await call("world/block", block);
  const filtered = await call("world/standings", { profile });
  assert.deepEqual(filtered.top, tied.top.slice(1));
  assert.deepEqual(filtered.own, tied.own);
  assert.deepEqual((await call("world/standings", { profile: "p1" })).top, tied.top);
  await call("auth/sign-out");
  await call("auth/recover", { key });
  assert.deepEqual(await call("world/blocked", { profile: "p1" }), { blocked: [] });
  await call("world/unblock", { ...block, profile: "p1" });
  assert.deepEqual(await call("world/blocked", { profile }), { blocked: [{ alias: "A000" }] });
  assert.deepEqual(await call("world/unblock", block), { blocked: false });
  await call("world/unblock", block);
  assert.deepEqual(await call("world/blocked", { profile }), { blocked: [] });
  assert.deepEqual(await call("world/standings", { profile }), tied);
  await call("world/block", block);
  await call("world/block", { profile: "p0", target: alias });
  await call("world/withdraw", { profile });
  // Only the withdrawer's own block goes; another player's block on them stays.
  assert.deepEqual(sql.prepare("SELECT viewer FROM world_blocks").all().map(Object.values), [
    ["p0"],
  ]);
  for (const query of [leaders, own]) {
    const plan = sql
      .prepare("EXPLAIN QUERY PLAN " + query)
      .all(...Array(query.split("?").length - 1).fill("star-sling"))
      .map((row) => row.detail)
      .join(" ");
    assert.match(plan, /SEARCH world_entries USING (COVERING )?INDEX world_rank/);
    assert.doesNotMatch(plan, /SCAN |TEMP B-TREE/);
    if (query === own) assert.match(plan, /best>\?/);
  }
});

test("withdrawal clears attempts and public progress but keeps saved starts", async (t) => {
  const { call, profile, run, start } = await ranked(t);
  await call("world/submit", await run(90, 2500, 3));
  const pending = await run();
  await call("world/withdraw", { profile });
  await call("world/standings", { profile }, 403);
  await call("world/enroll", { profile, ...choice });
  await call("world/submit", pending, 409);
  const status = await call("world/status", { profile });
  assert.equal(status.best, null);
  assert.equal(status.maxStart, 3);
  await start(3);
  await start(4, 422);
  assert.deepEqual(await call("world/standings", { profile }), {
    top: [],
    own: null,
  });
});
