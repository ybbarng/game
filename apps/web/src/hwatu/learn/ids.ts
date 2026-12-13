/*
 * 화투패 익히기 단원 id. 진도·첫 화면 단원 수는 단원 글을 만들지 않고 이 목록만 본다(단원 글과 퀴즈 정답은 배우기를 열 때 만든다).
 * card-lessons.test.ts가 실제 단원 id와 같은지 본다.
 */

/** 고스톱·민화투 배우기 맨 앞 단원 */
export const HWATU_CARD_IDS = [
  "hwatu-months",
  "hwatu-kinds",
  "hwatu-named",
  "hwatu-pairs",
] as const;

/** 나이롱뽕 배우기 맨 앞 단원 */
export const NYRONGPPONG_CARD_IDS = [
  "hwatu-months",
  "hwatu-hand-pairs",
] as const;

/** 모든 화투패 익히기 단원 id(세 게임 진도에서 이 단원만 함께 본다) */
export const CARD_LESSON_IDS: ReadonlySet<string> = new Set([
  ...HWATU_CARD_IDS,
  ...NYRONGPPONG_CARD_IDS,
]);
