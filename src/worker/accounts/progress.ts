import type { Body, Game } from "./eligibility.ts";
import { levelFor, maxScore } from "../starSlingRules.ts";

export function progress(game: Game, { rules, best, progress }: Body) {
  if (rules !== 1 || typeof best !== "number" || !Number.isSafeInteger(best) || best < 0) return;
  if (game === "star-sling") {
    if (best > maxScore) return;
    const level = levelFor(best);
    if (progress !== undefined && progress !== level) return;
    return { rules, best, progress: level };
  }
  if (best > 6 || typeof progress !== "number" || !Number.isSafeInteger(progress) || progress < 0)
    return;
  return { rules, best, progress };
}
