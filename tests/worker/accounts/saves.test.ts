import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";
import { unstable_splitSqlQuery as splitSql } from "wrangler";
import worker from "../../../src/worker/index.ts";
import { adult, install, player, setup } from "./accountFixture.ts";

test("local D1 restores every acknowledged player, replays receipts and serializes conflicting edits", async (t) => {
  const mf = new Miniflare(
    convertV4MiniflareOptions({
      script: "export default {}",
      modules: true,
      compatibilityDate: "2026-06-01",
      d1Databases: ["DB"],
      cf: false,
    }),
  );
  t.after(() => mf.dispose());
  const DB = (await mf.getD1Database("DB")) as unknown as D1Database;
  for (const name of readdirSync("db/migrations").sort()) {
    await DB.batch(
      splitSql(readFileSync("db/migrations/" + name, "utf8")).map((sql) => DB.prepare(sql)),
    );
  }
  const { create, call } = await install(DB);
  const auth = await create();
  const one = await call("profiles/attach", player);
  assert.deepEqual(await call("profiles/attach", player), one);
  await call("profiles/attach", { ...player, best: 90 }, 409);
  await call("profiles/attach", {
    ...player,
    operation: "two",
    name: "Orbit",
    best: 0,
  });
  const other = await install(DB);
  await other.call("eligibility", adult);
  await other.call("auth/recover", { key: auth.key });
  const restored = (await other.call("profiles")).profiles;
  assert.equal(restored.length, 2);
  assert.equal(restored.find((p) => p.id === one.profile)?.progress, 3);
  const edit = {
    profile: one.profile,
    rules: 1,
    best: 10,
    picture: 3,
    revision: 1,
  };
  const preview = await call("profiles/preview", edit);
  assert.equal(preview.best, 61);
  assert.equal(preview.pictureConflict, true);
  const ack = await call("saves", { ...edit, operation: "edit" });
  assert.equal(ack.revision, 2);
  const concurrent = { ...edit, revision: 2, best: 92 };
  const outcomes = await Promise.allSettled([
    call("saves", { ...concurrent, operation: "a" }),
    other.call("saves", { ...concurrent, operation: "b" }),
  ]);
  assert.equal(outcomes.filter((o) => o.status === "fulfilled").length, 1);
  const conflict = outcomes.find((o) => o.status === "rejected");
  assert.match(String(conflict?.reason), /status 409/);
  assert.deepEqual(await call("saves", { ...edit, operation: "edit" }), ack);
  const saved = (await call("profiles")).profiles.find((p) => p.id === one.profile);
  assert.equal(saved?.revision, 3);
  assert.equal(saved?.best, 92);
  await call("saves", { ...edit, best: 10000, operation: "over" }, 422);
  await call("saves", { ...edit, rules: 2, operation: "incompatible" }, 422);
  await call("profiles/delete", { profile: one.profile, confirm: "profile" });
  await other.call("saves", { ...edit, operation: "late" }, 401);
  await other.call("auth/recover", { key: auth.key });
  await other.call("saves", { ...edit, operation: "late" }, 404);
  assert.equal((await other.call("profiles")).profiles.length, 1);
});

test("same spelling cannot acquire personal saves or pre-existing board entries", async (t) => {
  const { call, create, env, sql } = await setup(t);
  await create();
  const { profile } = await call("profiles/attach", player);
  const other = await install(env.DB);
  await other.create();
  await other.call("profiles/attach", player);
  await other.call("saves", { ...player, profile, revision: 1, operation: "claim" }, 404);
  await other.call("profiles/delete", { profile, confirm: "profile" }, 409);
  sql.exec(
    "INSERT INTO board_members VALUES(2,0,1); INSERT INTO shot_scores VALUES('comet','Comet',33)",
  );
  await call("profiles/publish", { profile }, 409);
  await call("profiles/delete", { profile, confirm: "profile" });
  assert.equal(
    sql.prepare("SELECT score FROM shot_scores WHERE canonical='comet'").get()?.score,
    33,
  );
});

test("save receipts expire after 30 days without letting old operations overwrite", async (t) => {
  const { call, create, env, sql } = await setup(t);
  const { key } = await create();
  const first = await call("profiles/attach", player);
  const edit = { ...player, profile: first.profile, best: 90, revision: 1 };
  await call("saves", { ...edit, operation: "old" });
  await call("saves", { ...edit, best: 120, revision: 2, operation: "new" });
  const count = () => sql.prepare("SELECT count(*) n FROM acknowledgements").get()?.n;
  t.mock.timers.tick(30 * 86400 * 1000 - 1000);
  await worker.scheduled({} as ScheduledController, env);
  assert.equal(count(), 3);
  t.mock.timers.tick(1000);
  await worker.scheduled({} as ScheduledController, env);
  assert.equal(count(), 1);
  await call("auth/recover", { key });
  await call("saves", { ...edit, operation: "old" }, 409);
  assert.deepEqual(await call("profiles/attach", player), first);
  const [saved] = (await call("profiles")).profiles;
  assert.equal(saved.best, 120);
  assert.equal(saved.revision, 3);
});
