import assert from "node:assert/strict";
import { test } from "node:test";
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

test("Family entry closes account routes before any D1 access even with World enabled", async () => {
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
      { DB: {} as D1Database, WORLD: "on" },
    );
    assert.equal(response.status, 404, path);
  }
});
