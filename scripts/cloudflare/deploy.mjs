import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import {
  root,
  live,
  staging,
  settings,
  serviceVars,
  requireSafe,
  checkConfig,
} from "./deployment/targets.mjs";
import { wrangler } from "./deployment/wrangler.mjs";

const base = "32149376c384b2e6788732e8e6865f3430f1f0d7";
const record = (target) => join(root, ".tmp", target.name + "-old-version");
// The version this runner last activated on production; anything else is drift.
const latest = (file) => file + ".latest";
function remember(target, file, id) {
  if (target === live) writeFileSync(latest(file), id);
}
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
  const vars = {};
  for (const binding of bindings) {
    if (binding.type === "d1") continue;
    const { name, type, text } = binding;
    requireSafe(
      ["BOARD_SHARING", "ACCOUNTS", "WORLD", "GOOGLE_STAR_SLING"].includes(
        name,
      ) &&
        type === "plain_text" &&
        typeof text === "string" &&
        !Object.hasOwn(vars, name),
      "Unexpected Worker binding",
    );
    vars[name] = text;
  }
  const { BOARD_SHARING: sharing, ACCOUNTS: accounts, WORLD: world } = vars;
  if (accounts === undefined) {
    // Maintenance, the Family rollback baseline and S1 predate ACCOUNTS.
    requireSafe(
      Object.keys(vars).length === 0 ||
        (["family", "on", "off"].includes(sharing) &&
          [undefined, "off"].includes(world) &&
          vars.GOOGLE_STAR_SLING === undefined),
      "Unexpected legacy Worker settings",
    );
  } else {
    const expected = serviceVars(target, sharing, { accounts, world });
    requireSafe(
      world !== undefined &&
        vars.GOOGLE_STAR_SLING === expected.GOOGLE_STAR_SLING,
      "Unexpected Worker settings or Google audience",
    );
  }
  return {
    id: current[0].version_id,
    sharing,
    accounts,
    world,
    deployments,
  };
}

export async function versions(target, api, file = record(target)) {
  const { id, sharing, accounts, world, deployments } = await serving(
    target,
    api,
  );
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
      " ACCOUNTS=" +
      (accounts ?? "unset") +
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
async function probe(target, request, path, status, game) {
  for (let tries = 1; ; tries++) {
    const res = await request("https://" + target.host + path, {
      redirect: "error",
      ...(game && { headers: { "X-Game-Id": game } }),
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
  remember(target, file, version);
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

async function upload(target, api, body, file) {
  const { id } = await api(scriptPath(target) + "/versions", {
    method: "POST",
    body,
  });
  requireSafe(typeof id === "string" && !!id, "Missing upload version");
  await activate(target, id, api);
  const current = await serving(target, api);
  requireSafe(current.id === id, "Uploaded version is not serving");
  remember(target, file, id);
  return current;
}
export async function maintain(target, api, request, file = record(target)) {
  await serving(target, api);
  await upload(target, api, script(target, maintenance), file);
  await probe(target, request, "/v2/scores", 503);
}

export async function deploy(
  plan,
  work,
  bundle,
  api,
  request,
  file = record(plan.target),
) {
  const { target, sharing } = plan;
  const vars = serviceVars(target, sharing, plan);
  const path = scriptPath(target);
  const previous = await serving(target, api);
  if (target === live) {
    requireSafe(existsSync(file), "Expected recorded Family baseline");
    // The first cutover replaces the pinned Family version; later releases
    // replace whatever this runner last activated.
    if (existsSync(latest(file)))
      requireSafe(
        previous.id === readFileSync(latest(file), "utf8"),
        "Expected the last activated version",
      );
    else
      requireSafe(
        previous.id === readFileSync(file, "utf8") &&
          previous.sharing === "family",
        "Expected recorded Family baseline",
      );
  }
  const out = join(work.dir, "bundle");
  bundle(["deploy", "--dry-run", "--outdir=" + out]);
  const body = script(target, readFileSync(join(out, "index.js")), {
    bindings: Object.entries(vars).map(([name, text]) => ({
      name,
      type: "plain_text",
      text,
    })),
  });
  const current = await upload(target, api, body, file);
  requireSafe(
    current.world === vars.WORLD &&
      current.accounts === vars.ACCOUNTS &&
      current.sharing === sharing,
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
  const enabled = current.accounts === "star-sling";
  for (const route of ["/delete-account", "/recovery-help"])
    await probe(target, request, route, enabled ? 200 : 404);
  for (const route of ["/v3/eligibility", "/v3/world/standings"])
    await probe(target, request, route, enabled ? 401 : 404, "star-sling");
  await probe(target, request, "/v3/eligibility", 404, "math-hyperdrive");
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
