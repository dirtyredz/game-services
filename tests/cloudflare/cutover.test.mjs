import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import {
  migrate,
  migrations,
  pending,
} from "../../scripts/cloudflare/deployment/data.mjs";
import {
  root,
  staging,
  live,
  workspace,
  commit,
} from "../../scripts/cloudflare/deployment/targets.mjs";
import { rehearse } from "../../scripts/cloudflare/rehearse.mjs";
import { run } from "../../scripts/cloudflare/run.mjs";
import {
  deploy,
  rollback,
  maintain,
  versions,
} from "../../scripts/cloudflare/deploy.mjs";
import { join } from "node:path";
import { mkdirSync, writeFileSync } from "node:fs";

const files = migrations(root),
  names = Object.keys(files).sort();
const rows = (list) => list.map((name) => ({ name }));
const apply = (name) =>
  String(files[name]) +
  "\nINSERT INTO d1_migrations(name) VALUES ('" +
  name +
  "');\n";
const fixture = (list) =>
  "CREATE TABLE d1_migrations(id INTEGER PRIMARY KEY,name TEXT);" +
  list.map(apply).join("") +
  "INSERT INTO devices(token_hash,last_seen) VALUES('fixture',1); INSERT INTO shot_scores VALUES('fox','Fox',9); INSERT INTO player_pictures VALUES(0,'fox',1,15);";
const released = names.slice(0, 8);
const old = "5843e909-8443-4137-9477-d5e281025870";

test("B commands and staging rehearsal preview without credentials", async () => {
  for (const input of [
    "versions",
    "inventory",
    "bookmark",
    "migrate",
    "deploy --sharing family",
    "maintenance",
    "rollback " + old,
    "staging deploy --ref 3214937 --sharing on",
    "staging migrate --ref " + commit(),
    "staging versions",
    "staging inventory",
    "staging maintenance",
    "staging rollback " + old,
  ]) {
    const preview = await run(input.split(" "), { env: {} });
    assert.ok(
      preview.startsWith(
        "Dry run: " + (input.startsWith("staging") ? staging : live).name,
      ),
    );
  }
});

test("only staging can fill the roster gap after accounts and World", () => {
  const stage = names.filter((n) => n !== names[7]);
  assert.deepEqual(pending(files, rows(released), false), names.slice(8));
  for (const list of [stage, names.slice(0, 7), [...stage, names[7]]])
    assert.throws(() => pending(files, rows(list), false));
  assert.throws(
    () => pending({ ...files, [names[7]]: "edited" }, rows(stage), true),
    /pin/,
  );
  const db = new DatabaseSync(":memory:");
  try {
    db.exec(fixture(stage));
    const query = (sql) => db.prepare(sql).all();
    assert.throws(
      () => migrate(root, true, query, () => {}),
      /Incomplete migration/,
    );
    migrate(root, true, query, () => db.exec(apply(names[7])));
    migrate(root, true, query, () => assert.fail("replay"));
    assert.deepEqual(
      query("SELECT name FROM d1_migrations ORDER BY id").map((r) => r.name),
      [...stage, names[7]],
    );
  } finally {
    db.close();
  }
});

test("rehearsal checks protected rows, schema and dormant tables across exports", () => {
  const before =
    fixture(released) + "INSERT INTO family_names VALUES(0,'pip','Pip');";
  const after = before + names.slice(8).map(apply).join("");
  assert.match(
    rehearse(before),
    /Pending: 0008_accounts.sql, 0009_world.sql, 0010_star_sling_progress.sql/,
  );
  assert.match(rehearse(after), /Pending: none/);
  assert.match(
    rehearse(fixture(names.slice(0, 10))),
    /Pending: 0010_star_sling_progress.sql/,
  );
  assert.throws(
    () => rehearse(after + "DROP TABLE world_blocks;"),
    /history mismatch/,
  );
  assert.match(
    rehearse(before, after + "UPDATE devices SET last_seen=2;"),
    /Inventory unchanged/,
  );
  for (const sql of [
    "UPDATE player_pictures SET picture_id=2",
    "DELETE FROM family_names",
    "UPDATE devices SET revoked=1",
    "UPDATE shot_scores SET score=8",
    "UPDATE boards SET owner_device=1",
    "INSERT INTO board_members VALUES(1,0,1)",
  ])
    assert.throws(() => rehearse(before, after + sql), /differ/);
  assert.throws(
    () =>
      rehearse(
        before,
        after + "INSERT INTO account_checks VALUES('fixture',1)",
      ),
    /Unexpected account/,
  );
  assert.throws(() => rehearse(before, before), /pending/);
  assert.throws(
    () => rehearse(before + "DROP TABLE family_names;"),
    /mismatch/,
  );
});

const populated = `
  INSERT INTO accounts VALUES('a','star-sling',NULL,'secret','g');
  INSERT INTO enrollments VALUES('a','star-sling');
  INSERT INTO profiles(id,account,game,revision,rules,best,progress,saved)
    VALUES('p','a','star-sling',1,1,120,5,1);
  INSERT INTO world_entries(game,profile,alias,picture,best) VALUES('star-sling','p','Fox',1,3);
  INSERT INTO world_attempts VALUES('star-sling','id','p','s',1,1,1,0,1800,3,0,3);`;

test("only staging mode rehearses the staging migration order", () => {
  const order = [...names.slice(0, 7), names[8], names[9], names[7], names[10]];
  const before = fixture(order) + populated;
  const after = before + names.slice(11).map(apply).join("");
  assert.match(
    rehearse(before, after, true),
    /Pending: 0011_world_receipt_level.sql/,
  );
  assert.throws(
    () => rehearse(before, after + "UPDATE profiles SET progress=6", true),
    /differ/,
  );
  assert.throws(() => rehearse(before, after), /Unexpected migration history/);
});

test("0011 preserves private saves and World receipts across exports", () => {
  const before = fixture(names.slice(0, 11)) + populated;
  const after = before + names.slice(11).map(apply).join("");
  const result = rehearse(before, after);
  assert.match(result, /Pending: 0011_world_receipt_level.sql/);
  assert.doesNotMatch(result, /secret/);
  for (const change of [
    "UPDATE profiles SET progress=6",
    "UPDATE world_attempts SET accepted_saved_level=5",
    "UPDATE world_entries SET best=4",
  ])
    assert.throws(() => rehearse(before, after + change), /differ/);
  assert.throws(
    () =>
      rehearse(
        after + "ALTER TABLE world_attempts DROP COLUMN accepted_saved_level",
      ),
    /accepted_saved_level/,
  );
});

test("0012 adds only empty progress and protects it on subsequent rehearsals", () => {
  const before = fixture(names.slice(0, 11)) + populated + apply(names[11]);
  const after = before + apply("0012_family_progress.sql");
  assert.match(rehearse(before, after), /Pending: 0012_family_progress.sql/);
  assert.throws(
    () => rehearse(after + "DROP TABLE family_progress"),
    /history mismatch/,
  );
  assert.throws(
    () => rehearse(after + "ALTER TABLE family_progress ADD COLUMN extra TEXT"),
    /schema/,
  );
  const saved = after + "INSERT INTO family_progress VALUES(0,'fox',3,'[]');";
  assert.throws(() => rehearse(before, saved), /differ/);
  assert.match(rehearse(saved, saved), /family_progress: 1 rows/);
  assert.throws(
    () => rehearse(saved, saved + "UPDATE family_progress SET reached_level=4"),
    /differ/,
  );
});

test("baseline, maintenance and rollback require the recorded version at 100%", async () => {
  await workspace(
    { target: staging, verb: "deploy", ref: "3214937", sharing: "on" },
    async (work) => {
      const file = join(work.dir, "baseline");
      let current = "initial",
        next = old,
        percentage = 100;
      const api = async (path, options) => {
        if (path.endsWith("/versions")) {
          const metadata = JSON.parse(options.body.get("metadata"));
          assert.ok(!metadata.bindings.some((b) => b.name === "TEST_ACCOUNTS"));
          if (next === "hold")
            assert.match(await options.body.get("index.js").text(), /503/);
          return { id: next };
        }
        if (options) {
          current = JSON.parse(options.body).versions[0].version_id;
          return {};
        }
        const db = { name: "DB", id: staging.uuid, type: "d1" };
        const vars = [
          { name: "BOARD_SHARING", type: "plain_text", text: "on" },
          { name: "ACCOUNTS", type: "plain_text", text: "off" },
          { name: "WORLD", type: "plain_text", text: "off" },
        ];
        return {
          deployments: [{ versions: [{ version_id: current, percentage }] }],
          // /settings describes the latest upload, not the version served.
          bindings: next === "hold" ? [db] : [db, ...vars],
          resources: { bindings: current === "hold" ? [db] : [db, ...vars] },
          enabled: true,
          schedules: [{ cron: "*/5 * * * *" }],
        };
      };
      const request = async (url) => ({
        status:
          current === "hold" ? 503 : url.endsWith("/v2/scores") ? 401 : 404,
      });
      await deploy(
        { target: staging, sharing: "on" },
        work,
        () => {
          mkdirSync(join(work.dir, "bundle"));
          writeFileSync(join(work.dir, "bundle/index.js"), "bundle");
        },
        api,
        request,
        file,
      );
      assert.match(
        await versions(staging, api),
        new RegExp(staging.uuid + " BOARD_SHARING=on"),
      );
      next = "hold";
      await maintain(staging, api, request);
      await assert.rejects(
        rollback(staging, "other", api, request, file),
        /recorded/,
      );
      assert.equal(current, "hold");
      await rollback(staging, old, api, request, file);
      assert.equal(current, old);
      percentage = 50;
      await assert.rejects(maintain(staging, api, request), /100%/);
    },
  );
});

test("production versions preserves the original Family rollback pin", async () => {
  await workspace({ target: live, verb: "versions" }, async ({ dir }) => {
    const file = join(dir, "baseline");
    let current = old;
    const api = async (path, options) => {
      if (options) {
        current = JSON.parse(options.body).versions[0].version_id;
        return {};
      }
      return {
        deployments: [{ versions: [{ version_id: current, percentage: 100 }] }],
        resources: {
          bindings: [
            { name: "DB", type: "d1", id: live.uuid },
            { name: "BOARD_SHARING", type: "plain_text", text: "family" },
          ],
        },
      };
    };
    await versions(live, api, file);
    current = "different";
    await versions(live, api, file);
    await assert.rejects(
      rollback(live, current, api, () => assert.fail(), file),
      /recorded/,
    );
    await rollback(live, old, api, async () => ({ status: 401 }), file);
    assert.equal(current, old);
  });
});

test("a probe waits out the previous version still serving at the edge", async () => {
  const answers = [401, 503];
  const api = async (path, options) =>
    path.endsWith("/versions")
      ? { id: "hold" }
      : options
        ? {}
        : {
            deployments: [
              { versions: [{ version_id: "hold", percentage: 100 }] },
            ],
            resources: {
              bindings: [{ name: "DB", type: "d1", id: staging.uuid }],
            },
          };
  await maintain(staging, api, async () => ({ status: answers.shift() }));
  assert.equal(answers.length, 0);
});

test("production releases follow their own serving version and refuse drift", async () => {
  await workspace(
    { target: live, verb: "deploy", sharing: "family" },
    async (work) => {
      const file = join(work.dir, "baseline");
      let current = old,
        uploads = 0;
      const api = async (path, options) => {
        if (path.endsWith("/versions")) return { id: "release-" + ++uploads };
        if (options) {
          current = JSON.parse(options.body).versions[0].version_id;
          return {};
        }
        const vars = [
          { name: "BOARD_SHARING", type: "plain_text", text: "family" },
          ...(current === old || current === "s1"
            ? []
            : [{ name: "ACCOUNTS", type: "plain_text", text: "off" }]),
          ...(current === old
            ? []
            : [{ name: "WORLD", type: "plain_text", text: "off" }]),
        ];
        return {
          deployments: [
            { versions: [{ version_id: current, percentage: 100 }] },
          ],
          resources: {
            bindings: [{ name: "DB", type: "d1", id: live.uuid }, ...vars],
          },
          enabled: false,
          schedules: [{ cron: "*/5 * * * *" }],
        };
      };
      const request = async (url) => ({
        status: url.endsWith("/v2/scores") ? 401 : 404,
      });
      const release = () =>
        deploy(
          { target: live, sharing: "family" },
          work,
          () => {
            mkdirSync(join(work.dir, "bundle"), { recursive: true });
            writeFileSync(join(work.dir, "bundle/index.js"), "bundle");
          },
          api,
          request,
          file,
        );
      await versions(live, api, file);
      current = "s1";
      writeFileSync(file + ".latest", current);
      await release();
      await release();
      assert.equal(current, "release-2");
      current = "dashboard-edit";
      await assert.rejects(release(), /Expected/);
      await assert.rejects(
        rollback(live, "release-1", api, request, file),
        /recorded/,
      );
      await rollback(live, old, api, request, file);
      await release();
      assert.equal(current, "release-3");
    },
  );
});
