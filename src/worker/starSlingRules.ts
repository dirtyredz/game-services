// Star Sling score and level rules shared by saves, Family timings and World.
export const maxScore = 9999;
const stack = 30;

export function levelFor(score: number) {
  return Math.floor(score / stack) + 1;
}

export function carried(level: number) {
  return stack * (level - 1);
}

// The shared ceiling, and 2500 ms per stack actually played.
export function validTotal(score: number, duration: number, skipped = 0) {
  return (
    score <= maxScore &&
    duration >= Math.floor((score - skipped) / stack) * 2500
  );
}

// A run may start above level 1; only levels played take time.
export function validCarried(
  score: number,
  duration: number,
  startLevel: unknown,
) {
  if (typeof startLevel !== "number" || !Number.isInteger(startLevel))
    return false;
  return (
    startLevel >= 1 &&
    startLevel <= levelFor(maxScore) &&
    score >= carried(startLevel) &&
    validTotal(score, duration, carried(startLevel))
  );
}
