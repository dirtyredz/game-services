import { execFileSync } from "node:child_process";
import test from "node:test";
import assert from "node:assert/strict";
import { PassThrough } from "node:stream";
import {
  login,
  readHidden,
  vaultStore,
} from "../../scripts/cloudflare/login.mjs";
import { templateUrl } from "../../scripts/cloudflare/token.mjs";
import { staging } from "../../scripts/cloudflare/targets.mjs";

const account = "a".repeat(32);
const secret = "cfat_" + "s".repeat(40);

test("CLI defaults to the offline enrollment plan", () => {
  const output = execFileSync(
    process.execPath,
    ["scripts/cloudflare/login.mjs"],
    { encoding: "utf8" },
  );
  assert.match(output, /^Preview only.*Game Services Cloudflare/s);
  assert.match(output.trimEnd(), /\nOK$/);
});

test("preview and malformed enrollment never initialize transports", async () => {
  const touched = () => assert.fail("transport used");
  for (const args of [[], ["--open"], ["--live", "--live"]]) {
    const output = [];
    const status = await login(args, (line) => output.push(line), {
      vault: touched,
      read: touched,
      request: touched,
    });
    if (!args.length)
      assert.match(
        output.join(" "),
        /Game Services Cloudflare.*D1 Edit.*Workers Scripts Edit.*No expiration/,
      );
    assert.equal(status, args.length ? 1 : 0);
    assert.equal(output.at(-1), args.length ? "FAILED" : "OK");
  }
});
test("template requests only the two bootstrap permissions", () => {
  const params = new URL(templateUrl).searchParams;
  assert.equal(params.get("name"), "Game Services Cloudflare");
  assert.deepEqual(JSON.parse(params.get("permissionGroupKeys")), [
    { key: "d1", type: "edit" },
    { key: "workers_scripts", type: "edit" },
  ]);
});
test("pasted token is read without echo and needs a terminal", async () => {
  const input = new PassThrough();
  const output = new PassThrough();
  input.isTTY = true;
  const pending = readHidden(input, output);
  input.write(secret + "\r");
  assert.equal(await pending, secret);
  assert.doesNotMatch(String(output.read()), /cfat_/);
  await assert.rejects(readHidden(new PassThrough(), output), /interactive/);
});
test("vault item uses the SDK's API credential category", async () => {
  let params;
  const sdk = {
    DesktopAuth: class {},
    ItemCategory: { ApiCredentials: "ApiCredentials" },
    ItemFieldType: { Concealed: "Concealed" },
    createClient: async () => ({
      vaults: { list: async () => [{ id: "v", title: "Agents" }] },
      items: {
        create: async (value) => ((params = value), { ...value, id: "new" }),
        list: async () => [{ id: "new", title: params.title }],
      },
    }),
  };
  const created = await (await vaultStore(sdk)).create("value");
  assert.equal(params.title, "Game Services Cloudflare");
  assert.deepEqual(params.fields, [
    {
      id: "credential",
      title: "credential",
      fieldType: "Concealed",
      value: "value",
    },
  ]);
  await assert.rejects(
    (await vaultStore(sdk)).absent(),
    /Existing Agents item/,
  );
  assert.equal(params.category, "ApiCredentials");
  assert.equal(created.id, "new");
  assert.ok(await created.confirm());
});
async function scenario(failure) {
  const output = [],
    calls = [];
  const base = "https://api.cloudflare.com/client/v4/accounts/" + account;
  const results = { "/tokens/verify": { status: "active" } };
  const pathD1 = "/d1/database/" + staging.uuid;
  results[pathD1] = { name: staging.name, uuid: staging.uuid };
  if (failure === "mismatch") results[pathD1].name = "unrelated";
  if (failure === "inactive") results["/tokens/verify"].status = "disabled";
  if (failure === "wrong account") delete results["/tokens/verify"];
  if (failure === "expiring")
    results["/tokens/verify"].expires_on = "2027-01-01T00:00:00Z";
  if (failure === "missing D1") delete results["/d1/database/" + staging.uuid];
  const request = async (url, options) => {
    assert.ok(url.startsWith(base), url);
    assert.equal(options.headers.Authorization, "Bearer " + secret);
    assert.equal(options.method, undefined);
    if (failure === "network") throw new Error(secret);
    const path = url.slice(base.length);
    calls.push(path);
    const result = results[path];
    assert.equal(options.redirect, "error");
    return {
      ok: !!result,
      status: result ? 200 : 403,
      json: async () => ({ success: true, result }),
    };
  };
  const vault = async () => ({
    absent() {
      calls.push("check");
      if (failure === "race" && calls.includes("read")) throw new Error(secret);
      if (failure === "existing item") throw new Error(secret);
    },
    create(value) {
      calls.push("write");
      if (failure === "write") throw new Error(value);
      return { id: "new", confirm: () => failure !== "readback" };
    },
    remove: (item) => calls.push("remove " + item),
  });
  const read = async (label) => {
    if (label === "account ID")
      return failure === "invalid account" ? "../" : account;
    calls.push("read");
    return failure === "garbage" ? "not a token" : secret;
  };
  const status = await login(["--live"], (line) => output.push(line), {
    vault,
    read,
    request,
  });
  assert.doesNotMatch(output.join(" "), /cfat_/);
  assert.equal(status, failure ? 1 : 0, failure);
  assert.equal(output.at(-1), failure ? "FAILED" : "OK");
  return { calls, output: output.join(" ") };
}
test("a good token is probed, stored once and limits are stated", async () => {
  const { calls, output } = await scenario();
  assert.deepEqual(calls, [
    "check",
    "read",
    "/tokens/verify",
    "/d1/database/" + staging.uuid,
    "check",
    "write",
  ]);
  assert.match(output, /Confirm/);
});
test("failed checks never write the vault item", async () => {
  for (const [failure, message] of [
    ["existing item", /Enrollment incomplete/],
    ["garbage", /does not look like a token/],
    ["wrong account", /did not accept/],
    ["expiring", /Token expires/],
    ["missing D1", /Cannot read the D1 database game-services-staging/],
    ["mismatch", /mismatched D1/],
    ["invalid account", /Invalid account ID/],
    ["inactive", /not active/],
    ["race", /Enrollment incomplete/],
    ["network", /Enrollment incomplete/],
  ]) {
    const { calls, output } = await scenario(failure);
    assert.ok(!calls.includes("write"), failure);
    assert.match(output, message);
    if (failure === "existing item") assert.ok(!calls.includes("read"));
  }
});
test("only an unconfirmed new item is removed", async () => {
  assert.ok(!(await scenario("write")).calls.includes("remove new"));
  assert.ok((await scenario("readback")).calls.includes("remove new"));
});
