import test from "node:test";
import assert from "node:assert/strict";
import { adult, install, player, setup } from "./accountFixture.ts";
import { choice, ranked } from "./worldFixture.ts";

test("default off, sign-in, device age, permission and independent game enrollment", async (t) => {
  const { create, config, call, env } = await setup(t);
  const { key } = await create();
  await call("world/preview", {}, 503);
  config.WORLD = "on";
  await call("world/preview", {}, 401, "");
  for (const consent of [
    { ...adult, world: false },
    { ...adult, age: "under13" },
  ]) {
    await call("eligibility", consent);
    await call("auth/recover", { key });
    await call("world/preview", {}, 403);
    await call("world/standings", {}, 403);
  }
  await call("eligibility", { ...adult, age: "unknown" });
  await call("world/preview", {}, 403);
  const math = await install(env.DB, "math-hyperdrive");
  math.config.WORLD = "on";
  await math.call("eligibility", adult);
  await math.call("accounts/enroll", { key });
  await math.call("world/attempt", {}, 403);
});

test("preview and explicit teen enrollment use only unique word IDs and approved pictures", async (t) => {
  const { create, config, call, env } = await setup(t);
  config.WORLD = "on";
  const { key } = await create();
  await call("eligibility", { ...adult, age: "13-17" });
  await call("auth/recover", { key });
  const { profile } = await call("profiles/attach", player);
  const random = await call("world/preview");
  assert.equal((await call("world/preview", random.choice)).alias, random.alias);
  await call("world/standings", { profile }, 403);
  await call("world/preview", { name: "private" }, 422);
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
  assert.equal((await call("world/enroll", { profile, ...choice })).alias, "Amber Comet 007");
  assert.deepEqual(await call("world/standings", { profile }), {
    top: [],
    own: null,
  });
  const second = await install(env.DB);
  second.config.WORLD = "on";
  await second.create();
  await second.call("world/status", { profile }, 404);
  const other = await second.call("profiles/attach", player);
  await second.call("world/enroll", { profile: other.profile, ...choice }, 409);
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
      color: 1,
    });
    await other.call("world/report", {
      profile: reporter,
      target: alias,
      reason: "alias",
    });
    const block = sql.prepare("INSERT INTO world_blocks VALUES('star-sling',?,?)");
    block.run(profile, reporter);
    block.run(reporter, profile);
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
