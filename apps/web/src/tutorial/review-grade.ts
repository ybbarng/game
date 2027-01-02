/*
 * 평균 돈의 차이로 평가를 매기는 셈. 「내 판 복기하기」 단원(review-lessons.ts)과 다시 추측한 기록을 재는 도구(review-again-suite.ts)가
 * 함께 쓴다. 기록의 소스 지문(review-again-hash-suite.ts)에 들어가므로, 글이나 장면은 여기에 두지 않는다.
 */
import { shownMoney } from "@/game/shown-money";
import { MIGHTY_VERDICT_STEPS } from "@/game/verdict-steps";

/** 좋은·괜찮은·아쉬운 수의 위 끝(화면 돈) */
export const GRADE_EDGES = MIGHTY_VERDICT_STEPS.map(shownMoney) as [
  number,
  number,
  number,
];

/** 차이로 매긴 평가의 차례(0 좋은 수 ~ 3 나쁜 수) */
export const gradeIndex = (gap: number) =>
  GRADE_EDGES.filter((edge) => gap >= edge).length;

/** 가장 좋은 것의 평균 − 고른 것(`key`)의 평균. 반올림하지 않는다 */
export const lossIn = (
  values: ReadonlyMap<string, number>,
  key: string,
): number => Math.max(...values.values()) - (values.get(key) as number);
