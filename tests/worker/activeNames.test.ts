import { test } from "node:test";
import assert from "node:assert/strict";
import { activeNames } from "../../src/worker/activeNames.ts";
import { openNameSql } from "../../src/worker/names.ts";
// @ts-expect-error untyped owner script
import { moderate } from "../../scripts/cloudflare/moderate.mjs";

test("the Worker and the operator CLI share the active-player keys", () => {
  for (const board of [0, 3]) {
    const names = activeNames(board);
    assert.ok(openNameSql(board).includes(names));
    for (const args of [
      ["names", String(board)],
      ["remove", String(board), "AB"],
    ])
      assert.ok(moderate(args, true).includes(names));
  }
  // Restored databases older than 0007 have no board_scores.
  assert.doesNotMatch(moderate(["names"]), /board_scores/);
});
