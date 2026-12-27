import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { devNull } from "node:os";
import { setTimeout as delay } from "node:timers/promises";
import {
  root,
  account,
  live,
  staging,
  settings,
  requireSafe,
  checkConfig,
} from "./targets.mjs";

export function childEnv(token) {
  const env = {
    CI: "true",
    WRANGLER_SEND_METRICS: "false",
    WRANGLER_WRITE_LOGS: "false",
    CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV: "false",
  };
  for (const key of [
    "SystemRoot",
    "TEMP",
    "TMP",
    "LOCALAPPDATA",
    "USERPROFILE",
    "HOME",
    "PATH",
  ])
    if (process.env[key]) env[key] = process.env[key];
  if (token)
    Object.assign(env, {
      CLOUDFLARE_ACCOUNT_ID: account,
      CLOUDFLARE_API_TOKEN: token,
    });
  return env;
}
export function wrangler({ dir, file }, args, token, spawn = spawnSync) {
  const result = spawn(
    process.execPath,
    [
      join(root, "node_modules/wrangler/bin/wrangler.js"),
      ...args,
      "--config=" + file,
      "--env-file=" + devNull,
    ],
    {
      cwd: dir,
      env: childEnv(token),
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
    },
  );
  requireSafe(result.status === 0, "Wrangler failed");
  return result.stdout;
}

const base = "32149376c384b2e6788732e8e6865f3430f1f0d7";
const record = (target) => join(root, ".tmp", target.name + "-old-version");
const scriptPath = (target) => "/workers/scripts/" + target.name;
async function serving(target, api) {
  const path = scriptPath(target);
  const { deployments } = await api(path + "/deployments");
  const current = deployments[0]?.versions;
  requireSafe(
    current?.length === 1 &&
      current[0].percentage === 100 &&
      typeof current[0].version_id === "string",
    "Expected one version at 100%",
  );
  // Read the served version: /settings describes the latest upload instead.
  const { resources } = await api(path + "/versions/" + current[0].version_id);
  const { bindings } = resources;
  const databases = bindings.filter((b) => b.type === "d1");
  requireSafe(
    databases.length === 1 &&
      databases[0].name === settings.binding &&
      databases[0].id === target.uuid,
    "Unexpected Worker database",
  );
  const value = (name) =>
    bindings.find((b) => b.type === "plain_text" && b.name === name)?.text;
  requireSafe(
    !bindings.some((b) => b.name === "TEST_ACCOUNTS"),
    "Unexpected test binding",
  );
  return {
    id: current[0].version_id,
    sharing: value("BOARD_SHARING"),
    world: value("WORLD"),
    deployments,
  };
}

export async function versions(target, api, file = record(target)) {
  const { id, sharing, world, deployments } = await serving(target, api);
  if (
    target === live &&
    sharing === "family" &&
    world === undefined &&
    !existsSync(file)
  )
    writeFileSync(file, id, { flag: "wx" });
  return [
    "D1=" +
      target.uuid +
      " BOARD_SHARING=" +
      (sharing ?? "unset") +
      " WORLD=" +
      (world ?? "unset"),
    ...deployments.map((d) =>
      [
        d.created_on,
        ...d.versions.map((v) => v.version_id + " " + v.percentage + "%"),
      ].join(" "),
    ),
  ].join("\n");
}
// The edge can serve the previous version for a while after activation.
async function probe(target, request, path, status) {
  for (let tries = 1; ; tries++) {
    const res = await request("https://" + target.host + path, {
      redirect: "error",
    });
    if (res.status === status) return;
    requireSafe(tries < 10, "Verification failed for " + path);
    await delay(2000);
  }
}
export async function rollback(
  target,
  version,
  api,
  request,
  file = record(target),
) {
  requireSafe(
    existsSync(file) && readFileSync(file, "utf8") === version,
    "Expected recorded baseline version",
  );
  await activate(target, version, api);
  const current = await serving(target, api);
  requireSafe(
    current.id === version &&
      current.sharing === (target === live ? "family" : "on"),
    "Rollback verification failed",
  );
  await probe(target, request, "/v2/scores", 401);
}
async function activate(target, version, api) {
  await api("/workers/scripts/" + target.name + "/deployments", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      strategy: "percentage",
      versions: [{ version_id: version, percentage: 100 }],
    }),
  });
}

// Answers everything with 503, so apps keep their uploads queued whatever D1
// holds. It keeps the D1 binding that deploy expects to find.
const maintenance = `export default {
  fetch: () => new Response(null, { status: 503 }),
  scheduled() {},
};
`;

function script(target, source, more) {
  const body = new FormData();
  body.set(
    "metadata",
    JSON.stringify({
      main_module: "index.js",
      compatibility_date: settings.compatibilityDate,
      ...more,
      bindings: [
        { name: settings.binding, type: "d1", id: target.uuid },
        ...(more?.bindings ?? []),
      ],
    }),
  );
  body.set(
    "index.js",
    new Blob([source], { type: "application/javascript+module" }),
    "index.js",
  );
  return body;
}

async function upload(target, api, body) {
  const { id } = await api(scriptPath(target) + "/versions", {
    method: "POST",
    body,
  });
  requireSafe(typeof id === "string" && !!id, "Missing upload version");
  await activate(target, id, api);
  const current = await serving(target, api);
  requireSafe(current.id === id, "Uploaded version is not serving");
  return current;
}
export async function maintain(target, api, request) {
  await serving(target, api);
  await upload(target, api, script(target, maintenance));
  await probe(target, request, "/v2/scores", 503);
}

export async function deploy(
  { target, sharing },
  work,
  bundle,
  api,
  request,
  file = record(target),
) {
  const path = scriptPath(target);
  const previous = await serving(target, api);
  if (target === live)
    requireSafe(
      existsSync(file) &&
        previous.id === readFileSync(file, "utf8") &&
        previous.sharing === "family",
      "Expected recorded Family baseline",
    );
  const out = join(work.dir, "bundle");
  bundle(["deploy", "--dry-run", "--outdir=" + out]);
  const body = script(target, readFileSync(join(out, "index.js")), {
    bindings: [
      { name: "BOARD_SHARING", type: "plain_text", text: sharing },
      { name: "WORLD", type: "plain_text", text: "off" },
    ],
  });
  const current = await upload(target, api, body);
  requireSafe(
    current.world === "off" && current.sharing === sharing,
    "Worker settings verification failed",
  );
  const subdomain = await api(path + "/subdomain");
  requireSafe(
    subdomain.enabled === settings.workersDev(target) &&
      !subdomain.previews_enabled,
    "Unexpected workers.dev setting",
  );
  const { schedules } = await api(path + "/schedules");
  requireSafe(
    schedules.length === 1 && schedules[0].cron === settings.cron,
    "Unexpected cron",
  );
  await probe(target, request, "/v2/scores", 401);
  for (const route of ["/v3/eligibility", "/delete-account", "/recovery-help"])
    await probe(target, request, route, 404);
  if (target === staging && work.sha === base && sharing === "on")
    writeFileSync(file, current.id);
}

if (import.meta.main) {
  if (process.argv.length !== 2) {
    console.error("Offline only. Use run.mjs for guarded operations.");
    process.exitCode = 1;
  } else {
    checkConfig();
    wrangler({ dir: root, file: join(root, "wrangler.toml") }, [
      "deploy",
      "--dry-run",
    ]);
    console.log("Dry run only. Worker bundle OK.");
  }
}
