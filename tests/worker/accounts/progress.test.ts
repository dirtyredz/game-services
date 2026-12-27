import test from "node:test";
import assert from "node:assert/strict";
import { hash } from "../../../src/worker/access.ts";
import { adult, install, player, setup } from "./accountFixture.ts";

test("legacy receipts replay and new receipts bind every supplied field", async (t) => {
  const { create, call, sql } = await setup(t);
  await create();
  const receipt = await call("profiles/attach", player);
  const digest = await hash('["attach",null,null,{"rules":1,"best":61,"progress":3},14,"Comet"]');
  assert.equal(sql.prepare("SELECT digest FROM acknowledgements").get()?.digest, digest);
  assert.deepEqual(await call("profiles/attach", player), receipt);
  for (const extra of [
    { reachedLevel: 1 },
    { ownedIds: [] },
    { background: "sky" },
    { launcher: "wood" },
    { balloons: "red" },
  ])
    await call("profiles/attach", { ...player, ...extra }, 409);
});

test("a second phone restores each player's own union, maximum level and latest selections", async (t) => {
  const { create, call, env } = await setup(t);
  const { key } = await create();
  const initial = {
    rules: 1,
    best: 61,
    reachedLevel: 8,
    ownedIds: ["future.v2", "blue"],
    background: "night",
    launcher: "oak",
    balloons: "blue",
  };
  const { profile } = await call("profiles/attach", { ...initial, operation: "one" });
  const sibling = await call("profiles/attach", {
    rules: 1,
    best: 0,
    ownedIds: ["pink"],
    operation: "two",
  });
  const phone = await install(env.DB);
  await phone.call("eligibility", adult);
  await phone.call("auth/recover", { key });
  const edit = {
    profile,
    revision: 1,
    rules: 1,
    best: 10,
    reachedLevel: 7,
    ownedIds: ["blue", "red", "red"],
    balloons: "red",
  };
  const preview = await phone.call("profiles/preview", edit);
  assert.deepEqual(preview.current?.ownedIds, initial.ownedIds);
  assert.deepEqual(preview.ownedIds, ["future.v2", "blue", "red"]);
  assert.equal(preview.reachedLevel, 8);
  assert.equal(preview.balloons, "red");
  const update = { ...edit, operation: "edit" };
  const ack = await phone.call("saves", update);
  const conflict = { ...edit, ownedIds: ["gold"], reachedLevel: 9, operation: "other" };
  await call("saves", conflict, 409);
  await call("saves", { ...conflict, revision: 2, launcher: "iron" }, 200);
  await call("saves", { profile, rules: 1, best: 90, revision: 3, operation: "legacy" });
  assert.deepEqual(await phone.call("saves", update), ack);
  await phone.call("saves", { ...update, balloons: "green" }, 409);
  const { profiles } = await phone.call("profiles");
  const saved = profiles.find((p) => p.id === profile)!;
  assert.deepEqual(saved, {
    ...initial,
    id: profile,
    name: null,
    picture: null,
    revision: 4,
    saved: saved.saved,
    best: 90,
    progress: 4,
    reachedLevel: 9,
    ownedIds: ["future.v2", "blue", "red", "gold"],
    launcher: "iron",
    balloons: "red",
  });
  const other = profiles.find((p) => p.id === sibling.profile)!;
  assert.deepEqual(other.ownedIds, ["pink"]);
  assert.equal(other.reachedLevel, 1);
  assert.equal(other.launcher, null);
});

test("invalid progress and oversized bodies cannot create profiles", async (t) => {
  const { create, call } = await setup(t);
  await create();
  for (const extra of [
    { reachedLevel: 0 },
    { reachedLevel: 335 },
    { reachedLevel: 1.5 },
    { ownedIds: "ice" },
    { ownedIds: [1] },
    { background: "" },
    { launcher: null },
    { balloons: "x".repeat(65) },
    { progress: 8 },
  ])
    await call("profiles/attach", { ...player, ...extra }, 422);
  const body = { rules: 1, best: 0, operation: "limit", ownedIds: Array(2007).fill("x") };
  body.ownedIds.push("a".repeat(60), "b".repeat(45));
  assert.equal(JSON.stringify(body).length, 8192);
  await call("profiles/attach", { ...body, operation: "limits" }, 413);
  assert.equal((await call("profiles")).profiles.length, 0);
  await call("profiles/attach", body);
});

test("a full inventory rejects overflow atomically without losing old IDs", async (t) => {
  const { create, call } = await setup(t);
  await create();
  const items = (prefix: string) =>
    Array.from({ length: 70 }, (_, i) => prefix + i.toString().padStart(63, "0"));
  const ownedIds = items("a");
  const { profile } = await call("profiles/attach", {
    rules: 1,
    best: 0,
    operation: "one",
    ownedIds,
  });
  const edit = { profile, revision: 1, rules: 1, best: 50, operation: "two", ownedIds: items("b") };
  await call("saves", edit, 422);
  const [saved] = (await call("profiles")).profiles;
  assert.deepEqual(saved.ownedIds, ownedIds);
  assert.equal(saved.best, 0);
  await call("saves", { ...edit, ownedIds: ["ok"] });
});
