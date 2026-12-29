// 해설 수순을 사람이 다시 정한 문제(`puzzles.ts` `picked`)가 판을 고를 때 쓴 수순. 깔끔한 판인지와 수순 끝 값이 처음 값과
// 어긋나지 않는지는 판을 고른 기준이라 이 수순으로 본다(시험만 쓴다). 해설은 더 잃는 되잡기를 보이므로, 그 끝 값은 처음 값보다 백에
// 더 좋다(docs/26 6절 「과부하·중간 수 다시 고르기」)
import type { MainLine } from "./tactics";

const CHOSEN_WITH: Record<string, MainLine> = {
  // 되잡기 수순으로 보면 전술과 상관없는 기물이 셋이다
  "overload-4": ["Kh6", "Bxb7"],
  "overload-12": ["Kg3", "Qxd4"],
  "overload-13": ["Ke1", "gxf7"],
};

/** 판을 고를 때 쓴 수순(따로 적지 않은 문제는 해설 수순 그대로) */
export function chosenLine(p: { id: string; line?: MainLine }): MainLine {
  const line = CHOSEN_WITH[p.id] ?? p.line;
  if (!line) throw new Error(`${p.id}: 주된 수순이 없다`);
  return line;
}

/** 고를 때 쓴 수순을 따로 적은 문제 */
export const CHOSEN_LINE_IDS: readonly string[] = Object.keys(CHOSEN_WITH);
