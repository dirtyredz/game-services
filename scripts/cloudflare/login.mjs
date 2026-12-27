import { createRequire } from "node:module";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { requireSafe, Refusal } from "./targets.mjs";
import { probe, templateUrl } from "./token.mjs";
import { ensureDependencies } from "./dependencies.mjs";
import {
  readHidden,
  tokenProblem,
  waitForEnter,
  windowsClipboard,
} from "./token-input.mjs";

const title = "Game Services Cloudflare";
// Not secret. Override with --account-id.
const defaultAccount = "56ef4f4b38de350ea7be124222d200cc";
const usage = "Expected login.mjs [--live [--account-id <id>] [--prompt]]";
const dependencies = join(import.meta.dirname, "enrollment");

export async function vaultStore(sdk) {
  const client = await sdk.createClient({
    auth: new sdk.DesktopAuth("ETCB7LGCDNEP7PUD3FDNS5JXBU"),
    integrationName: "Game Services enrollment",
    integrationVersion: "1.0.0",
  });
  const matches = (await client.vaults.list()).filter(
    (v) => v.title === "Agents",
  );
  requireSafe(matches.length === 1, "Missing or ambiguous Agents vault");
  const vaultId = matches[0].id;
  const items = async () =>
    (
      await client.items.list(vaultId, {
        type: "ByState",
        content: { active: true, archived: true },
      })
    ).filter((i) => i.title === title);
  const unique = async (id) => {
    const all = await items();
    return all.length === 1 && all[0].id === id;
  };
  return {
    async absent() {
      requireSafe(
        !(await items()).length,
        "Existing Agents item. Never overwrite.",
      );
    },
    // Returns the new item's id and a check that the vault holds it, once.
    async create(value) {
      const item = await client.items.create({
        vaultId,
        title,
        category: sdk.ItemCategory.ApiCredentials,
        fields: [
          {
            id: "credential",
            title: "credential",
            fieldType: sdk.ItemFieldType.Concealed,
            value,
          },
        ],
      });
      const confirm = async () =>
        !!item.fields?.some(
          (field) => field.id === "credential" && field.value === value,
        ) && (await unique(item.id));
      return { id: item?.id, confirm };
    },
    remove: (id) => client.items.delete(vaultId, id),
  };
}

async function openVault(log) {
  ensureDependencies(dependencies, log);
  const sdkModule = await import(
    pathToFileURL(
      createRequire(join(dependencies, "package.json")).resolve(
        "@1password/sdk",
      ),
    ).href
  );
  return vaultStore(sdkModule.default ?? sdkModule);
}

function options(args) {
  const [first, ...rest] = args;
  requireSafe(!args.length || first === "--live", usage);
  const parsed = { live: !!args.length, prompt: false, account: undefined };
  while (rest.length) {
    const flag = rest.shift();
    if (flag === "--prompt" && !parsed.prompt) parsed.prompt = true;
    else {
      requireSafe(flag === "--account-id" && !parsed.account, usage);
      parsed.account = rest.shift() ?? "";
    }
  }
  parsed.account ??= defaultAccount;
  return parsed;
}

// The clipboard is read only after Enter, so copying can follow the command.
async function takeToken(prompt, { read, clipboard, pause }, log) {
  const tries = prompt ? 1 : 3;
  for (let attempt = 1; attempt <= tries; attempt++) {
    if (!prompt) await pause("Copy the token now, then press Enter");
    const token = (prompt ? await read() : clipboard.read()).trim();
    const problem = tokenProblem(token);
    if (!problem) {
      log(
        "Got a token of " +
          token.length +
          " characters ending in \u2026" +
          token.slice(-4) +
          " \u2014 verifying",
      );
      return token;
    }
    log(problem);
  }
  throw new Refusal("No usable token.");
}

async function enroll({ account, prompt }, deps, log) {
  const { vault, clipboard, request } = deps;
  requireSafe(/^[a-f0-9]{32}$/.test(account), "Invalid account ID");
  log("Check Agents for an existing item");
  const store = await vault(log);
  await store.absent();
  const token = await takeToken(prompt, deps, log);
  await probe(account, token, log, request);
  log("Create concealed Agents credential");
  await store.absent();
  const { id, confirm } = await store.create(token);
  try {
    requireSafe(id && (await confirm()), "Could not confirm unique vault item");
  } catch (error) {
    if (id) {
      try {
        await store.remove(id);
        log("Removed new vault item");
      } catch {
        log("Vault cleanup unconfirmed. Inspect Agents.");
      }
    }
    throw error;
  }
  if (!prompt) {
    try {
      // Anything copied since the token was read is the owner's to keep.
      if (clipboard.read().trim() === token) {
        clipboard.clear();
        log("Cleared the clipboard");
      } else log("The clipboard changed, so it was left alone.");
    } catch {
      log("Stored, but could not clear the clipboard. Copy something else.");
    }
  }
}

export async function login(
  args,
  log = console.log,
  {
    vault = openVault,
    read = readHidden,
    clipboard = windowsClipboard(),
    request = fetch,
    pause = waitForEnter,
  } = {},
) {
  try {
    const parsed = options(args);
    if (!parsed.live) {
      log(
        "Preview only. Create Game Services Cloudflare in the dashboard first (see README.md).",
      );
      log("Account-wide D1 Edit and Workers Scripts Edit only. No expiration.");
      log(templateUrl);
      log(
        "Run with --live: refuse an existing Agents item, ask you to copy the token and press Enter, read it from the clipboard, verify it and staging D1, store the concealed credential in Agents and clear the clipboard. --prompt types it instead.",
      );
    } else
      await enroll(parsed, { vault, read, clipboard, request, pause }, log);
    log("OK");
    return 0;
  } catch (e) {
    log(
      e instanceof Refusal
        ? e.message
        : "Enrollment incomplete. Check the last step and inspect Agents before retrying.",
    );
    log("FAILED");
    return 1;
  }
}
if (import.meta.main) process.exitCode = await login(process.argv.slice(2));
