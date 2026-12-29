import test from "node:test";
import assert from "node:assert/strict";
import { adult, install, player, setup } from "./accountFixture.ts";
import { choice, ranked } from "./worldFixture.ts";

test("default off, sign-in, device age, permission and independent game enrollment", async (t) => {
  const { create, config, call, env } = await setup(t);
  const { key } = await create();
  await call("world/status", {}, 503);
  config.WORLD = "on";
  await call("world/status", {}, 401, "");
  for (const consent of [
    { ...adult, world: false },
    { ...adult, age: "under13" },
  ]) {
    await call("eligibility", consent);
    await call("auth/recover", { key });
    await call("world/status", {}, 403);
    await call("world/standings", {}, 403);
  }
  await call("eligibility", { ...adult, age: "unknown" });
  await call("world/status", {}, 403);
  const math = await install(env.DB, "math-hyperdrive");
  math.config.WORLD = "on";
  await math.call("eligibility", adult);
  await math.call("accounts/enroll", { key });
  await math.call("world/attempt", {}, 403);
});

for (const [restriction, consent] of [
  ["under13", { ...adult, age: "under13" }],
  ["without permission", { ...adult, world: false }],
  ["off", adult],
] as const) {
  test("picture edits stay private when World is " + restriction, async (t) => {
    const { call, config, env, profile, key, run, alias } = await ranked(t);
    await call("world/submit", await run());
    const other = await install(env.DB);
    other.config.WORLD = "on";
    await other.create();
    const viewer = (await other.call("profiles/attach", player)).profile;
    await other.call("world/enroll", { profile: viewer, ...choice });

    if (restriction === "off") config.WORLD = "off";
    await call("eligibility", consent);
    await call("auth/recover", { key });
    await call("saves", {
      profile,
      revision: 1,
      operation: "edit",
      picture: 0,
      best: 61,
      rules: 1,
    });
    await call("auth/sign-out");
    await call("auth/recover", { key });
    assert.equal((await call("profiles")).profiles[0].picture, 0);
    config.WORLD = "on";
    // An under-13 correction removes the entry; the other restrictions keep it unchanged.
    assert.deepEqual(
      (await other.call("world/standings", { profile: viewer })).top,
      restriction === "under13" ? [] : [{ alias, picture: choice.picture, best: 30, rank: 1 }],
    );
  });
}

test("teen enrollment generates a stable alias and bounds collision retries", async (t) => {
  const { create, config, call, env } = await setup(t);
  config.WORLD = "on";
  const { key } = await create();
  await call("eligibility", { ...adult, age: "13-17" });
  await call("auth/recover", { key });
  const { profile } = await call("profiles/attach", player);
  // Pin the alias digest so every profile draws the same catalogue candidates.
  let firstFree = 5;
  const digest = crypto.subtle.digest.bind(crypto.subtle);
  t.mock.method(crypto.subtle, "digest", (algorithm: string, data: Uint8Array) => {
    const input = new TextDecoder().decode(data);
    if (!input.startsWith("world-alias:")) return digest(algorithm, data);
    const free = Number(input.split(":").at(-1)) >= firstFree;
    return Promise.resolve(new Uint8Array(32).fill(free ? 17 : 0).buffer);
  });
  await call("world/standings", { profile }, 403);
  await call("world/enroll", { profile, ...choice, picture: 17 }, 409);
  for (const invalid of [
    { picture: 18 },
    { color: -1 },
    { object: 0.5 },
    { number: 1000 },
    { name: "private" },
    { optIn: false },
  ]) {
    await call("world/enroll", { profile, ...choice, ...invalid }, 422);
  }
  assert.equal((await call("world/enroll", { profile, ...choice })).alias, "Amber Comet 000");
  assert.deepEqual(await call("world/standings", { profile }), {
    top: [],
    own: null,
  });
  assert.equal((await call("world/enroll", { profile, ...choice })).alias, "Amber Comet 000");
  const second = await install(env.DB);
  second.config.WORLD = "on";
  await second.create();
  await second.call("world/status", { profile }, 404);
  const other = await second.call("profiles/attach", player);
  const request = { profile: other.profile, ...choice };
  await second.call("world/enroll", request, 409);
  assert.equal((await second.call("world/status", request)).alias, null);
  firstFree = 3;
  assert.equal((await second.call("world/enroll", request)).alias, "Blue Star 153");
});

const routes = {
  profile: "profiles/delete",
  game: "accounts/remove-game",
  account: "accounts/delete",
};
for (const [scope, route] of Object.entries(routes)) {
  test(scope + " deletion removes World data with the switch off", async (t) => {
    const { call, config, sql, profile, run, env, alias } = await ranked(t);
    await call("world/submit", await run());
    const other = await install(env.DB);
    other.config.WORLD = "on";
    await other.create();
    const reporter = (await other.call("profiles/attach", player)).profile;
    await other.call("world/enroll", {
      ...choice,
      profile: reporter,
    });
    await other.call("world/report", {
      profile: reporter,
      target: alias,
      reason: "alias",
    });
    const block = sql.prepare("INSERT INTO world_blocks VALUES('star-sling',?,?)");
    block.run(profile, reporter);
    await other.call("world/block", { profile: reporter, target: alias });
    await call("world/blocked", { profile: reporter }, 404);
    await call("world/unblock", { profile: reporter, target: alias }, 404);
    sql.prepare("UPDATE profiles SET owned_ids=? WHERE id=?").run('[ "ice" ]', profile);
    config.WORLD = "off";
    await call("world/standings", { profile }, 503);
    await call(route, { confirm: scope, profile });
    assert.deepEqual(await other.call("world/standings", { profile: reporter }), {
      top: [],
      own: null,
    });
    assert.equal(
      sql.prepare("SELECT count(*) n FROM world_entries WHERE profile=?").get(profile)?.n,
      0,
    );
    assert.equal(sql.prepare("SELECT * FROM profiles WHERE id=?").get(profile), undefined);
    for (const table of ["world_attempts", "world_reports", "world_blocks"])
      assert.equal(sql.prepare("SELECT count(*) n FROM " + table).get()?.n, 0);
  });
}

test("only acknowledged pictures follow an enrolled profile without another score", async (t) => {
  const { call, profile, run, alias } = await ranked(t);
  await call("world/submit", await run());
  const edit = { ...player, profile, revision: 1, operation: "edit", picture: 0 };
  await call("saves", edit);
  assert.deepEqual((await call("world/standings", { profile })).top, [
    { alias, picture: 0, best: 30, rank: 1 },
  ]);
  await call("saves", { ...edit, operation: "stale", picture: 5 }, 409);
  await call("saves", { ...edit, operation: "clear", revision: 2, picture: null }, 409);
  await call("world/enroll", { profile, ...choice }, 409);
  await call("world/enroll", { profile, ...choice, picture: 0 }, 409);
  assert.deepEqual(await call("world/enroll", { profile, optIn: true, picture: 0, revision: 2 }), {
    alias,
    picture: 0,
  });
});

test("withdrawing and enrolling again keeps the same alias", async (t) => {
  const { call, profile, alias } = await ranked(t);
  await call("world/withdraw", { profile });
  assert.equal((await call("world/enroll", { profile, ...choice })).alias, alias);
});

// Every profile draws the same catalogue sequence.
function pinDraws(t: test.TestContext) {
  const digest = crypto.subtle.digest.bind(crypto.subtle);
  t.mock.method(crypto.subtle, "digest", (algorithm: string, data: Uint8Array) => {
    const input = new TextDecoder().decode(data);
    if (!input.startsWith("world-alias:")) return digest(algorithm, data);
    return Promise.resolve(new Uint8Array(32).fill(Number(input.split(":").at(-1))).buffer);
  });
}

test("a withdrawn alias stays hidden and reserved for its profile", async (t) => {
  pinDraws(t);
  const { call, profile, alias, run } = await ranked(t);
  await call("world/submit", await run());
  await call("world/withdraw", { profile });
  await call("world/withdraw", { profile });
  assert.deepEqual(await call("world/status", { profile }), {
    enrolled: false,
    alias: null,
    picture: null,
    best: null,
    maxStart: 3,
  });
  const other = (await call("profiles/attach", { ...player, operation: "other" })).profile;
  assert.notEqual((await call("world/enroll", { profile: other, ...choice })).alias, alias);
  assert.deepEqual((await call("world/standings", { profile: other })).top, []);
  assert.equal((await call("world/enroll", { profile, ...choice })).alias, alias);
});

test("an enrollment that read before a withdrawal cannot replace the reserved alias", async (t) => {
  const { call, sql, env, key, profile } = await ranked(t);
  // No pinned draw is the held name, so the stale enrollment cannot claim it by luck.
  pinDraws(t);
  // Not the first draw, as after a collision, so a stale enrollment would write another name.
  const alias = "Violet Rocket 277";
  sql.prepare("UPDATE world_entries SET alias=?").run(alias);
  const second = await install(env.DB);
  second.config.WORLD = "on";
  await second.call("eligibility", adult);
  await second.call("auth/recover", { key });

  const prepare = env.DB.prepare.bind(env.DB);
  let paused = false;
  t.mock.method(env.DB, "prepare", (query: string) => {
    const statement = prepare(query);
    if (paused || !query.includes("AS marker")) return statement;
    paused = true;
    return {
      bind: (...args: unknown[]) => ({
        first: async () => {
          const row = await statement.bind(...args).first();
          await second.call("world/withdraw", { profile });
          return row;
        },
      }),
    };
  });
  await call("world/enroll", { profile, ...choice }, 409);
  assert.equal(paused, true);
  assert.equal((await call("world/enroll", { profile, ...choice })).alias, alias);
});

test("withdrawing keeps other players' reports and blocks against the player", async (t) => {
  const { call, sql, env, profile, alias, run } = await ranked(t);
  await call("world/submit", await run());
  const other = await install(env.DB);
  other.config.WORLD = "on";
  await other.create();
  const viewer = (await other.call("profiles/attach", player)).profile;
  const theirs = (await other.call("world/enroll", { profile: viewer, ...choice })).alias;
  const { attempt } = await other.call("world/attempt", { profile: viewer, startLevel: 1 });
  t.mock.timers.tick(2500);
  const result = { score: 30, durationMs: 2500, startLevel: 1, rules: 1 };
  await other.call("world/submit", { profile: viewer, attempt, ...result });
  await other.call("world/block", { profile: viewer, target: alias });
  await other.call("world/report", { profile: viewer, target: alias, reason: "alias" });
  await call("world/block", { profile, target: theirs });
  await call("world/report", { profile, target: theirs, reason: "score" });

  await call("world/withdraw", { profile });
  await call("world/enroll", { profile, ...choice });
  await call("world/submit", await run());

  const rows = (query: string) => sql.prepare(query).all().map(Object.values);
  assert.deepEqual(rows("SELECT reporter,target FROM world_reports"), [[viewer, profile]]);
  assert.deepEqual(rows("SELECT viewer,target FROM world_blocks"), [[viewer, profile]]);
  const { top } = await other.call("world/standings", { profile: viewer });
  assert.deepEqual(
    top.map((row: { alias: string }) => row.alias),
    [theirs],
  );
  assert.deepEqual(await other.call("world/blocked", { profile: viewer }), {
    blocked: [{ alias }],
  });
});

test("an under-13 correction clears a withdrawn entry but keeps a moderation marker", async (t) => {
  const { call, sql, profile, key, alias } = await ranked(t);
  const rows = () => sql.prepare("SELECT alias,reset_alias FROM world_entries").all();
  const correct = async () => {
    await call("world/withdraw", { profile });
    await call("eligibility", { ...adult, age: "under13" });
  };
  await correct();
  assert.equal(rows().length, 0);

  await call("eligibility", adult);
  await call("auth/recover", { key });
  await call("world/enroll", { profile, ...choice });
  sql.exec("UPDATE world_entries SET reset_alias=alias,alias=NULL");
  await call("world/enroll", { profile, ...choice });
  await correct();
  assert.deepEqual(
    rows().map((row) => [row.alias, row.reset_alias]),
    [[null, alias]],
  );
});

test("withdrawal cannot bring back a moderated alias", async (t) => {
  const { call, sql, profile, alias } = await ranked(t);
  const moderate = () =>
    sql
      .prepare("UPDATE world_entries SET reset_alias=alias,alias=NULL WHERE profile=?")
      .run(profile);
  const enroll = async () => (await call("world/enroll", { profile, ...choice })).alias;
  moderate();
  await call("world/withdraw", { profile });
  const second = await enroll();
  assert.notEqual(second, alias);
  await call("world/withdraw", { profile });
  assert.equal(await enroll(), second);
  moderate();
  await call("world/withdraw", { profile });
  assert.ok(![alias, second].includes(await enroll()));
});

for (const [path, ages] of [
  ["directly", ["under13"]],
  ["after clearing the answer", ["unknown", "under13"]],
] as const) {
  test("correcting an age to under 13 " + path + " removes World data", async (t) => {
    const { call, sql, run } = await ranked(t);
    await call("world/submit", await run());
    await run();
    for (const age of ages) await call("eligibility", { ...adult, age });
    for (const table of ["world_entries", "world_attempts"])
      assert.equal(sql.prepare("SELECT count(*) n FROM " + table).get()?.n, 0);
  });
}

test("an under-13 device does not remove entries made elsewhere", async (t) => {
  const { env, sql, key } = await ranked(t);
  const child = await install(env.DB);
  await child.call("eligibility", { ...adult, age: "under13" });
  await child.call("auth/recover", { key });
  await child.call("eligibility", { ...adult, age: "under13" });
  assert.equal(sql.prepare("SELECT count(*) n FROM world_entries").get()?.n, 1);
});
