/* 시험이 쓰는 도우미: 판의 놓임이 실제 장기에서 나올 수 있는지 */
import { type Board, pointName, xyOf } from "@game/janggi-engine";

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
