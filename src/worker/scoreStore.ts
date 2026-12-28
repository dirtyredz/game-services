// Score persistence: the only Worker code that chooses between the legacy
// Family table (board 0, shot_scores) and board_scores.

type Value = string | number | null;

export function scoreSource(board: number) {
  return board === 0
    ? "shot_scores"
    : "(SELECT * FROM board_scores WHERE board=" + board + ")";
}

/** Insert parts for `publish`; a lower score never replaces a higher one. */
export function scoreUpsert(
  board: number,
  key: string,
  name: string,
  score: number,
) {
  const family = board === 0;
  return {
    insert: family
      ? "INSERT INTO shot_scores(canonical,name,score) SELECT ?,?,?"
      : "INSERT INTO board_scores(board,canonical,name,score) SELECT ?,?,?,?",
    values: family ? [key, name, score] : [board, key, name, score],
    upsert: `ON CONFLICT DO UPDATE SET
 name = CASE WHEN excluded.score > score THEN excluded.name ELSE name END,
 score = max(score,excluded.score)
 RETURNING name,score`,
  };
}

/** Deletes one name's score when `condition` holds. */
export function scoreRemoval(
  db: D1Database,
  board: number,
  key: string,
  condition: string,
  ...args: Value[]
) {
  return board === 0
    ? db
        .prepare(`DELETE FROM shot_scores WHERE canonical=? AND ${condition}`)
        .bind(key, ...args)
    : db
        .prepare(
          `DELETE FROM board_scores WHERE board=? AND canonical=? AND ${condition}`,
        )
        .bind(board, key, ...args);
}

/** Deletes the scores of every `(board,canonical)` pair that `entries` selects. */
export function scoreErasures(db: D1Database, entries: string, args: string[]) {
  return [
    db
      .prepare(
        `DELETE FROM board_scores WHERE (board,canonical) IN (${entries})`,
      )
      .bind(...args),
    db
      .prepare(`DELETE FROM shot_scores WHERE (0,canonical) IN (${entries})`)
      .bind(...args),
  ];
}
