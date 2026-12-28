import { staging, database, requireSafe } from "./deployment/targets.mjs";

const permissions = [
  { key: "d1", type: "edit" },
  { key: "workers_scripts", type: "edit" },
];
export const templateUrl =
  "https://dash.cloudflare.com/?to=/:account/api-tokens&permissionGroupKeys=" +
  encodeURIComponent(JSON.stringify(permissions)) +
  "&name=Game%20Services%20Cloudflare";

// Read-only checks made with the pasted token itself.
export async function probe(account, token, log, request = fetch) {
  const get = (path) =>
    request("https://api.cloudflare.com/client/v4/accounts/" + account + path, {
      redirect: "error",
      headers: { Authorization: "Bearer " + token },
    });
  const read = async (path, message) => {
    const response = await get(path);
    const body = await response.json().catch(() => undefined);
    const reasons = (body?.errors ?? []).map((error) => error.message);
    const detail = [response.status, ...reasons].join(": ");
    requireSafe(
      response.ok && body?.success === true,
      (message + " (Cloudflare HTTP " + detail + ")").replaceAll(
        token,
        "[token]",
      ),
    );
    return body.result;
  };
  log("Check the token and account");
  const verified = await read(
    "/tokens/verify",
    "Cloudflare did not accept this as an account API token of the Game Services account",
  );
  requireSafe(verified.status === "active", "Token is not active");
  requireSafe(
    !verified.expires_on,
    "Token expires. Create one with No expiration.",
  );
  log("Check D1 " + staging.name);
  const found = await read(
    "/d1/database/" + staging.uuid,
    "Cannot read the D1 database " + staging.name + ". Check D1 Edit.",
  );
  database(staging, [found]);
  log(
    "Confirm edit rights and scope in the dashboard. Enrollment checks neither writes nor Worker access.",
  );
}
