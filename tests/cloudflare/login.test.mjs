import { execFileSync } from "node:child_process";
import test from "node:test";
import assert from "node:assert/strict";
import { PassThrough } from "node:stream";
import { login, vaultStore } from "../../scripts/cloudflare/login.mjs";
import {
  readHidden,
  tokenProblem,
  waitForEnter,
  windowsClipboard,
} from "../../scripts/cloudflare/token-input.mjs";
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
  for (const args of [
    [],
    ["--open"],
    ["--live", "--live"],
    ["--prompt"],
    ["--live", "--account-id"],
  ]) {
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
test("pasted token echoes as stars and needs a terminal", async () => {
  const input = new PassThrough();
  const output = new PassThrough();
  input.isTTY = true;
  const pending = readHidden(input, output);
  input.write("\x16" + secret + "x\x7f\r");
  assert.equal(await pending, secret);
  const shown = String(output.read());
  assert.ok(!shown.includes("cfat_") && !shown.includes("\x16"));
  assert.equal(shown.split(": ")[1].split("*").length - 1, secret.length + 1);
  assert.ok(shown.includes("\b \b"));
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
test("clipboard commands never carry the value", () => {
  const scripts = [];
  const clipboard = windowsClipboard((script) => {
    scripts.push(script);
    return secret + "\r\n";
  });
  assert.equal(clipboard.read(), secret);
  clipboard.clear();
  assert.match(scripts.join("\n"), /Get-Clipboard[^]*Clear\(\)/);
  assert.ok(!scripts.join().includes(secret));
  const broken = windowsClipboard(() => {
    throw new Error("no clipboard");
  });
  assert.throws(() => broken.read(), /Use --prompt/);
});
async function scenario(failure, args = []) {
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
      json: async () =>
        result
          ? { success: true, result }
          : { success: false, errors: [{ message: "Bad " + secret }] },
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
  const value = () => {
    if (failure === "empty") return "";
    if (failure === "retry" && calls.filter((c) => c === "read").length < 2)
      return "node C:\\repo\\login.mjs --live";
    return failure === "garbage" ? "not a token" : secret + "\r\n";
  };
  const read = async () => (calls.push("typed"), value());
  const clipboard = {
    read: () => (calls.push("read"), value()),
    clear: () => calls.push("clear"),
  };
  const id = failure === "invalid account" ? "../" : account;
  const status = await login(
    ["--live", "--account-id", id, ...args],
    (line) => output.push(line),
    {
      vault,
      read,
      clipboard,
      request,
      pause: async () => calls.push("enter"),
    },
  );
  assert.doesNotMatch(output.join(" "), /cfat_/);
  const failed = !!failure && failure !== "retry";
  assert.equal(status, failed ? 1 : 0, failure);
  assert.equal(output.at(-1), failed ? "FAILED" : "OK");
  return { calls, output: output.join(" ") };
}
test("a good token is probed, stored once and limits are stated", async () => {
  const { calls, output } = await scenario();
  assert.deepEqual(calls, [
    "check",
    "enter",
    "read",
    "/tokens/verify",
    "/d1/database/" + staging.uuid,
    "check",
    "write",
    "read",
    "clear",
  ]);
  assert.match(output, /a token of 45 characters ending in \u2026ssss/);
  assert.match(output, /Confirm/);
});
test("failed checks never write the vault item", async () => {
  for (const [failure, message] of [
    ["existing item", /Enrollment incomplete/],
    ["empty", /got 0 characters.*No usable token/],
    ["garbage", /got 11 characters including space/],
    ["wrong account", /did not accept.*HTTP 403: Bad \[token\]/],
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
    assert.ok(!calls.includes("clear"), failure);
    assert.match(output, message);
    if (failure === "existing item") assert.ok(!calls.includes("read"));
  }
});
test("--prompt types the token and leaves the clipboard alone", async () => {
  const { calls } = await scenario(undefined, ["--prompt"]);
  assert.ok(calls.includes("typed"));
  assert.ok(!calls.includes("read") && !calls.includes("clear"));
});
test("the default account is used without --account-id", async () => {
  const urls = [];
  await login(["--live"], () => {}, {
    vault: async () => ({ absent() {} }),
    clipboard: { read: () => secret },
    pause: async () => {},
    request: async (url) => {
      urls.push(url);
      throw new Error("offline");
    },
  });
  assert.match(urls[0], /accounts\/56ef4f4b38de350ea7be124222d200cc\//);
});
test("a refused value is explained and can be copied again", async () => {
  const { calls, output } = await scenario("retry");
  assert.deepEqual(calls.slice(1, 5), ["enter", "read", "enter", "read"]);
  assert.match(output, /That is the command line/);
  assert.ok(calls.includes("write"));
});
test("refusals name what was seen without the value", () => {
  assert.equal(tokenProblem(secret), "");
  assert.equal(tokenProblem("cfut_" + "A1".repeat(24)), "");
  assert.match(tokenProblem("a".repeat(32)), /account ID/);
  const problem = tokenProblem('zq\\zq: zq."zq"!');
  assert.match(problem, /space, backslash, colon, dot, quote, other/);
  assert.doesNotMatch(problem, /zq/);
});
test("waiting for Enter needs a terminal", async () => {
  const input = new PassThrough();
  input.isTTY = true;
  const pending = waitForEnter("Copy", input, new PassThrough());
  input.write("\r");
  await pending;
  await assert.rejects(waitForEnter("Copy", new PassThrough()), /interactive/);
});
test("only an unconfirmed new item is removed", async () => {
  assert.ok(!(await scenario("write")).calls.includes("remove new"));
  assert.ok((await scenario("readback")).calls.includes("remove new"));
});
test("a clipboard value copied during verification survives", async () => {
  let held = secret,
    created = false;
  const output = [];
  const status = await login(["--live"], (line) => output.push(line), {
    vault: async () => ({
      absent() {},
      create: () => ((created = true), { id: "new", confirm: () => true }),
    }),
    clipboard: { read: () => held, clear: () => (held = "") },
    pause: async () => {},
    request: async (url) => {
      held = "something newer";
      const result = url.endsWith("/tokens/verify")
        ? { status: "active" }
        : { name: staging.name, uuid: staging.uuid };
      return { ok: true, json: async () => ({ success: true, result }) };
    },
  });
  assert.equal(status, 0, output.join(" "));
  assert.ok(created);
  assert.equal(held, "something newer");
});
for (const term of ["xterm", "dumb"])
  test("Backspace removes the mistyped character, TERM=" + term, async (t) => {
    const before = process.env.TERM;
    process.env.TERM = term;
    t.after(() => {
      if (before === undefined) delete process.env.TERM;
      else process.env.TERM = before;
    });
    const input = new PassThrough();
    input.isTTY = true;
    const pending = readHidden(input, new PassThrough());
    input.write(secret + "x\x7f\r");
    assert.equal(await pending, secret);
  });
