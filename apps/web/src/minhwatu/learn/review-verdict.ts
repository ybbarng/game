/*
 * 민화투 「복기」 단원의 「해설 평가 읽기」 문제 판정(docs/60-curriculum-minhwatu.md M13).
 *
 * - 장면은 고정 씨앗으로 둔 판(정해 둔 판)의 내 차례다. 그 차례에 내가 낸 카드(가)와 다시 보기 해설이 「고수라면」이라고 든
 *   고수 컴퓨터의 카드(나)를 보이고, 두 수의 중수 어림 값(`greedyValue`)을 알려 준 뒤 해설이 내 수에 붙인 평가를 묻는다.
 *   장면은 bench(review-verdict-suite.ts)가 골라 기록(review-bench.json)에 남기고, 그 평가가 실제 해설 함수(`explainMinhwatu`)의
 *   평가와 같은지도 bench가 본다.
 * - 바른 셈(`verdictOf`): 고수의 수 어림 값 − 내 수 어림 값(0보다 작으면 0)을 평가 경계(2·10·25점, 이하)로 나눈다.
 * - 오답은 이름 붙은 틀린 생각에서만 낸다.
 *   - 경계 값을 헷갈리는 셈(이 개념을 모르는 풀이): 괜찮은 수와 아쉬운 수 구간 맞바꾸기, 경계를 한 칸 밀려 읽기(좋은 수 경계를
 *     10점으로), 경계를 한 칸 당겨 읽기(괜찮은 수 경계를 2점으로)
 *   - 경계 불포함: 경계 값과 같은 차이를 한 단계 아래 평가로 본다(「이하」를 「미만」으로)
 *   - 방향 거꾸로: 내 수 − 고수의 수로 센다(내 수가 작으면 손해가 없어 보인다)
 *   - 고수와 다르면 나쁜 수: 차이를 보지 않는다
 * - 정답은 괜찮은 수나 아쉬운 수만 쓴다. 좋은 수(차이 2점 이하)는 경계를 밀려 읽어도 맞고, 나쁜 수는 「고수와 다르면 나쁜 수」도
 *   맞혀, 경계 값을 모르는 풀이가 틀리지 않기 때문이다. 그러면 틀린 생각이 정답 양옆 평가와 양 끝 평가를 모두 내어 보기는 늘
 *   네 평가 모두다(좋은 수부터 차례 있는 보기).
 */
import type { Verdict } from "@/game/kit";
import { VERDICT_LABEL } from "@/review/commentary";

import { VERDICT_STEPS, verdictOf } from "../verdict";
import type { Move, YakScene } from "./yak-quiz";

/** 평가 차례(좋은 수부터) */
export const VERDICTS: readonly Verdict[] = ["good", "fine", "slip", "bad"];
export const verdictLabel = (v: Verdict) => VERDICT_LABEL[v];

/** 평가를 내는 셈: 바른 셈과 이름 붙은 틀린 생각 */
export type VerdictWay =
  | "right"
  | "swapped"
  | "shiftedUp"
  | "shiftedDown"
  | "strict"
  | "reversed"
  | "alwaysBad";
/** 경계 값을 헷갈리는 셈: 이 개념(해설 평가 읽기)을 모르는 풀이 */
export const BOUNDARY_WAYS = ["swapped", "shiftedUp", "shiftedDown"] as const;
export const WRONG_WAYS: readonly Exclude<VerdictWay, "right">[] = [
  ...BOUNDARY_WAYS,
  "strict",
  "reversed",
  "alwaysBad",
];
export const WAY_NAMES: Record<Exclude<VerdictWay, "right">, string> = {
  swapped: "괜찮은 수와 아쉬운 수 구간 맞바꾸기",
  shiftedUp: "경계를 한 칸 밀려 읽기",
  shiftedDown: "경계를 한 칸 당겨 읽기",
  strict: "경계 불포함",
  reversed: "방향 거꾸로",
  alwaysBad: "고수와 다르면 나쁜 수",
};

const { good: G, fine: F, slip: S } = VERDICT_STEPS;

/** 해설이 쓰는 차이: 고수의 수 − 내 수, 0보다 작으면 0 */
export const lossOf = (mine: number, expert: number) =>
  Math.max(expert - mine, 0);

/** 그 셈으로 차이를 나눈 평가 */
function verdictByWay(way: VerdictWay, loss: number): Verdict {
  switch (way) {
    case "right":
      return verdictOf(loss);
    case "swapped": {
      const v = verdictOf(loss);
      return v === "fine" ? "slip" : v === "slip" ? "fine" : v;
    }
    case "shiftedUp":
      // 좋은 수 경계를 10점, 괜찮은 수 경계를 25점으로 읽어 나쁜 수가 없다
      return loss <= F ? "good" : loss <= S ? "fine" : "slip";
    case "shiftedDown":
      // 괜찮은 수 경계를 2점, 아쉬운 수 경계를 10점으로 읽고 좋은 수는 차이가 없을 때만
      return loss <= 0
        ? "good"
        : loss <= G
          ? "fine"
          : loss <= F
            ? "slip"
            : "bad";
    case "strict":
      return loss < G ? "good" : loss < F ? "fine" : loss < S ? "slip" : "bad";
    case "reversed":
    case "alwaysBad":
      throw new Error(`차이만으로 정하지 않는 셈: ${way}`);
  }
}

/** 그 셈으로 낸 평가(`mine`·`expert`는 두 수의 중수 어림 값) */
export function verdictWith(
  way: VerdictWay,
  mine: number,
  expert: number,
): Verdict {
  if (way === "reversed") return verdictOf(Math.max(mine - expert, 0));
  if (way === "alwaysBad") return "bad";
  return verdictByWay(way, lossOf(mine, expert));
}

/** 보기: 바른 셈과 틀린 생각이 낸 평가를 겹치지 않게 모아 좋은 수부터. 정답 자리는 바른 평가의 자리 */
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

/** 문제로 쓸 만한가: 정답이 괜찮은 수나 아쉬운 수(경계 값을 헷갈리는 셈이 모두 틀린다)이고 보기가 네 평가 모두다 */
export function verdictUsable(mine: number, expert: number): boolean {
  const right = verdictWith("right", mine, expert);
  return (
    (right === "fine" || right === "slip") &&
    BOUNDARY_WAYS.every((w) => verdictWith(w, mine, expert) !== right) &&
    verdictOptions(mine, expert).options.length === VERDICTS.length
  );
}

/** 이 문제 묶음이 가르치는 개념(나쁜 수 찾기의 개념 묶음 `REVIEW_CONCEPTS`와 겹치지 않는다) */
export const VERDICT_CONCEPT = "verdict" as const;

/** 기록 한 문제: 가르치는 개념, 장면, 내가 낸 수, 고수의 수와 두 수의 중수 어림 값 */
export interface VerdictCase {
  concept: typeof VERDICT_CONCEPT;
  game: number;
  turn: number;
  scene: YakScene;
  mine: Move;
  expert: Move;
  mineValue: number;
  expertValue: number;
}

/* ───────────────────────── 값을 함께 쓰는 지름길 ───────────────────────── */

/** 차이를 보는 풀이가 어림 기준으로 찍을 수 있는 점수(0~30점, 가장 큰 경계 25점을 넘게) */
const GUESS_LIMITS = Array.from({ length: 31 }, (_, t) => t);

/**
 * 평가 경계를 모르고 두 값만 보는 풀이(한 문제에서 정답을 고를 기대값). 보기는 좋은 수부터 차례이고, 「양 끝 아닌 보기」는
 * 첫째와 마지막을 뺀 보기다
 * - 부호만 보고: 내 수가 작지 않으면 좋은 수, 작으면 양 끝 아닌 보기 가운데 아무거나
 * - 차이가 크면 더 나쁜 쪽: 내 수가 작지 않으면 좋은 수, 작으면 차이가 어림 기준 이하일 때 양 끝 아닌 보기 가운데 가장 좋은
 *   것, 넘으면 가장 나쁜 것. 기준은 0~30점에서 고르게 찍는다(경계 값을 모르니)
 */
export const VALUE_SHORTCUTS: readonly {
  name: string;
  hit: (mine: number, expert: number) => number;
}[] = [
  {
    name: "부호만 보고 좋은 수, 아니면 양 끝 아닌 보기",
    hit: (mine, expert) => {
      const { options, answer } = verdictOptions(mine, expert);
      if (mine >= expert) return options[answer] === "good" ? 1 : 0;
      const middle = options.length - 2;
      return answer > 0 && answer < options.length - 1 ? 1 / middle : 0;
    },
  },
  {
    name: "차이가 크면 양 끝 아닌 보기 가운데 더 나쁜 쪽",
    hit: (mine, expert) => {
      const { options, answer } = verdictOptions(mine, expert);
      if (mine >= expert) return options[answer] === "good" ? 1 : 0;
      const loss = lossOf(mine, expert);
      const better = 1;
      const worse = options.length - 2;
      const picks = GUESS_LIMITS.map((t) => (loss <= t ? better : worse));
      return picks.filter((p) => p === answer).length / picks.length;
    },
  },
];

/** 묶음에서 값 지름길마다 맞힐 기대값 */
export const valueShortcutHits = (
  cases: readonly Pick<VerdictCase, "mineValue" | "expertValue">[],
) =>
  VALUE_SHORTCUTS.map((s) => ({
    name: s.name,
    hits: cases.reduce((n, c) => n + s.hit(c.mineValue, c.expertValue), 0),
    total: cases.length,
  }));
