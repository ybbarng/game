/*
 * 민화투 「복기」 단원의 「해설 평가 읽기」 문제 판정(docs/60-curriculum-minhwatu.md M13, 2026-12-11 HQ 승인 설계).
 *
 * - 장면은 고정 씨앗으로 둔 판(정해 둔 판)의 내 차례다. 그 차례에 내가 낸 카드(가)와 다시 보기 해설이 「고수라면」이라고 든
 *   고수 컴퓨터의 카드(나)를 보이고, 두 수의 중수 어림 값(`greedyValue`)을 알려 준 뒤 해설이 내 수에 붙인 평가를 묻는다.
 *   장면은 bench(review-verdict-suite.ts)가 골라 기록(review-bench.json)에 남기고, 그 평가가 실제 해설 함수(`explainMinhwatu`)의
 *   평가와 같은지도 bench가 본다.
 * - 바른 셈(`verdictOf`): 고수의 수 어림 값 − 내 수 어림 값(0보다 작으면 0)을 평가 경계(2·10·25점, 이하)로 나눈다.
 * - 오답은 이름 붙은 틀린 생각 셋에서만 낸다.
 *   - 방향 거꾸로: 내 수 − 고수의 수로 센다(내 수가 작으면 좋은 수로, 크면 그만큼 나쁘게 본다)
 *   - 경계 불포함: 경계 값과 같은 차이를 한 단계 아래 평가로 본다(「이하」를 「미만」으로)
 *   - 고수와 다르면 나쁜 수: 차이를 보지 않고 늘 나쁜 수로 본다. 이 개념을 모르는 풀이가 이것이다
 *   그래서 정답이 나쁜 수인 장면은 쓰지 않는다(개념을 모르는 풀이도 맞히니).
 * - 보기는 평가 이름을 좋은 수부터 나쁜 수 차례로 둔다(차례 있는 보기). 방향 거꾸로가 정답보다 좋은 평가를 내는 장면(내 수가
 *   작은 장면)과 나쁜 평가를 내는 장면(내 수가 큰 장면)을 섞어 정답 순위가 한쪽에 몰리지 않게 한다.
 */
import type { Verdict } from "@/game/kit";
import { VERDICT_LABEL } from "@/review/commentary";

import { VERDICT_STEPS, verdictOf } from "../verdict";
import type { Move, YakScene } from "./yak-quiz";

/** 평가 차례(좋은 수부터) */
export const VERDICTS: readonly Verdict[] = ["good", "fine", "slip", "bad"];
export const verdictLabel = (v: Verdict) => VERDICT_LABEL[v];

/** 평가를 내는 셈: 바른 셈과 이름 붙은 틀린 생각 셋 */
export type VerdictWay = "right" | "reversed" | "strict" | "alwaysBad";
export const WRONG_WAYS: readonly VerdictWay[] = [
  "reversed",
  "strict",
  "alwaysBad",
];
export const WAY_NAMES: Record<Exclude<VerdictWay, "right">, string> = {
  reversed: "방향 거꾸로",
  strict: "경계 불포함",
  alwaysBad: "고수와 다르면 나쁜 수",
};

/** 경계를 넣지 않는 평가(경계 값과 같으면 한 단계 아래) */
const strictVerdict = (loss: number): Verdict => {
  if (loss < VERDICT_STEPS.good) return "good";
  if (loss < VERDICT_STEPS.fine) return "fine";
  if (loss < VERDICT_STEPS.slip) return "slip";
  return "bad";
};

/** 해설이 쓰는 차이: 고수의 수 − 내 수, 0보다 작으면 0 */
export const lossOf = (mine: number, expert: number) =>
  Math.max(expert - mine, 0);

/** 그 셈으로 낸 평가(`mine`·`expert`는 두 수의 중수 어림 값) */
export function verdictWith(
  way: VerdictWay,
  mine: number,
  expert: number,
): Verdict {
  switch (way) {
    case "right":
      return verdictOf(lossOf(mine, expert));
    case "reversed":
      return verdictOf(Math.max(mine - expert, 0));
    case "strict":
      return strictVerdict(lossOf(mine, expert));
    case "alwaysBad":
      return "bad";
  }
}

/** 보기: 바른 셈과 틀린 생각 셋이 낸 평가를 겹치지 않게 모아 좋은 수부터. 정답 자리는 바른 평가의 자리 */
export function verdictOptions(
  mine: number,
  expert: number,
): { options: Verdict[]; answer: number } {
  const right = verdictWith("right", mine, expert);
  const all = new Set<Verdict>([
    right,
    ...WRONG_WAYS.map((w) => verdictWith(w, mine, expert)),
  ]);
  const options = VERDICTS.filter((v) => all.has(v));
  return { options, answer: options.indexOf(right) };
}

/** 문제로 쓸 만한가: 보기가 셋 넘고, 정답이 나쁜 수가 아니다(개념을 모르는 풀이 「고수와 다르면 나쁜 수」가 틀리게) */
export function verdictUsable(mine: number, expert: number): boolean {
  const { options } = verdictOptions(mine, expert);
  return options.length >= 3 && verdictWith("right", mine, expert) !== "bad";
}

/** 기록 한 문제: 장면, 내가 낸 수, 고수의 수와 두 수의 중수 어림 값 */
export interface VerdictCase {
  game: number;
  turn: number;
  scene: YakScene;
  mine: Move;
  expert: Move;
  mineValue: number;
  expertValue: number;
}
