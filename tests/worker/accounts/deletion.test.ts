import test from "node:test";
import assert from "node:assert/strict";
import worker from "../../../src/worker/index.ts";
import { adult, install, player, setup } from "./accountFixture.ts";

test("game participation requires deliberate enrollment and erases separately from shared identity", async (t) => {
  const { call, create, env, sql } = await setup(t);
  const { key } = await create();
  await call("profiles/attach", player);
  const math = await install(env.DB, "math-hyperdrive");
  await math.call("eligibility", adult, 401, "", "star-sling");
  await math.call("eligibility", adult);
  assert.equal((await math.call("auth/recover", { key }, 409)).error, "enrollment_required");
  await math.call("accounts/enroll", { key });
  assert.deepEqual((await math.call("profiles")).profiles, []);
  await math.call("profiles/attach", { ...player, best: 6, progress: 4, ownedIds: [] }, 422);
  await math.call("profiles/attach", { ...player, best: 6, progress: 4 });
  assert.ok(!("ownedIds" in (await math.call("profiles")).profiles[0]));
  await math.call("accounts/remove-game", { confirm: "account" }, 400);
  await math.call("accounts/remove-game", { confirm: "game" });
  await math.call("profiles", {}, 403);
  assert.equal((await call("profiles")).profiles.length, 1);
  const replacement = await install(env.DB, "math-hyperdrive");
  await replacement.call("eligibility", adult);
  await replacement.call("auth/recover", { key }, 409);
  await replacement.call("accounts/enroll", { key });
  await replacement.call("profiles/attach", {
    ...player,
    best: 3,
    progress: 2,
  });
  await call("accounts/delete", { confirm: "account" });
  await replacement.call("profiles/attach", player, 403);
  for (const table of [
    "accounts",
    "profiles",
    "sessions",
    "enrollments",
    "acknowledgements",
    "installations",
  ])
    assert.equal(sql.prepare("SELECT count(*) n FROM " + table).get()?.n, 0, table);
});

test("deleting creator keeps the board and unrelated members, erases explicitly linked scores and pictures", async (t) => {
  const { call, create, sql } = await setup(t);
  await create();
  sql.exec(
    "INSERT INTO boards(id,owner_device) VALUES(4,2); UPDATE board_members SET board=4 WHERE device_id=1; INSERT INTO board_members VALUES(2,4,1); INSERT INTO board_scores VALUES(4,'orbit','Orbit',8)",
  );
  const { profile } = await call("profiles/attach", player);
  await call("profiles/publish", { profile });
  sql.exec("INSERT INTO board_scores VALUES(4,'comet','Comet',65)");
  sql.exec(
    "INSERT INTO family_progress VALUES(4,'comet',3,'[]'),(4,'orbit',5,'[]'),(0,'comet',8,'[]')",
  );
  await call("accounts/delete", { confirm: "account" });
  assert.deepEqual(
    sql
      .prepare("SELECT board,canonical FROM family_progress ORDER BY board")
      .all()
      .map((r) => [r.board, r.canonical]),
    [
      [0, "comet"],
      [4, "orbit"],
    ],
  );
  assert.equal(sql.prepare("SELECT owner_device FROM boards WHERE id=4").get()?.owner_device, null);
  assert.equal(
    sql.prepare("SELECT count(*) n FROM board_members WHERE board=4 AND device_id=1").get()?.n,
    1,
  );
  assert.deepEqual(
    sql
      .prepare("SELECT canonical FROM board_scores")
      .all()
      .map((r) => r.canonical),
    ["orbit"],
  );
  assert.deepEqual(sql.prepare("SELECT * FROM player_pictures").all(), []);
  await call("profiles/attach", player, 403);
});

test("public deletion requests and lost-credential help collect no credentials and grant no authority", async (t) => {
  const { env, sql, create } = await setup(t);
  await create();
  const origin = "https://example.invalid";
  for (const path of ["/delete-account", "/recovery-help"]) {
    const page = await worker.fetch(new Request(origin + path), env);
    const html = await page.text();
    assert.match(html, /Star Sling/);
    assert.doesNotMatch(html, /math|shared|both games|<select name="game"/i);
    assert.match(page.headers.get("content-security-policy")!, /frame-ancestors 'none'/);
    const post = (method: string, source = origin, game = "star-sling") =>
      worker.fetch(
        new Request(origin + path, {
          method: "POST",
          headers: {
            Origin: source,
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: "game=" + game + "&method=" + method,
        }),
        env,
      );
    assert.equal((await post("key", "https://other.invalid")).status, 403);
    assert.equal((await post("key&key=sentinel")).status, 400);
    t.mock.timers.tick(60000);
    assert.equal((await post("lost", origin, "math-hyperdrive")).status, 400);
    for (const method of path === "/delete-account" ? ["key", "google"] : ["lost"]) {
      const confirmation = await post(method);
      assert.equal(confirmation.status, 202);
      const receipt = await confirmation.text();
      assert.match(receipt, /Request received/);
      assert.match(receipt, /Star Sling/);
      assert.doesNotMatch(receipt, /math|shared|both games/i);
    }
  }
  assert.equal(sql.prepare("SELECT count(*) n FROM support_requests").get()?.n, 3);
  assert.equal(sql.prepare("SELECT count(*) n FROM accounts").get()?.n, 1);
  t.mock.timers.tick(31 * 86400000);
  await worker.scheduled({} as ScheduledController, { ...env, ACCOUNTS: "off" });
  assert.equal(sql.prepare("SELECT count(*) n FROM support_requests").get()?.n, 3);
  await worker.scheduled({} as ScheduledController, env);
  assert.deepEqual(sql.prepare("SELECT * FROM support_requests").all(), []);
});
