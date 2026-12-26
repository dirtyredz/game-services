import { allowed, hash } from "./access.ts";
import { gameId } from "./eligibility.ts";

function page(content: string, status = 200) {
  return new Response(
    `<!doctype html><html lang="en"><meta charset="utf-8">
 <meta name="viewport" content="width=device-width, initial-scale=1">
 <title>Game account help</title>
 <style>body{font:1.1rem/1.5 system-ui;max-width:36rem;margin:3rem auto;padding:0 1rem;overflow-wrap:anywhere}label,button{display:block;margin:1rem 0}select,button{font:inherit;padding:.4rem;max-width:100%}</style>
 <main>${content}</main></html>`,
    {
      status,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
        "Referrer-Policy": "no-referrer",
        "Content-Security-Policy":
          "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
        "X-Content-Type-Options": "nosniff",
      },
    },
  );
}

export async function support(request: Request, db: D1Database, url: URL) {
  const deletion = url.pathname === "/delete-account";
  const heading = deletion
    ? "Request shared account deletion"
    : "Account recovery help";
  if (request.method === "GET")
    return page(`<h1>${heading}</h1>
 <p>Star Sling and Math Hyperdrive share account recovery. Never send a password, token or recovery key.</p>
 ${
   deletion
     ? `<p>Deleting your account removes saved players, pictures, progress and linked entries across both games. Other family members keep their board. Device-only copies stay on those devices.</p>
 <p>After ownership review, active records are removed immediately, with a target of 30 days from request. Backup expiry is targeted within 30 days of removal. Request references expire after 30 days.</p>`
     : `<p>Try your original Google account or saved key. Only acknowledged saves can be restored. A name, score, screenshot or invitation cannot prove ownership.</p>`
 }
 <p>This opens a request for manual review. Keep the reference for the game's support team. This form cannot sign you in or erase data directly.</p>
 <form method="post" action="${url.pathname}">
 <label>Game <select name="game"><option value="star-sling">Star Sling</option><option value="math-hyperdrive">Math Hyperdrive</option></select></label>
 <label>Account method <select name="method"><option value="google">Google</option><option value="key">Recovery key</option><option value="lost">No credentials</option></select></label>
 <button>${heading}</button></form>`);
  if (request.method !== "POST") return page("Method unavailable", 405);
  if (
    request.headers.get("Origin") !== url.origin ||
    request.headers.get("Content-Type")?.split(";")[0] !==
      "application/x-www-form-urlencoded"
  )
    return page("Use the original request form", 403);
  const minute = Math.floor(Date.now() / 60000);
  if (
    !(await allowed(
      db,
      "help:" +
        (await hash(
          minute + ":" + (request.headers.get("CF-Connecting-IP") ?? "local"),
        )),
      minute,
      5,
    ))
  )
    return page("Please try later", 429);
  const reader = request.body?.getReader();
  let text = "";
  if (!reader) return page("Missing form", 400);
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (text.length + value.length > 256) {
      await reader.cancel();
      return page("Form too large", 413);
    }
    text += new TextDecoder().decode(value);
  }
  const form = new URLSearchParams(text);
  const game = gameId(form.get("game")),
    method = form.get("method");
  if (
    !game ||
    !method ||
    !["key", "google", "lost"].includes(method) ||
    form.size !== 2
  )
    return page("Invalid form", 400);
  const reference = crypto.randomUUID();
  await db
    .prepare("INSERT INTO support_requests VALUES(?,?,?,?,?)")
    .bind(reference, game, deletion ? "delete" : "recover", method, minute * 60)
    .run();
  return page(
    `<h1>Request received</h1><p>Give this reference to the game’s support team within 30 days to verify ownership.</p><strong>${reference}</strong><p>No account changes have been made.</p>`,
    202,
  );
}
