import {
  type Board,
  boardHash,
  koRecapturePoint,
  tryPlace,
} from "@game/baduk-engine";

/**
 * 정한 빈 자리(`area`) 안에서 흑·백이 어떤 차례로 두어도 패(돌 하나를 따내 바로 되따낼 수 있는 모양)가 생기지 않나.
 * 문제 읽기(`canKill`·`canLive`·`solveEndgame`)는 같은 판 모양이 되는 수를 둘 수 없는 수로 본다. 그래서 패가 생기는 판은
 * 팻감이 없는 것처럼 읽혀 결과가 실제 대국과 달라질 수 있다. 문제 판이 이 검사를 지나면 읽기 결과에 패가 끼지 않는다.
 * 닿을 수 있는 판을 모두 훑는다(빈 자리가 다섯이면 많아야 3^5 판)
 */
export function koFree(start: Board, area: readonly number[]): boolean {
  const seen = new Set([boardHash(start)]);
  const stack: Board[] = [start];
  while (stack.length > 0) {
    const board = stack.pop() as Board;
    for (const at of area)
      for (const stone of [1, 2] as const) {
        if (board[at] !== 0) continue;
        if (koRecapturePoint(board, at, stone) !== null) return false;
        const placed = tryPlace(board, at, stone);
        if (!placed.ok) continue;
        const key = boardHash(placed.board);
        if (seen.has(key)) continue;
        seen.add(key);
        stack.push(placed.board);
      }
  }
  return true;
}
