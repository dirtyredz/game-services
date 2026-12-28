import worker from "../../../src/worker/index.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { adult, install, player } from "./accountFixture.ts";
import { ranked } from "./worldFixture.ts";

for (const [best, reachedLevel, limit] of [
  [29, 1, 1],
  [30, 1, 2],
  [119, 1, 4],
  [120, 1, 5],
  [120, 5, 5],
  [0, 334, 334],
  [9990, 1, 334],
  [9999, 1, 334],
]) {
  test(`private best ${best} and reached level ${reachedLevel} allow level ${limit} without publishing history`, async (t) => {
    const { call, profile, start, run } = await ranked(t, { best, reachedLevel });
    const status = await call("world/status", { profile });
    assert.equal(status.best, null);
    assert.equal(status.maxStart, limit);
    assert.deepEqual((await call("world/standings", { profile })).top, []);
    await start(limit + 1, 422);
    const score = 30 * (limit - 1);
    const turn = await run(score, 0, limit);
    assert.deepEqual(await call("world/submit", turn), {
      attempt: turn.attempt,
      best: score,
      maxStart: limit,
    });
  });
}

test("only committed saves authorize starts and receipts capture progress at acceptance", async (t) => {
  const { call, profile, start, run } = await ranked(t, { best: 0 });
  const edit = { profile, revision: 1, rules: 1, best: 149 };
  await call("profiles/preview", edit);
  await start(5, 422);
  await call("saves", { ...edit, progress: 6, operation: "invalid" }, 422);
  await start(5, 422);
  const turn = await run(3, 0);
  await call("saves", { ...edit, operation: "save" });
  const receipt = await call("world/submit", turn);
  assert.deepEqual(receipt, { attempt: turn.attempt, best: 3, maxStart: 5 });
  await call("world/submit", await run(150, 2500, 5));
  await call("saves", { ...edit, revision: 2, reachedLevel: 8, operation: "later" });
  assert.deepEqual(await call("world/submit", turn), receipt);
  const current = await call("world/status", { profile });
  assert.equal(current.best, 150);
  assert.equal(current.maxStart, 8);
  await start(8);
});

test("issuance rejects foreign profiles, supplied limits and lost ownership inside the batch", async (t) => {
  const { call, profile, start, env, sql } = await ranked(t);
  const other = await install(env.DB);
  other.config.WORLD = "on";
  const { account } = await other.create();
  const request = { profile, startLevel: 3 };
  await other.call("world/attempt", request, 404);
  await call("world/attempt", { ...request, maxStart: 3 }, 422);
  sql.exec(`CREATE TRIGGER transfer BEFORE INSERT ON account_checks BEGIN
    UPDATE profiles SET account=(SELECT id FROM accounts WHERE id<>profiles.account);
  END`);
  await start(3, 409);
  assert.equal(sql.prepare("SELECT count(*) n FROM world_attempts").get()?.n, 0);
  assert.notEqual(sql.prepare("SELECT account FROM profiles").get()?.account, account);
});

test("accepted public scores independently unlock starts through the last partial stack", async (t) => {
  const { start, call, run, key } = await ranked(t, { best: 0 });
  const { refresh } = await call("auth/recover", { key });
  for (const level of [0, 1.5, 2, 335]) await start(level, 422);
  const first = await run(29, 0);
  assert.equal((await call("world/submit", first)).maxStart, 1);
  const full = await run();
  await start(2, 422);
  assert.equal((await call("world/submit", full)).maxStart, 2);
  const next = await run(59, 0, 2);
  await call("world/submit", { ...next, score: 29 }, 422);
  await call("world/submit", { ...next, score: 60, durationMs: 2499 }, 422);
  assert.equal((await call("world/submit", next)).maxStart, 2);
  const limit = await run(9990, 332 * 2500, 2);
  await call("auth/refresh", { refresh });
  assert.equal((await call("world/submit", limit)).maxStart, 334);
  const final = await run(9999, 0, 334);
  await call("world/submit", { ...final, score: 10000 }, 422);
  assert.equal((await call("world/submit", final)).best, 9999);
});

test("elapsed time, immutable identity, exact retries after improvement and expiry", async (t) => {
  const { start, call, run, profile, sql, key, env } = await ranked(t);
  const turn = {
    profile,
    attempt: await start(),
    score: 30,
    startLevel: 1,
    rules: 1,
    durationMs: 2500,
  };
  await call("world/submit", turn, 409);
  t.mock.timers.tick(2500);
  await call("world/submit", { ...turn, rules: 6 }, 422);
  await call("world/submit", { ...turn, startLevel: 2 }, 409);
  await call("world/submit", { ...turn, durationMs: 2499 }, 422);
  const receipt = await call("world/submit", turn);
  await call("world/submit", await run(60, 5000));
  assert.deepEqual(await call("world/submit", turn), receipt);
  await call("world/submit", { ...turn, score: 31 }, 409);
  await call("world/submit", { ...turn, durationMs: 2501 }, 409);
  assert.equal(
    sql.prepare("SELECT count(*) n FROM world_attempts WHERE score IS NOT NULL").get()?.n,
    2,
  );
  const { refresh } = await call("auth/recover", { key });
  const late = await run();
  t.mock.timers.tick(1800000);
  await call("auth/refresh", { refresh });
  await call("world/submit", late, 409);
  await worker.scheduled({} as ScheduledController, env);
  assert.equal(sql.prepare("SELECT count(*) n FROM world_attempts").get()?.n, 0);
  assert.equal((await call("world/status", { profile })).best, 60);
});

test("attempts survive refresh but cannot move to another profile, installation or sign-in", async (t) => {
  const { env, key, call, run } = await ranked(t);
  const { refresh } = await call("auth/recover", { key });
  const turn = await run();
  const other = await install(env.DB);
  await other.call("eligibility", adult);
  await other.call("auth/recover", { key });
  await other.call("world/submit", turn, 503);
  other.config.WORLD = "on";
  await other.call("world/submit", turn, 409);
  const { profile } = await call("profiles/attach", {
    ...player,
    operation: "second",
  });
  await call("world/enroll", {
    profile,
    revision: 1,
    picture: player.picture,
    optIn: true,
  });
  await call("world/submit", { ...turn, profile }, 409);
  await call("auth/refresh", { refresh });
  await call("world/submit", turn);
  const pending = await run();
  await call("auth/recover", { key });
  await call("world/submit", pending, 409);
  await call("eligibility", { ...adult, age: "under13" });
  await call("auth/recover", { key });
  await call("world/submit", pending, 403);
});
