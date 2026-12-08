import {
  type Board,
  boardHash,
  koRecapturePoint,
  tryPlace,
} from "@game/baduk-engine";

/**
 * 정한 빈 자리(`area`) 안에서 흑·백이 어떤 차례로 두어도 이미 나온 판 모양이 다시 나올 수 없나(패도 생기지 않나).
 * 문제 읽기(`canKill`·`canLive`·`solveEndgame`, puzzle.ts `place`)는 읽는 길에 나온 판 모양이 되는 수를 둘 수 없는 수로 본다.
 * 그래서 패가 생기는 판은 되따내기가 막혀 「패로 삶·패로 잡음」이 「그냥 삶·그냥 잡음」으로 읽힐 수 있다.
 * 이 검사는 정한 자리 안에서 둘 수 있는 모든 수(두 편 모두)를 이은 판 그래프에 고리가 없는지 본다.
 * 고리가 없으면 어떤 읽는 길에서도 같은 판이 다시 나오지 않으니, 길 때문에 막히는 수가 0번이다(정답 수순만이 아니라 모든 수순).
 * 패(돌 하나를 따내 바로 되따낼 수 있는 모양)는 고리를 만드니 함께 걸린다. 빈 자리가 다섯이면 판은 많아야 3^5개다
 */
export function koFree(start: Board, area: readonly number[]): boolean {
  const next = (board: Board): Board[] => {
    const out: Board[] = [];
    for (const at of area)
      for (const stone of [1, 2] as const) {
        if (board[at] !== 0) continue;
        const placed = tryPlace(board, at, stone);
        if (placed.ok) out.push(placed.board);
      }
    return out;
  };
  // 깊이 우선으로 훑으며 지금 길(회색)에 있는 판으로 돌아가는 수가 있으면 고리다
  const state = new Map<string, "open" | "done">();
  const visit = (board: Board): boolean => {
    const key = boardHash(board);
    state.set(key, "open");
    for (const at of area)
      for (const stone of [1, 2] as const)
        if (board[at] === 0 && koRecapturePoint(board, at, stone) !== null)
          return false;
    for (const child of next(board)) {
      const k = boardHash(child);
      const s = state.get(k);
      if (s === "open") return false;
      if (s === undefined && !visit(child)) return false;
    }
    state.set(key, "done");
    return true;
  };
  return visit(start);
}
