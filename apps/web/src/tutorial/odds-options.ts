/*
 * 확률 문제의 보기와 글 도우미. 마이티 「바닥 카드와 남은 카드의 확률」과 하트 「♠Q와 남은 카드의 확률」이 함께 쓴다.
 * 무엇을 셈하고 어떤 틀린 셈이 있는지는 게임마다의 셈 파일(odds-quiz.ts)에 둔다.
 */
import type { Card } from "@game/mighty-engine";

import { cardLabel } from "@/game/terms";

import { percentText } from "./card-odds";

/** 정답과 이만큼 떨어지지 않은 값은 어림으로 가를 수 없어 보기로 쓰지 않는다 */
const APART = 0.055;
const apartEnough = (a: number, b: number, gap: number) =>
  Math.abs(a - b) >= gap || Math.max(a, b) >= 1.5 * Math.min(a, b);
const MAX_OPTIONS = 5;

/** 정답과 틀린 셈의 값 가운데 서로 어림으로 가를 수 있는 것, 작은 것부터. 앞에 적은 틀린 셈이 먼저 자리를 얻는다 */
export function separateValues(
  right: number,
  wrong: readonly (number | null)[],
): { values: number[]; answer: number } {
  const values = [right];
  for (const v of wrong)
    if (
      v !== null &&
      v > 0 &&
      v < 1 &&
      values.length < MAX_OPTIONS &&
      values.every((x, i) => apartEnough(x, v, i === 0 ? APART : APART / 2))
    )
      values.push(v);
  values.sort((a, b) => a - b);
  return { values, answer: values.indexOf(right) };
}

/** 셈한 값과 가장 가까운 보기. 조금 다르게 어림한 사람도 이것을 고른다 */
export const nearestOption = (values: readonly number[], v: number): number =>
  values.reduce(
    (best, x, i) =>
      Math.abs(x - v) < Math.abs((values[best] as number) - v) ? i : best,
    0,
  );

/** 그 값에서 둘째로 가까운 보기가 가장 가까운 보기보다 얼마나 더 먼지. 0에 가까우면 값이 두 보기의 한가운데라 고를 수 없다 */
export function nearestGap(values: readonly number[], v: number): number {
  const [first = 0, second = Number.POSITIVE_INFINITY] = values
    .map((x) => Math.abs(x - v))
    .sort((a, b) => a - b);
  return second - first;
}

export const shareOptionTexts = (values: readonly number[]) =>
  values.map(percentText);

export const SAME = "어느 쪽이나 같아요";

/** 값이 가장 좋은 카드. 가장 좋은 것이 둘이면 같다고 답한다 */
export function bestCard(
  cards: readonly Card[],
  values: readonly number[],
  lowest: boolean,
): string {
  const best = lowest ? Math.min(...values) : Math.max(...values);
  const at = values.flatMap((v, i) => (Math.abs(v - best) < 1e-9 ? [i] : []));
  return at.length === 1 ? cardLabel(cards[at[0] as number] as Card) : SAME;
}

/** 퍼센트 글. 딱 떨어지지 않을 때만 「약」을 붙인다 */
export const about = (value: number) =>
  Math.abs(value * 100 - Math.round(value * 100)) < 1e-9
    ? percentText(value)
    : `약 ${percentText(value)}`;
