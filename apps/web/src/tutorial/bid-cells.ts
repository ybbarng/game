import {
  type Card,
  isJoker,
  mightyOf,
  type RuleSet,
  SUITS,
  type Suit,
  suitOf,
} from "@game/mighty-engine";

/**
 * 마이티 초급 1 「공약 어림하기」의 표 칸: 내 패의 기루다 장수 × 마이티·조커 장수. 단원의 문제와 bench
 * (bid-cells-suite.ts)가 같은 셈을 쓴다.
 */

/** 기루다 장수. 마이티는 어느 무늬를 기루다로 하든 따로 세므로 넣지 않는다 */
export function kirudaCount(
  rules: RuleSet,
  hand: readonly Card[],
  kiruda: Suit,
): number {
  const mighty = mightyOf(rules, kiruda);
  return hand.filter((c) => !isJoker(c) && c !== mighty && suitOf(c) === kiruda)
    .length;
}

/** 내 손의 마이티와 조커 장수(0~2) */
export function strongCount(
  rules: RuleSet,
  hand: readonly Card[],
  kiruda: Suit,
): number {
  const mighty = mightyOf(rules, kiruda);
  return hand.filter((c) => isJoker(c) || c === mighty).length;
}

/** 가장 많은 무늬들(장수가 같으면 여럿) */
export function longestSuits(rules: RuleSet, hand: readonly Card[]): Suit[] {
  const counts = SUITS.map((s) => kirudaCount(rules, hand, s));
  const most = Math.max(...counts);
  return SUITS.filter((_, i) => counts[i] === most);
}

/** 표의 줄: 기루다 3장 · 4장 · 5장 · 6장 이상. 열 장을 네 무늬로 나누니 가장 많은 무늬는 3장보다 적을 수 없다 */
export const LENGTH_ROWS = ["3", "4", "5", "6+"] as const;
export type LengthRow = (typeof LENGTH_ROWS)[number];

export function lengthRow(count: number): LengthRow {
  if (count < 3) throw new Error(`가장 많은 무늬가 아니다: ${count}장`);
  return count >= 6 ? "6+" : (`${count}` as LengthRow);
}
