import { scoreSource } from "./scoreStore.ts";

/**
 * The active player keys of a board for schema 0007 and later. The Worker and
 * the operator CLI (scripts/cloudflare/moderate.mjs) both read this.
 */
export function activeNames(board: number) {
  return (
    "SELECT canonical FROM " +
    scoreSource(board) +
    " UNION SELECT canonical FROM player_pictures WHERE board=" +
    board +
    " UNION SELECT canonical FROM family_names WHERE board=" +
    board
  );
}
