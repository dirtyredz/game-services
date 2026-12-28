import assert from "node:assert/strict";
import type test from "node:test";
import { readFileSync } from "node:fs";
import deployed, { createWorker } from "../../../src/worker/index.ts";
import { fixture } from "../fixture.ts";

export const adult = { age: "18+", policy: 1, saves: true, world: true };
export const player = {
  operation: "first",
  best: 61,
  picture: 14,
  rules: 1,
  name: "Comet",
};
type Payload = Record<string, unknown>;
type Reply = {
  alias: string;
  maxStart: number;
  attempt: string;
  top: { alias: string; best: number; rank: number; picture: number }[];
  own: { alias: string; best: number; rank: number; picture: number } | null;
  key: string;
  nonce: string;
  account: string;
  access: string;
  refresh: string;
  id: string;
  profile: string;
  revision: number;
  profiles: Payload[];
  devices: Payload[];
  world: boolean;
  error: string;
  current: Payload | null;
  ownedIds: string[];
  reachedLevel: number;
  balloons: string | null;
  pictureConflict: boolean;
  best: number;
};

export async function install(DB: D1Database, game = "star-sling") {
  const worker = game === "star-sling" ? deployed : createWorker(["star-sling", "math-hyperdrive"]);
  const env = {
    DB,
    ACCOUNTS: "star-sling",
    WORLD: "off",
    GOOGLE_STAR_SLING: "test-star",
    GOOGLE_MATH_HYPERDRIVE: "test-math",
  };
  const url = "https://example.invalid";
  const headers = { "X-Game-Id": game, "Content-Type": "application/json" };
  const registration = await worker.fetch(
    new Request(url + "/v1/devices", { method: "POST", headers }),
    env,
  );
  assert.equal(registration.status, 201);
  const { token } = (await registration.json()) as { token: string };
  let access = "";
  async function call(
    path: string,
    body: Payload = {},
    expected = 200,
    credential = access,
    app = game,
  ) {
    const read = ["profiles", "accounts/devices"].includes(path);
    const response = await worker.fetch(
      new Request(url + "/v3/" + path, {
        method: read ? "GET" : "POST",
        body: read ? undefined : JSON.stringify(body),
        headers: {
          ...headers,
          "X-Game-Id": app,
          Authorization: "Bearer " + token,
          "X-Access-Token": credential,
        },
      }),
      env,
    );
    assert.equal(response.headers.get("cache-control"), "no-store");
    const data = (await response.json()) as Reply;
    assert.equal(response.status, expected, path + " status " + response.status);
    if (data.access) access = data.access;
    return data;
  }
  async function create() {
    await call("eligibility", adult);
    const { key } = await call("auth/key");
    return { ...(await call("auth/register", { key, saved: true })), key };
  }
  return { call, create, token, config: env };
}

export async function setup(t: test.TestContext) {
  t.mock.timers.enable({ apis: ["Date"], now: 1800000000000 });
  const { sql, env } = await fixture(t);
  sql.exec(readFileSync("db/migrations/0008_accounts.sql", "utf8"));
  sql.exec(readFileSync("db/migrations/0009_world.sql", "utf8"));
  sql.exec(readFileSync("db/migrations/0010_star_sling_progress.sql", "utf8"));
  sql.exec(readFileSync("db/migrations/0011_world_receipt_level.sql", "utf8"));
  return { sql, env: { ...env, ACCOUNTS: "star-sling", WORLD: "off" }, ...(await install(env.DB)) };
}
