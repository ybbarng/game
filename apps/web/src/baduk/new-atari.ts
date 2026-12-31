import { type Board, groupOf, type Stone, tryPlace } from "@game/baduk-engine";

/*
 * 해설(study-explain.ts)과 끝내기 확인 기록(endgame-settle-suite.ts)이 함께 쓴다. 기록이 읽는 자리를 정하는 계산이라
 * 기록의 지문(endgame-checked-suite.ts)에 이 파일이 든다. 해설 글을 고칠 때마다 기록을 다시 세지 않게 따로 둔다.
 */

/** `mover`가 둔 수로 새로 단수가 된 상대 돌 수와 그 돌의 자리(`at`), 그 무리의 활로(받는 자리) */
export function newAtari(
  board: Board,
  move: number,
  mover: Stone,
): { stones: number; at: number[]; replies: number[] } {
  const placed = tryPlace(board, move, mover);
  const enemy: Stone = mover === 1 ? 2 : 1;
  let stones = 0;
  const at: number[] = [];
  const replies: number[] = [];
  if (!placed.ok) return { stones, at, replies };
  const seen = new Set<number>();
  for (let p = 0; p < placed.board.length; p++) {
    if (placed.board[p] !== enemy || seen.has(p)) continue;
    const g = groupOf(placed.board, p);
    for (const s of g.stones) seen.add(s);
    // 처음 판에서 이미 단수였던 돌은 빼고, 이 수로 새로 단수가 된 돌만 센다
    if (g.liberties.length === 1 && groupOf(board, p).liberties.length > 1) {
      stones += g.stones.length;
      at.push(...g.stones);
      replies.push(g.liberties[0] as number);
    }
  }
  return { stones, at, replies };
}
