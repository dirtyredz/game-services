import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { devNull } from "node:os";
import { root, account, requireSafe } from "./targets.mjs";

function childEnv(token) {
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
