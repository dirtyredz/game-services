import { boardRequest, expireInvitations, termsVersion } from "./boards.ts";
import { moderate } from "./moderation.ts";
import { access, expire } from "./access.ts";
import { putPicture } from "./pictures.ts";
import { shots, submission, submit, standings } from "./scores.ts";

import { accounts, expireAccounts } from "./accounts/accounts.ts";
import { gameId } from "./accounts/eligibility.ts";
import type { GoogleConfig } from "./accounts/google.ts";
import { support } from "./accounts/support.ts";

type Env = GoogleConfig & {
  DB: D1Database;
  BOARD_SHARING?: string;
  WORLD?: string;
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

export default {
  async scheduled(_event: ScheduledController, env: Env) {
    await expireInvitations(env.DB);
    await expire(env.DB);
    await expireAccounts(env.DB);
  },
  async fetch(request: Request, env: Env): Promise<Response> {
    try {
      const url = new URL(request.url);
      const path = url.pathname;
      if (path === "/delete-account" || path === "/recovery-help")
        return await support(request, env.DB, url);
      if (path.startsWith("/v3/")) {
        const data = await accounts(request, env, path);
        if (typeof data === "object" && "error" in data)
          return reply(data.error === "switch_credential" ? 401 : 409, data);
        return respond(data);
      }
      const totals = url.searchParams.get("totals") === "1";
      const register = path === "/v1/devices";
      const moderation =
        path === "/v2/board/report" || path === "/v2/board/remove";
      const picture = path === "/v2/picture";
      if (
        !boardPaths.includes(path) &&
        !moderation &&
        !register &&
        !picture &&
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
      const game = gameId(request.headers.get("X-Game-Id") ?? "star-sling");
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
        ((result.board !== 0 || moderation) && result.terms !== termsVersion)
      )
        return reply(403);
      const member = { id: result.id, board: result.board };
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
        return reply(200, { scores: await standings(env.DB, member, totals) });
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
  },
};
