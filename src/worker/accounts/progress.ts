import type { Body, Game } from "./eligibility.ts";
import { levelFor, maxScore } from "../starSlingRules.ts";

export const storeFields = ["reachedLevel", "ownedIds", "background", "launcher", "balloons"];

function item(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_.:-]{1,64}$/.test(value);
}

export function progress(game: Game, body: Body) {
  const { rules, best, progress, reachedLevel, ownedIds, background, launcher, balloons } = body;
  if (rules !== 1 || typeof best !== "number" || !Number.isSafeInteger(best) || best < 0) return;
  if (game === "star-sling") {
    if (best > maxScore) return;
    const level = levelFor(best);
    if (progress !== undefined && progress !== level) return;
    if (
      reachedLevel !== undefined &&
      (typeof reachedLevel !== "number" ||
        !Number.isInteger(reachedLevel) ||
        reachedLevel < 1 ||
        reachedLevel > levelFor(maxScore))
    )
      return;
    if (ownedIds !== undefined && (!Array.isArray(ownedIds) || !ownedIds.every(item))) return;
    if (background !== undefined && !item(background)) return;
    if (launcher !== undefined && !item(launcher)) return;
    if (balloons !== undefined && !item(balloons)) return;
    // JSON.stringify omits undefined keys, preserving pre-0010 receipt digests.
    return { rules, best, progress: level, reachedLevel, ownedIds, background, launcher, balloons };
  }
  if (best > 6 || typeof progress !== "number" || !Number.isSafeInteger(progress) || progress < 0)
    return;
  return { rules, best, progress };
}
