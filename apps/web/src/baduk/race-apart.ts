import {
  type Board,
  boardHash,
  groupOf,
  type RaceProblem,
  tryPlace,
} from "@game/baduk-engine";

/*
 * 수상전 문제의 두 무리가 끝까지 「맞붙은 두 무리」로 남는지 본다(2026-12-08 #586 검토 지적).
 * 수상전 읽기(엔진 `raceWinner`)는 어느 무리가 먼저 따내졌는지만 본다. 그래서 흑 무리가 정한 자리를 지나 바깥 흑 돌(벽)과
 * 이어져 사는 수순도 「흑이 이김」으로 센다. 그런 판에서는 정답이 공배 세기가 아니라 벽과 잇기로 이겨, 해설·묶음 소개와 어긋난다.
 * 이 검사는 정한 자리 안에서 두 편이 둘 수 있는 모든 수(따내기 포함)를 이어 닿는 모든 판을 훑어,
 * 두 무리가 모두 판에 있는 동안(수상전이 끝나기 전) 어느 판에서도
 * - 두 무리가 벽과 이어지지 않고: 벽은 처음 판에서 정한 자리 밖에 활로가 있는 무리다.
 *   활로가 모두 정한 자리 안에 있는 약한 돌(수상전 응용의 「약한 흑 돌과 이어 수 늘리기」·「약한 백 돌과 잇지 못하게 끊기」)과
 *   이어지는 것은 공배 싸움 안의 일이라 된다(2026-12-09 수상전 응용)
 * - 흑 무리는 정한 자리 밖에 활로가 생기지 않는지(넓은 곳으로 나가 사는 것이 아닌지) 본다.
 *   백 무리가 밖으로 나가는 것은 흑이 길목을 막지 않은 틀린 수순에서만 생기고, 그래서 그 수가 틀린다(수상전 응용 「막기」)
 */
export function raceStaysApart(start: Board, problem: RaceProblem): boolean {
  const inArea = new Set(problem.area);
  const walls = new Set<number>();
  for (let p = 0; p < start.length; p++) {
    if (!start[p] || walls.has(p)) continue;
    const g = groupOf(start, p);
    if (g.liberties.some((l) => !inArea.has(l)))
      for (const s of g.stones) walls.add(s);
  }
  const seen = new Set<string>();
  const stack: Board[] = [start];
  while (stack.length > 0) {
    const board = stack.pop() as Board;
    const key = boardHash(board);
    if (seen.has(key)) continue;
    seen.add(key);
    // 한쪽 무리가 따내지면 수상전은 끝났다(그 뒤 판은 보지 않는다)
    if (board[problem.black] !== 1 || board[problem.white] !== 2) continue;
    for (const t of [problem.black, problem.white]) {
      const g = groupOf(board, t);
      if (g.stones.some((s) => walls.has(s))) return false;
      if (t === problem.black && g.liberties.some((l) => !inArea.has(l)))
        return false;
    }
    for (const at of problem.area) {
      if (board[at] !== 0) continue;
      for (const stone of [1, 2] as const) {
        const placed = tryPlace(board, at, stone);
        if (placed.ok) stack.push(placed.board);
      }
    }
  }
  return true;
}
