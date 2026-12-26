import { hash } from "./access.ts";
import type { Game } from "./eligibility.ts";

export type GoogleConfig = {
  GOOGLE_STAR_SLING?: string;
  GOOGLE_MATH_HYPERDRIVE?: string;
};
export function audience(config: GoogleConfig, game: Game) {
  return game === "star-sling"
    ? config.GOOGLE_STAR_SLING
    : config.GOOGLE_MATH_HYPERDRIVE;
}

function decode(part: string) {
  if (!/^[A-Za-z0-9_-]+$/.test(part)) throw new Error("Invalid encoding");
  return Uint8Array.from(
    atob(part.replace(/-/g, "+").replace(/_/g, "/")),
    (c) => c.charCodeAt(0),
  );
}

export async function subject(
  jwt: string,
  aud: string,
  nonce: string,
  now: number,
) {
  try {
    const parts = jwt.split(".");
    if (parts.length !== 3) return;
    const [header, payload, signature] = parts;
    const { alg, kid } = JSON.parse(new TextDecoder().decode(decode(header)));
    const claims = JSON.parse(new TextDecoder().decode(decode(payload)));
    if (
      alg !== "RS256" ||
      typeof kid !== "string" ||
      !kid ||
      !["accounts.google.com", "https://accounts.google.com"].includes(
        claims.iss,
      ) ||
      claims.aud !== aud ||
      claims.nonce !== nonce ||
      typeof claims.sub !== "string" ||
      !claims.sub ||
      claims.sub.length > 255 ||
      !Number.isSafeInteger(claims.exp) ||
      claims.exp <= now ||
      (claims.nbf !== undefined &&
        (!Number.isSafeInteger(claims.nbf) || claims.nbf > now))
    )
      return;
    const res = await fetch("https://www.googleapis.com/oauth2/v3/certs", {
      redirect: "error",
    });
    if (!res.ok) return;
    const { keys } = (await res.json()) as {
      keys: (JsonWebKey & { kid: string })[];
    };
    const jwk = keys.find(
      (k) =>
        k.kid === kid &&
        k.kty === "RSA" &&
        k.alg === "RS256" &&
        k.use === "sig",
    );
    if (!jwk) return;
    const key = await crypto.subtle.importKey(
      "jwk",
      jwk,
      { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
      false,
      ["verify"],
    );
    if (
      await crypto.subtle.verify(
        "RSASSA-PKCS1-v1_5",
        key,
        decode(signature),
        new TextEncoder().encode(header + "." + payload),
      )
    )
      return hash("google:" + claims.sub);
  } catch {
    return;
  }
}
