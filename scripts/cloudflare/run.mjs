import {
  account,
  live,
  staging,
  config,
  workspace,
  database,
  requireSafe,
  Refusal,
} from "./deployment/targets.mjs";
import { moderate, runModeration } from "./moderate.mjs";
import { worldBatch, runWorld } from "./world.mjs";
import {
  backup,
  bookmark,
  exportPath,
  inventory,
  migrate,
  requireProgress,
  tableNames,
} from "./deployment/data.mjs";
import { deploy, rollback, versions, maintain } from "./deploy.mjs";
import { wrangler } from "./deployment/wrangler.mjs";

export function parse(argv) {
  const args = [...argv];
  const execute = args.at(-1) === "--live";
  if (execute) args.pop();
  const target = args[0] === "staging" ? (args.shift(), staging) : live;
  const verb = args.shift();
  const plan = { target, execute, verb };
  if (verb === "world") {
    plan.batch = worldBatch(args);
    plan.args = args;
    return plan;
  }
  if (verb === "moderate") {
    moderate(args, "preview");
    plan.args = args;
    return plan;
  }
  if (verb === "export" && args.length === 2 && args[0] === "--output") {
    plan.output = exportPath(args[1]);
    return plan;
  }
  if (verb === "rollback" && args.length === 1) {
    requireSafe(
      /^[a-f\d]{8}(-[a-f\d]{4}){3}-[a-f\d]{12}$/.test(args[0]),
      "Invalid version",
    );
    plan.version = args[0];
    return plan;
  }
  if (verb === "deploy" || verb === "migrate") {
    while (args.length >= 2) {
      const [key, value] = args.splice(0, 2);
      if (
        key === "--ref" &&
        target === staging &&
        !plan.ref &&
        /^[a-f\d]{7,40}$/i.test(value)
      )
        plan.ref = value;
      else if (
        ["--sharing", "--accounts", "--world"].includes(key) &&
        verb === "deploy" &&
        !Object.hasOwn(plan, key.slice(2)) &&
        value
      ) {
        plan[key.slice(2)] = value;
      } else throw new Refusal("Invalid or duplicate option");
    }
    requireSafe(
      verb !== "deploy" || plan.sharing,
      "Deploy requires --sharing off|family|on",
    );
    if (verb === "deploy") {
      plan.accounts ??= "off";
      plan.world ??= "off";
      config(target, plan.sharing, plan);
    }
  } else
    requireSafe(
      ["inventory", "bookmark", "versions", "maintenance"].includes(verb) ||
        (verb === "create" && target === staging),
      "Unknown operation",
    );
  requireSafe(!args.length, "Unexpected arguments");
  return plan;
}

export async function run(
  argv,
  { env = process.env, request = fetch, launch = wrangler } = {},
) {
  const plan = parse(argv);
  const { target, verb, sharing, execute } = plan;
  const key = "GAME_SERVICES_CF_TOKEN";
  return workspace(plan, async (work) => {
    const label = [
      target.name,
      verb,
      verb === "world" ? plan.args.join(" ") : plan.args?.[0],
      plan.version,
      sharing,
      plan.accounts && "ACCOUNTS=" + plan.accounts,
      plan.world && "WORLD=" + plan.world,
      work.sha,
    ]
      .filter(Boolean)
      .join(" ");
    if (!execute) return "Dry run: " + label;
    const token = env[key];
    requireSafe(typeof token === "string" && !!token.trim(), "Missing " + key);
    const api = async (path, options) => {
      const res = await request(
        "https://api.cloudflare.com/client/v4/accounts/" + account + path,
        {
          ...options,
          redirect: "error",
          headers: { ...options?.headers, Authorization: "Bearer " + token },
        },
      );
      requireSafe(res.ok, "Cloudflare request failed");
      const json = await res.json();
      requireSafe(json.success === true, "Cloudflare operation failed");
      return json.result;
    };
    const remote = (args) => launch(work, args, token);
    const json = (args) => JSON.parse(remote(["d1", ...args, "--json"]));
    const rows = (sql) => {
      const results = json([
        "execute",
        target.name,
        "--remote",
        "--command",
        sql,
      ]);
      requireSafe(
        Array.isArray(results) &&
          results.length &&
          results.every((r) => r.success === true && Array.isArray(r.results)),
        "Invalid D1 response",
      );
      return results.at(-1).results;
    };
    database(target, json(["list"]));
    if (verb === "world") return runWorld(plan, api);
    if (verb === "create")
      return "Verified existing " + target.name + " " + target.uuid;
    if (verb === "bookmark")
      return bookmark(json(["time-travel", "info", target.name]));
    if (verb === "export")
      backup(plan.output, (file) =>
        remote(["d1", "export", target.name, "--remote", "--output=" + file]),
      );
    if (verb === "deploy") {
      if (plan.accounts === "star-sling") requireProgress(rows, plan.world);
      await deploy(plan, work, (args) => launch(work, args), api, request);
    }
    if (verb === "moderate") return runModeration(plan.args, rows);
    if (verb === "inventory") return inventory(tableNames(rows), rows);
    if (verb === "maintenance") await maintain(target, api, request);
    if (verb === "versions") return versions(target, api);
    if (verb === "rollback") await rollback(target, plan.version, api, request);
    if (verb === "migrate")
      migrate(work.dir, target === staging, rows, () =>
        remote(["d1", "migrations", "apply", target.name, "--remote"]),
      );
    return label + " OK";
  });
}
if (import.meta.main) {
  try {
    console.log(await run(process.argv.slice(2)));
  } catch (e) {
    console.error(
      e instanceof Refusal
        ? e.message
        : "Operation failed. Check remote state before retrying.",
    );
    process.exitCode = 1;
  }
}
