import { test } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import {
  existsSync,
  readFileSync,
  readdirSync,
  mkdirSync,
  writeFileSync,
} from "node:fs";
import { devNull } from "node:os";
import { parse, run } from "../../scripts/cloudflare/run.mjs";
import { wrangler } from "../../scripts/cloudflare/deployment/wrangler.mjs";
import {
  commit,
  account,
  live,
  staging,
  root,
  checkTree,
  checkConfig,
  config,
  database,
  workspace,
} from "../../scripts/cloudflare/deployment/targets.mjs";

const ref = commit().slice(0, 7);
test("World review pins one D1 batch and rejects partial results", async () => {
  const profile = "12345678-1234-1234-1234-123456789abc";
  const alias = "Amber Comet 007";
  const entry = ["star-sling", profile, alias];
  for (const args of [
    ["reports", "extra"],
    ["reset", profile, alias],
    ["remove", ...entry, "--live", "--live"],
    ["remove", "star-sling", "bad", alias],
    ["reset", "star-sling", profile, alias + "'"],
    ["delete", ...entry],
  ])
    assert.throws(() => parse(["world", ...args]));
  for (const args of [["reports"], ["reset", ...entry], ["remove", ...entry]])
    assert.ok(
      (await run(["world", ...args])).startsWith(
        "Dry run: star-sling world " + args.join(" "),
      ),
    );

  let calls = 0;
  const execute = (...args) =>
    run(["staging", "world", ...args, "--live"], {
      env: { GAME_SERVICES_CF_TOKEN: "fixture" },
      launch: (_, command) => {
        assert.deepEqual(command, ["d1", "list", "--json"]);
        return JSON.stringify([live, staging]);
      },
      request: async (url, options) => {
        calls++;
        assert.equal(
          url,
          `https://api.cloudflare.com/client/v4/accounts/${account}/d1/database/${staging.uuid}/query`,
        );
        assert.equal(options.method, "POST");
        assert.equal(options.headers.Authorization, "Bearer fixture");
        const { batch } = JSON.parse(options.body);
        if (args[0] === "reports")
          return Response.json({
            success: true,
            result: [
              {
                success: true,
                results: [{ alias, reporter: "secret", name: "private" }],
              },
            ],
          });
        assert.deepEqual(batch[0].params, ["star-sling", ...entry]);
        for (const { sql } of batch)
          for (const value of entry) assert.ok(!sql.includes(value));
        const result = batch.map(() => ({
          success: true,
          results: [],
          meta: { changes: 1 },
        }));
        if (args[0] === "reset") result[0].success = false;
        else result.pop();
        return Response.json({ success: true, result });
      },
    });
  assert.deepEqual(JSON.parse(await execute("reports")), [{ alias }]);
  for (const action of ["reset", "remove"])
    await assert.rejects(execute(action, ...entry), /Invalid World batch/);
  assert.equal(calls, 3);
});

test("closed grammar and offline previews", async () => {
  for (const input of [
    "inventory",
    "bookmark",
    "moderate names",
    "moderate members",
    "moderate devices",
    "moderate delete AB",
    "moderate revoke 3",
    "staging moderate remove 0 AB",
    "staging create",
    "migrate",
    "staging migrate",
    `staging deploy --ref ${ref} --sharing family`,
    "deploy --sharing off",
  ]) {
    assert.match(await run(input.split(" ")), /^Dry run:/);
  }
  for (const bad of [
    "create",
    "deploy",
    "deploy --sharing family --world on",
    "deploy --sharing family --accounts off --world on",
    "deploy --sharing family --world yes",
    "deploy --sharing on --accounts star-sling",
    "deploy --sharing family --accounts math-hyperdrive",
    "deploy --sharing family --accounts off --accounts off",
    "deploy --sharing family --world off --world on",
    "deploy --sharing family --test-accounts true",
    "deploy --sharing family --google-star-sling other",
    "migrate --accounts off",
    "deploy --sharing true",
    "deploy --sharing on --sharing off",
    "deploy --sharing off --ref 7702f68",
    "staging migrate --ref HEAD",
    "staging migrate --ref 1234",
    "staging migrate --ref 1234567 --ref 1234567",
    "inventory --live --live",
    "moderate revoke 0",
    "moderate delete abc",
    "moderate delete A",
    "moderate names --live x",
    "staging sql DROP",
    "staging teardown",
    "bookmark --config x",
    "staging create --name other",
    "inventory --database-id x",
    "export --output relative",
  ])
    assert.throws(() => parse(bad.split(" ")), bad);
  await assert.rejects(
    run(["staging", "inventory", "--live"], {
      env: { STAR_SLING_CF_TOKEN: "unused" },
    }),
    /Missing GAME_SERVICES_CF_TOKEN/,
  );
});
test("only two script/database pairs, exact tracked config and clean main", () => {
  checkConfig();
  for (const target of [live, staging]) {
    database(target, [live, staging]);
    for (const uuid of [
      "",
      "bad",
      "01234567-1234-1234-1234-123456789abc",
      target === live ? staging.uuid : live.uuid,
    ]) {
      assert.throws(() => database(target, [{ ...target, uuid }]));
      assert.throws(() => config({ ...target, uuid }));
    }
    assert.throws(() => database(target, [target, target]));
    assert.throws(() => config({ ...target, name: "family-hq" }));
    for (const mode of ["off", "on", "family"]) {
      const text = config(target, mode);
      assert.ok(
        text.includes(target.uuid) &&
          text.includes('BOARD_SHARING = "' + mode + '"'),
      );
      assert.ok(!text.includes("custom_domain"));
    }
  }
  for (const text of [
    config(live, "off").replace("game-services-local", "family-hq"),
    config(live, "off").replace(live.uuid, staging.uuid),
    config(live, "off") + "[build]",
  ])
    assert.throws(() => checkConfig(text));
  assert.throws(() => checkTree(() => "dirty"));
  assert.throws(() => checkTree((cmd, ref) => ref ?? ""));
  checkTree((cmd) => (cmd === "status" ? "" : "same"));
});
test("Wrangler receives only pinned credentials and fixed config, never echoes streams", (t) => {
  for (const key of [
    "CLOUDFLARE_API_BASE_URL",
    "WRANGLER_LOG_PATH",
    "OP_SERVICE_ACCOUNT_TOKEN",
    "NODE_OPTIONS",
    "CF_API_KEY",
  ]) {
    const old = process.env[key];
    process.env[key] = "poison";
    t.after(() => {
      if (old === undefined) delete process.env[key];
      else process.env[key] = old;
    });
  }
  const work = { file: "config", dir: root };
  const spawn = (exe, args, { env, stdio }) => {
    assert.equal(exe, process.execPath);
    assert.deepEqual(args, [
      join(root, "node_modules/wrangler/bin/wrangler.js"),
      "d1",
      "list",
      "--config=config",
      "--env-file=" + devNull,
    ]);
    assert.equal(env.CLOUDFLARE_API_TOKEN, "test-only");
    assert.equal(env.CLOUDFLARE_ACCOUNT_ID, account);
    assert.equal(env.WRANGLER_WRITE_LOGS, "false");
    assert.equal(env.WRANGLER_SEND_METRICS, "false");
    assert.equal(env.CI, "true");
    assert.ok(!Object.values(env).includes("poison"));
    assert.deepEqual(stdio, ["ignore", "pipe", "pipe"]);
    return { status: 1, stdout: "private", stderr: "signed URL" };
  };
  assert.throws(
    () => wrangler(work, ["d1", "list"], "test-only", spawn),
    /^Error: Wrangler failed$/,
  );
});
test("F2 snapshot is isolated, concurrent and disposable", async () => {
  const plan = parse(`staging migrate --ref ${ref}`.split(" "));
  let dir;
  await workspace(plan, async (work) => {
    dir = work.dir;
    assert.deepEqual(readdirSync(dir).sort(), ["db", "src", "wrangler.toml"]);
    assert.match(
      readFileSync(join(dir, "src/worker/index.ts"), "utf8"),
      /scores/i,
    );
    await workspace(plan, (other) => assert.notEqual(dir, other.dir));
  });
  assert.ok(!existsSync(dir));
});
test("staging deploy verifies bindings, sharing, schedule and 401 only after Family migration", async () => {
  const calls = [];
  const request = async (url, options) => {
    calls.push(url);
    if (url.startsWith("https://" + staging.host + "/"))
      return { status: url.endsWith("/v2/scores") ? 401 : 404 };
    assert.ok(
      url.startsWith(
        "https://api.cloudflare.com/client/v4/accounts/" +
          account +
          "/workers/scripts/" +
          staging.name,
      ),
    );
    if (url.endsWith("/versions"))
      assert.equal(
        JSON.parse(options.body.get("metadata")).bindings[0].id,
        staging.uuid,
      );
    return Response.json({
      success: true,
      result: {
        id: "uploaded",
        deployments: [
          { versions: [{ version_id: "uploaded", percentage: 100 }] },
        ],
        resources: {
          bindings: [
            { type: "d1", name: "DB", id: staging.uuid },
            { type: "plain_text", name: "BOARD_SHARING", text: "family" },
            { type: "plain_text", name: "ACCOUNTS", text: "off" },
            { type: "plain_text", name: "WORLD", text: "off" },
          ],
        },
        enabled: true,
        schedules: [{ cron: "*/5 * * * *" }],
      },
    });
  };
  let applied = [];
  const launch = ({ dir }, args, token) => {
    if (args[1] === "execute")
      return JSON.stringify([{ success: true, results: applied }]);
    if (args[0] === "d1") {
      assert.deepEqual(args, ["d1", "list", "--json"]);
      return JSON.stringify([staging]);
    }
    assert.equal(token, undefined);
    assert.deepEqual(args.slice(0, 2), ["deploy", "--dry-run"]);
    mkdirSync(join(dir, "bundle"));
    writeFileSync(join(dir, "bundle/index.js"), "fake");
  };
  const release = () =>
    run(`staging deploy --ref ${ref} --sharing family --live`.split(" "), {
      request,
      launch,
      env: { GAME_SERVICES_CF_TOKEN: "fake" },
    });
  await assert.rejects(release(), /migration 0012/);
  assert.deepEqual(calls, []);
  applied = [{ name: "0012_family_progress.sql" }];
  await release();
  assert.ok(calls.some((url) => url.endsWith("/versions")));
});

test("unexpected D1 prevents any follow-up operation", async () => {
  for (const uuid of [live.uuid, "11111111-2222-3333-4444-555555555555"]) {
    const calls = [];
    await assert.rejects(
      run(["staging", "moderate", "revoke", "1", "--live"], {
        env: { GAME_SERVICES_CF_TOKEN: "test-only" },
        launch: (_, args) => {
          calls.push(args);
          return JSON.stringify([{ name: staging.name, uuid }]);
        },
      }),
      /mismatched/,
    );
    assert.deepEqual(calls, [["d1", "list", "--json"]]);
  }
});
test("staging create verifies only, and moderation filters unexpected fields", async () => {
  const launch = (_, args) =>
    args[1] === "list"
      ? JSON.stringify([staging])
      : JSON.stringify([
          {
            success: true,
            results: [{ name: "devices", id: 1, token_hash: "hidden" }],
          },
        ]);
  const opts = { launch, env: { GAME_SERVICES_CF_TOKEN: "test-only" } };
  assert.match(
    await run(["staging", "create", "--live"], opts),
    /Verified existing/,
  );
  assert.doesNotMatch(
    await run(["staging", "moderate", "devices", "--live"], opts),
    /hidden|token_hash/,
  );
});

const runnerSources = (dir) =>
  readdirSync(dir, { recursive: true }).filter(
    (n) => n.endsWith(".mjs") && !n.includes("node_modules"),
  );

test("no shipped staging entry point creates or deletes resources", async () => {
  const dir = join(root, "scripts/cloudflare");
  for (const name of runnerSources(dir))
    assert.doesNotMatch(
      readFileSync(join(dir, name), "utf8"),
      /"d1",\s*"(create|delete)"|\[\s*"delete",/,
      name,
    );
  assert.ok(!existsSync(join(dir, "staging.mjs")));
  for (const verb of ["teardown", "delete", "sql", "seed"])
    assert.throws(() => parse(["staging", verb]), /Unknown operation/);
  const calls = [];
  await run(["staging", "create", "--live"], {
    env: { GAME_SERVICES_CF_TOKEN: "test-only" },
    launch: (_, args) => {
      calls.push(args);
      return JSON.stringify([staging]);
    },
  });
  assert.deepEqual(calls, [["d1", "list", "--json"]]);
});

test("a mismatched D1 UUID is refused before any mutation", async () => {
  const uuid = "11111111-2222-3333-4444-555555555555";
  for (const operation of [
    "create",
    "migrate",
    "deploy --sharing off",
    "moderate delete AB",
    "moderate admit 1",
  ]) {
    const calls = [];
    await assert.rejects(
      run(["staging", ...operation.split(" "), "--live"], {
        env: { GAME_SERVICES_CF_TOKEN: "test-only" },
        request: () => assert.fail("request"),
        launch: (_, args) => {
          calls.push(args);
          return JSON.stringify([{ name: staging.name, uuid }]);
        },
      }),
      /mismatched/,
    );
    assert.deepEqual(calls, [["d1", "list", "--json"]], operation);
  }
});

test("production and staging cannot be redirected or release 0006", () => {
  for (const input of [
    "star-sling migrate",
    "star-sling-staging migrate",
    "migrate --release-0006",
    "recover",
    "restore",
    "rollback latest",
    "versions x",
    "maintenance --ref 3214937",
  ])
    assert.throws(() => parse(input.split(" ")));
});

test("production and staging read the same Game Services token", () => {
  const dir = join(root, "scripts/cloudflare");
  for (const name of runnerSources(dir))
    assert.doesNotMatch(
      readFileSync(join(dir, name), "utf8"),
      /STAR_SLING_CF_TOKEN/,
      name,
    );
});

test("account deployments select the target audience and verify the served mode and routes", async (t) => {
  const stage = "123-staging.apps.googleusercontent.com";
  const production = "456-production.apps.googleusercontent.com";
  const original = process.env;
  process.env = Object.create(original);
  process.env.PRODUCTION_GOOGLE_STAR_SLING = production;
  t.after(() => {
    process.env = original;
  });
  const args = "staging deploy --sharing family --accounts star-sling".split(
    " ",
  );
  for (const invalid of ["", "test-star", production]) {
    process.env.STAGING_GOOGLE_STAR_SLING = invalid;
    assert.throws(() => parse(args), /audience/);
  }
  process.env.STAGING_GOOGLE_STAR_SLING = stage;
  assert.ok(config(live, "family", parse(args.slice(1))).includes(production));
  const db = { type: "d1", name: "DB", id: staging.uuid };
  const plain = (name, text) => ({ type: "plain_text", name, text });
  async function release(
    world,
    change = (vars) => vars,
    applied = [
      "0010_star_sling_progress.sql",
      "0011_world_receipt_level.sql",
      "0012_family_progress.sql",
    ],
  ) {
    const routes = [];
    let served = [db, plain("BOARD_SHARING", "family"), plain("WORLD", "off")];
    const request = async (url, options) => {
      if (url.startsWith("https://" + staging.host + "/")) {
        const path = new URL(url).pathname;
        const game = options.headers?.["X-Game-Id"];
        routes.push([path, game]);
        return {
          status:
            game === "math-hyperdrive"
              ? 404
              : game || path === "/v2/scores"
                ? 401
                : 200,
        };
      }
      if (url.endsWith("/versions")) {
        const bindings = JSON.parse(options.body.get("metadata")).bindings;
        assert.deepEqual(bindings, [
          db,
          plain("BOARD_SHARING", "family"),
          plain("ACCOUNTS", "star-sling"),
          plain("WORLD", world),
          plain("GOOGLE_STAR_SLING", stage),
        ]);
        served = change(bindings);
      }
      return Response.json({
        success: true,
        result: {
          id: "new",
          deployments: [{ versions: [{ version_id: "new", percentage: 100 }] }],
          resources: { bindings: served },
          enabled: true,
          schedules: [{ cron: "*/5 * * * *" }],
        },
      });
    };
    const launch = ({ dir, file }, command) => {
      if (command[1] === "list") return JSON.stringify([staging]);
      if (command[0] === "d1")
        return JSON.stringify([
          { success: true, results: applied.map((name) => ({ name })) },
        ]);
      const toml = readFileSync(file, "utf8");
      assert.ok(toml.includes('GOOGLE_STAR_SLING = "' + stage + '"'));
      assert.ok(toml.includes('WORLD = "' + world + '"'));
      mkdirSync(join(dir, "bundle"));
      writeFileSync(join(dir, "bundle/index.js"), "fake");
    };
    await run([...args, "--world", world, "--live"], {
      launch,
      request,
      env: { GAME_SERVICES_CF_TOKEN: "fake" },
    });
    assert.deepEqual(routes, [
      ["/v2/scores", undefined],
      ["/delete-account", undefined],
      ["/recovery-help", undefined],
      ["/v3/eligibility", "star-sling"],
      ["/v3/world/standings", "star-sling"],
      ["/v3/eligibility", "math-hyperdrive"],
    ]);
  }
  const accountsOnly = ["0010_star_sling_progress.sql"];
  await assert.rejects(
    release("off", undefined, accountsOnly),
    /migration 0012/,
  );
  accountsOnly.push("0012_family_progress.sql");
  await release("off", undefined, accountsOnly);
  await assert.rejects(
    release("on", () => assert.fail("uploaded"), accountsOnly),
    /migration 0011/,
  );
  await release("on");
  // A D1 without the progress columns passes every probe, so refuse it first.
  await assert.rejects(
    release("off", () => assert.fail("uploaded"), ["0009_world.sql"]),
    /migration 0010/,
  );
  for (const change of [
    (b) => b.slice(0, 2).concat(plain("WORLD", "off")),
    (b) => b.slice(0, -1),
    (b) => b.slice(0, -1).concat(plain("GOOGLE_STAR_SLING", production)),
    (b) => b.concat(plain("TEST_ACCOUNTS", "true")),
    (b) => b.concat(plain("GOOGLE_MATH_HYPERDRIVE", production)),
    (b) => b.concat(plain("WORLD", "off")),
    (b) => b.map((v) => (v.name === "WORLD" ? plain("WORLD", "on") : v)),
  ])
    await assert.rejects(
      release("off", change),
      /Unexpected Worker|verification failed/,
    );
});
