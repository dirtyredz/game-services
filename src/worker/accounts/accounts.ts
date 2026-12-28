import { world } from "../world/enrollment.ts";
import { access } from "../access.ts";
import { authenticate, challenge, rotate } from "./credentials.ts";
import { consent, eligibility, type Game } from "./eligibility.ts";
import { erase } from "./erasure.ts";
import { audience, type GoogleConfig } from "./google.ts";
import { jsonBody } from "../requestBody.ts";
import { publishEntry, restore, save } from "./saves.ts";
import { devices, refresh, revoke, session, signOut } from "./sessions.ts";

export async function expireAccounts(db: D1Database) {
  if (!(await db.prepare("SELECT 1 FROM sqlite_master WHERE name=?").bind("installations").first()))
    return;
  const now = Math.floor(Date.now() / 1000);
  await db.batch([
    // Attach receipts (revision 1) stay, one per profile, so a late retry cannot
    // duplicate a player. A purged save retry fails its revision check instead.
    db.prepare("DELETE FROM acknowledgements WHERE revision>1 AND saved<=?").bind(now - 30 * 86400),
    db.prepare("DELETE FROM world_attempts WHERE expires<=?").bind(now),
    db.prepare("DELETE FROM challenges WHERE expires<=?").bind(now),
    db.prepare("DELETE FROM support_requests WHERE created<=?").bind(now - 30 * 86400),
    db
      .prepare(
        "UPDATE sessions SET access=NULL,refresh=NULL WHERE refresh IS NOT NULL AND refresh_until<=?",
      )
      .bind(now),
    db.prepare("DELETE FROM sessions WHERE device NOT IN (SELECT id FROM devices)"),
    db.prepare("DELETE FROM installations WHERE device NOT IN (SELECT id FROM devices)"),
  ]);
}

export async function accounts(
  request: Request,
  env: GoogleConfig & { DB: D1Database; WORLD?: string },
  path: string,
  game: Game,
) {
  const db = env.DB;
  const result = await access(db, request, false, game);
  if (typeof result === "number") return result;
  if ("token" in result) return 401;
  const read = path === "/v3/accounts/devices" || path === "/v3/profiles";
  if (request.method !== (read ? "GET" : "POST")) return 405;
  const body = read ? {} : await jsonBody(request, 8192);
  if (typeof body === "number") return body;
  const installation = {
    db,
    game,
    device: result.id,
    now: Math.floor(Date.now() / 1000),
  };
  if (path === "/v3/eligibility") return consent(installation, body);
  const ctx = await eligibility(installation);
  if (!ctx) return 403;
  const aud = audience(env, game);
  switch (path) {
    case "/v3/auth/nonce":
      return aud ? challenge(ctx, "google") : 503;
    case "/v3/auth/key":
      return challenge(ctx, "register");
    case "/v3/auth/register":
      return authenticate(ctx, "register", body, aud);
    case "/v3/auth/recover":
      return authenticate(ctx, "recover", body, aud);
    case "/v3/accounts/enroll":
      return authenticate(ctx, "enroll", body, aud);
    case "/v3/auth/refresh":
      return refresh(ctx, body.refresh);
  }
  const current = await session(ctx, request);
  if (!current) return 401;
  const worldDenied =
    env.WORLD !== "on" ? 503 : !current.world || game !== "star-sling" ? 403 : null;
  if (path.startsWith("/v3/world/")) return worldDenied ?? world(current, path, body);
  switch (path) {
    case "/v3/accounts/devices":
      return devices(current);
    case "/v3/auth/sign-out":
      return signOut(current, false);
    case "/v3/profiles":
      return restore(current);
    case "/v3/profiles/attach":
      return save(current, body, "attach");
    case "/v3/profiles/preview":
      return save(current, body, "preview");
    case "/v3/profiles/publish":
      return publishEntry(current, body.profile, result.board);
    case "/v3/saves":
      return save(current, body, "save", worldDenied === null);
  }
  if (ctx.now - current.authenticated >= 300) return 401;
  switch (path) {
    case "/v3/accounts/revoke":
      return revoke(current, body.id);
    case "/v3/accounts/sign-out-everywhere":
      return signOut(current, true);
    case "/v3/accounts/key":
      return challenge(current, "rotate:" + current.id);
    case "/v3/accounts/rotate":
      return rotate(current, body);
    case "/v3/profiles/delete":
      return erase(current, "profile", body);
    case "/v3/accounts/remove-game":
      return erase(current, "game", body);
    case "/v3/accounts/delete":
      return erase(current, "account", body);
    default:
      return 404;
  }
}
