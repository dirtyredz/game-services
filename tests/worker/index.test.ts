import assert from "node:assert/strict";
import { test } from "node:test";
import { setup } from "./accounts/accountFixture.ts";
import worker from "../../src/worker/index.ts";

test("the Worker returns 404 for root and nested paths", async () => {
  for (const path of ["/", "/v2/example"]) {
    const response = await worker.fetch(
      new Request(new URL(path, "https://example.invalid")),
      {} as Parameters<typeof worker.fetch>[1],
    );
    assert.equal(response.status, 404);
    assert.deepEqual(await response.json(), { error: 404 });
  }
});

test("Star Sling rejects Math before D1 access in both account modes", async () => {
  for (const WORLD of ["on", "off"])
    for (const path of [
      "/delete-account",
      "/recovery-help",
      "/v3/auth/register",
      "/v3/world/standings",
      "/v1/devices",
    ]) {
      const response = await worker.fetch(
        new Request("https://example.invalid" + path, {
          method: "POST",
          headers: { "X-Game-Id": "math-hyperdrive" },
        }),
        { DB: {} as D1Database, ACCOUNTS: "star-sling", WORLD },
      );
      assert.equal(response.status, 404, path);
    }
});

test("legacy test flags and incomplete modes never open accounts", async () => {
  const base = { DB: {} as D1Database, TEST_ACCOUNTS: true };
  for (const vars of [
    {},
    { ACCOUNTS: "off", WORLD: "off" },
    { ACCOUNTS: "off", WORLD: "on" },
    { ACCOUNTS: "math-hyperdrive", WORLD: "on" },
    { ACCOUNTS: "star-sling" },
    { ACCOUNTS: "star-sling", WORLD: "yes" },
  ]) {
    for (const path of [
      "/delete-account",
      "/recovery-help",
      "/v3/eligibility",
      "/v3/world/standings",
    ]) {
      const response = await worker.fetch(
        new Request("https://example.invalid" + path),
        { ...base, ...vars },
      );
      assert.equal(response.status, 404, path);
    }
  }
});

test("Family mode hides live sessions and both account modes authenticate World before admission", async (t) => {
  const { create, call, config } = await setup(t);
  await create();
  config.ACCOUNTS = "off";
  await call("profiles", {}, 404);
  await call("world/standings", {}, 404);
  config.ACCOUNTS = "star-sling";
  for (const world of ["off", "on"]) {
    config.WORLD = world;
    for (const path of ["/v3/eligibility", "/v3/world/standings"]) {
      const response = await worker.fetch(
        new Request("https://example.invalid" + path, {
          headers: { "X-Game-Id": "star-sling" },
        }),
        config,
      );
      assert.equal(response.status, 401);
    }
    await call("profiles");
  }
});
