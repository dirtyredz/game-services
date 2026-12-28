import test from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./fixture.ts";

const path = "/v2/progress";
const read = "/v2/scores?totals=1&roster=1";
const base = { name: "Pip", reachedLevel: 7, ownedIds: ["launcher.moonbeam"] };

async function setup(t: test.TestContext) {
  t.mock.method(Date, "now", () => 1800000000000);
  const f = await fixture(t);
  const put = (body: unknown = base, auth?: string) =>
    f.send("PUT", JSON.stringify(body), auth, undefined, path);
  const get = async (auth?: string, url = read) =>
    (await f.send("GET", undefined, auth, undefined, url)).json();
  f.sql.exec("UPDATE board_members SET terms_version=1");
  return { ...f, put, get };
}
async function error(response: Response, status: number) {
  assert.equal(response.status, status);
  assert.deepEqual(await response.json(), { error: status });
}

test("progress requires current terms even when legacy board zero can read and score", async (t) => {
  const { put, get, send, sql, post, register } = await setup(t);
  const guest = (await (await register()).json()) as { token: string };
  await error(await put(base, "Bearer " + guest.token), 403);
  await error(await put(base, "Bearer " + "x".repeat(72)), 401);
  await error(await send("GET", undefined, undefined, undefined, path), 405);
  await error(
    await send(
      "PUT",
      JSON.stringify(base),
      undefined,
      undefined,
      path + "?board=0",
    ),
    403,
  );
  await error(await put({ ...base, board: 0 }), 400);
  assert.deepEqual(await (await post("Pip", 3)).json(), {
    name: "Pip",
    score: 3,
  });
  assert.deepEqual(await (await put()).json(), base);
  sql.exec("UPDATE board_members SET terms_version=0");
  await error(await put(), 403);
  assert.deepEqual(await get(), {
    scores: [{ name: "Pip", score: 3 }],
    roster: [],
  });
  sql.exec("UPDATE board_members SET terms_version=1");
  for (const suffix of ["", "?totals=1", "?roster=1"])
    assert.deepEqual(await get(undefined, "/v2/scores" + suffix), {
      scores: [{ name: "Pip", score: 3 }],
    });
  assert.deepEqual(await get(), {
    scores: [{ ...base, score: 3 }],
    roster: [],
  });
  sql.exec("UPDATE devices SET revoked=1");
  await error(await put(), 403);
  assert.equal(
    sql.prepare("SELECT reached_level FROM family_progress").get()
      ?.reached_level,
    7,
  );
});

test("strict body, UTF-8 budget, catalogue and level bounds", async (t) => {
  const { put, send, sql } = await setup(t);
  sql.exec("INSERT INTO family_names VALUES(0,'pip','Pip')");
  const raw = (body: string, type?: string) =>
    send("PUT", body, undefined, type, path);
  await error(await raw("{}", "text/plain"), 415);
  await error(await raw("{"), 400);
  for (const body of [
    [],
    null,
    { name: "Pip", ownedIds: [] },
    { ...base, launcher: null },
    { name: "Pip", reachedLevel: 1, other: [] },
  ])
    await error(await put(body), 400);
  for (const reachedLevel of [0, 335, 2.5, "1", null])
    await error(await put({ ...base, reachedLevel }), 422);
  for (const ownedIds of [
    null,
    {},
    [1],
    ["Launcher.moonbeam"],
    ["unknown"],
    Array(19).fill("balloon.smiles"),
  ])
    await error(await put({ ...base, ownedIds }), 422);
  await error(await put({ ...base, name: "two words" }), 422);
  const body = JSON.stringify({
    ...base,
    name: "\u2003Pip",
    reachedLevel: 1,
    ownedIds: [],
  });
  const exact = body + " ".repeat(1024 - Buffer.byteLength(body));
  await error(await raw(exact + " "), 413);
  assert.deepEqual(await (await raw(exact)).json(), {
    name: "Pip",
    reachedLevel: 1,
    ownedIds: [],
  });
  const ownedIds = [
    "background.beacon-bay",
    "background.windrose-hill",
    "background.tide-gates",
    "background.comet-ridge",
    "background.sunset-clouds",
    "background.glacier-lake",
    "background.peach-canyon",
    "background.crystal-orbit",
    "background.aurora-pines",
    "background.midnight-city",
    "launcher.star-sling",
    "launcher.sunstrike",
    "launcher.ice-shard",
    "launcher.moonbeam",
    "balloon.smiles",
    "balloon.starburst",
    "balloon.ripples",
    "balloon.facets",
  ];
  assert.deepEqual(
    await (await put({ ...base, reachedLevel: 334, ownedIds })).json(),
    { ...base, reachedLevel: 334, ownedIds: ownedIds.sort() },
  );
  sql.exec("DROP TABLE family_progress");
  await error(await put(), 503);
});

test("two members merge disjoint unlocks on a private roster without publishing a score", async (t) => {
  const { sql, register, put, get, post, send } = await setup(t);
  const guest =
    "Bearer " + ((await (await register()).json()) as { token: string }).token;
  sql.exec(`INSERT INTO boards(id) VALUES(3);
 UPDATE board_members SET board=3;
 INSERT INTO board_members VALUES(2,3,1);
 INSERT INTO family_names VALUES(3,'éva','Éva'),(0,'pip','Pip');
 INSERT INTO player_pictures VALUES(3,'pip',1,NULL);`);
  await error(await put(), 409);
  const name = " E\u0301va ";
  const writes = await Promise.all([
    put({ ...base, name }),
    put(
      { name, reachedLevel: 4, ownedIds: ["balloon.smiles", "balloon.smiles"] },
      guest,
    ),
  ]);
  assert.deepEqual(
    writes.map((r) => r.status),
    [200, 200],
  );
  const merged = {
    name: "Éva",
    reachedLevel: 7,
    ownedIds: ["balloon.smiles", "launcher.moonbeam"],
  };
  assert.deepEqual(await get(guest), { scores: [], roster: [merged] });
  assert.deepEqual(
    await (await put({ name, reachedLevel: 1, ownedIds: [] })).json(),
    merged,
  );
  for (const table of ["board_scores", "shot_scores"])
    assert.equal(sql.prepare("SELECT * FROM " + table).get(), undefined);
  assert.equal(sql.prepare("SELECT count(*) n FROM family_names").get()?.n, 2);
  assert.equal(
    sql.prepare("SELECT count(*) n FROM player_pictures").get()?.n,
    1,
  );
  assert.deepEqual(await (await post("Éva", 0)).json(), {
    name: "Éva",
    score: 0,
  });
  const upgraded = { ...merged, reachedLevel: 10 };
  assert.deepEqual(
    await (await put({ ...base, name, reachedLevel: 10 }, guest)).json(),
    upgraded,
  );
  await error(await put(), 409);
  assert.equal(
    (await send("DELETE", undefined, guest, undefined, "/v2/board")).status,
    200,
  );
  assert.deepEqual(await get(), {
    scores: [{ ...upgraded, score: 0 }],
    roster: [],
  });
});

test("removal racing a PUT cannot leave or resurrect ownership", async (t) => {
  const { send, sql, put, post, get } = await setup(t);
  await post("Pip", 2);
  await put();
  const [save, remove] = await Promise.all([
    put({ ...base, reachedLevel: 9 }),
    send("POST", '{"name":"Pip"}', undefined, undefined, "/v2/board/remove"),
  ]);
  assert.ok([200, 410].includes(save.status));
  assert.equal(remove.status, 200);
  await error(await put(), 410);
  assert.equal(sql.prepare("SELECT * FROM family_progress").get(), undefined);
  assert.deepEqual(await get(), { scores: [], roster: [] });
});

test("membership, terms and destination are checked again at batch time", async (t) => {
  const { sql, put, env, post } = await setup(t);
  await post("Pip", 2);
  const batch = env.DB.batch.bind(env.DB);
  let change = "";
  t.mock.method(env.DB, "batch", (steps: D1PreparedStatement[]) => {
    sql.exec(change);
    return batch(steps);
  });
  change = "DELETE FROM shot_scores";
  await error(await put(), 409);
  change =
    "INSERT INTO family_names VALUES(0,'pip','Pip'); UPDATE board_members SET terms_version=0";
  await error(await put(), 403);
  sql.exec("UPDATE board_members SET terms_version=1");
  change = "DELETE FROM board_members";
  await error(await put(), 403);
  assert.equal(sql.prepare("SELECT * FROM family_progress").get(), undefined);
});

test("progress shares the device and IP budgets", async (t) => {
  const { put, send } = await setup(t);
  for (let i = 0; i < 40; i++) assert.equal((await put()).status, 409);
  await error(await put(), 429);
  for (let i = 0; i < 120; i++)
    assert.equal(
      (await send("PUT", "{}", "", undefined, path, "192.0.2.2")).status,
      401,
    );
  await error(await send("PUT", "{}", "", undefined, path, "192.0.2.2"), 429);
});
