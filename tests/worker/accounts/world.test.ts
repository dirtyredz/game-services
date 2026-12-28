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
    assert.deepEqual((await other.call("world/standings", { profile: viewer })).top, [
      { alias, picture: choice.picture, best: 30, rank: 1 },
    ]);
  });
}

test("teen enrollment generates a stable alias and bounds collision retries", async (t) => {
  const { create, config, call, env } = await setup(t);
  config.WORLD = "on";
  const { key } = await create();
  await call("eligibility", { ...adult, age: "13-17" });
  await call("auth/recover", { key });
  const { profile } = await call("profiles/attach", player);
  const random = t.mock.method(Math, "random", () => 0);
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
  let draws = 0;
  random.mock.mockImplementation(() => (draws++ < 3 ? 0 : 0.5));
  assert.equal((await second.call("world/enroll", request)).alias, "Mint Pulsar 500");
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
