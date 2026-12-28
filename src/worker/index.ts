import { boardRequest, expireInvitations, termsVersion } from "./boards.ts";
import { addName } from "./roster.ts";
import { moderate } from "./moderation.ts";
import { access, expire } from "./access.ts";
import { expireLimits } from "./rateLimits.ts";
import { putPicture } from "./pictures.ts";
import { shots, submission, submit } from "./scores.ts";
import { standings } from "./standings.ts";
import { putProgress } from "./familyProgress.ts";

import { accounts, expireAccounts } from "./accounts/accounts.ts";
import { gameId, type Game } from "./accounts/eligibility.ts";
import type { GoogleConfig } from "./accounts/google.ts";
import { support } from "./accounts/support.ts";

type Env = GoogleConfig & {
  DB: D1Database;
  BOARD_SHARING?: string;
  WORLD?: string;
  ACCOUNTS?: string;
};
const boardPaths = [
  "/v2/board",
  "/v2/board/join",
  "/v2/board/check",
  "/v2/board/invite",
  "/v2/terms",
];
function respond(value: unknown) {
  return typeof value === "number" ? reply(value) : reply(200, value);
}

function reply(status: number, data: unknown = { error: status }) {
  return Response.json(data, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

const accountsEnabled = (env: Env) =>
  env.ACCOUNTS === "star-sling" && (env.WORLD === "off" || env.WORLD === "on");

export default createWorker(["star-sling"]);

export function createWorker(games: readonly Game[]) {
  return {
    scheduled,
    fetch: (request: Request, env: Env) => handle(request, env, games),
  };
}

async function scheduled(_event: ScheduledController, env: Env) {
  await expireInvitations(env.DB);
  await expireLimits(env.DB);
  await expire(env.DB);
  if (accountsEnabled(env)) await expireAccounts(env.DB);
}

async function handle(
  request: Request,
  env: Env,
  games: readonly Game[],
): Promise<Response> {
  try {
    const url = new URL(request.url);
    const path = url.pathname;
    const help = path === "/delete-account" || path === "/recovery-help";
    const v3 = path.startsWith("/v3/");
    const register = path === "/v1/devices";
    const header = request.headers.get("X-Game-Id");
    const game = gameId(header ?? "star-sling");
    if (help || v3 || (register && game !== "star-sling")) {
      if (!accountsEnabled(env) || !game || !games.includes(game))
        return reply(404);
    }
    if (help) return await support(request, env.DB, url);
    if (v3 && game) {
      if (!header) return reply(400);
      const data = await accounts(request, env, path, game);
      if (typeof data === "object" && "error" in data)
        return reply(data.error === "switch_credential" ? 401 : 409, data);
      return respond(data);
    }
    const totals = url.searchParams.get("totals") === "1";
    const setup = path === "/v2/board/name";
    const moderation =
      path === "/v2/board/report" || path === "/v2/board/remove";
    const progress = path === "/v2/progress";
    const picture = path === "/v2/picture";
    if (
      !boardPaths.includes(path) &&
      !moderation &&
      !setup &&
      !register &&
      !picture &&
      !progress &&
      path !== shots.path
    )
      return reply(404);
    if (!env.DB) return reply(503);
    if (register && request.method !== "POST") return reply(405);
    if (
      path !== "/v2/board/join" &&
      path !== "/v2/board/check" &&
      Number(request.headers.get("Content-Length")) > 1024
    )
      return reply(413);
    if (register && request.body) {
      const reader = request.body.getReader();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value.length) {
          await reader.cancel();
          return reply(400);
        }
      }
    }
    if (!game || (!register && game !== "star-sling")) return reply(403);
    const result = await access(env.DB, request, register, game);
    if (typeof result === "number") return reply(result);
    if ("token" in result) return reply(201, result);
    if (url.searchParams.has("board")) return reply(403);
    if (boardPaths.includes(path))
      return respond(
        await boardRequest(env.DB, result, request, path, env.BOARD_SHARING),
      );
    if (
      result.board === null ||
      ((result.board !== 0 || moderation || setup || progress) &&
        result.terms !== termsVersion)
    )
      return reply(403);
    const member = { id: result.id, board: result.board };
    if (progress) return respond(await putProgress(env.DB, member, request));
    if (setup) return respond(await addName(env.DB, member, request));
    if (moderation)
      return respond(
        await moderate(env.DB, member, request, path, result.minute),
      );
    if (picture) {
      if (request.method !== "PUT") return reply(405);
      const saved = await putPicture(env.DB, member, request);
      return respond(saved);
    }
    if (request.method === "GET")
      return reply(
        200,
        await standings(
          env.DB,
          member,
          totals,
          totals && url.searchParams.get("roster") === "1",
          result.terms === termsVersion,
        ),
      );
    if (request.method !== "POST") return reply(405);
    const input = await submission(request);
    if (typeof input === "number") return reply(input);
    return respond(await submit(env.DB, member, input, totals));
  } catch (error) {
    if (
      new URL(request.url).pathname.startsWith("/v3/") &&
      error instanceof Error &&
      /account_precondition|UNIQUE constraint failed/.test(error.message)
    )
      return reply(409);
    return reply(503);
  }
}
