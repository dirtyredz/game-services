import test from "node:test";
import assert from "node:assert/strict";
import { adult, install, player, setup } from "./accountFixture.ts";

test("eligibility is per installation, corrected or withdrawn consent cancels pending proofs and sessions", async (t) => {
  const { call } = await setup(t);
  await call("auth/key", {}, 403);
  await call("eligibility", { ...adult, age: "unknown" });
  await call("auth/nonce", {}, 403);
  await call("eligibility", { ...adult, policy: 0 }, 400);
  assert.equal(
    (await call("eligibility", { ...adult, age: "under13" })).world,
    false,
  );
  const { key } = await call("auth/key");
  await call("auth/register", { key }, 400);
  await call(
    "auth/register",
    { key: key.slice(0, -1) + "!", saved: true },
    400,
  );
  const auth = await call("auth/register", { key, saved: true });
  await call("profiles/attach", player, 422);
  await call("profiles/attach", { ...player, name: null });
  await call("eligibility", { ...adult, age: "13-17" });
  await call("profiles", {}, 401);
  await call("auth/refresh", { refresh: auth.refresh }, 401);
  const pending = await call("auth/key");
  await call("eligibility", { ...adult, saves: false });
  await call("auth/recover", { key }, 403);
  await call("eligibility", adult);
  await call("auth/register", { key: pending.key, saved: true }, 400);
  await call("auth/recover", { key });
  assert.equal((await call("profiles")).profiles.length, 1);
});

test("Google verifies RS256, issuer, expiry, audience and one-use nonce, never creates on recovery", async (t) => {
  const { call, sql } = await setup(t);
  await call("eligibility", adult);
  const pair = (await crypto.subtle.generateKey(
    {
      name: "RSASSA-PKCS1-v1_5",
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: "SHA-256",
    },
    true,
    ["sign", "verify"],
  )) as CryptoKeyPair;
  const jwk = await crypto.subtle.exportKey("jwk", pair.publicKey);
  t.mock.method(globalThis, "fetch", async (url: string) => {
    assert.equal(url, "https://www.googleapis.com/oauth2/v3/certs");
    return Response.json({
      keys: [{ ...jwk, kid: "local", alg: "RS256", use: "sig" }],
    });
  });
  const encode = (obj: unknown) =>
    Buffer.from(JSON.stringify(obj)).toString("base64url");
  async function proof(overrides: Record<string, unknown> = {}) {
    const { nonce } = await call("auth/nonce");
    const data =
      encode({ alg: "RS256", kid: "local" }) +
      "." +
      encode({
        nonce,
        iss: "https://accounts.google.com",
        exp: 1800000300,
        sub: "fixture",
        aud: "test-star",
        ...overrides,
      });
    const signature = await crypto.subtle.sign(
      "RSASSA-PKCS1-v1_5",
      pair.privateKey,
      new TextEncoder().encode(data),
    );
    return {
      nonce,
      idToken: data + "." + Buffer.from(signature).toString("base64url"),
    };
  }
  for (const bad of [
    { aud: "test-math" },
    { iss: "invalid" },
    { nonce: "other" },
    { exp: 1800000000 },
    { sub: "" },
  ])
    await call("auth/register", await proof(bad), 401);
  const invalid = await proof();
  await call(
    "auth/register",
    { ...invalid, idToken: invalid.idToken.slice(0, -5) + "AAAAA" },
    401,
  );
  assert.equal(
    (await call("auth/recover", await proof(), 401)).error,
    "switch_credential",
  );
  assert.equal(sql.prepare("SELECT count(*) n FROM accounts").get()?.n, 0);
  const valid = await proof();
  const auth = await call("auth/register", valid);
  await call("auth/recover", valid, 401);
  await call("auth/register", await proof(), 409);
  assert.equal(
    (await call("auth/recover", await proof())).account,
    auth.account,
  );
  const { key } = await call("accounts/key");
  await call("accounts/rotate", { key, saved: true });
  assert.equal((await call("auth/recover", { key })).account, auth.account);
});

test("refresh is single use and cannot extend fresh authentication, rotation and global sign-out invalidate other devices", async (t) => {
  const { call, create, env } = await setup(t);
  const auth = await create();
  const other = await install(env.DB);
  await other.call("eligibility", adult);
  const lost = await other.call("auth/recover", { key: auth.key });
  assert.equal((await call("accounts/devices")).devices.length, 2);
  t.mock.timers.tick(601000);
  await call("profiles", {}, 401);
  const renewed = await call("auth/refresh", { refresh: auth.refresh });
  await call("auth/refresh", { refresh: auth.refresh }, 401);
  await call("accounts/revoke", { id: lost.id }, 401);
  await call("auth/recover", { key: auth.key });
  const { key } = await call("accounts/key");
  await call("accounts/rotate", { key }, 400);
  await call("accounts/rotate", { key, saved: true });
  await other.call("auth/refresh", { refresh: lost.refresh }, 401);
  await call("auth/refresh", { refresh: renewed.refresh }, 401);
  await call("auth/recover", { key: auth.key }, 401);
  await call("auth/recover", { key });
  await other.call("auth/recover", { key });
  await call("auth/sign-out");
  await call("profiles", {}, 401);
  await other.call("profiles");
  await call("auth/recover", { key });
  await call("accounts/sign-out-everywhere");
  await other.call("profiles", {}, 401);
  await call("profiles", {}, 401);
  await call("auth/recover", { key });
  const linked = await call("accounts/devices");
  const signedOut = linked.devices.find((d) => d.signedIn === 0);
  assert.ok(signedOut);
  await call("accounts/revoke", { id: signedOut.id });
  await other.call("auth/recover", { key }, 403);
});

test("switching accounts drops the prior session and never merges players", async (t) => {
  const { call, create, env } = await setup(t);
  const first = await create();
  await call("profiles/attach", player);
  const other = await install(env.DB);
  const second = await other.create();
  await call("auth/recover", { key: second.key });
  assert.deepEqual((await call("profiles")).profiles, []);
  await call("profiles", {}, 401, first.access);
  await call("auth/refresh", { refresh: first.refresh }, 401);
  await call("auth/recover", { key: first.key });
  assert.equal((await call("profiles")).profiles.length, 1);
});

test("pending keys expire and cannot register on a different installation", async (t) => {
  const { call, env } = await setup(t);
  await call("eligibility", adult);
  const { key } = await call("auth/key");
  const second = await install(env.DB);
  await second.call("eligibility", adult);
  await second.call("auth/register", { key, saved: true }, 400);
  t.mock.timers.tick(300000);
  await call("auth/register", { key, saved: true }, 400);
});

test("lost installation loses board, access and refresh, replacement still needs an invitation", async (t) => {
  const { call, create, env, sql } = await setup(t);
  const lost = await create();
  sql.exec("INSERT INTO board_members VALUES(2,0,1)");
  const replacement = await install(env.DB);
  await replacement.call("eligibility", adult);
  await replacement.call("auth/recover", { key: lost.key });
  await replacement.call("accounts/revoke", { id: lost.id });
  await call("profiles", {}, 403);
  await call("auth/refresh", { refresh: lost.refresh }, 403);
  assert.deepEqual(
    sql
      .prepare("SELECT device_id FROM board_members WHERE device_id IN (2,3)")
      .all(),
    [],
  );
});
