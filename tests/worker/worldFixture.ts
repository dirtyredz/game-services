import type test from "node:test";
import { player, setup } from "./accountFixture.ts";

export const choice = {
  color: 0,
  object: 0,
  number: 7,
  picture: 17,
  optIn: true,
};
export async function ranked(t: test.TestContext) {
  const service = await setup(t);
  service.config.WORLD = "on";
  const { key } = await service.create();
  const { profile } = await service.call("profiles/attach", player);
  const { alias } = await service.call("world/enroll", { profile, ...choice });
  const start = async (startLevel = 1, status = 200) =>
    (await service.call("world/attempt", { profile, startLevel }, status))
      .attempt;
  const run = async (score = 30, durationMs = 2500, startLevel = 1) => {
    const attempt = await start(startLevel);
    t.mock.timers.tick(durationMs);
    return { profile, attempt, score, durationMs, startLevel, rules: 1 };
  };
  return { ...service, key, profile, alias, start, run };
}
