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
 * 두 무리가 모두 판에 있는 동안(수상전이 끝나기 전) 어느 판에서도 두 무리가 처음 무리에 없던 같은 색 돌
 * (정한 자리 밖의 돌)과 이어지지 않는지 본다
 */
export function raceStaysApart(start: Board, problem: RaceProblem): boolean {
  const inArea = new Set(problem.area);
  const groups = [problem.black, problem.white].map((t) => ({
    target: t,
    color: start[t],
    allowed: new Set(groupOf(start, t).stones),
  }));
  const seen = new Set<string>();
  const stack: Board[] = [start];
  while (stack.length > 0) {
    const board = stack.pop() as Board;
    const key = boardHash(board);
    if (seen.has(key)) continue;
    seen.add(key);
    // 한쪽 무리가 따내지면 수상전은 끝났다(그 뒤 판은 보지 않는다)
    if (groups.some((g) => board[g.target] !== g.color)) continue;
    for (const g of groups) {
      const joined = groupOf(board, g.target).stones.some(
        (s) => !g.allowed.has(s) && !inArea.has(s),
      );
      if (joined) return false;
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
