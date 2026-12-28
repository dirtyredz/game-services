import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
  rmSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";

export const root = resolve(import.meta.dirname, "../../..");
export const account = "56ef4f4b38de350ea7be124222d200cc";
export const live = Object.freeze({
  name: "star-sling",
  uuid: "042df20f-2b0c-4933-87b4-bfa70fa54495",
  host: "starsling.dirtyredz.com",
});
const local = Object.freeze({
  name: "game-services-local",
  uuid: "00000000-0000-0000-0000-000000000000",
  host: "local.invalid",
});
export const staging = Object.freeze({
  name: "game-services-staging",
  uuid: "bb9717e2-ac5e-4953-ba15-1fa996a92941",
  host: "game-services-staging.dirtyredz60.workers.dev",
});
// Worker settings shared by the generated config, the upload and its checks.
export const settings = Object.freeze({
  compatibilityDate: "2026-06-01",
  binding: "DB",
  cron: "*/5 * * * *",
  workersDev: (target) => target === staging,
});
export class Refusal extends Error {}
export function requireSafe(ok, message) {
  if (!ok) throw new Refusal(message);
}

export function database(target, rows) {
  const matches = rows.filter(
    (r) => r.name === target.name || r.uuid === target.uuid,
  );
  requireSafe(
    [live, staging].includes(target) &&
      matches.length === 1 &&
      matches[0].name === target.name &&
      matches[0].uuid === target.uuid,
    "Missing, duplicate or mismatched D1. Cannot recreate a pinned UUID.",
  );
}

export function serviceVars(
  target,
  sharing,
  { accounts = "off", world = "off" } = {},
) {
  requireSafe(
    ["off", "family", "on"].includes(sharing),
    "Expected --sharing off|family|on",
  );
  requireSafe(
    ["off", "star-sling"].includes(accounts),
    "Unexpected accounts game",
  );
  requireSafe(["off", "on"].includes(world), "Invalid World switch");
  const vars = { BOARD_SHARING: sharing, ACCOUNTS: accounts, WORLD: world };
  if (accounts === "off") {
    requireSafe(world === "off", "World requires accounts");
    return vars;
  }
  requireSafe(sharing === "family", "Accounts require family sharing");
  const {
    STAGING_GOOGLE_STAR_SLING: stage,
    PRODUCTION_GOOGLE_STAR_SLING: production,
  } = process.env;
  const audience = target === staging ? stage : production;
  requireSafe(
    audience &&
      stage !== production &&
      /^\d+-[a-z0-9]+\.apps\.googleusercontent\.com$/.test(audience),
    "Missing, invalid or reused Google audience for " + target.name,
  );
  return { ...vars, GOOGLE_STAR_SLING: audience };
}

export function config(target, sharing, mode) {
  requireSafe([live, staging].includes(target), "Unknown Worker or D1");
  return render(
    target,
    sharing === undefined ? undefined : serviceVars(target, sharing, mode),
  );
}
function render(target, vars) {
  return `name = "${target.name}"
main = "src/worker/index.ts"
compatibility_date = "${settings.compatibilityDate}"
workers_dev = ${settings.workersDev(target)}
preview_urls = false

[[d1_databases]]
binding = "${settings.binding}"
database_name = "${target.name}"
database_id = "${target.uuid}"
migrations_dir = "db/migrations"

[triggers]
crons = ["${settings.cron}"]
${
  vars
    ? "\n[vars]\n" +
      Object.entries(vars)
        .map(([key, value]) => key + " = " + JSON.stringify(value) + "\n")
        .join("")
    : ""
}`;
}
// The committed `--env staging` block, for plain Wrangler deploys to workers.dev.
function stagingEnvironment() {
  return `
[env.staging]
name = "${staging.name}"
workers_dev = ${settings.workersDev(staging)}

[[env.staging.d1_databases]]
binding = "${settings.binding}"
database_name = "${staging.name}"
database_id = "${staging.uuid}"
migrations_dir = "db/migrations"

[env.staging.vars]
BOARD_SHARING = "off"
ACCOUNTS = "off"
WORLD = "off"
`;
}
export function checkConfig(
  value = readFileSync(join(root, "wrangler.toml"), "utf8"),
) {
  requireSafe(
    value.replaceAll("\r\n", "\n") ===
      render(local, serviceVars(local, "off")) + stagingEnvironment(),
    "Unexpected wrangler.toml",
  );
}
function git(...args) {
  return gitOutput(args).toString("utf8");
}
function gitOutput(args, input) {
  return execFileSync("git", args, {
    cwd: root,
    input,
    stdio: ["pipe", "pipe", "pipe"],
    env: {
      SystemRoot: process.env.SystemRoot,
      PATH: process.env.PATH,
      GIT_NO_REPLACE_OBJECTS: "1",
    },
  });
}
export function checkTree(read = git) {
  requireSafe(
    !read("status", "--porcelain", "--untracked-files=all") &&
      read("rev-parse", "HEAD") ===
        read("rev-parse", "refs/remotes/origin/main"),
    "Live operations require clean HEAD at origin/main",
  );
}
export function commit(ref) {
  if (ref !== undefined)
    requireSafe(/^[a-f0-9]{7,40}$/i.test(ref), "Invalid commit");
  const sha = git(
    "rev-parse",
    "--verify",
    (ref ?? "HEAD") + "^{commit}",
  ).trim();
  requireSafe(
    /^[a-f0-9]{40}$/.test(sha) && sha.startsWith(ref?.toLowerCase() ?? ""),
    "Invalid commit",
  );
  return sha;
}

export async function workspace(plan, fn) {
  checkConfig();
  if (plan.execute && plan.target === live) checkTree();
  const sha = commit(plan.ref);
  const parent = join(root, ".tmp");
  mkdirSync(parent, { recursive: true });
  const dir = mkdtempSync(join(parent, "cloudflare-"));
  try {
    const file = join(dir, "wrangler.toml");
    writeFileSync(file, config(plan.target, plan.sharing, plan));
    if (["deploy", "migrate"].includes(plan.verb)) {
      const entries = git(
        "ls-tree",
        "-r",
        "-z",
        sha,
        "--",
        "src/worker",
        "db/migrations",
      );
      const sources = entries
        .split("\0")
        .filter(Boolean)
        .map((entry) => {
          const match =
            /^100644 blob ([a-f0-9]{40})\t(src\/worker\/(?:[\w-]+\/)*[\w-]+\.ts|db\/migrations\/\d{4}_[\w-]+\.sql)$/.exec(
              entry,
            );
          requireSafe(match, "Unexpected source file");
          return { id: match[1], name: match[2] };
        });
      let batch = gitOutput(
        ["cat-file", "--batch"],
        sources.map((s) => s.id + "\n").join(""),
      );
      for (const { name, id } of sources) {
        const end = batch.indexOf(10);
        const [hash, type, size] = batch.subarray(0, end).toString().split(" ");
        requireSafe(
          hash === id && type === "blob" && end >= 0,
          "Missing git blob",
        );
        const path = join(dir, name);
        mkdirSync(dirname(path), { recursive: true });
        writeFileSync(path, batch.subarray(end + 1, end + 1 + Number(size)), {
          flag: "wx",
        });
        batch = batch.subarray(end + 2 + Number(size));
      }
    }
    return await fn({ dir, file, sha });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
