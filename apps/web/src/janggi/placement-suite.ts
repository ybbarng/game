/* 시험이 쓰는 도우미: 판의 놓임이 실제 장기에서 나올 수 있는지 */
import {
  type Board,
  type Cell,
  inCheck,
  kingsFacing,
  type Move,
  pointName,
  pseudoTargets,
  xyOf,
} from "@game/janggi-engine";

/** 편마다 상차림의 기물 수 */
const MOST: Record<string, number> = {
  K: 1,
  A: 2,
  R: 2,
  C: 2,
  N: 2,
  E: 2,
  P: 5,
};

/** 나올 수 없는 까닭들: 궁·사가 제 궁성 밖, 졸·병이 출발 줄보다 뒤, 상차림보다 많은 기물, 없는 궁 */
export function placementProblems(board: Board): string[] {
  const problems: string[] = [];
  const count = new Map<string, number>();
  board.forEach((cell, at) => {
    if (cell === "") return;
    count.set(cell, (count.get(cell) ?? 0) + 1);
    const [x, y] = xyOf(at);
    const side = cell[0];
    const kind = cell[1];
    const palace = x >= 3 && x <= 5 && (side === "h" ? y <= 2 : y >= 7);
    if ((kind === "K" || kind === "A") && !palace)
      problems.push(`${pointName(at)} ${cell}: 궁성 밖`);
    if (kind === "P" && (side === "c" ? y > 6 : y < 3))
      problems.push(`${pointName(at)} ${cell}: 출발 줄보다 뒤`);
  });
  for (const [cell, n] of count)
    if (n > (MOST[cell[1] as string] ?? 0)) problems.push(`${cell} ${n}개`);
  if (!count.has("cK") || !count.has("hK")) problems.push("궁이 없다");
  return problems;
}

/** 한이 그 자리로 오며 잡았을 수 있는 것. 궁은 잡히기 전에 판이 끝난다 */
const TAKEN: readonly Cell[] = ["", "cP", "cA", "cE", "cN", "cC", "cR"];

/**
 * 초가 둘 차례인 이 판을 만든 한의 바로 앞 수 하나. 없으면 대국에서 나올 수 없는 판이라 null.
 * 한 기물 하나를 옛 자리로 되돌려(초 기물을 잡으며 왔으면 그 기물도 되살려) 그 수를 둘 수 있는지 본다.
 * 되돌린 판은 놓임이 맞고, 두 궁이 마주 보지 않고, 한의 차례인데 초가 장군을 받고 있지 않아야 한다.
 * 한이 쉰 경우는 세지 않는다
 */
export function previousHanMove(board: Board): (Move & { taken: Cell }) | null {
  for (const [to, piece] of board.entries()) {
    if (!piece.startsWith("h")) continue;
    for (const [from, cell] of board.entries()) {
      if (cell !== "") continue;
      for (const taken of TAKEN) {
        const before = [...board];
        before[from] = piece;
        before[to] = taken;
        if (
          pseudoTargets(before, from).includes(to) &&
          !kingsFacing(before) &&
          !inCheck(before, "c") &&
          placementProblems(before).length === 0
        )
          return { from, to, taken };
      }
    }
  }
  return null;
}
